// The countdown window over the home page until the launch: the Worker sends it (src/launch.js) and js/launch.js runs it. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { env } from './fixtures/fake-env.mjs';

const LAUNCH = Date.parse('2027-01-01T00:00:00+07:00');
const get = (t, now, path = '/', e = env()) => { t.mock.timers.enable({ apis: ['Date'], now }); return worker.fetch(new Request('http://localhost:8787' + path), e); };
const GATE = 'id="launch-gate"';

test('before the launch: the window comes with the time left by the server clock, and the page is not kept by the browser', async (t) => {
  const res = await get(t, LAUNCH - 90_000), html = await res.text();
  assert.ok(html.includes(GATE) && html.includes('data-left="90000"'));
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

for (const [name, now] of [['at the launch', LAUNCH], ['long after it', LAUNCH + 400 * 864e5]]) test(`${name}: no window in the page`, async (t) => {
  const html = await (await get(t, now)).text();
  assert.ok(html.includes('id="home-frame"') && !html.includes('launch'));
});

test('after the launch: no window either when the content cannot be rendered', async (t) => {
  t.mock.method(console, 'error', () => {});
  const html = await (await get(t, LAUNCH, '/', env({ content: { version: 2, data: { site: { header: {} }, pages: {} } } }))).text();
  assert.ok(html.includes('id="home-frame"') && !html.includes(GATE));
});

test('only the home page has it: not the tools, the software page or the admin preview', async (t) => {
  for (const path of ['/tools/pdf-pro/', '/update-qlvb/', '/src/du-an', '/admin/xem-truoc/']) {
    const res = await get(t, LAUNCH - 1000, path, env({}, { ADMIN_DEV_EMAIL: 'dev@local' }));
    t.mock.timers.reset();
    assert.equal(res.status, 200, path);
    assert.ok(!(await res.text()).includes(GATE), path);
  }
});

test('the window has no way out: no close button, and the script never listens for keys or clicks', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8').match(/<!--launch-->[\s\S]*<!--\/launch-->/)[0];
  assert.ok(!/data-action/.test(html));
  assert.deepEqual(html.match(/<button[^>]*?type="\w+"/g), ['<button type="submit"'], 'only the button that sends the message');
  assert.ok(!/addEventListener\('(key|click)/.test(readFileSync(new URL('../public/js/launch.js', import.meta.url), 'utf8')));
});

test('the words of the countdown', () => {
  const region = readFileSync(new URL('../public/js/launch.js', import.meta.url), 'utf8').match(/\/\/ #region launch-text[\s\S]*?\/\/ #endregion launch-text/);
  const { launchText } = new Function(region[0] + '\nreturn { launchText };')();
  assert.equal(launchText(1), '0 giờ 0 phút 1 giây nữa');
  assert.equal(launchText(25 * 3600e3 + 63e3), '25 giờ 1 phút 3 giây nữa');
});

test('the progress goes evenly from 70% at 0:00 on 25/12/2026 to 100% at the launch', () => {
  const region = readFileSync(new URL('../public/js/launch.js', import.meta.url), 'utf8').match(/\/\/ #region launch-text[\s\S]*?\/\/ #endregion launch-text/);
  const { launchProgress } = new Function(region[0] + '\nreturn { launchProgress };')();
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const total = LAUNCH - Date.parse(html.match(/ data-start="([^"]+)"/)[1]);
  assert.equal(total, 7 * 864e5);
  const at = (s) => launchProgress(LAUNCH - Date.parse(s), total);
  assert.equal(at('2026-12-24T20:00:00+07:00'), 70, 'before the start: not under 70');
  assert.equal(at('2026-12-25T00:00:00+07:00'), 70);
  assert.equal(at('2026-12-26T00:00:00+07:00'), 74.28);
  assert.equal(at('2026-12-28T12:00:00+07:00'), 85);
  assert.equal(at('2026-12-31T23:59:59+07:00'), 99.99, 'not 100 before the time');
  assert.equal(at('2027-01-01T00:00:00+07:00'), 100);
});
