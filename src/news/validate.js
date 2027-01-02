// The check every news article goes through, whether the assistant or the owner sends it. Text is stored as typed and
// escaped when a page is built (src/news/markdown.js, src/render/news.js), so no HTML from it ever reaches a page.
import { pictures } from './markdown.js';
import { UPLOAD_IMAGE } from '../render/images.js';

export const CATEGORIES = {
  'bao-mat': { name: 'Bảo mật', icon: 'shield-check' },
  ai: { name: 'AI', icon: 'sparkles' },
  'windows-office': { name: 'Windows & Office', icon: 'monitor-down' },
  'phan-mem': { name: 'Phần mềm & công cụ', icon: 'package' },
  meo: { name: 'Mẹo dùng máy', icon: 'wand-sparkles' },
};

export const MAX_SOURCES = 3;

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const line = (v) => str(v).replace(/\s+/g, ' ');
const long = (s) => Array.from(s).length; // characters, not UTF-16 units

// https://…, or an article of this site (the weekly round-up)
export function sourceUrl(v) {
  if (typeof v === 'string' && /^\/tin\/[a-z0-9-]+$/.test(v.trim())) return v.trim();
  try { const u = new URL(typeof v === 'string' ? v.trim() : ''); return u.protocol === 'https:' && u.hostname.includes('.') && !u.username && !u.password ? u.href : null; } catch { return null; }
}

// { value, problems: [{ path, msg }] }; the assistant must name where the news comes from (needSource)
export function checkArticle(input, { needSource = true } = {}) {
  const x = input && typeof input === 'object' && !Array.isArray(input) ? input : {}, problems = [];
  const bad = (path, msg) => problems.push({ path, msg });
  const text = (name, label, min, max, clean) => {
    const v = clean(x[name]), n = long(v);
    if (n < min || n > max) bad(name, `${label} cần từ ${min} đến ${max} ký tự (đang có ${n}).`);
    return v;
  };
  const title = text('title', 'Tiêu đề', 10, 150, line);
  const summary = text('summary', 'Tóm tắt', 40, 300, line);
  const body = text('body', 'Nội dung', 300, 20000, (v) => str(v).replace(/\r\n?/g, '\n'));
  const pics = pictures(body);
  if (pics.some((p) => !p.ok)) bad('body', 'Ảnh trong bài phải lấy từ kho Ảnh & tệp.');
  else if (pics.some((p) => !p.alt)) bad('body', 'Ảnh trong bài cần có mô tả: gõ vào giữa hai dấu [ ].');
  if (!Object.hasOwn(CATEGORIES, String(x.category))) bad('category', `Chuyên mục phải là một trong: ${Object.keys(CATEGORIES).join(', ')}.`);
  const tags = Array.isArray(x.tags) ? [...new Set(x.tags.map(line))] : x.tags === undefined ? [] : null;
  if (!tags || tags.length > 6 || tags.some((t) => !t || long(t) > 30)) bad('tags', 'Tối đa 6 thẻ, mỗi thẻ từ 1 đến 30 ký tự.');
  const sources = Array.isArray(x.sources) ? x.sources.map((s) => ({ title: line(s?.title), url: sourceUrl(s?.url) })) : x.sources === undefined ? [] : null;
  if (!sources || sources.length > MAX_SOURCES || sources.some((s) => !s.url || !s.title || long(s.title) > 150)) bad('sources', `Tối đa ${MAX_SOURCES} nguồn, mỗi nguồn có tên và link https://.`);
  else if (needSource && !sources.length) bad('sources', 'Cần ít nhất 1 nguồn.');
  const image = x.image === undefined ? undefined : typeof x.image === 'string' && (!x.image || UPLOAD_IMAGE.test(x.image)) ? x.image : null;
  if (image === null) bad('image', 'Ảnh đại diện phải lấy từ kho Ảnh & tệp.');
  return { value: { title, summary, body, category: String(x.category), tags: tags || [], sources: sources || [], ...(image == null ? {} : { image }) }, problems };
}
