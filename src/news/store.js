// News articles in D1 (binding NEWS, table in migrations/). Every function takes the database; none checks what it is given:
// src/news/validate.js does that before create() and update().
import { fold } from '../../public/js/admin-lib.js';

const LIST = 'id, slug, title, summary, category, tags, image, published_at';
// a planned article has its published_at still to come: it is on the web from that moment, with nothing to run
// the Worker's clock, which also dates the articles: the database's own may run a little behind, and hide one just published
const live = () => `status = 'published' AND published_at <= '${new Date().toISOString()}'`;
const read = (row) => row && { ...row, tags: JSON.parse(row.tags), ...(row.sources === undefined ? {} : { sources: JSON.parse(row.sources) }), ...(row.ways === undefined ? {} : { ways: JSON.parse(row.ways) }) };

export function slugOf(title) {
  const s = fold(title).replace(/[^a-z0-9]+/g, '-');
  return s.slice(0, 80).replace(/^-+|-+$/g, '') || 'bai-viet';
}

const onWeb = (category) => (category ? [`${live()} AND category = ?`, category] : [live()]);
// one page of the articles on the web, newest first
export async function newest(db, size, { page = 1, category = '' } = {}) {
  const [where, ...args] = onWeb(category);
  return (await db.prepare(`SELECT ${LIST} FROM articles WHERE ${where} ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?`).bind(...args, size, (page - 1) * size).all()).results.map(read);
}

// how many are on the web: { '': all, <category>: … }. It goes through every article: src/news/kept.js
export async function totals(db) {
  const { results } = await db.prepare(`SELECT category, COUNT(*) AS n FROM articles WHERE ${live()} GROUP BY category`).all();
  return { ...Object.fromEntries(results.map((x) => [x.category, x.n])), '': results.reduce((sum, x) => sum + x.n, 0) };
}

// what search() looks through, with the words of each article without accents, as SQLite cannot drop them: src/news/kept.js
// shortcut: the 1000 newest; a full-text table when older ones must be found too
export const recent = async (db) => (await newest(db, 1000)).map((x) => ({ ...x, words: fold([x.title, x.summary, ...x.tags].join(' \n ')) }));

// one page of the articles of that list that hold every word of q (accents do not matter) and carry the tag
export function search(list, { q = '', tag = '', page = 1, size = 10, category = '' }) {
  const words = fold(q).split(/\s+/).filter(Boolean), want = fold(tag);
  const hits = list.filter((x) => (!category || x.category === category) && words.every((w) => x.words.includes(w)) && (!tag || x.tags.some((t) => fold(t) === want)));
  return { items: hits.slice((page - 1) * size, page * size), total: hits.length };
}

export const pinned = async (db) => read(await db.prepare(`SELECT ${LIST} FROM articles WHERE pinned = 1 AND ${live()} LIMIT 1`).first());
export async function mostRead(db, n = 5) {
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  return (await db.prepare(`SELECT slug, title FROM articles WHERE ${live()} AND published_at >= ? AND views > 0 ORDER BY views DESC, published_at DESC LIMIT ?`).bind(since, n).all()).results;
}

// for the sitemap: 50,000 addresses are the most one file may hold
export const addresses = async (db) => (await db.prepare(`SELECT slug, COALESCE(edited_at, published_at) AS updated_at FROM articles WHERE ${live()} ORDER BY published_at DESC LIMIT 40000`).all()).results;

// any: drafts and removed ones too (the admin preview)
export const bySlug = async (db, slug, { any = false } = {}) => read(await db.prepare(`SELECT * FROM articles WHERE slug = ?${any ? '' : ` AND ${live()}`}`).bind(slug).first());
export const byId = async (db, id) => read(await db.prepare('SELECT * FROM articles WHERE id = ?').bind(id).first());

export async function neighbours(db, { id, published_at: at }) {
  const next = (sign, dir) => (at ? db.prepare(`SELECT slug, title FROM articles WHERE ${live()} AND (published_at, id) ${sign} (?, ?) ORDER BY published_at ${dir}, id ${dir} LIMIT 1`).bind(at, id).first() : null);
  return { older: await next('<', 'DESC'), newer: await next('>', 'ASC') };
}

// up to n articles that share tags or the category, the closest first, then the newest
// shortcut: looks at the 200 newest articles only; past a few hundred, keep the tags in a table of their own
export async function related(db, article, n = 3) {
  const items = await newest(db, 200);
  const mine = new Set(article.tags.map((t) => t.toLowerCase()));
  return items.filter((x) => x.id !== article.id)
    .map((x) => ({ x, score: 3 * x.tags.filter((t) => mine.has(t.toLowerCase())).length + (x.category === article.category ? 2 : 0) }))
    .filter((r) => r.score).sort((a, b) => b.score - a.score).slice(0, n).map((r) => r.x); // sort keeps the date order of equal scores
}

// drafts and removed ones too, what is new first. all: the list of the admin page; latest: for the assistant, which must know the sources
const rows = async (db, fields, limit) => (await db.prepare(`SELECT ${fields} FROM articles ORDER BY created_at DESC, id DESC LIMIT ?`).bind(limit).all()).results.map(read);
// shortcut: 5000 at most in one answer, five months and a half at thirty a day; pages in the admin list when there are more
export const all = (db) => rows(db, 'id, slug, title, category, tags, status, ai, pinned, views, reason, created_at, updated_at, published_at', 5000);
export const latest = (db, n) => rows(db, 'slug, title, category, tags, sources, status, views, ways, reason, created_at, published_at', n);

// ai: 0 the owner wrote it, 1 the assistant wrote and the owner approved, 2 the assistant approved it too
export async function create(db, a, { ai = 0, publish = false, at = null, now = new Date().toISOString() } = {}) {
  const base = slugOf(a.title);
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const r = await db.prepare(`INSERT INTO articles (slug, title, summary, body, category, tags, sources, ai, created_at, updated_at, status, published_at, image)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (slug) DO NOTHING`)
      .bind(slug, a.title, a.summary, a.body, a.category, JSON.stringify(a.tags), JSON.stringify(a.sources), Number(ai), now, now, publish ? 'published' : 'draft', publish ? at || now : null, a.image || '').run();
    if (r.meta.changes) return { id: r.meta.last_row_id, slug };
  }
}

// image: kept when the editor does not send one. before: the updated_at the editor started from; false when the article changed since (or is gone)
export async function update(db, id, a, before, now = new Date().toISOString()) {
  const r = await db.prepare(`UPDATE articles SET title = ?, summary = ?, body = ?, category = ?, tags = ?, sources = ?, image = COALESCE(?, image), updated_at = ?, edited_at = CASE WHEN status = 'published' AND published_at <= ? THEN ? ELSE edited_at END WHERE id = ? AND updated_at = ?`)
    .bind(a.title, a.summary, a.body, a.category, JSON.stringify(a.tags), JSON.stringify(a.sources), a.image ?? null, now, now, now, id, before).run();
  return r.meta.changes > 0;
}

// The first publishing gives the article its date; taking it down and putting it back keeps that date.
// at: publish then, not now. A date still to come goes when the plan is dropped. reason: why a draft was turned down.
export async function setStatus(db, id, status, { at = null, reason = '', now = new Date().toISOString() } = {}) {
  const r = await db.prepare(`UPDATE articles SET status = ?1, updated_at = ?2, reason = ?3, pinned = CASE WHEN ?1 = 'published' THEN pinned ELSE 0 END,
    published_at = CASE WHEN ?1 = 'published' THEN COALESCE(?4, CASE WHEN published_at <= ?2 THEN published_at END, ?2) WHEN published_at <= ?2 THEN published_at END WHERE id = ?5`)
    .bind(status, now, reason, at, id).run();
  return r.meta.changes > 0;
}

// one article at most leads the home page
export const pin = (db, id, on) => db.prepare('UPDATE articles SET pinned = CASE WHEN id = ?1 THEN ?2 ELSE 0 END WHERE id = ?1 OR pinned = 1').bind(id, on ? 1 : 0).run();
// way: one of the fixed words of src/news/api.js, '' when it is not known
export const countView = (db, slug, way = '') => (way
  ? db.prepare(`UPDATE articles SET views = views + 1, ways = json_set(ways, ?1, COALESCE(json_extract(ways, ?1), 0) + 1) WHERE slug = ?2 AND ${live()}`).bind('$.' + way, slug)
  : db.prepare(`UPDATE articles SET views = views + 1 WHERE slug = ? AND ${live()}`).bind(slug)).run();
// the ones that came on the web after a moment and up to another
export const shownBetween = async (db, after, to) => (await db.prepare("SELECT slug FROM articles WHERE status = 'published' AND published_at > ? AND published_at <= ? ORDER BY published_at DESC LIMIT 100").bind(after, to).all()).results.map((x) => x.slug);
export const usingFile = (db, href) => db.prepare('SELECT title FROM articles WHERE instr(body, ?1) > 0 OR image = ?1 LIMIT 1').bind(href).first();

export const topics = async (db) => (await db.prepare('SELECT id, text FROM topics ORDER BY id').all()).results;
export const addTopic = async (db, text) => ({ id: (await db.prepare('INSERT INTO topics (text, created_at) VALUES (?, ?)').bind(text, new Date().toISOString()).run()).meta.last_row_id, text });
export const dropTopic = (db, id) => db.prepare('DELETE FROM topics WHERE id = ?').bind(id).run();

// the article with this main source (the first one), removed ones included: what was turned down does not come back.
// The other sources are pages it was compared with, which many articles may name
// shortcut: goes through every article, thirty times a day at most; a table of main sources past 50,000 articles
export async function usedSource(db, url) {
  const { results } = await db.prepare("SELECT id, title, json_extract(sources, '$[0].url') AS url FROM articles WHERE sources <> '[]'").all(), key = sourceKey(url);
  return results.find((x) => sourceKey(x.url) === key) || null;
}
// one page, one key: without the #part, the utm_ marks and the last /. The assistant compares the same way (so_nguon in dang_web.py)
function sourceKey(url) {
  if (url.startsWith('/')) return url; // an article of this site
  const u = new URL(url);
  u.hash = '';
  u.pathname = u.pathname.replace(/\/+$/, '');
  u.search = new URLSearchParams([...u.searchParams].filter(([k]) => !/^utm_/i.test(k)));
  return u.href;
}
// articles of the assistant that show, or showed, in this time; a plan that was dropped has no date
export const aiBetween = async (db, from, to) => (await db.prepare('SELECT COUNT(*) AS n FROM articles WHERE ai IN (1, 2) AND published_at >= ? AND published_at < ?').bind(from, to).first()).n;
