// One place in the world that knows the newest saved version. KV cannot compare and write in one step, and other places
// see a write up to a minute later, so two saves at once could both succeed and one be lost. The content itself stays in KV:
// this Durable Object keeps only { version, at } and lets one save at a time move from a version to the next.
// It also keeps the copy being edited, for the preview: written again and again while someone types, too often for KV (1000 writes a day).
const KV_LAG = 120e3; // past this, what KV shows is the truth again (content restored by hand, or a Worker that died before its write)

// (a plain class, no import from 'cloudflare:workers', so the tests can load it in Node)
export class SaveLock {
  constructor(state, env, now) {
    this.storage = state.storage;
    this.now = typeof now === 'function' ? now : () => Date.now();
    state.blockConcurrencyWhile(async () => { this.newest = (await this.storage.get('newest')) || null; });
  }

  // { from, to }: true when "from" is still the newest version; "to" is the newest from then on
  async fetch(request) {
    if (request.method === 'GET') return new Response((await this.storage.get('draft')) ?? 'null');
    if (request.method === 'PUT') { await this.storage.put('draft', await request.text()); return Response.json(true); }
    const { from, to } = await request.json();
    const now = this.now(), old = this.newest;
    if (old && old.version !== from && now - old.at < KV_LAG) return Response.json(false);
    this.newest = { version: to, at: now }; // no await between the check and this line
    await this.storage.put('newest', this.newest);
    return Response.json(true);
  }
}

// true when this save may write. No lock bound (a copy of the site without it): the version check in KV alone. Throws when the lock does not answer.
export async function moveOn(env, from, to) {
  if (!env.SAVE_LOCK) return true;
  return (await ask(env, { method: 'POST', body: JSON.stringify({ from, to }) })).json();
}
async function ask(env, init) {
  const res = await env.SAVE_LOCK.get(env.SAVE_LOCK.idFromName('content')).fetch('https://lock/', init);
  if (!res.ok) throw new Error('save lock answered ' + res.status);
  return res;
}

// the draft of the preview, as JSON text; no lock bound: KV. Both throw when it cannot be reached.
export const keepDraft = (env, text) => (env.SAVE_LOCK ? ask(env, { method: 'PUT', body: text }) : env.CONTENT.put('draft', text));
export const readDraft = async (env) => (env.SAVE_LOCK ? (await ask(env, { method: 'GET' })).json() : env.CONTENT.get('draft', 'json'));
