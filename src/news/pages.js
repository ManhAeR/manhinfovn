// Reads what a news page needs from D1 (binding NEWS) and puts it in the content as data.news, for src/render/news.js.
import * as store from './store.js';
import { CATEGORIES } from './validate.js';
import { newsMeta, PAGE_SIZE } from '../render/news.js';

export const hasNews = (route) => route?.variant === 'home' || route?.page === 'tin';

// the newest ones, led by the pinned one
async function home(db) {
  const [news, first, most] = await Promise.all([store.published(db, { size: PAGE_SIZE }), store.pinned(db), store.mostRead(db)]);
  return { ...news, items: first ? [{ ...first, first: true }, ...news.items.filter((x) => x.id !== first.id)] : news.items, most };
}

// the content with the news of this address, or null: no such article, page or category. any: drafts too (the admin preview).
// Throws when the database does not answer, except for the home page: that one goes on without news.
export async function withNews(env, route, url, data, { any = false } = {}) {
  if (route.variant === 'home') {
    const news = env.NEWS ? await home(env.NEWS).catch((err) => { console.error('news: home without news', String(err)); return null; }) : null;
    return news?.total ? { ...data, news: { ...news, page: 1, category: '' } } : data;
  }
  if (!env.NEWS) return route.article ? null : data;
  let news;
  if (route.article) {
    const article = await store.bySlug(env.NEWS, url.pathname.split('/').pop(), { any });
    if (!article) return null;
    const [related, sides] = await Promise.all([store.related(env.NEWS, article), store.neighbours(env.NEWS, article)]);
    news = { article, related, ...sides };
  } else {
    const category = url.searchParams.get('chu-de') || '', raw = url.searchParams.get('trang') ?? '1';
    const q = (url.searchParams.get('tim') || '').trim().slice(0, 100), tag = (url.searchParams.get('the') || '').trim().slice(0, 30);
    if ((category && !Object.hasOwn(CATEGORIES, category)) || !/^[1-9]\d{0,4}$/.test(raw)) return null;
    const plain = !q && !tag, want = { page: +raw, size: PAGE_SIZE, category, q, tag };
    const [found, most] = await Promise.all([plain ? store.published(env.NEWS, want) : store.search(env.NEWS, want), plain && !category && raw === '1' ? store.mostRead(env.NEWS) : []]);
    news = { ...found, page: +raw, category, q, tag, most };
    if ((+raw > 1 || (tag && !q)) && !news.items.length) return null;
  }
  const out = { ...data, news };
  return { ...out, pages: { ...data.pages, tin: { ...data.pages.tin, meta: newsMeta(out) } } };
}
