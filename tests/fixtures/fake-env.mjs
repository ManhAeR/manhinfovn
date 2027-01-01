// A Worker env for tests: ASSETS answers from public/ the way Cloudflare does, CONTENT is an in-memory KV.
import { DEFAULT } from '../../src/content.js';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pub = fileURLToPath(new URL('../../public/', import.meta.url));
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', xml: 'application/xml' };
const isFile = (f) => existsSync(pub + f) && statSync(pub + f).isFile();

// ASSETS: /x → x.html, /dir/ → dir/index.html, /dir → 307 to /dir/, nothing → 404.html with 404, If-None-Match → 304.
// Every answer carries x-test-asset: 1 and is kept in env.last.
// CONTENT: kv holds the starting values (objects are stored as JSON); env.kv is the live store, env.writes counts put/delete, env.ttl holds the seconds a key was put for.
export function env(kv = {}, extra = {}) {
  const store = new Map(Object.entries(kv).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  const meta = new Map();
  const e = {
    kv: store, writes: 0, ttl: {},
    CONTENT: {
      get: async (key, type) => { const v = store.get(key); return v === undefined ? null : type === 'json' ? JSON.parse(v) : v; },
      put: async (key, value, { metadata = null, expirationTtl } = {}) => { e.writes++; e.ttl[key] = expirationTtl; store.set(key, value instanceof ArrayBuffer ? value : String(value)); meta.set(key, metadata); },
      delete: async (key) => { e.writes++; store.delete(key); },
      getWithMetadata: async (key) => (store.has(key) ? { value: new Response(store.get(key)).body, metadata: meta.get(key) ?? null } : { value: null, metadata: null }),
      list: async ({ prefix }) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name, metadata: meta.get(name) })), list_complete: true }),
    },
    ASSETS: {
      fetch: async (req) => {
        const { pathname } = new URL(req.url);
        const p = pathname.slice(1);
        const file = (pathname === '/' ? ['index.html'] : pathname.endsWith('/') ? [p + 'index.html'] : [p, p + '.html']).find(isFile);
        let res;
        if (!file && !pathname.endsWith('/') && isFile(p + '/index.html')) res = new Response(null, { status: 307, headers: { location: pathname + '/', 'x-test-asset': '1' } });
        else if (file && req.headers.get('If-None-Match')) res = new Response(null, { status: 304, headers: { 'x-test-asset': '1' } });
        else {
          const f = file || '404.html';
          res = new Response(req.method === 'HEAD' ? null : readFileSync(pub + f), {
            status: file ? 200 : 404,
            headers: { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream', etag: '"asset"', 'content-length': '1', 'x-test-asset': '1' },
          });
        }
        e.last = res;
        return res;
      },
    },
    ...extra,
  };
  return e;
}

// content/default.json with every tool shown: it follows what the site hides at the moment, tests must not
export const SHOWN = structuredClone(DEFAULT);
for (const t of SHOWN.site.tools) t.hidden = false;
