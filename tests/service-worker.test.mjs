// The service workers of the tools (public/tools/*/sw.js): what they answer themselves. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const tool of ['tien-ich-tra-cuu-vbhc', 'ho-tro-tai']) {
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
