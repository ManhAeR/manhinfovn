# Cửa sổ đếm ngược (bản cất dự phòng)

Cửa sổ phủ trang chủ, đếm ngược tới một giờ đã hẹn, có thanh tiến độ và form nhắn tin. Đã dùng cho lần ra mắt 0:00 ngày 01/01/2027, gỡ khỏi web ngày 01/01/2027.
Tệp này nằm ngoài `public/` nên không lên web. Mỗi khối mã dưới đây ghi rõ tệp nó thuộc về.

Trang tạm trước ngày ra mắt cũng cất ở đây: `trang-dang-hoan-thien.html`. Muốn dùng lại thì chép vào `public/`, bỏ dòng chuyển hướng của nó trong `src/index.js`, và chuyển đoạn `<script>` cuối trang thành một tệp `.js` (web không cho chạy script viết trong trang).

## Cách bật lại

1. Tạo lại ba tệp: `src/launch.js`, `public/js/launch.js`, `tests/launch-gate.test.mjs` từ các khối bên dưới.
2. Dán khối HTML vào `public/index.html`, ngay trước `</body>`. Dán khối CSS vào `public/css/style.css`, sau các khối có sẵn.
3. Trong khối HTML, sửa `data-start` (lúc thanh tiến độ bắt đầu) và `data-launch` (lúc hết giờ), cùng câu chữ. Sửa `LAUNCH` ở đầu tệp test cho bằng `data-launch`.
4. Trong `src/index.js`, thêm hai dòng này sau các dòng `import`:

   ```js
   import { launchGate } from './launch.js';
   const local = (request, env) => !!env.ADMIN_DEV_EMAIL && ['127.0.0.1', 'localhost'].includes(new URL(request.url).hostname);
   ```

   rồi đổi dòng `if (route.variant === 'home') headers.set('permissions-policy', HOME_PERMISSIONS);` thành:

   ```js
   if (route.variant === 'home') {
     headers.set('permissions-policy', HOME_PERMISSIONS);
     const gate = launchGate(html, local(request, env) ? Infinity : Date.now()); // a test on the owner's machine sees the page itself
     html = gate.html;
     if (gate.waiting) headers.set('cache-control', 'no-store'); // Back or a restored tab must not show an old time left, nor the window after the launch
   }
   ```

5. Trong `src/admin/api.js`, thêm `import { withoutLaunchGate } from '../launch.js';` và đổi `let html = await res.text();` ở phần xem trước thành:

   ```js
   let html = withoutLaunchGate(await res.text()); // the editor sees the page itself, not the countdown over it
   ```

6. Trong `public/css/style.css`, ở `@media print`, thêm `#launch-gate,` vào dòng ẩn các phần không in (dòng có `.coffee-fab`).
7. Dựng lại `public/css/tailwind.css` bằng lệnh ghi ở đầu `tailwind.config.js`, rồi chạy `node scripts/sync-static.mjs --check` và `node --test "tests/*.test.mjs"`.

Hết giờ thì Worker tự bỏ cửa sổ khỏi trang, không phải đưa web lên lại. Trên máy chạy thử (`localhost`) cửa sổ không hiện.

## `src/launch.js`

```js
// The countdown window over the home page (<!--launch-->…<!--/launch--> in public/index.html). The Worker writes the time left
// into it, so the visitor's clock does not matter, and leaves it out for good from the time in data-launch on.
// After the launch this file, public/js/launch.js and the marked part of index.html can be deleted.
const REGION = /<!--launch-->[\s\S]*?<!--\/launch-->\s*/;

export const withoutLaunchGate = (html) => html.replace(REGION, '');

// { html, waiting }: waiting = the window is still in the page
export function launchGate(html, now) {
  const left = Date.parse(/ data-launch="([^"]+)"/.exec(html)?.[1]) - now;
  return left > 0 ? { html: html.replace(' data-left=""', ` data-left="${left}"`), waiting: true } : { html: withoutLaunchGate(html), waiting: false };
}
```

## `public/js/launch.js`

```js
/* Cửa sổ đếm ngược đến ngày ra mắt, phủ trang chủ (#launch-gate trong index.html). Không có cách đóng: phần còn lại của trang bị khóa (inert).
   data-left: số mili giây còn lại theo giờ máy chủ, do Worker ghi (src/launch.js); mở bằng máy chủ tĩnh trên máy thì tính theo giờ máy.
   Hết giờ thì tải lại trang: từ lúc đó Worker không gửi cửa sổ này nữa. */
(function () {
  // #region launch-text (checked by tests/launch-gate.test.mjs)
  function launchText(ms) {
    const s = Math.ceil(ms / 1000);
    return `${Math.floor(s / 3600)} giờ ${Math.floor(s / 60) % 60} phút ${s % 60} giây nữa`;
  }
  // 70 (at the start and before it) to 100 (at the launch), evenly; cut to 2 decimals, so 100 never shows early
  function launchProgress(left, total) {
    return Math.floor((100 - 30 * Math.min(1, left / total)) * 100) / 100;
  }
  // #endregion launch-text
  const gate = document.getElementById('launch-gate');
  if (!gate) return;
  const end = gate.dataset.left ? Date.now() + Number(gate.dataset.left) : Date.parse(gate.dataset.launch);
  if (end <= Date.now()) return gate.remove();

  for (const el of document.body.children) if (el !== gate) el.inert = true;
  // inert on the iframe does not stop the page inside it from taking the focus (a window it opens by itself, #du-an/studio): lock that page too
  const frame = document.getElementById('home-frame');
  function lock() {
    try { frame.contentDocument.documentElement.inert = true; } catch { /* file://: the documents can't reach each other */ }
    if (!gate.contains(document.activeElement)) document.getElementById('launch-panel').focus({ preventScroll: true });
  }
  frame.addEventListener('load', lock);
  lock();

  const form = document.getElementById('launch-form'), btn = form.querySelector('button');
  const out = document.getElementById('launch-countdown');
  const percent = document.getElementById('launch-percent'), bar = document.getElementById('launch-progress');
  const total = Date.parse(gate.dataset.launch) - Date.parse(gate.dataset.start);
  function tick() {
    const left = end - Date.now();
    if (left > 0) {
      out.textContent = launchText(left);
      const p = launchProgress(left, total);
      percent.textContent = p.toFixed(2).replace('.', ',') + '%';
      bar.setAttribute('aria-valuenow', p);
      bar.firstElementChild.style.width = p + '%';
    } else if (!btn.disabled) location.reload(); // a message being sent is finished first
  }
  tick();
  setInterval(tick, 1000);

  const note = document.getElementById('launch-note');
  function say(text, kind) { note.textContent = text; note.dataset.kind = kind; }
  // the message box is one line high and grows with its text
  const box = form.elements.message;
  function fit() { box.style.height = ''; if (box.value) box.style.height = box.scrollHeight + box.offsetHeight - box.clientHeight + 'px'; }
  box.addEventListener('input', fit);
  window.addEventListener('resize', fit);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = form.elements, value = (n) => f[n].value.trim();
    const empty = ['name', 'contact', 'message'].find((n) => !value(n));
    if (empty) { say('Vui lòng điền đủ họ tên, số điện thoại và nội dung.', 'err'); return f[empty].focus(); }
    const label = btn.querySelector('span');
    btn.disabled = true;
    label.textContent = 'Đang gửi...';
    let res = null, data = {};
    try {
      res = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: value('name'), contact: value('contact'), topic: 'tin nhắn từ cửa sổ đếm ngược', message: value('message'), website: f.website.value }),
      });
      data = await res.json();
    } catch { /* offline, or no Worker: the words below */ }
    btn.disabled = false;
    label.textContent = 'Gửi';
    if (!res || !res.ok) return say(data.error || 'Chưa gửi được tin nhắn. Bạn thử lại sau ít phút hoặc gửi email tới ' + (window.MNT?.site.email || 'contact@manh.info.vn') + '.', 'err');
    say(`Đã gửi! Cảm ơn ${value('name')}, ${window.MNT?.site.owner || 'MạnhNT'} sẽ phản hồi qua ${value('contact')}.`, 'ok');
    form.reset();
    fit();
  });
})();
```

## Khối HTML trong `public/index.html`

```html
  <!--launch-->
  <!-- =====================================================================
       CỬA SỔ ĐẾM NGƯỢC ĐẾN NGÀY RA MẮT: không đóng được (js/launch.js), Worker tự bỏ khỏi trang từ giờ ghi ở data-launch (src/launch.js)
  ===================================================================== -->
  <div id="launch-gate" data-start="2026-12-25T00:00:00+07:00" data-launch="2027-01-01T00:00:00+07:00" data-left="" role="dialog" aria-modal="true" aria-labelledby="launch-title" class="no-scrollbar fixed inset-0 z-[100] overflow-y-auto overscroll-contain bg-slate-950/65 backdrop-blur-md">
    <div class="min-h-full flex items-center justify-center p-4 sm:p-6">
      <div id="launch-panel" tabindex="-1" class="w-full max-w-5xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl p-4 sm:p-8 grid gap-3 sm:gap-4 outline-none">
        <p class="launch-badge flex w-fit mx-auto items-center gap-2.5 px-3.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold">
          <span class="launch-sonar" aria-hidden="true"></span>ĐANG NÂNG CẤP HỆ THỐNG • PHIÊN BẢN 1.2
        </p>

        <div class="launch-glass launch-glass-time text-center">
          <h1 id="launch-title" class="font-display text-xl sm:text-2xl leading-snug sm:leading-snug font-extrabold text-balance text-slate-900 dark:text-white">Website đang trong quá trình hoàn thiện</h1>
          <p class="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Ra mắt chính thức sau:</p>
          <p class="mt-1 font-display text-xl sm:text-3xl leading-snug sm:leading-snug font-extrabold tabular-nums"><span id="launch-countdown" role="timer">0 giờ ngày 01/01/2027</span></p>
        </div>

        <div class="launch-glass launch-glass-invert text-center">
          <p class="launch-intro">Bạn có thể truy cập vào hệ sinh thái của MạnhNT bằng các đường dẫn sau:<br />
            <a href="https://manh.info.vn/" target="_blank" rel="noopener">manh.info.vn</a> - <a href="https://manh.ap.vn/" target="_blank" rel="noopener">manh.ap.vn</a> - <a href="https://manhnt.click/" target="_blank" rel="noopener">manhnt.click</a></p>
        </div>

        <div class="launch-glass text-center">
          <p class="launch-glass-title font-display font-extrabold"><span>Một diện mạo mới đang thành hình.</span></p>
          <p class="launch-intro mt-1.5 text-slate-700 dark:text-slate-200">
            Tôi đang tranh thủ thời gian để tinh chỉnh lại giao diện, tối ưu hiệu năng và sắp xếp lại toàn bộ nội dung trên <strong class="text-slate-900 dark:text-white">manh.info.vn</strong>.
            Bạn vui lòng quay lại sau hoặc nhắn trực tiếp cho tôi ở mục <strong class="text-slate-900 dark:text-white">Gửi tin nhắn</strong> bên dưới nếu cần trao đổi.
          </p>
        </div>

        <form id="launch-form" novalidate aria-labelledby="launch-form-title" class="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 p-4">
          <h2 id="launch-form-title" class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
            Gửi tin nhắn
          </h2>
          <div class="launch-fields mt-3">
            <input name="name" aria-label="Họ tên" type="text" maxlength="100" autocomplete="name" required placeholder="Nhập họ tên của bạn..." class="launch-input" />
            <input name="contact" aria-label="Số điện thoại" type="tel" maxlength="150" autocomplete="tel" required placeholder="Nhập số điện thoại của bạn..." class="launch-input" />
            <textarea name="message" aria-label="Nội dung tin nhắn" rows="1" maxlength="3500" required placeholder="Nhập nội dung bạn muốn nhắn..." class="launch-input"></textarea>
            <button type="submit" class="inline-flex items-center justify-center gap-2 h-11 px-2.5 sm:px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-bold whitespace-nowrap transition-colors">
              <svg class="hidden sm:block w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></svg>
              <span>Gửi</span>
            </button>
          </div>
          <!-- ô bẫy chống spam: người thật không thấy, máy tự điền thì Worker bỏ qua -->
          <input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" hidden />
          <p id="launch-note" role="status" class="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">© 2027 MạnhNT Ecosystem. All rights reserved.<br>Hẹn gặp lại các bạn ở phiên bản mới 2027.</p>
        </form>

        <div class="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-4 py-3">
          <div class="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300"><span>Tiến độ hoàn thiện tổng thể</span><span id="launch-percent" class="tabular-nums">70,00%</span></div>
          <div id="launch-progress" role="progressbar" aria-valuenow="70" aria-valuemin="0" aria-valuemax="100" aria-label="Tiến độ hoàn thiện website" class="mt-2 h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div class="launch-bar h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-600" style="width: 70%"></div>
          </div>
        </div>
      </div>
    </div>
  </div>
  <script defer src="js/launch.js"></script>
  <!--/launch-->
```

## Khối CSS trong `public/css/style.css`

```css
/* cửa sổ đếm ngược (index.html, #launch-gate): chấm xanh nhấp nháy, dòng chữ kính tự đổi màu, form nhắn tin */
.launch-badge { font-size: clamp(0.5rem, 2.75vw, 0.75rem); line-height: 1rem; } /* một dòng cả trên điện thoại */
.launch-sonar { position: relative; flex-shrink: 0; width: 8px; height: 8px; border-radius: 50%; background: #10b981; box-shadow: 0 0 12px #10b981; }
.launch-sonar::after { content: ""; position: absolute; inset: -5px; border-radius: 50%; border: 1.5px solid #10b981; animation: launchSonar 2s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
@keyframes launchSonar { from { transform: scale(0.8); opacity: 0.85; } to { transform: scale(2.4); opacity: 0; } }
.launch-glass { --lg-glow: rgba(99, 102, 241, 0.55); --lg-line: rgba(99, 102, 241, 0.28); --lg-a: #0369a1; --lg-b: #4338ca; --lg-c: #a21caf; --lg-d: #be123c; --lg-e: #047857; --lg-tint: 14%; --lg-edge: rgba(255, 255, 255, 0.9); position: relative; overflow: hidden; padding: 0.75rem 1rem 0.9rem; border-radius: 1rem; border: 1px solid var(--lg-line); box-shadow: 0 14px 34px -16px var(--lg-glow), inset 0 1px 0 var(--lg-edge), inset 0 -10px 22px -14px var(--lg-edge); }
html.dark .launch-glass { --lg-a: #67e8f9; --lg-b: #a5b4fc; --lg-c: #f0abfc; --lg-d: #fda4af; --lg-e: #6ee7b7; --lg-tint: 20%; --lg-edge: rgba(255, 255, 255, 0.22); border-color: rgba(255, 255, 255, 0.16); }
.launch-glass > * { position: relative; }
/* khung đếm ngược: cùng hiệu ứng, dải màu vàng - cam - chanh để không lúc nào trùng màu với khung "Một diện mạo mới" */
.launch-glass.launch-glass-time { --lg-glow: rgba(245, 158, 11, 0.45); --lg-line: rgba(245, 158, 11, 0.32); --lg-a: #b45309; --lg-b: #c2410c; --lg-c: #a16207; --lg-d: #4d7c0f; --lg-e: #9a3412; }
html.dark .launch-glass.launch-glass-time { --lg-a: #fcd34d; --lg-b: #fdba74; --lg-c: #fde047; --lg-d: #bef264; --lg-e: #fb923c; }
/* khung đường dẫn: ngược màu với hai khung trên dưới, dải màu thành nền đặc và chữ sáng (nền tối: chữ sẫm) */
.launch-glass.launch-glass-invert { --lg-tint: 100%; padding-inline: 0.5rem; color: #fff; } /* lề hẹp: ba đường dẫn vừa một dòng trên điện thoại */
html.dark .launch-glass.launch-glass-invert { --lg-tint: 100%; color: #0f172a; }
.launch-glass-invert a { font-weight: 700; white-space: nowrap; color: inherit; text-decoration: none; border-radius: 0.25rem; transition: opacity 0.2s ease; }
.launch-glass-invert a:hover { opacity: 0.8; }
.launch-glass-invert a:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.launch-glass-title { font-size: clamp(1.15rem, 0.8rem + 1.75vw, 1.9rem); line-height: 1.4; text-wrap: balance; }
/* cùng một dải màu trôi: nền mờ phía sau (::before) và chữ; màu đầu = màu cuối nên lặp lại không bị giật */
.launch-glass::before, .launch-glass span { background: linear-gradient(90deg, var(--lg-a), var(--lg-b), var(--lg-c), var(--lg-d), var(--lg-e), var(--lg-a)) 0 50% / 500% 100%; animation: launchHue 14s linear infinite; }
.launch-glass::before { content: ""; position: absolute; inset: 0; opacity: var(--lg-tint); }
.launch-glass span { -webkit-background-clip: text; background-clip: text; color: transparent; }
@keyframes launchHue { to { background-position: 125% 50%; } }
/* vệt sáng chạy dọc thanh tiến độ */
.launch-bar { position: relative; overflow: hidden; }
.launch-bar::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.65), transparent); transform: translateX(-100%); animation: launchBeam 2.4s ease-in-out infinite; }
@keyframes launchBeam { to { transform: translateX(100%); } }
.launch-intro { font-size: clamp(0.8125rem, 0.72rem + 0.4vw, 1rem); line-height: 1.65; text-wrap: pretty; }
@media (prefers-reduced-motion: reduce) { .launch-sonar::after, .launch-glass::before, .launch-glass span, .launch-bar::after { animation: none; } }
/* từ 768px: ba ô và nút Gửi trên một hàng; hẹp hơn: họ tên, số điện thoại, rồi nội dung + nút */
.launch-fields { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.625rem 0.5rem; align-items: start; }
.launch-fields input { grid-column: 1 / -1; }
@media (min-width: 768px) { .launch-fields { grid-template-columns: minmax(0, 2fr) minmax(0, 2fr) minmax(0, 3fr) auto; } .launch-fields input { grid-column: auto; } }
.launch-input { display: block; text-overflow: ellipsis; width: 100%; min-width: 0; padding: 0.55rem 0.7rem; border-radius: 0.75rem; border: 1px solid rgba(100, 116, 139, 0.45); background: transparent; color: inherit; font-size: 1rem; font-weight: 400; line-height: 1.5; }
textarea.launch-input { resize: none; overflow: hidden; }
.launch-input::placeholder { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 0.8rem; line-height: 1.5rem; color: #64748b; }
html.dark .launch-input::placeholder { color: #94a3b8; }
.launch-input:focus { outline: 2px solid #6366f1; outline-offset: 1px; }
#launch-note[data-kind] { font-weight: 600; }
#launch-note[data-kind="ok"] { color: #047857; } html.dark #launch-note[data-kind="ok"] { color: #6ee7b7; }
#launch-note[data-kind="err"] { color: #be123c; } html.dark #launch-note[data-kind="err"] { color: #fda4af; }
```

## `tests/launch-gate.test.mjs`

```js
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
```
