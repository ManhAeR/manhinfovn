// Files uploaded in /admin, kept in KV CONTENT as "file:<name>-<hash>.<ext>" with metadata { name, size, at }, and served to
// everyone at /tep/<name>-<hash>.<ext>. The hash is of the bytes, so an address never changes what it holds.
// shortcut: KV holds 1 GB in all and 25 MB a file on the free plan; past that, move to R2.
import { UPLOAD } from './render/images.js';
import { fold } from '../public/js/admin-lib.js';

export const MAX_FILE = 10 * 1024 * 1024;
const PK = [0x50, 0x4b, 3, 4], OLE = [0xd0, 0xcf, 0x11, 0xe0];
// ext: [content type, first bytes]; nothing a browser would run (html, svg) nor Office files with macros
const OFFICE = 'application/vnd.openxmlformats-officedocument.';
const TYPES = {
  jpg: ['image/jpeg', [0xff, 0xd8, 0xff]], png: ['image/png', [0x89, 0x50, 0x4e, 0x47]], webp: ['image/webp', [0x52, 0x49, 0x46, 0x46]],
  pdf: ['application/pdf', [0x25, 0x50, 0x44, 0x46]], zip: ['application/zip', PK],
  docx: [OFFICE + 'wordprocessingml.document', PK], xlsx: [OFFICE + 'spreadsheetml.sheet', PK], pptx: [OFFICE + 'presentationml.presentation', PK],
  doc: ['application/msword', OLE], xls: ['application/vnd.ms-excel', OLE], ppt: ['application/vnd.ms-powerpoint', OLE],
};
const slug = (s) => fold(s).replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '') || 'tep';
const item = (key, m) => ({ href: '/tep/' + key.slice(5), name: m?.name || key.slice(5), size: m?.size || 0, at: m?.at || null });

// { item } when stored, { status, error } when refused
export async function storeFile(env, rawName, request) {
  const tooBig = { status: 413, error: 'Tệp quá lớn (tối đa 10 MB).' };
  if (+(request.headers.get('Content-Length') || 0) > MAX_FILE) return tooBig;
  const name = Array.from(String(rawName || '').trim()).slice(0, 120).join('');
  const m = /^(.*)\.([a-z0-9]+)$/i.exec(name), ext = m && m[2].toLowerCase().replace(/^jpeg$/, 'jpg');
  if (!m || !Object.hasOwn(TYPES, ext)) return { status: 400, error: `Chỉ nhận tệp ${Object.keys(TYPES).join(', ')}.` };
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_FILE) return tooBig;
  const head = new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength));
  if (!TYPES[ext][1].every((b, i) => head[i] === b) || (ext === 'webp' && String.fromCharCode(...head.slice(8, 12)) !== 'WEBP')) return { status: 400, error: `Nội dung tệp không phải .${ext}.` };
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const key = `file:${slug(m[1])}-${hash}.${ext}`, metadata = { name, size: bytes.byteLength, at: new Date().toISOString() };
  await env.CONTENT.put(key, bytes, { metadata });
  return { item: item(key, metadata) };
}

export async function listFiles(env) {
  const keys = [];
  for (let cursor, done = false; !done;) {
    const page = await env.CONTENT.list({ prefix: 'file:', cursor });
    keys.push(...page.keys);
    done = page.list_complete || !page.cursor;
    cursor = page.cursor;
  }
  return keys.map((k) => item(k.name, k.metadata)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

// for the assistant, which warns the owner before the free 1 GB is full
export async function spaceUsed(env) {
  const items = await listFiles(env);
  return { files: items.length, bytes: items.reduce((sum, x) => sum + x.size, 0), max: 1e9 };
}

const keyOf = (path) => { const m = UPLOAD.exec(path); return m ? 'file:' + m[1] : null; };
export async function fileExists(env, href) {
  const key = keyOf(href);
  if (!key) return false;
  const { value } = await env.CONTENT.getWithMetadata(key, 'stream');
  if (value) await value.cancel();
  return !!value;
}
export const deleteFile = (env, path) => env.CONTENT.delete(keyOf(path));

// GET /tep/…: the file, or null when there is none (the caller answers with the 404 page)
export async function serveFile(request, env, pathname) {
  const key = keyOf(pathname);
  if (!key || !env.CONTENT || (request.method !== 'GET' && request.method !== 'HEAD')) return null;
  const { value, metadata } = await env.CONTENT.getWithMetadata(key, { type: 'stream', cacheTtl: 3600 });
  if (!value) return null;
  const type = TYPES[key.split('.').pop()][0], name = metadata?.name || key.slice(5);
  const headers = {
    'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': 'public, max-age=86400',
    'Content-Disposition': `${type.startsWith('image/') ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name.toWellFormed()).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`,
  };
  if (request.method === 'HEAD') { await value.cancel(); return new Response(null, { headers }); }
  return new Response(value, { headers });
}
