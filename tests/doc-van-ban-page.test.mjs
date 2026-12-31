// Trang Đọc văn bản (public/js/doc-van-ban.js): chọn giọng là tự tải, bấm Đọc khi chưa có giọng thì tải xong đọc luôn.
// Trang, giọng và loa đều giả; chỉ kiểm tra thứ tự việc. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const D = createRequire(import.meta.url)('../public/js/doc-van-ban-core.js');
const code = readFileSync(new URL('../public/js/doc-van-ban.js', import.meta.url), 'utf8');
const MODEL = (v) => (v === 'vais' ? 'vais' : 'cake');
const tick = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise((ok) => setImmediate(ok)); };

function page({ stored = [], saved = {}, session = {} } = {}) {
  const doc = {}, els = new Map(), kept = new Set(stored), log = [], toasts = [], timers = [];
  let now = 0;
  const el = (id) => {
    const on = {}, cls = new Set();
    return { id, value: '', textContent: '', disabled: false, dataset: {}, cls, style: {}, files: [],
      classList: { toggle: (c, v) => { if (v ?? !cls.has(c)) cls.add(c); else cls.delete(c); }, add: (c) => cls.add(c), remove: (c) => cls.delete(c) },
      addEventListener: (t, f) => { on[t] = f; }, fire: (t, e = {}) => on[t]({ target: { files: [] }, ...e }), click() { if (!this.disabled) on.click?.({}); },
      focus() { doc.activeElement = this; }, scrollIntoView() { doc.scrolled = true; }, append() {}, remove() {}, replaceChildren() {}, querySelector: () => el('x'), get parentElement() { return el(id + '-khung'); } };
  };
  const $ = (id) => { if (!els.has(id)) els.set(id, el(id)); return els.get(id); };
  $('dv-voice').value = 'vais'; $('dv-voice').selectedIndex = 0; $('dv-speed').value = '1';
  let hold = null; // lệnh load đang chờ mạng
  class Worker {
    constructor() { this.model = null; }
    status() { return Object.fromEntries(['vais', 'thu-ha', 'yen-nhi'].map((v) => [v, { mb: kept.has(MODEL(v)) ? 0 : 67, open: this.model === MODEL(v), size: 63 }])); }
    reply(id, m) { setImmediate(() => { if (!this.dead) this.onmessage({ data: { id, ...m } }); }); }
    terminate() { this.dead = true; hold = null; }
    postMessage({ id, op, voice, text }) {
      if (op === 'status') return this.reply(id, { result: this.status() });
      if (op === 'synth') { log.push(`đọc ${voice}: ${text}`); return this.reply(id, { result: new Float32Array(4) }); }
      if (op !== 'load') return;
      const m = MODEL(voice);
      log.push((kept.has(m) ? 'mở ' : 'tải ') + m);
      hold = { done: () => { hold = null; kept.add(m); this.model = m; this.reply(id, { result: { stored: true, voices: this.status() } }); }, fail: (error) => { hold = null; this.reply(id, { error }); } };
      if (kept.has(m)) hold.done();
    }
  }
  class AudioContext { resume() {} suspend() {} createBuffer() { return { getChannelData: () => ({ set() {} }) }; } createBufferSource() { return { connect() {}, start() {}, stop() {} }; } }
  const onWindow = {}, window = { addEventListener: (t, f) => { onWindow[t] = f; }, DVB: D, MNT: { keepOffline() {} }, showToast: (m) => toasts.push(m) };
  const localStorage = { getItem: (k) => saved[k.replace('doc-van-ban-', '')] ?? null, setItem() {} };
  const sessionStorage = { getItem: (k) => session[k] ?? null, setItem: (k, v) => { session[k] = v; }, removeItem: (k) => { delete session[k]; } };
  new Function('window', 'document', 'sessionStorage', 'localStorage', 'Worker', 'AudioContext', 'Audio', 'navigator', 'location', 'setTimeout', code)(
    window, Object.assign(doc, { getElementById: $, createElement: () => el('span'), body: el('body') }), sessionStorage, localStorage, Worker, AudioContext, class { constructor() { doc.sample = this; } pause() {} play() { return Promise.resolve(); } }, {}, { protocol: 'https:', pathname: '/' }, (f, ms) => { timers.push({ at: now + ms, f }); });
  // the clock of the page stands still until settle() lets 4 s pass: a busy machine cannot make a wait end early
  const settle = async () => {
    const end = now + 4000;
    for (;;) {
      await tick();
      const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      timers.splice(timers.indexOf(next), 1); now = next.at; next.f();
    }
    now = end;
  };
  doc.activeElement = doc.body;
  return { $, doc, session, window, leave: () => onWindow.pagehide(), log, toasts, settle, net: () => hold, pick: (v) => { $('dv-voice').value = v; $('dv-voice').fire('change'); }, status: () => $('dv-status').textContent };
}

test('opening the page downloads nothing; choosing a voice does, once the choice rests', async () => {
  const p = page(); await p.settle();
  assert.deepEqual(p.log, []);
  p.pick('thu-ha'); p.pick('vais'); p.pick('yen-nhi'); await tick();
  assert.deepEqual(p.log, []);
  await p.settle();
  assert.deepEqual(p.log, ['tải cake']);
  assert.ok(!p.$('dv-text').readOnly && !p.$('dv-voice').disabled && !p.$('dv-try').disabled); // text and voice stay free meanwhile
  p.net().done(); await p.settle();
  assert.match(p.status(), /sẵn sàng/);
  p.pick('thu-ha'); await p.settle(); // same set: nothing more to fetch
  assert.deepEqual(p.log, ['tải cake']);
});
test('Đọc without the voice: it is fetched, then the text as it stands is read', async () => {
  const p = page(); await tick();
  p.$('dv-text').value = 'Một.'; p.$('dv-play').click(); await tick();
  assert.deepEqual(p.log, ['tải vais']); assert.match(p.status(), /xong sẽ đọc ngay/);
  p.$('dv-text').value = 'Hai.'; p.net().done(); await p.settle();
  assert.deepEqual(p.log, ['tải vais', 'đọc vais: Hai.']);
});
test('Đọc pressed while a chosen voice is on its way: one download, then reading', async () => {
  const p = page(); await tick();
  p.pick('thu-ha'); await p.settle();
  p.$('dv-text').value = 'Một.'; p.$('dv-play').click(); await tick();
  p.net().done(); await p.settle();
  assert.deepEqual(p.log, ['tải cake', 'đọc thu-ha: Một.']);
});
test('another set chosen during the download: the first one is dropped, the wish to read is kept', async () => {
  const p = page(); await tick();
  p.$('dv-text').value = 'Một.'; p.$('dv-play').click(); await tick();
  p.pick('thu-ha'); await tick(); p.pick('yen-nhi'); await p.settle();
  assert.deepEqual(p.log, ['tải vais', 'tải cake']);
  p.net().done(); await p.settle();
  assert.deepEqual(p.log, ['tải vais', 'tải cake', 'đọc yen-nhi: Một.']); assert.deepEqual(p.toasts, []);
});
test('voice changed while reading: fetched, then reading goes on with it', async () => {
  const p = page({ stored: ['vais'] }); await tick();
  p.$('dv-text').value = 'Một.'; p.$('dv-play').click(); await p.settle();
  p.pick('thu-ha'); await p.settle(); p.net().done(); await p.settle();
  assert.deepEqual(p.log, ['mở vais', 'đọc vais: Một.', 'tải cake', 'đọc thu-ha: Một.']);
});
test('cancel and a lost network: said once, nothing starts again by itself, Đọc tries again', async () => {
  const p = page(); await tick();
  p.pick('thu-ha'); await p.settle(); p.$('dv-cancel').click(); await p.settle();
  assert.deepEqual([p.log, p.status(), p.toasts], [['tải cake'], 'Đã hủy tải giọng đọc.', []]);
  p.$('dv-text').value = 'Một.'; p.$('dv-play').click(); await tick(); p.$('dv-play').click(); await tick();
  p.net().fail('mất mạng'); await p.settle();
  assert.deepEqual([p.log, p.toasts], [['tải cake', 'tải cake'], ['mất mạng']]);
  p.$('dv-play').click(); await tick(); p.net().done(); await p.settle();
  assert.equal(p.log.at(-1), 'đọc thu-ha: Một.');
});
test('running through several voices while reading: reading still goes on with the last one', async () => {
  const p = page({ stored: ['vais'] }); await tick();
  p.$('dv-text').value = 'Một.'; p.$('dv-play').click(); await p.settle();
  p.pick('thu-ha'); await tick(); p.pick('yen-nhi'); await p.settle(); p.net().done(); await p.settle();
  assert.equal(p.log.at(-1), 'đọc yen-nhi: Một.');
  p.pick('thu-ha'); await tick(); p.$('dv-stop').click(); p.pick('vais'); await p.settle(); // stopped by hand: stays stopped
  assert.match(p.log.at(-1), /thu-ha|yen-nhi/);
});
test("a voice of the device chosen during the download: the download ends and nothing is left on the status line", async () => {
  const p = page(); await tick();
  p.pick('thu-ha'); await p.settle(); p.pick('may:x'); await p.settle();
  assert.deepEqual([p.log, p.status(), p.toasts], [['tải cake'], '', []]);
});
test('a download started by the choice of a voice brings its progress and Hủy into view', async () => {
  const p = page(); await tick();
  p.pick('thu-ha'); await p.settle();
  assert.ok(p.doc.scrolled);
});
test('reading that starts after a download does not take the cursor from a box being typed in', async () => {
  for (const [at, want] of [['dv-dict', 'dv-dict'], ['dv-text', 'dv-view'], ['dv-play', 'dv-pause']]) {
    const p = page(); await tick();
    p.$('dv-text').value = 'Một.'; p.$('dv-play').click(); await tick();
    p.$(at).focus(); p.net().done(); await p.settle();
    assert.equal(p.doc.activeElement.id, want, at);
  }
});
test('the recorded sample plays at the pace the voice reads with, from the first click on, and follows the speed slider', async () => {
  const p = page({ saved: { 'toc-do': '1.6' } }); // a speed kept from before the voices were evened out is not used
  p.pick('thu-ha'); p.$('dv-try').click(); // the worker has not answered yet
  assert.equal(p.doc.sample.playbackRate, 0.88);
  p.$('dv-speed').value = '1.5'; p.$('dv-speed').fire('input');
  assert.equal(p.doc.sample.playbackRate, 1.5 * 0.88);
  p.pick('vais'); p.$('dv-try').click();
  assert.equal(p.doc.sample.playbackRate, 1.5);
});
test('typed text is back after the page is loaded again, until it is dropped on purpose', () => {
  const p = page(); p.$('dv-text').value = 'Chữ đang gõ.'; p.leave();
  const again = page({ session: { ...p.session } });
  assert.equal(again.$('dv-text').value, 'Chữ đang gõ.');
  again.window.MNT.leaveOk = true; again.leave(); // the home page asked, the user let it go
  assert.deepEqual(again.session, {});
  const empty = page({ session: { ...p.session } }); empty.$('dv-text').value = ''; empty.leave();
  assert.deepEqual(empty.session, {});
});
