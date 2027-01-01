// Lists made from every article, kept in KV CONTENT for a while: read from D1 at every visit they would use up
// the rows of a day (5 million on the free plan) as soon as there are a few thousand articles.
import * as store from './store.js';

const LISTS = {
  'news:numbers': [3600, async (db) => ({ totals: await store.totals(db), most: await store.mostRead(db) })],
  'news:addresses': [3600, store.addresses],
  'news:recent': [600, store.recent],
};

async function kept(env, key) {
  const [expirationTtl, make] = LISTS[key];
  const old = await env.CONTENT?.get(key, 'json').catch((err) => console.error('news: KV read failed', key, String(err)));
  if (old) return old;
  const made = await make(env.NEWS);
  await env.CONTENT?.put(key, JSON.stringify(made), { expirationTtl }).catch((err) => console.error('news: list not kept', key, String(err)));
  return made;
}
export const numbers = (env) => kept(env, 'news:numbers');
export const addresses = (env) => kept(env, 'news:addresses');
export const recent = (env) => kept(env, 'news:recent');

// an article was taken down or changed: no list goes on naming it as it was
export const forget = (env) => Promise.all(Object.keys(LISTS).map((key) => env.CONTENT?.delete(key).catch((err) => console.error('news: old list still kept', key, String(err)))));
