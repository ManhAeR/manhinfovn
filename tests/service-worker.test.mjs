// The service workers of the tools (public/tools/*/sw.js): what they answer themselves. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const tool of ['tien-ich-tra-cuu-vbhc', 'ho-tro-tai', 'doc-van-ban']) {
  test(`${tool}: files of other sites are left to the browser (the CSP stops a worker from fetching the fonts)`, () => {
    const on = {}, self = { addEventListener: (k, fn) => { on[k] = fn; }, location: { origin: 'https://manh.info.vn' }, skipWaiting() {}, clients: { claim() {} } };
    const src = readFileSync(new URL(`../public/tools/${tool}/sw.js`, import.meta.url), 'utf8');
    new Function('self', 'location', 'caches', 'fetch', src)(self, self.location, { open: async () => ({ put() {} }), match: async () => null }, async () => new Response('x'));
    const answers = (url, destination) => {
      let took = false;
      on.fetch({ request: { url, destination, method: 'GET', mode: 'no-cors' }, respondWith: (p) => { took = true; Promise.resolve(p).catch(() => {}); }, waitUntil() {} });
      return took;
    };
    assert.equal(answers('https://fonts.googleapis.com/css2?family=X', 'style'), false);
    assert.equal(answers('https://fonts.gstatic.com/a.woff2', 'font'), false);
    assert.equal(answers('https://static.cloudflareinsights.com/beacon.min.js', 'script'), false);
    assert.equal(answers('https://manh.info.vn/css/style.css', 'style'), true);
  });
}

// the caches belong to the whole site: a tool that wipes the others' takes away the 80 MB voice of the reading tool
test('a service worker removes only its own old caches', async () => {
  for (const tool of ['tien-ich-tra-cuu-vbhc', 'ho-tro-tai', 'doc-van-ban']) {
    const on = {}, src = readFileSync(new URL(`../public/tools/${tool}/sw.js`, import.meta.url), 'utf8'), own = src.match(/CACHE = '([\w-]+)-v\d+'/)[1];
    const others = ['vbhc-v1', 'ho-tro-tai-v1', 'doc-van-ban-v1', 'giong-doc'].filter((k) => !k.startsWith(own + '-v')), gone = [];
    const self = { addEventListener: (k, fn) => { on[k] = fn; }, skipWaiting() {}, clients: { claim() {} } };
    new Function('self', 'location', 'caches', 'fetch', src)(self, {}, { keys: async () => [...others, own + '-v0'], delete: async (k) => gone.push(k) }, null);
    let work; on.activate({ waitUntil: (p) => { work = p; } }); await work;
    assert.deepEqual(gone, [own + '-v0'], tool);
  }
});

// the first visit loads the page before the service worker is there, so the page hands over what it loaded
for (const tool of ['doc-van-ban', 'tien-ich-tra-cuu-vbhc']) test(`${tool}: the files of the first visit are kept, and one that fails does not lose the others`, async () => {
  const on = {}, kept = [], src = readFileSync(new URL(`../public/tools/${tool}/sw.js`, import.meta.url), 'utf8');
  const self = { addEventListener: (k, fn) => { on[k] = fn; }, skipWaiting() {}, clients: { claim() {} } };
  new Function('self', 'location', 'caches', 'fetch', src)(self, {}, { open: async () => ({ add: async (u) => { if (u === '/hong.js') throw new Error('404'); kept.push(u); } }) }, null);
  let work; assert.ok(on.message); on.message({ data: ['/tools/doc-van-ban/', '/hong.js', '/js/doc-van-ban.js'], waitUntil: (p) => { work = p; } }); await work;
  assert.deepEqual(kept, ['/tools/doc-van-ban/', '/js/doc-van-ban.js']);
});

test('the first visit hands the service worker the page and the files it used; later visits send nothing', async () => {
  const region = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8').match(/\/\/ #region offline[\s\S]*?\/\/ #endregion offline/)[0];
  const visit = async (controller, pathname = '/tools/x/') => {
    const sent = [], reg = { active: { postMessage: (m) => sent.push(m) } }, serviceWorker = { controller, register: async () => reg, ready: Promise.resolve(reg) };
    const entries = [['/js/a.js', 'script'], ['/css/b.css', 'link'], ['/api/c', 'fetch'], ['/anh.png', 'img']].map(([u, initiatorType]) => ({ name: 'https://x.vn' + u, initiatorType })).concat({ name: 'https://khac.vn/d.js', initiatorType: 'script' });
    const location = { protocol: 'https:', pathname, origin: 'https://x.vn', href: 'https://x.vn' + pathname };
    new Function('navigator', 'location', 'performance', region + '\nreturn keepOffline;')({ serviceWorker }, location, { getEntriesByType: () => entries })('w.js');
    await new Promise((ok) => setTimeout(ok, 5)); return sent;
  };
  assert.deepEqual(await visit(null), [['/tools/x/', 'https://x.vn/tools/x/w.js', 'https://x.vn/js/a.js', 'https://x.vn/css/b.css']]);
  assert.deepEqual(await visit({}), []);
  assert.deepEqual(await visit(null, '/admin/xem'), []);
  for (const f of ['doc-van-ban', 'tien-ich-vbhc']) assert.match(readFileSync(new URL(`../public/js/${f}.js`, import.meta.url), 'utf8'), /keepOffline\(/, f);
});
