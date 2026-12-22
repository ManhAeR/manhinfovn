# Đợt 3 trang quản trị — kế hoạch làm

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thêm vào `/admin`: xem trước theo cỡ màn hình, xem thay đổi + ghi chú trước khi lưu, lịch sử và khôi phục, tải/nạp bản sao lưu, tìm & thay, giữ link cũ khi đổi mã. Thêm cả việc công cụ trong Menu Công cụ kéo theo mọi chỗ liên quan khi ẩn, xóa hoặc sửa.

**Architecture:** Các hàm thuần (so sánh nội dung, tìm chữ, tìm chỗ trỏ tới công cụ) nằm trong một module ES `public/js/admin-lib.js`. Trang quản trị dùng nó, Worker cũng import nó, nên hai bên tính giống nhau. Phần Worker mới:
- API `/api/admin/draft` và `/api/admin/history`;
- đường dẫn xem trước `/admin/xem-truoc/*`, dựng trang từ bản nháp trong KV `draft`;
- mục `redirects` trong nội dung, đọc bởi `main.js`.

Mọi thao tác khác (khôi phục, nạp sao lưu, tìm & thay) chỉ thay bản đang sửa trong trình duyệt. Muốn lên web vẫn phải bấm Lưu như thường, nên có Telegram, lịch sử và kiểm tra lỗi như cũ.

**Tech Stack:** Cloudflare Worker + KV (`CONTENT`), JS thuần không thư viện, `node --test tests/`.

**Spec:** `docs/superpowers/specs/2026-12-22-trang-quan-tri-noi-dung-design.md` (mục 5.8 ý 1, 3, 5, 7, 8; mục 6.1–6.3; mục 12 đợt 3)

## Global Constraints

- Chữ người sửa nhập chỉ gán bằng `.value` / `textContent`, không qua `innerHTML` (đầu `public/js/admin.js`).
- Mọi `/admin*` và `/api/admin/*` đi qua `adminEmail` (src/admin/access.js). Thiếu vé thì trả 403, kể cả đường dẫn mới.
- API ghi chỉ nhận JSON ≤ 512 KB, `Origin` là chính site; trả `no-store`, `nosniff`, `noindex`.
- Lưu 20 bản lịch sử (`KEEP = 20`). Web đổi chậm nhất khoảng 1 phút sau khi lưu.
- Ghi chú lưu: không bắt buộc, tối đa 200 ký tự.
- Tệp CRLF giữ CRLF. Không đụng `public/index.html`. Không gửi Telegram thật khi thử: đăng nhập dev bỏ qua Telegram, test dùng fetch giả.
- Sửa xong: chép sang `qt/` các tệp đã đổi; `node scripts/sync-static.mjs --check` sạch.
- Không commit, push, deploy khi chủ website chưa bảo.

## Review Focus

1. Bản sao lưu là tệp JSON hỏng hoặc của trang khác → báo "Tệp không phải bản sao lưu nội dung", không đổi bản đang sửa. Test: `looksLikeContent` ở Task 4.
2. Đổi mã a → b rồi b → c → link `#a` và `#b` đều tới `c`, không vòng lặp. Đổi c → a → bỏ dòng `a`. Test: `addRedirect` ở Task 7.
3. Công cụ bị ẩn mà thẻ dự án vẫn còn nút "Mở công cụ" trỏ tới nó → trên web không còn thẻ đó. Bỏ ẩn → thẻ hiện lại, không mất dữ liệu. Test: `withoutHiddenTools` ở Task 8.
4. Tìm "đ" không phân biệt hoa/thường → khớp cả "Đ". Thay chữ có `$&` → ra đúng `$&`. Test: `replaceText` ở Task 5.
5. Mở xem trước khi chưa từng lưu nháp → trang dựng từ nội dung đang dùng, không lỗi 500. Test ở Task 6.

---

### Task 1: Module chung `admin-lib.js` và so sánh nội dung theo mục

**Files:**
- Create: `public/js/admin-lib.js`
- Modify: `public/admin/index.html` (admin.js thành `type="module"`), `public/js/admin.js`, `src/admin/api.js`
- Test: `tests/admin-lib.test.mjs`

**Interfaces:**
- Produces: `diffContent(a, b) -> Array<{ path: string, kind: 'edit'|'add'|'remove'|'move', before?: any, after?: any }>`
  - Mảng mà mọi phần tử là object có `id` (khối) hoặc `key` (mục), không trùng, thì so theo mã đó. Trường hợp này cho ra 3 loại thay đổi: `add` (path là chỉ số trong `b`), `remove` (chỉ số trong `a`) và một `move` (path của mảng) khi thứ tự các mã chung đổi. Mục chung thì so tiếp bên trong, theo chỉ số trong `b`.
  - Mảng không có mã thì so theo chỉ số như `changedPaths` cũ.
  - Giá trị lá khác nhau thì cho `edit`, kèm `before` và `after`.
- Produces: số thay đổi = `diffContent(a, b).length`, dùng cho `dirty()` (admin.js) và tin Telegram (api.js). Xóa hai bản `changedPaths` (`api.js:110`, `admin.js:30`), sau khi grep thấy không còn chỗ nào gọi.

- [ ] **Step 1: Viết test hỏng** `tests/admin-lib.test.mjs`
```js
import { diffContent } from '../public/js/admin-lib.js';
test('a moved block is one move, not a change of every field', () => {
  const a = { blocks: [{ id: 'x', t: 1 }, { id: 'y', t: 2 }] }, b = { blocks: [{ id: 'y', t: 2 }, { id: 'x', t: 1 }] };
  assert.deepEqual(diffContent(a, b), [{ path: 'blocks', kind: 'move' }]);
});
test('an added and a removed item are named once each', () => {
  const a = { items: [{ key: 'a', v: 1 }, { key: 'b', v: 2 }] }, b = { items: [{ key: 'a', v: 9 }, { key: 'c', v: 3 }] };
  assert.deepEqual(diffContent(a, b).map((d) => [d.kind, d.path]), [['edit', 'items.0.v'], ['add', 'items.1'], ['remove', 'items.1']]);
});
test('lists without keys compare by place; same content gives nothing', () => {
  assert.deepEqual(diffContent({ l: ['a', 'b'] }, { l: ['a', 'c'] }), [{ path: 'l.1', kind: 'edit', before: 'b', after: 'c' }]);
  assert.deepEqual(diffContent(DEFAULT, structuredClone(DEFAULT)), []);
});
```
Thứ tự kết quả trong một mảng có mã: các `edit` của mục chung theo thứ tự trong `b`, rồi `add`, `remove`, cuối cùng `move`.
- [ ] **Step 2:** `node --test tests/admin-lib.test.mjs` → FAIL (không có module).
- [ ] **Step 3:** Viết `diffContent` trong `public/js/admin-lib.js` (ES module, chỉ có `export function`, không đụng DOM).
  - `src/admin/api.js` import `../../public/js/admin-lib.js`; `notify` đếm bằng `diffContent`.
  - `admin.js` đổi sang `import { diffContent } from './admin-lib.js'`, bỏ IIFE nếu muốn; module chạy sau lucide (deferred) theo thứ tự tài liệu.
- [ ] **Step 4:** `node --test tests/` → tất cả PASS (test cũ về Telegram "N chỗ thay đổi" phải vẫn đúng số; nếu số đổi vì khối dời chỗ giờ tính 1, sửa test theo luật mới và ghi vào ledger).
- [ ] **Step 5:** Mở `http://127.0.0.1:8787/admin`, sửa 1 ô → nút ghi "Lưu 1 thay đổi"; bảng điều khiển không lỗi.

### Task 2: Xem thay đổi và ghi chú trước khi lưu (ý 3)

**Files:** Modify `public/js/admin.js`, `src/admin/api.js`. Test: `tests/admin-api.test.mjs`

**Interfaces:**
- Consumes: `diffContent` (Task 1), `S.schema.labels`, `sections()` của admin.js.
- Produces:
  - PUT `/api/admin/content` nhận thêm `note` (chuỗi; cắt khoảng trắng, quá 200 ký tự thì trả 400 `Ghi chú tối đa 200 ký tự.`).
  - `history:<savedAt>` = `{ savedAt, email, note, changes, data }`.
  - `history-index` = mảng `{ savedAt, email, note, changes }`, mới nhất trước. Bản cũ là chuỗi `savedAt` thì đọc thành `{ savedAt }`.
  - Telegram thêm dòng `🗒️ <note>` khi có ghi chú.
  - Admin: `where(path) -> string` dạng "Dự án › Khối 1 · Dự án › Mục 3 › Tiêu đề", dựng từ tên mục bên trái, `itemTitle`, nhãn trường.

- [ ] **Step 1: Test hỏng** trong `tests/admin-api.test.mjs`:
```js
test('a save keeps its note and change count in the history index', async () => {
  const e = env({}, DEV);
  const v = (await (await call(e, '/api/admin/content')).json()).version;
  const data = changed((d) => { d.site.header.tagline += '.'; });
  assert.equal((await put(e, { version: v, data, note: ' Sửa dòng phụ ' })).status, 200);
  const [first] = JSON.parse(await e.CONTENT.get('history-index'));
  assert.deepEqual({ ...first, savedAt: 'x' }, { savedAt: 'x', email: 'dev@local', note: 'Sửa dòng phụ', changes: 1 });
});
test('a note over 200 characters is refused', async () => { /* put với note 'a'.repeat(201) → 400 */ });
```
(Tên trường `tagline` lấy theo `default.json`; nếu khác thì dùng một ô chữ của thanh trên.)
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3:** api.js: đọc `note`, ghi index dạng object, Telegram thêm dòng ghi chú.
  - admin.js: `save(ask)` thay `confirm` bằng `<dialog>` "Xem trước khi lưu":
    - mỗi dòng có chỗ sửa (`where`), chữ cũ gạch ngang (`line-through text-rose-700`), chữ mới xanh (`text-emerald-700`);
    - dòng `add` ghi "Thêm …", dòng `remove` ghi "Xóa …", dòng `move` ghi "Đổi thứ tự …";
    - bấm vào một dòng thì `goTo(path)`;
    - ô ghi chú (maxlength 200), nút "Lưu lên web" và "Quay lại sửa".
  - `save(false)` (gọi từ hộp hỏi khi rời mục, hoặc từ Ghi đè) không mở hộp này. Nó dùng `S.note`, lấy từ lần mở hộp gần nhất, rồi xóa sau khi lưu được.
- [ ] **Step 4:** `node --test tests/` → PASS.
- [ ] **Step 5:** Trên 8787:
  - sửa 1 chữ, dời 1 khối, thêm 1 mục, rồi Ctrl+S → hộp hiện 3 dòng đúng loại;
  - ghi chú "thử", lưu → KV `history-index` có ghi chú.

### Task 3: Lịch sử và khôi phục

**Files:** Modify `src/admin/api.js`, `public/js/admin.js`. Test: `tests/admin-api.test.mjs`

**Interfaces:**
- Produces:
  - `GET /api/admin/history` → `{ items: [{ savedAt, email, note, changes }] }`, đọc 1 lượt KV `history-index`.
  - `GET /api/admin/history/<savedAt>` (savedAt khớp `/^\d{4}-\d\d-\d\dT[\d:.]+Z$/`, đã `decodeURIComponent`) → `{ savedAt, email, note, data }`. Không có thì 404 `Không còn bản lưu này.`
  - Admin: nút "Lịch sử" ở thanh dưới mở hộp danh sách: giờ Việt Nam, email, ghi chú, "N thay đổi"; dòng đầu ghi "đang dùng".
    - Nút "Nạp bản này để sửa": nếu đang có thay đổi chưa lưu thì hỏi trước.
    - Sau đó đặt `S.data = data` của bản lưu, `S.note = 'Khôi phục bản lưu lúc <giờ>'`, `changed(); render()`.
    - Thanh trạng thái báo: "Đã nạp bản lưu lúc …. Xem thay đổi rồi bấm Lưu để đưa lên web."

- [ ] **Step 1: Test hỏng:** sau 2 lần lưu, `GET /api/admin/history` có 2 dòng, mới nhất trước. `GET /api/admin/history/<savedAt đầu>` trả đúng `data`. `GET /api/admin/history/abc` → 404. Không đăng nhập → 403. Thêm `/api/admin/history` vào danh sách test "without a login".
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3:** api.js tách router: `content`, `draft` (Task 6), `history`, `history/<id>`; còn lại 404.
  - admin.js: hộp Lịch sử như trên.
- [ ] **Step 4:** `node --test tests/` → PASS.
- [ ] **Step 5:** Trên 8787:
  - lưu 2 lần, mở Lịch sử, nạp bản cũ;
  - Ctrl+S → hộp xem thay đổi hiện đúng chỗ khác, ghi chú điền sẵn;
  - lưu → web về bản cũ.

### Task 4: Tải bản sao lưu và nạp lại (ý 8)

**Files:** Modify `public/js/admin-lib.js`, `public/js/admin.js`. Test: `tests/admin-lib.test.mjs`

**Interfaces:**
- Produces: `looksLikeContent(x, base) -> boolean`, true khi thỏa đủ:
  - `x.site.header.nav` và `x.site.tools` là mảng;
  - mọi khóa của `base.pages` có trong `x.pages`;
  - trang nào ở `base` có `blocks` là mảng thì ở `x` cũng vậy.
- Produces: tệp tải về `manh-info-vn-noi-dung-YYYY-MM-DD-HHmm.json` = `{ kind: 'manh.info.vn content', savedAt, data }` với `data` = bản đang dùng trên web (`S.base`). Khi nạp, nhận cả dạng có vỏ `{ data }` lẫn nội dung trần.

- [ ] **Step 1: Test hỏng:** `looksLikeContent(DEFAULT, DEFAULT)` true. Sai nếu: thiếu `pages['du-an']`; `pages['du-an'].blocks` là object; `{}`; `null`; một chuỗi.
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3:** Viết `looksLikeContent`.
  - Thanh dưới có nút "Tải bản sao lưu" (Blob + `<a download>`) và "Nạp bản sao lưu" (`<input type=file accept=".json,application/json">`).
  - Tệp > 512 KB, JSON hỏng hoặc `!looksLikeContent` → `setStatus('Tệp không phải bản sao lưu nội dung của trang này.', true)`, giữ nguyên bản đang sửa.
  - Tệp hợp lệ: đang có thay đổi chưa lưu thì hỏi trước. Rồi đặt `S.data`, `S.note = 'Nạp bản sao lưu <tên tệp>'`, `changed(); render()`.
- [ ] **Step 4:** `node --test tests/` → PASS.
- [ ] **Step 5:** Trên 8787:
  - tải tệp về, sửa 1 chữ trong tệp, nạp lại → nút Lưu ghi 1 thay đổi;
  - nạp `content/default.json` trần → được;
  - nạp một tệp `.json` bất kỳ khác → báo lỗi, không đổi gì.

### Task 5: Tìm và thay trên toàn website (ý 1)

**Files:** Modify `public/js/admin-lib.js`, `public/js/admin.js`. Test: `tests/admin-lib.test.mjs`

**Interfaces:**
- Produces: `findText(data, needle, matchCase) -> Array<{ path, before, match, after }>`. `before`/`after` là tối đa 30 ký tự quanh chỗ khớp; mỗi chỗ khớp một dòng.
  - Chỉ đi qua chuỗi trong `data.site` và `data.pages`.
  - Bỏ qua các trường máy: `id, key, type, width, icon, accent, illustration, open, updatedAt, category`.
  - `href` vẫn được tìm.
- Produces: `replaceText(data, path, needle, replacement, matchCase) -> number`. Hàm thay mọi chỗ khớp trong một ô, trả số chỗ đã thay. Regex lấy từ needle đã escape, cờ `g` + `u`, thêm `i` khi không phân biệt hoa/thường. Phần thay là hàm, nên `$` trong chữ giữ nguyên.

- [ ] **Step 1: Test hỏng:**
```js
const d = { site: { a: 'Đà Nẵng và đà lạt' }, pages: { p: { blocks: [{ id: 'da', type: 'x', title: 'Đà' }] } } };
assert.equal(findText(d, 'đà', false).length, 3);
assert.equal(findText(d, 'đà', true).length, 1);
assert.ok(findText(d, 'da', false).every((h) => !h.path.endsWith('.id')));
assert.equal(replaceText(d, 'site.a', 'đà', '$&!', false), 2);
assert.equal(d.site.a, '$&! Nẵng và $&! lạt');
```
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3:** Viết hai hàm.
  - Thanh dưới có nút "Tìm & thay" mở hộp: ô Tìm, ô Thay bằng, ô chọn "Phân biệt hoa/thường", danh sách kết quả.
  - Mỗi dòng kết quả có: `where(path)`, đoạn chữ (phần khớp tô `bg-amber-200`), nút "Thay" và nút "Mở".
  - Nút "Thay tất cả (N)". Thay xong thì `changed()`, tìm lại, và nhắc "Đã thay N chỗ, bấm Lưu để đưa lên web".
  - Hàm `openFind(needle, replacement)` mở hộp với chữ điền sẵn (Task 8 dùng).
- [ ] **Step 4:** `node --test tests/` → PASS.
- [ ] **Step 5:** Trên 8787: tìm "PDF Pro" → thấy các chỗ trong Dự án; "Mở" nhảy đúng ô; "Thay tất cả" → số thay đổi tăng đúng.

### Task 6: Xem trước theo cỡ màn hình và giao diện (ý 7)

**Files:** Modify `src/admin/api.js`, `public/js/admin.js`. Test: `tests/admin-api.test.mjs`

**Interfaces:**
- Consumes: `renderHtml`, `routeFor` (src/render), `isContent` (src/content.js).
- Produces: `PUT /api/admin/draft` `{ data }` → 200 `{ savedAt }`, ghi KV `draft` = `{ savedAt, data }`.
  - Kiểm `Origin` và 512 KB như lưu thật: tách phần đọc body của `save` thành `readJson(request, url) -> { body } | Response` để dùng chung.
  - Chỉ đòi `isContent(data)`, không chạy `validate`, để xem trước được cả bản còn lỗi. Hàm dựng trang đã escape mọi chữ.
- Produces: `GET /admin/xem-truoc/<đường dẫn site>`:
  - Lấy `rest` = phần sau `/admin/xem-truoc`. Hỏi `env.ASSETS` theo `rest`; nếu `rest` có `.html` thì bỏ đuôi đó trước khi hỏi, như `isHtmlAsIs` ở src/index.js.
  - Nếu `routeFor(rest, status)` có route và trả HTML → dựng bằng `renderHtml` với `draft.data`. Không có nháp, hoặc nháp hỏng → dùng nội dung đang dùng (`current(env)`).
  - Còn lại (css, js, ảnh) trả nguyên.
  - Header: giữ header của tệp tĩnh (CSP), thêm `no-store` và `noindex`.
  - Đường dẫn tương đối trong trang (`src/du-an.html`, `../css/…`) tự nằm dưới `/admin/xem-truoc/`, nên khung trang chủ cũng hiện bản nháp.
- Produces: nút "Xem trước" ở thanh dưới.
  - Bấm vào: PUT draft rồi mở hộp toàn màn hình. Hộp có:
    - chọn trang: Trang chủ, 7 trang mục (`home.html#<mục>`), Trang 404 (`404.html`). Mặc định là mục đang sửa;
    - 3 cỡ: Điện thoại 375, Máy tính bảng 768, Máy tính 1280;
    - Sáng/Tối;
    - nút "Cập nhật" (gửi lại nháp, tải lại khung) và "Mở tab mới".
  - Khung `<iframe>` đặt đúng bề rộng; khi rộng hơn chỗ trống thì thu nhỏ bằng `transform: scale(...)`.
  - Sáng/Tối ghi `localStorage` `site-theme` và `site-theme-until` (cách nút đổi giao diện của site đang làm, main.js nghe sự kiện `storage`). Ghi một dòng chú thích: việc này cũng đổi giao diện site trên chính máy này đến mốc 6h/18h kế tiếp.

- [ ] **Step 1: Test hỏng:**
  - PUT `/api/admin/draft` với dòng phụ "NHÁP-123" → 200;
  - GET `/admin/xem-truoc/home` → 200, HTML có "NHÁP-123", `cache-control: no-store`;
  - trang web thật `/home` không có "NHÁP-123";
  - GET `/admin/xem-truoc/src/du-an.html` → 200 HTML;
  - GET `/admin/xem-truoc/css/tailwind.css` → giống `/css/tailwind.css`;
  - không đăng nhập → 403;
  - Origin lạ → 403;
  - `data: {}` → 400;
  - env chưa có `draft` → `/admin/xem-truoc/home` 200 (Review Focus 5).

  Bản ASSETS giả trong `tests/fixtures/fake-env.mjs` phải trả được các tệp này; nếu chưa có thì mở rộng nó.
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3:** Code như Interfaces.
- [ ] **Step 4:** `node --test tests/` → PASS.
- [ ] **Step 5:** Trên 8787:
  - sửa dòng phụ (không lưu), Xem trước → khung hiện chữ mới ở cả 3 cỡ và 2 giao diện;
  - chọn "Dự án" → khung trang chủ mở đúng mục với bản nháp;
  - bảng điều khiển không lỗi CSP.
- [ ] **Step 6:** Ghi vào `docs/huong-dan-trang-quan-tri.md` mục 2c: đường dẫn `admin/*` của Access đã che `/admin/xem-truoc/*`, không cần thêm.

### Task 7: Giữ link cũ khi đổi mã (ý 5)

**Files:** Modify `public/js/admin-lib.js`, `public/js/admin.js`, `src/admin/validate.js`, `src/render/page.js`, `public/js/main.js`. Test: `tests/admin-lib.test.mjs`, `tests/admin-validate.test.mjs`, `tests/render.test.mjs`, `tests/home-redirect.test.mjs` (mới)

**Interfaces:**
- Produces: `data.redirects` là object tùy chọn, dạng `{ "<đường dẫn cũ sau #>": "<mới>" }`.
  - Mã công cụ: `"pdf-cu": "pdf-pro"`.
  - Mã dự án hoặc bài viết trên trang P: `"P/cu": "P/moi"`.
  - Validate: mỗi khóa và giá trị khớp `/^[a-z0-9_-]{1,40}(\/[a-z0-9_-]{1,40})?$/`, khóa ≠ giá trị, tối đa 200 dòng. Lỗi ghi ở `redirects.<khóa>`.
- Produces: `addRedirect(map, from, to) -> map` (admin-lib), làm 3 việc:
  - mọi dòng đang trỏ tới `from` đổi sang trỏ `to`;
  - xóa dòng có khóa `to` (đổi ngược về mã cũ);
  - thêm `from → to`.
- Produces: `siteData` của route `home` có `redirects` khi không rỗng.
- Produces: main.js có `// #region home-redirect` với `redirectedHash(text, map) -> string | null`. Hàm thử khớp `seg0/seg1` trước, rồi `seg0`, và giữ phần đuôi còn lại.
  - Trên home.html, trước khi chọn trang cho khung và mỗi lần `hashchange`: nếu có kết quả thì `history.replaceState` sang `#<mới>`.
- Admin ghi lại chuyển hướng khi ô `key` thay đổi (sự kiện `change`, lấy giá trị cũ lúc `focus`). Chỉ ghi khi mã cũ có trong `S.base` (đã lên web), áp cho:
  - công cụ (`site.tools`);
  - mục của khối `projects` và `articles`, với P là khóa trang.
- Mục mới bên trái "Chuyển hướng mã": danh sách cũ → mới, có nút Xóa từng dòng.

- [ ] **Step 1: Test hỏng:**
  - `addRedirect({}, 'a', 'b')` rồi `(…, 'b', 'c')` → `{ a: 'c', b: 'c' }`;
  - tiếp `(…, 'c', 'a')` → `{ b: 'a', c: 'a' }`, không có khóa `a`;
  - validate từ chối `{ 'A b': 'x' }` và `{ x: 'x' }`;
  - `renderHtml` home có `"redirects"` trong site-data khi có dòng;
  - `redirectedHash('du-an/cu', { 'du-an/cu': 'du-an/moi' })` → `'du-an/moi'`;
  - `redirectedHash('pdf-cu/x', { 'pdf-cu': 'pdf-pro' })` → `'pdf-pro/x'`;
  - không khớp → `null`.
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3:** Code như Interfaces. Thêm `redirects` vào nhãn mục bên trái trong `src/admin/schema.js` nếu cần.
- [ ] **Step 4:** `node --test tests/` → PASS. `node scripts/sync-static.mjs --check` sạch (tệp tĩnh không có redirects nên không đổi).
- [ ] **Step 5:** Trên 8787:
  - đổi mã dự án `studio` → `studio-anh`, lưu;
  - mở `/home#du-an/studio` → địa chỉ thành `#du-an/studio-anh`, cửa sổ chi tiết mở đúng.

### Task 8: Công cụ kéo theo nội dung liên quan khi ẩn, xóa, sửa (yêu cầu 23/12/2026)

Chủ website muốn: trong Menu Công cụ, khi **ẩn** hoặc **xóa** một công cụ thì mọi nội dung liên quan cũng ẩn hoặc xóa theo; và **sửa** được công cụ. Form Sửa đã có từ đợt 2. Đợt này thêm: khi sửa mã hoặc đường dẫn, mọi link trỏ tới công cụ đổi theo; khi đổi tên, gợi ý Tìm & thay cho chữ nhắc tên cũ.

**Files:** Modify `public/js/admin-lib.js`, `src/render/page.js`, `public/js/admin.js`. Test: `tests/admin-lib.test.mjs`, `tests/render.test.mjs`

**Interfaces:**
- Produces: `pointsToTool(href, tool) -> boolean`. True khi `href` là một trong: `tool.href`; `tool.href + 'index.html'` (nếu href kết thúc bằng `/`); `/home#<key>`; `home#<key>`; hoặc bắt đầu bằng `/home#<key>/`.
- Produces: `toolRefs(data, tool) -> Array<{ path, kind: 'item'|'link'|'text' }>`, quét `data.pages` và `data.site` trừ `site.tools`:
  - `item`: phần tử mảng là object có `href` hoặc `link.href` trỏ tới công cụ (thẻ dự án, nút, mục menu);
  - `link`: trường `link` (không nằm trong mảng) trỏ tới công cụ;
  - `text`: ô chữ không phải href mà chứa `tool.href`, `home#<key>`, hoặc `tool.name` (tên ≥ 3 ký tự, không phân biệt hoa/thường).
- Produces: `withoutHiddenTools(data) -> data`. Trả bản sao bỏ hết `item` và `link` của mọi công cụ `hidden: true`; không có công cụ ẩn thì trả nguyên object. `renderHtml` gọi nó đầu tiên. Dữ liệu lưu không đổi, nên bỏ ẩn là hiện lại như cũ.
- Produces: `retargetTool(data, before, after) -> number`. Hàm đổi mọi href của `item`/`link` từ công cụ `before` sang `after`, giữ phần đuôi `/sub`, trả số chỗ đã đổi.
- Admin (`toolsEditor`):
  - Mỗi công cụ có dòng "Liên quan: N chỗ" mở danh sách (`where` + "Mở").
  - Bấm Ẩn thì báo: "Trên web sẽ ẩn cả: <các thẻ/nút>. Chữ còn nhắc tới công cụ (N chỗ) cần tự sửa".
  - Xóa: hộp liệt kê chỗ liên quan, 3 nút:
    - "Xóa cả N mục liên quan": gỡ các `item` khỏi mảng, xóa các `link`;
    - "Chỉ gỡ nút liên kết": xóa `link`; với `item` là thẻ dự án thì chỉ xóa `link` của thẻ; `item` là nút hoặc mục menu thì gỡ;
    - "Hủy".
  - Phần `linkedBy` cũ bỏ đi, thay bằng `toolRefs`.
  - Sửa `key` hoặc `href` (sự kiện `change`): gọi `retargetTool` với bản trước khi sửa, rồi báo "Đã đổi N link theo".
  - Sửa `name`: báo kèm nút "Tìm & thay tên cũ", gọi `openFind(tênCũ, tênMới)` (Task 5).

- [ ] **Step 1: Test hỏng:**
```js
const d = structuredClone(DEFAULT);
const pdf = d.site.tools.find((t) => t.key === 'pdf-pro');
assert.ok(toolRefs(d, pdf).some((r) => r.kind === 'item' && r.path === 'pages.du-an.blocks.0.items.1'));
assert.ok(toolRefs(d, pdf).some((r) => r.kind === 'text'));
pdf.hidden = true;
const shown = withoutHiddenTools(d);
assert.equal(shown.pages['du-an'].blocks[0].items.length, d.pages['du-an'].blocks[0].items.length - 1);
assert.equal(d.pages['du-an'].blocks[0].items.length, DEFAULT.pages['du-an'].blocks[0].items.length, 'saved data untouched');
assert.equal(withoutHiddenTools(DEFAULT), DEFAULT);
const after = { ...pdf, key: 'pdf', href: '/tools/pdf/' };
assert.equal(retargetTool(d, pdf, after), 1);
assert.equal(d.pages['du-an'].blocks[0].items[1].link.href, '/tools/pdf/');
```
`tests/render.test.mjs`: dựng `src/du-an.html` với `pdf-pro` ẩn → HTML không còn thẻ PDF Pro. Bỏ ẩn → có lại.
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3:** Code như Interfaces.
- [ ] **Step 4:** `node --test tests/` → PASS; `node scripts/sync-static.mjs --check` sạch.
- [ ] **Step 5:** Trên 8787:
  - ẩn "PDF Pro", Xem trước Dự án → không còn thẻ PDF Pro;
  - bỏ ẩn → có lại;
  - xóa "Hỗ trợ tải" → hộp liệt kê đúng thẻ dự án; Hủy → không đổi gì;
  - đổi đường dẫn một công cụ → nút "Mở công cụ" của thẻ dự án đổi theo.

### Task 9: Hướng dẫn, bản qt, kiểm tra cuối

**Files:** Modify `docs/huong-dan-trang-quan-tri.md`; chép các tệp đã đổi vào `qt/`.

- [ ] **Step 1:** Thêm mục "Các nút ở thanh dưới" vào hướng dẫn: Xem trước, Lịch sử (nạp bản cũ rồi Lưu), Tải/Nạp bản sao lưu, Tìm & thay. Thêm mục "Chuyển hướng mã" và mục "Ẩn/xóa/sửa công cụ kéo theo gì".
- [ ] **Step 2:** `node --test tests/` → tất cả PASS. `node scripts/sync-static.mjs --check` → sạch. So bố cục bằng `snap-src` trên 8787 → 33/33 khớp.
- [ ] **Step 3:** Chép `public/`, `src/`, `tests/`, `docs/` đã đổi sang `qt/`, rồi thử nhanh `/admin` trên 8788.
- [ ] **Step 4:** Báo chủ website, chờ lệnh commit/deploy.
