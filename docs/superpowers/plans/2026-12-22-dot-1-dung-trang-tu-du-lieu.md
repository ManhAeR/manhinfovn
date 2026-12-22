# Đợt 1: dựng website từ dữ liệu — kế hoạch làm

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Toàn bộ chữ, liên kết, biểu tượng, thứ tự khối của trang chủ, 7 trang mục, thanh trên, menu Công cụ, chân trang, Mời cà phê, 404, thẻ meta và sitemap được dựng từ `content/default.json`. Web trông và chạy y như bây giờ.

**Architecture:** Các tệp HTML trong `public/` có các vùng đánh dấu `<!--c:tên-->…<!--/c:tên-->`. Hàm thuần `renderHtml(html, route, data)` thay nội dung từng vùng bằng HTML dựng từ dữ liệu. Worker gọi hàm này cho mọi trang HTML lấy từ `env.ASSETS`, với dữ liệu từ `loadContent(env)` (KV nếu có và hợp lệ, không thì `default.json`). Script `scripts/sync-static.mjs` chạy đúng hàm đó trên tệp trong `public/`, nên tệp tĩnh luôn là bản dựng từ `default.json` và vẫn chạy được khi không có Worker.

**Tech Stack:** Cloudflare Worker (ES module, không có bước build), `node --test`, HTML + Tailwind dựng sẵn, Lucide subset.

**Spec:** `docs/superpowers/specs/2026-12-22-trang-quan-tri-noi-dung-design.md` (mục 5.1–5.7, 6.1, 6.2, 7, 11 đợt 1).

## Global Constraints

- Không commit, push, deploy khi chưa hỏi chủ website. Bước "Điểm dừng" ở cuối mỗi task: chạy `git status --short` và báo lại, không commit.
- Không sửa `public/index.html`. Không thêm thư viện, không thêm package.json.
- Mọi chữ lấy từ dữ liệu đều đi qua `esc()` hoặc `rich()`. `rich()` chỉ biến `**chữ**` thành `<strong>` và xuống dòng thành `<br>`.
- Liên kết trong dữ liệu chỉ nhận `https://`, `mailto:`, đường dẫn bắt đầu bằng `/` (không phải `//`), `#…`, hoặc đường dẫn tương đối do code tự ghép. Sai thì `safeHref()` trả `#`.
- Icon: tên Lucide có trong `scripts/lucide-subset.mjs`, hoặc `svg:<tên>` lấy từ bộ SVG vẽ sẵn của site (`src/render/svgs.js`).
- Tệp HTML giữ kiểu xuống dòng sẵn có (CRLF ở máy này). So sánh thì bỏ `\r`.
- Chạy test: `node --test tests/` (hiện có 54 test, đều phải còn qua).
- Máy chủ thử: `wrangler dev` đang chạy ở `http://127.0.0.1:8787` (task nền `be0vajic9`). Cần khởi động lại thì dừng task đó trước.

## Quyết định của người viết kế hoạch (khác hoặc chi tiết hơn tài liệu thiết kế)

1. **Không dùng HTMLRewriter**, thay bằng vùng đánh dấu trong HTML và ghép chuỗi. Lý do: test được bằng Node, vì HTMLRewriter chỉ có trong Worker; và cùng một hàm dùng được cho cả tệp tĩnh. Kết quả với người dùng giống hệt.
2. **Tệp tĩnh là bản dựng từ `default.json`** (script đồng bộ). Vì vậy `main.js` và `home.js` bỏ hẳn dữ liệu viết cứng (`HOME_PAGES`, giá và tài khoản cà phê, `PROJECTS_DATA`, `ARTICLES_DATA`) và chỉ đọc `#site-data` trong chính trang. Tài liệu thiết kế 6.2 nói giữ bản mặc định trong `main.js`; cách này chỉ còn một nguồn dữ liệu.
3. **Độ rộng khối** = số cột trên 12: 4, 5, 6, 7, 8, 12. Đây là các cỡ các trang đang dùng; tài liệu ghi 4 cỡ thì không giữ được bố cục hiện tại.
4. **Thêm loại khối "Cột ghép" (`stack`)**: một cột chứa nhiều khối xếp dọc, chỉ một tầng. Trang Giới thiệu đang có cột như vậy (thẻ địa điểm, email, chỉ số).
5. **Icon thanh trên giữ SVG vẽ tay hiện nay** dưới tên `svg:…`, nên phải trông y như cũ. Ở đợt 2, trang quản trị cho chọn thêm icon Lucide.
6. **`accent`** (màu nhấn của thẻ) chọn trong bảng màu cố định gồm đúng các màu đang dùng; mỗi màu ứng với chuỗi class có sẵn trong `tailwind.css`.
7. **Không có KV namespace** ở đợt 1: `loadContent` đã đọc KV nếu có binding `CONTENT`, nhưng tới đợt 2 mới tạo binding.

## Review Focus

1. Chữ có `</script>`, `<!--`, U+2028 nằm trong `#site-data` → trang vẫn đúng, không thoát khỏi thẻ script (test ở Task 1).
2. Tệp HTML thiếu hoặc lặp vùng đánh dấu (ai đó sửa tay) → `renderHtml` trả nguyên tệp, ghi `console.error`, không cắt sai (test ở Task 2).
3. Dữ liệu KV lỗi một phần: loại khối lạ, thiếu trang, `blocks` không phải mảng → `loadContent` dùng `default.json`; loại khối lạ trong dữ liệu hợp lệ thì bỏ qua khối đó (test ở Task 1 và Task 7).
4. Mọi công cụ bị ẩn, hoặc mục menu của trang đang mở bị ẩn → nút Công cụ biến mất, không còn menu rỗng; khung trang chủ vẫn mở trang đó qua địa chỉ (test ở Task 3).
5. Yêu cầu HEAD, 304, 307, ảnh, CSS, `/tools/pdf-pro` không có dấu `/` cuối → Worker trả nguyên, chỉ dựng lại phản hồi 200/404 là `text/html`; phản hồi đã dựng lại thì bỏ `ETag` và `Content-Length` (test ở Task 11).

---

## Cấu trúc tệp

| Tệp | Việc |
|---|---|
| `content/default.json` | Toàn bộ nội dung (mục "Hình dạng dữ liệu" bên dưới) |
| `src/content.js` | `loadContent(env)`, `isContent(data)` |
| `src/render/util.js` | `esc`, `rich`, `safeHref`, `jsonScript`, `cls` |
| `src/render/svgs.js` | SVG vẽ sẵn: icon thanh trên, hình minh họa dự án, ảnh đại diện; `svgIcon(name, className)` |
| `src/render/icon.js` | `icon(name, className)`: Lucide → `<i data-lucide>`, `svg:` → SVG |
| `src/render/routes.js` | `ROUTES`: tệp ↔ đường dẫn ↔ ngữ cảnh dựng; `routeFor(pathname, status)` |
| `src/render/chrome.js` | Thanh trên, menu điện thoại, 2 kiểu chân trang, 2 kiểu Mời cà phê, nội dung 404, meta |
| `src/render/blocks.js` | `BLOCK_TYPES` (mỗi loại: `label`, `fields`, `render`), `renderBlocks(page, ctx)` |
| `src/render/page.js` | `renderHtml(html, route, data)`, `siteData(route, data)`, `homePages(data)` |
| `src/render/sitemap.js` | `sitemapXml(data)` |
| `scripts/sync-static.mjs` | Dựng lại tệp trong `public/` từ `default.json`; `--check` |
| `scripts/layout-snapshot.js` | Đoạn JS chạy trong trình duyệt: lấy vị trí, cỡ, chữ của mọi phần tử có chữ |
| `scripts/compare-layout.mjs` | So 2 ảnh chụp bố cục, sai lệch tối đa 1 px |
| `src/index.js` | Gọi `renderHtml` cho trang HTML; `/sitemap.xml` |
| `public/js/main.js`, `public/js/home.js` | Đọc `#site-data` |
| `tests/render.test.mjs`, `tests/content.test.mjs`, `tests/worker-pages.test.mjs` | Test mới |

## Hình dạng dữ liệu (`content/default.json`)

```jsonc
{
  "version": 1,
  "site": {
    "header": {
      "logo": "M", "brand": "Mạnh", "brandAccent": "NT", "tagline": "manh.info.vn",
      "themeTitle": "…", "menuTitle": "…",
      "nav": [ { "key": "gioi-thieu", "label": "Giới thiệu", "icon": "svg:…", "hidden": false } ],   // 7 mục, key cố định
      "toolsMenu": { "label": "Công cụ", "icon": "svg:…", "after": "ghi-chu" }                      // nút Công cụ đứng sau mục này
    },
    "tools": [ { "key": "studio", "name": "Studio ảnh", "desc": "Nén, scan, tách chữ ký, ảnh thẻ",
                 "icon": "svg:…", "href": "/tools/studio-xu-ly-anh-pro/", "open": "frame", "hidden": false } ],
    "footer": { /* bản quyền, email, website, github ("" = ẩn), nhãn và lời nhắc các nút */ },
    "coffee": { "invite": "…", "price": 30000, "bankCode": "MB", "bankName": "MB Bank",
                "account": "0973032890", "holder": "NGUYEN TIEN MANH", "note": "Moi ManhNT {cups} ly ca phe", /* nhãn trong cửa sổ */ },
    "notFound": { /* tiêu đề, lời nhắn, các nút */ }
  },
  "pages": {
    "home":     { "meta": { "title": "…", "description": "…", "imageAlt": "…" } },
    "404":      { "meta": { "title": "…", "description": "…" } },
    "gioi-thieu": { "meta": { … }, "grid": { "bp": "md", "gap": "5" }, "blocks": [ … ] },
    "nang-luc": …, "hanh-trinh": …, "du-an": …, "dich-vu": …, "ghi-chu": …, "lien-he": …
  }
}
```

- Khối: `{ "id": "chuỗi ngắn, duy nhất trong trang", "type": "…", "width": 4|5|6|7|8|12, "hidden": false, …trường của loại }`. Khối `stack` có thêm `"blocks": [ … ]` (bên trong không có `stack`).
- Loại khối (`type`): `pageTitle`, `profile`, `contactCard`, `text`, `cards`, `metrics`, `skills`, `timeline`, `projects`, `articles`, `resources`, `faq`, `contactForm`, `stack`.
- Tên trường từng loại do người làm chọn khi tách nội dung. Tên phải được khai trong `BLOCK_TYPES[type].fields` theo dạng `{ name, kind }`. `kind` thuộc `text | rich | href | icon | accent | illustration | number | list` (`list` có thêm `fields`). Đợt 2 dựng form và tìm & thay dựa trên danh sách này.
- Mã dự án và bài viết là khóa đang dùng trên địa chỉ: `studio`, `pdfpro`, `quan-ly-van-ban-den`, `videodl`, `portfolio`, `datacleaner`, `theo_doi_van_ban_den`, `cloudflare_pages`, `excel_automation`.

## Ngữ cảnh dựng (`route`)

```js
// src/render/routes.js
export const ROUTES = [
  { file: 'home.html', paths: ['/home', '/home.html'], page: 'home', variant: 'home', base: '' },
  { file: '404.html', paths: ['/404.html'], page: '404', variant: 'page', base: '/' },
  { file: 'src/trang-chu.html', paths: ['/src/trang-chu', '/src/trang-chu.html'], page: 'gioi-thieu', base: '../' },
  // … 6 trang mục khác, page = khóa trang mục
  { file: 'tools/pdf-pro/index.html', paths: ['/tools/pdf-pro/', '/tools/pdf-pro/index.html'], page: null, variant: 'page', base: '../../', self: 'tools/pdf-pro/' },
  // … ho-tro-tai, tien-ich-tra-cuu-vbhc; studio và src/huong-dan-su-dung.html: coffeeStyle 'studio', không có thanh trên/chân trang
];
export function routeFor(pathname, status) // → route | null; status 404 → route của 404.html
```

`link(route, target)`: `target === route.self` → `'./'`, ngược lại `route.base + target`. Thanh trên kiểu `home` dùng `#key`. Nhờ vậy liên kết ra đúng như tệp hiện nay.

## Vùng đánh dấu

| Vùng | Có ở | Nội dung |
|---|---|---|
| `c:meta` | home, 404, 7 trang mục | `<title>`, `meta description`, `og:title`, `og:description`, `og:image:alt` (home) |
| `c:data` | mọi trang nạp `main.js`, đặt ngay trước thẻ `<script src="…main.js">` | `<script type="application/json" id="site-data">…</script>` |
| `c:header` | home, 404, 3 công cụ | `<header id="main-header">…</header>` (gồm menu điện thoại) |
| `c:blocks` | 7 trang mục | Bên trong `<section>` của trang |
| `c:modals` | du-an, goc-chia-se | Cửa sổ chi tiết dự án / bài viết (nhãn trong cửa sổ) |
| `c:notfound` | 404 | Phần nội dung chính của 404 |
| `c:footer` | home (kiểu thanh nổi), 404 và 3 công cụ (kiểu cuối trang) | Chân trang |
| `c:coffee` | home, 404, 3 công cụ (kiểu trang chủ); studio, hướng dẫn (kiểu studio) | Cửa sổ Mời cà phê |

`site-data` của mọi trang: `{ homePages, coffee }`; trang Dự án thêm `projects`, trang Ghi chú thêm `articles`. `homePages` = 7 trang mục (`'src/trang-chu.html'`…) + công cụ có `open: "frame"` và không ẩn (`href` bỏ dấu `/` đầu). Kết quả phải đúng bằng `HOME_PAGES` hiện nay trong `main.js`.

---

### Task 1: Hàm chữ an toàn và nạp nội dung

**Files:**
- Create: `src/render/util.js`, `src/content.js`, `content/default.json` (bản khung: `version`, `site` rỗng đúng hình, `pages` đủ 9 khóa với `blocks: []`)
- Test: `tests/content.test.mjs`

**Interfaces:**
- Produces: `esc(s): string` (escape `& < > " '`); `rich(s, { strong } = {}): string`; `safeHref(s): string`; `jsonScript(id, obj): string`; `cls(...parts): string`; `loadContent(env): Promise<object>`; `isContent(d): boolean`; `DEFAULT` (default.json đã nạp).

- [ ] **Step 1: Viết test hỏng**

```js
test('esc and rich never let markup through', () => {
  assert.equal(esc(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
  assert.equal(rich('Làm **web** <b>\ntiếp'), 'Làm <strong>web</strong> &lt;b&gt;<br>tiếp');
  assert.equal(rich('**a', {}), '**a');
  assert.equal(rich('**x**', { strong: 'font-bold' }), '<strong class="font-bold">x</strong>');
});
test('safeHref keeps site links, mail, https and #, drops the rest', () => {
  for (const ok of ['https://manh.info.vn/home', 'mailto:contact@manh.info.vn', '/tools/pdf-pro/', '#top']) assert.equal(safeHref(ok), ok);
  for (const bad of ['javascript:alert(1)', '//evil.com', 'http://x', ' JavaScript:1', 'data:text/html,1']) assert.equal(safeHref(bad), '#');
});
test('jsonScript cannot close its own tag', () => {
  const s = jsonScript('site-data', { t: '</script><!-- \u2028 &' });
  assert.equal(s.match(/<\/script>/g).length, 1);
  assert.ok(!s.includes('<!--') && !s.includes('\u2028'));
  assert.deepEqual(JSON.parse(s.replace(/^<script[^>]*>|<\/script>$/g, '')), { t: '</script><!-- \u2028 &' });
});
test('loadContent falls back to default.json', async () => {
  assert.equal(await loadContent({}), DEFAULT);
  assert.equal(await loadContent({ CONTENT: { get: async () => { throw new Error('kv down'); } } }), DEFAULT);
  assert.equal(await loadContent({ CONTENT: { get: async () => ({ data: { site: {} } }) } }), DEFAULT);
  const good = structuredClone(DEFAULT);
  assert.equal(await loadContent({ CONTENT: { get: async () => ({ version: 3, data: good }) } }), good);
});
test('isContent rejects missing pages and non-array blocks', () => {
  assert.ok(isContent(DEFAULT));
  const d = structuredClone(DEFAULT); delete d.pages['du-an']; assert.ok(!isContent(d));
  const e = structuredClone(DEFAULT); e.pages['du-an'].blocks = {}; assert.ok(!isContent(e));
});
```

- [ ] **Step 2:** `node --test tests/content.test.mjs` → FAIL (không tìm thấy module).
- [ ] **Step 3: Viết code.** Trong `jsonScript`, JSON.stringify rồi thay `<` `>` `&` U+2028 U+2029 bằng `\u003c`… `loadContent` đọc `env.CONTENT.get('content', 'json')` trong try/catch, lấy `.data`, kiểm `isContent`. `isContent` kiểm: `site.header.nav`, `site.tools` là mảng; đủ 9 khóa trang; trang mục có `blocks` là mảng. Nạp `default.json` bằng `import DEFAULT from '../content/default.json' with { type: 'json' }`. Wrangler và Node 26 đều hiểu cú pháp này; kiểm bằng `wrangler dev` ở Task 11.
- [ ] **Step 4:** `node --test tests/content.test.mjs` → PASS.
- [ ] **Step 5: Điểm dừng:** `git status --short`, báo lại.

### Task 2: Bộ ghép vùng, bảng đường dẫn, script đồng bộ, công cụ so bố cục

**Files:**
- Create: `src/render/page.js` (bản đầu: chỉ ghép vùng), `src/render/routes.js`, `scripts/sync-static.mjs`, `scripts/layout-snapshot.js`, `scripts/compare-layout.mjs`
- Test: `tests/render.test.mjs`

**Interfaces:**
- Consumes: Task 1.
- Produces: `spliceRegions(html, renderers: { [name]: () => string }): string`; `renderHtml(html, route, data): string`; `ROUTES`, `routeFor(pathname, status)`, `link(route, target)`; script `node scripts/sync-static.mjs [--check] [--force]`.

- [ ] **Step 1: Viết test hỏng**

```js
test('spliceRegions replaces only marked regions', () => {
  const html = 'a<!--c:x-->old<!--/c:x-->b<!--c:y-->keep<!--/c:y-->';
  assert.equal(spliceRegions(html, { x: () => 'NEW' }), 'a<!--c:x-->NEW<!--/c:x-->b<!--c:y-->keep<!--/c:y-->');
});
test('broken markers leave the page untouched', () => {
  for (const html of ['<!--c:x-->a', 'a<!--/c:x-->', '<!--c:x-->1<!--/c:x--><!--c:x-->2<!--/c:x-->'])
    assert.equal(spliceRegions(html, { x: () => 'NEW' }), html);
});
test('routeFor maps served paths and 404s', () => {
  assert.equal(routeFor('/home', 200).file, 'home.html');
  assert.equal(routeFor('/src/du-an.html', 200).page, 'du-an');
  assert.equal(routeFor('/tools/pdf-pro/', 200).self, 'tools/pdf-pro/');
  assert.equal(routeFor('/khong-co', 404).file, '404.html');
  assert.equal(routeFor('/', 200), null);
});
// đầu tệp: const pub = fileURLToPath(new URL('../public/', import.meta.url)); const readPage = (f) => readFileSync(pub + f, 'utf8').replace(/\r/g, '');
test('every public page is in sync with default.json', () => {
  for (const r of ROUTES) {
    const html = readFileSync(pub + r.file, 'utf8').replace(/\r/g, '');
    assert.equal(renderHtml(html, r, DEFAULT), html, `${r.file}: chạy node scripts/sync-static.mjs`);
  }
});
```

- [ ] **Step 2:** `node --test tests/render.test.mjs` → FAIL.
- [ ] **Step 3: Viết code.** Vùng mở hoặc đóng xuất hiện không đúng một lần → trả `html` nguyên và `console.error`. Ở task này `renderHtml` chưa có hàm dựng nào nên trả nguyên tệp.
  - Script đồng bộ: với mỗi route, đọc tệp, bỏ `\r`, dựng, so với bản cũ theo dạng chuẩn hóa `norm()` (gộp khoảng trắng liền nhau thành một dấu cách, bỏ khoảng trắng giữa hai thẻ).
    - Khác sau chuẩn hóa: in tên tệp, vùng, đoạn khác đầu tiên (80 ký tự). Không có `--force` thì không ghi và thoát mã 1.
    - Chỉ khác cách xuống dòng hay thụt lề: ghi lại (CRLF nếu tệp cũ dùng CRLF).
    - `--check`: chỉ in, không ghi; thoát 1 nếu có tệp sẽ đổi.
  - `layout-snapshot.js` là một biểu thức JS dán vào `javascript_tool`. Nó cuộn hết trang để các hiệu ứng hiện xong, chờ 1,5 giây, rồi trả JSON mảng `[tagName, text 60 ký tự, x, y, w, h]` của mọi phần tử nhìn thấy, có chữ của riêng nó, hoặc là `svg`/`img`. Thứ tự theo cây DOM.
  - `compare-layout.mjs a.json b.json`: in tối đa 20 chỗ lệch hơn 1 px hoặc khác chữ. Thoát 0 nếu không lệch.
- [ ] **Step 4:** `node --test tests/` → PASS (cả 54 test cũ).
- [ ] **Step 5: Chụp bố cục gốc.** Làm việc này trước khi sửa bất kỳ trang nào. Dùng trình duyệt có sẵn, mở `http://127.0.0.1:8787` cho: `/home`, `/src/trang-chu`, `/src/nang-luc`, `/src/hanh-trinh`, `/src/du-an`, `/src/dich-vu`, `/src/goc-chia-se`, `/src/lien-he`, `/khong-co` (404), 3 công cụ, Studio, hướng dẫn.
  - Chụp ở 2 cỡ: 1280×900 và 375×812, giao diện sáng. Với `/home`, mở thêm menu Công cụ và cửa sổ Mời cà phê rồi chụp.
  - Lưu vào `C:/Users/manhn/AppData/Local/Temp/claude/s/678175533146/scratchpad/layout/before/<trang>-<cỡ>.json`.
  - Kết thúc: trả cỡ trình duyệt về `desktop`.
- [ ] **Step 6: Điểm dừng.**

### Task 3: Thanh trên và menu Công cụ (home, 404, 3 công cụ)

**Files:**
- Create: `src/render/svgs.js`, `src/render/icon.js`, `src/render/chrome.js` (phần header)
- Modify: `content/default.json` (`site.header`, `site.tools`), `src/render/page.js` (vùng `c:header`), 5 tệp HTML (thêm vùng đánh dấu bao quanh `<header id="main-header">…</header>`)
- Test: `tests/render.test.mjs`

**Interfaces:**
- Consumes: Task 1, 2.
- Produces: `renderHeader(data, route): string`; `svgIcon(name, className)`, `icon(name, className)`; `SVGS` (đối tượng tên → chuỗi SVG có `{class}` để chèn class).

- [ ] **Step 1: Viết test hỏng**

```js
test('header follows nav order, hides hidden items and an empty tools menu', () => {
  const d = structuredClone(DEFAULT);
  d.site.header.nav.reverse(); d.site.header.nav[0].hidden = true;
  const h = renderHeader(d, routeFor('/home', 200));
  const order = [...h.matchAll(/href="#([a-z-]+)"/g)].map(m => m[1]);
  assert.ok(!order.includes(d.site.header.nav[0].key));
  assert.ok(order.indexOf(d.site.header.nav[1].key) < order.indexOf(d.site.header.nav[2].key));
  d.site.tools.forEach(t => t.hidden = true);
  assert.ok(!renderHeader(d, routeFor('/home', 200)).includes('nav-tools-btn'));
});
test('tool pages link to themselves with ./ and to home with their base', () => {
  const h = renderHeader(DEFAULT, routeFor('/tools/pdf-pro/', 200));
  assert.ok(h.includes('href="../../home#du-an"') && h.includes('href="./"'));
  assert.ok(renderHeader(DEFAULT, routeFor('/x', 404)).includes('href="/tools/pdf-pro/"'));
});
test('a tool opened in a new tab gets target=_blank rel=noopener', () => {
  const d = structuredClone(DEFAULT);
  d.site.tools.push({ key: 'ngoai', name: 'N', desc: 'D', icon: 'link', href: 'https://example.com/', open: 'tab', hidden: false });
  assert.match(renderHeader(d, routeFor('/home', 200)), /href="https:\/\/example\.com\/" target="_blank" rel="noopener"/);
});
```

- [ ] **Step 2:** `node --test tests/render.test.mjs` → FAIL.
- [ ] **Step 3:** Thêm vùng `c:header` vào 5 tệp. Chép từng SVG của thanh trên vào `SVGS` với tên `svg:<key>` (ví dụ `svg:gioi-thieu`, `svg:tools`, `svg:studio`…). Tách chữ vào `site.header`, `site.tools`. Viết `renderHeader` sinh đúng markup hiện có của 2 kiểu: `home` (logo xoay, `hs-reveal`, liên kết `#key`) và `page` (logo tròn, liên kết `base + home#key`). Có cả menu điện thoại `#mobile-menu`. Liên kết công cụ trong khung dùng `link(route, href bỏ '/')`, liên kết ngoài dùng `safeHref`.
- [ ] **Step 4:** `node scripts/sync-static.mjs --check`. Kết quả đúng: 5 tệp chỉ khác cách xuống dòng, không có dòng "khác sau chuẩn hóa". Có dòng đó thì sửa template hoặc dữ liệu tới khi hết, rồi chạy `node scripts/sync-static.mjs`.
- [ ] **Step 5:** `node --test tests/` → PASS.
- [ ] **Step 6:** Chụp bố cục `/home` (có mở menu Công cụ) và `/tools/pdf-pro/` ở 2 cỡ, so với bản `before` bằng `compare-layout.mjs` → không lệch.
- [ ] **Step 7: Điểm dừng.**

### Task 4: Chân trang và Mời cà phê; `main.js`, `home.js` lấy cà phê từ dữ liệu

**Files:**
- Modify: `src/render/chrome.js` (`renderFooter`, `renderCoffee`), `src/render/page.js` (vùng `c:footer`, `c:coffee`, `c:data`), `content/default.json` (`site.footer`, `site.coffee`), 7 tệp HTML (home, 404, 3 công cụ, studio, hướng dẫn), `public/js/main.js` (`coffeeQr`, số tài khoản khi sao chép), `public/js/home.js` (phần Mời cà phê, mục 6)
- Test: `tests/render.test.mjs`, `tests/theme.test.mjs` nếu nó nạp `main.js` mà không có `#site-data`

**Interfaces:**
- Consumes: Task 3 (`icon`, `link`).
- Produces: `renderFooter(data, route)`, `renderCoffee(data, route)`, `siteData(route, data): object`; `coffeeQr(cups)` trong `main.js` giữ nguyên chữ ký, đọc giá, ngân hàng, tài khoản, chủ tài khoản, nội dung từ `#site-data`.

- [ ] **Step 1: Viết test hỏng**

```js
test('coffee window and QR follow the data', () => {
  const d = structuredClone(DEFAULT);
  Object.assign(d.site.coffee, { price: 25000, account: '0123456789', holder: 'TEN MOI', bankCode: 'VCB' });
  const c = renderCoffee(d, routeFor('/home', 200));
  assert.ok(c.includes('25.000 VNĐ') && c.includes('0123456789') && c.includes('TEN MOI') && c.includes('VCB-0123456789'));
  assert.ok(!c.includes('0973032890'));
  assert.deepEqual(siteData(routeFor('/home', 200), d).coffee, d.site.coffee);
});
test('empty github link hides the button', () => {
  const d = structuredClone(DEFAULT); d.site.footer.github = '';
  assert.ok(!renderFooter(d, routeFor('/home', 200)).includes('GitHub'));
});
test('main.js keeps no account number of its own', () => {
  const js = readFileSync(pub + 'js/main.js', 'utf8');
  assert.ok(!js.includes('0973032890') && !/COFFEE_PRICE\s*=\s*\d/.test(js));
});
```

- [ ] **Step 2:** → FAIL.
- [ ] **Step 3:** Thêm các vùng đánh dấu.
  - Template sinh lại đúng markup hiện có:
    - chân trang kiểu thanh nổi (home);
    - chân trang kiểu cuối trang (404, 3 công cụ);
    - cửa sổ cà phê kiểu trang chủ (`#coffee-modal`, gồm ảnh QR mặc định 1 ly, `data-fallback`, `data-arg` số tài khoản, `data-toast`);
    - cửa sổ cà phê kiểu studio (`#coffeeModal`).
  - Giá hiện bằng `toLocaleString('vi-VN')`. Liên kết QR: `https://img.vietqr.io/image/{bankCode}-{account}-qr_only.png?amount=…&addInfo=…&accountName=…`.
  - `main.js`: đọc `JSON.parse(document.getElementById('site-data').textContent)` một lần, ngay khi chạy, và để vào `window.MNT.site`. Không có thẻ thì `{ homePages: {}, coffee: null }`; khi `coffee` là null thì `initCoffee` không làm gì.
  - `home.js`: thay mọi giá trị cà phê viết cứng bằng dữ liệu từ `MNT.site.coffee`.
- [ ] **Step 4:** `node scripts/sync-static.mjs --check` → không có khác biệt sau chuẩn hóa, ngoài vùng `c:data` mới. Chạy ghi `node scripts/sync-static.mjs --force` cho riêng lần thêm `c:data` này. Ghi lại trong báo cáo rằng đã dùng `--force` và vì sao.
- [ ] **Step 5:** `node --test tests/` → PASS.
- [ ] **Step 6: Kiểm trên trình duyệt** ở `/home`, `/tools/pdf-pro/`, Studio, hướng dẫn:
  - mở cửa sổ cà phê, chọn 3 ly: số tiền 90.000 VNĐ, QR đổi theo;
  - bấm sao chép số tài khoản: có thông báo;
  - so bố cục với `before` → không lệch.
- [ ] **Step 7: Điểm dừng.**

### Task 5: `HOME_PAGES` từ dữ liệu

**Files:**
- Modify: `src/render/page.js` (`homePages`), `public/js/main.js` (bỏ hằng `HOME_PAGES`, lấy `MNT.site.homePages`), `tests/links.test.mjs` (đọc danh sách từ `homePages(DEFAULT)` thay vì regex trên `main.js`)
- Test: `tests/render.test.mjs`

**Interfaces:**
- Produces: `homePages(data): { [key]: string }`.

- [ ] **Step 1: Viết test hỏng**

```js
test('homePages is today\'s list, and follows the tools', () => {
  assert.deepEqual(homePages(DEFAULT), {
    'gioi-thieu': 'src/trang-chu.html', 'nang-luc': 'src/nang-luc.html', 'hanh-trinh': 'src/hanh-trinh.html', 'du-an': 'src/du-an.html',
    'dich-vu': 'src/dich-vu.html', 'ghi-chu': 'src/goc-chia-se.html', 'lien-he': 'src/lien-he.html',
    'studio': 'tools/studio-xu-ly-anh-pro/', 'pdf-pro': 'tools/pdf-pro/', 'ho-tro-tai': 'tools/ho-tro-tai/', 'tien-ich-vbhc': 'tools/tien-ich-tra-cuu-vbhc/',
  });
  const d = structuredClone(DEFAULT);
  d.site.tools.push({ key: 'moi', name: 'M', desc: '', icon: 'link', href: '/tools/moi/', open: 'frame', hidden: false },
                    { key: 'ngoai', name: 'N', desc: '', icon: 'link', href: 'https://x.vn/', open: 'tab', hidden: false });
  d.site.tools[0].hidden = true;
  const p = homePages(d);
  assert.equal(p.moi, 'tools/moi/'); assert.ok(!('ngoai' in p)); assert.ok(!('studio' in p));
});
```

- [ ] **Step 2:** → FAIL. **Step 3:** Viết code. Trang mục bị ẩn trên menu vẫn có trong `homePages`, để địa chỉ cũ còn mở được.
- [ ] **Step 4:** `node scripts/sync-static.mjs --check` → không có khác biệt sau chuẩn hóa. Chạy ghi.
- [ ] **Step 5:** `node --test tests/` → PASS.
- [ ] **Step 6: Kiểm trên trình duyệt:**
  - `/home#pdf-pro` mở PDF Pro trong khung, không nạp trang Giới thiệu trước;
  - bấm lần lượt 7 mục menu rồi 4 công cụ, địa chỉ đổi đúng;
  - `/home#du-an/quan-ly-van-ban-den` mở cửa sổ dự án;
  - trong công cụ, bấm liên kết về trang chủ thì chỉ đổi `#`.
- [ ] **Step 7: Điểm dừng.**

### Task 6: Tiêu đề, mô tả trang và nội dung 404

**Files:**
- Modify: `src/render/chrome.js` (`renderMeta`, `renderNotFound`), `src/render/page.js` (vùng `c:meta`, `c:notfound`), `content/default.json` (`pages.*.meta`, `site.notFound`), 9 tệp HTML (home, 404, 7 trang mục)
- Test: `tests/render.test.mjs`

**Interfaces:**
- Produces: `renderMeta(data, route)`, `renderNotFound(data, route)`.

- [ ] **Step 1: Viết test hỏng**

```js
test('meta follows the page data and stays escaped', () => {
  const d = structuredClone(DEFAULT);
  d.pages['du-an'].meta = { title: 'Dự án "mới" <b>', description: 'Mô tả & thêm' };
  const m = renderMeta(d, routeFor('/src/du-an', 200));
  assert.ok(m.includes('<title>Dự án &quot;mới&quot; &lt;b&gt;</title>'));
  assert.ok(m.includes('property="og:title" content="Dự án &quot;mới&quot; &lt;b&gt;"'));
  assert.ok(m.includes('name="description" content="Mô tả &amp; thêm"') && m.includes('property="og:description" content="Mô tả &amp; thêm"'));
});
```

- [ ] **Step 2:** → FAIL.
- [ ] **Step 3:** Mỗi trang chỉ đặt trong vùng `c:meta` các thẻ có chữ sửa được; các thẻ cố định (`og:image`, `og:url`, cỡ ảnh, `twitter:card`) để ngoài vùng. Trang nào đang không có `meta description` thì giữ là không có: `renderMeta` chỉ sinh thẻ mà trang đó có (khai bằng `route.metaTags`).
- [ ] **Step 4:** `--check` → không có khác biệt sau chuẩn hóa; ghi. **Step 5:** `node --test tests/` → PASS. **Step 6:** So bố cục 404 ở 2 cỡ → không lệch. **Step 7: Điểm dừng.**

### Task 7: Bộ dựng khối và trang Giới thiệu

**Files:**
- Modify: `src/render/blocks.js` (khung: `BLOCK_TYPES`, `renderBlocks`, loại `stack`, `pageTitle`, `profile`, `contactCard`, `text`, `cards`, `metrics`), `src/render/page.js` (vùng `c:blocks`), `content/default.json` (`pages.gioi-thieu`), `public/src/trang-chu.html`
- Test: `tests/render.test.mjs`

**Interfaces:**
- Produces: `BLOCK_TYPES: { [type]: { label: string, fields: Field[], render(block, ctx): string } }`, `renderBlocks(page, ctx): string`, `ACCENTS: { [name]: { … chuỗi class } }`. `ctx = { route, data, page }`.

- [ ] **Step 1: Viết test hỏng**

```js
const blocksOf = (html) => [...html.matchAll(/data-block="([^"]+)"/g)].map(m => m[1]);
test('blocks follow order, width, hidden; unknown types are skipped', () => {
  const page = { grid: { bp: 'md', gap: '5' }, blocks: [
    { id: 'a', type: 'text', width: 7, hidden: false, title: 'A', paragraphs: ['x'] },
    { id: 'b', type: 'khong-co', width: 12, hidden: false },
    { id: 'c', type: 'text', width: 5, hidden: true, title: 'C', paragraphs: [] },
    { id: 'd', type: 'stack', width: 4, hidden: false, blocks: [{ id: 'e', type: 'text', width: 12, hidden: false, title: 'E', paragraphs: [] }] },
  ] };
  const html = renderBlocks(page, { route: routeFor('/src/trang-chu', 200), data: DEFAULT, page });
  assert.deepEqual(blocksOf(html), ['a', 'd', 'e']);
  assert.match(html, /data-block="a"[^>]*md:col-span-7|md:col-span-7[^>]*data-block="a"/);
});
test('every block type declares its fields', () => {
  for (const [type, t] of Object.entries(BLOCK_TYPES)) {
    assert.ok(t.label && Array.isArray(t.fields), type);
    for (const f of t.fields) assert.ok(['text', 'rich', 'href', 'icon', 'accent', 'illustration', 'number', 'list'].includes(f.kind), `${type}.${f.name}`);
  }
});
```

- [ ] **Step 2:** → FAIL.
- [ ] **Step 3: Sửa bố cục tĩnh trước.** Sửa tay `trang-chu.html` về dạng chuẩn: `<section …><div data-c-grid class="grid grid-cols-1 md:grid-cols-12 gap-5"><!--c:blocks-->…<!--/c:blocks--></div></section>`. Mỗi khối là con trực tiếp, có `data-block="<id>"` và class `md:col-span-<width>`. Cột 4 bên phải thành khối `stack`. Chụp bố cục 2 cỡ, so với `before` → không lệch. Lệch thì sửa markup tĩnh tới khi hết, chưa viết template.
- [ ] **Step 4:** Viết các loại khối của trang này, tách chữ vào `pages['gioi-thieu']`. Ảnh đại diện SVG nằm trong `SVGS`. Các nút sao chép email giữ `data-action="copy"` và `data-arg`/`data-toast` dựng từ dữ liệu.
- [ ] **Step 5:** `--check` → không có khác biệt sau chuẩn hóa; ghi. `node --test tests/` → PASS.
- [ ] **Step 6:** Trên trình duyệt: so bố cục lần nữa; bấm 2 nút sao chép email; thẻ nghiêng theo chuột vẫn chạy (`#hero-tilt-card`).
- [ ] **Step 7: Điểm dừng.**

### Task 8: Năng lực và Hành trình

**Files:** `src/render/blocks.js` (`skills`, `timeline`; dùng lại `pageTitle`, `metrics`, `cards`), `content/default.json`, `public/src/nang-luc.html`, `public/src/hanh-trinh.html`. Test: `tests/render.test.mjs`.

- [ ] **Step 1: Viết test hỏng**

```js
test('timeline and skills render items in data order', () => {
  const d = structuredClone(DEFAULT);
  const tl = d.pages['hanh-trinh'].blocks.find(b => b.type === 'timeline');
  tl.items.reverse();
  const html = renderHtml(readPage('src/hanh-trinh.html'), routeFor('/src/hanh-trinh', 200), d);
  const years = [...html.matchAll(/data-year="(\d{4})"/g)].map(m => m[1]);
  assert.deepEqual(years, tl.items.map(i => i.year));
});
```

(Mỗi mốc mang `data-year`.)

- [ ] **Step 2:** → FAIL. **Step 3:** Làm như Task 7, Step 3, cho từng trang: sửa bố cục tĩnh về lưới 12 cột, so bố cục → không lệch. **Step 4:** Viết template và dữ liệu. **Step 5:** `--check`, ghi; `node --test tests/` → PASS. **Step 6:** So bố cục 2 trang × 2 cỡ → không lệch. **Step 7: Điểm dừng.**

### Task 9: Dự án (bộ lọc, hình minh họa, cửa sổ chi tiết)

**Files:** `src/render/blocks.js` (`projects`), `src/render/svgs.js` (6 hình minh họa: `illustration:<tên>`), `src/render/page.js` (vùng `c:modals`, `projects` trong `siteData`), `content/default.json`, `public/src/du-an.html`, `public/js/home.js` (bỏ `PROJECTS_DATA`; `openProjectModal` đọc `MNT.site.projects`; tính năng và thẻ dựng bằng `textContent`, không dùng `innerHTML` với chữ dữ liệu). Test: `tests/render.test.mjs`.

**Interfaces:** `siteData(route, data).projects: { [key]: { badge, title, desc, features: string[], tags: string[] } }`, cùng hình dạng với `PROJECTS_DATA` hiện nay.

- [ ] **Step 1: Viết test hỏng**

```js
test('projects page: filters, cards and modal data come from one block', () => {
  const r = routeFor('/src/du-an', 200);
  const sd = siteData(r, DEFAULT);
  assert.deepEqual(Object.keys(sd.projects), ['studio', 'pdfpro', 'quan-ly-van-ban-den', 'videodl', 'portfolio', 'datacleaner']);
  const d = structuredClone(DEFAULT);
  const pb = d.pages['du-an'].blocks.find(b => b.type === 'projects');
  pb.items[0].detail.features = ['<img src=x onerror=alert(1)>'];
  const html = renderHtml(readPage('src/du-an.html'), r, d);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('\\u003cimg src=x'));
  assert.equal([...html.matchAll(/data-action="project"/g)].length, pb.items.filter(i => !i.hidden).length);
});
test('home.js holds no project or article text', () => {
  const js = readFileSync(pub + 'js/home.js', 'utf8');
  assert.ok(!js.includes('PROJECTS_DATA = {') && !js.includes('ARTICLES_DATA = {') && !js.includes('Studio Xử Lý Ảnh Toàn Diện'));
});
```

- [ ] **Step 2:** → FAIL. **Step 3:** Sửa bố cục tĩnh như Task 7, Step 3, và so bố cục. **Step 4:** Viết template, dữ liệu và phần sửa `home.js`. Thẻ dự án mang `data-category` từ trường nhóm lọc; nút lọc dựng từ `filters` của khối. **Step 5:** `--check`, ghi; `node --test tests/` → PASS (test thứ hai cần cả Task 10 mới qua; tới đây đánh dấu bỏ qua tạm bằng `{ todo: 'Task 10' }`).
- [ ] **Step 6: Kiểm trên trình duyệt:** 4 nút lọc ẩn, hiện đúng thẻ; mở cả 6 cửa sổ dự án, kiểm chữ khớp bản cũ; `#du-an/pdfpro` mở thẳng cửa sổ; so bố cục 2 cỡ.
- [ ] **Step 7: Điểm dừng.**

### Task 10: Dịch vụ, Ghi chú, Liên hệ

**Files:** `src/render/blocks.js` (`resources`, `articles`, `faq`, `contactForm`; `cards` dùng lại), `src/render/page.js` (`articles` trong `siteData`, vùng `c:modals` của Ghi chú), `content/default.json`, `public/src/dich-vu.html`, `public/src/goc-chia-se.html`, `public/src/lien-he.html`, `public/js/home.js` (bỏ `ARTICLES_DATA`; đoạn bài viết dựng bằng `textContent`). Test: `tests/render.test.mjs`.

- [ ] **Step 1: Viết test hỏng**

```js
test('contact topics and resource prefill come from the data', () => {
  const d = structuredClone(DEFAULT);
  const form = d.pages['lien-he'].blocks.find(b => b.type === 'contactForm');
  form.topics = ['Chủ đề A', 'Chủ đề <B>'];
  const html = renderHtml(readPage('src/lien-he.html'), routeFor('/src/lien-he', 200), d);
  assert.deepEqual([...html.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map(m => m[1]).filter(Boolean), ['Chủ đề A', 'Chủ đề &lt;B&gt;']);
  for (const id of ['quick-contact-form', 'contact-name', 'contact-email', 'contact-topic', 'contact-message', 'contact-turnstile', 'contact-success-box', 'faq-accordion'])
    assert.ok(html.includes(`id="${id}"`), id);
});
test('articles: one card and one modal entry per visible article', () => {
  const sd = siteData(routeFor('/src/goc-chia-se', 200), DEFAULT);
  assert.deepEqual(Object.keys(sd.articles), ['theo_doi_van_ban_den', 'cloudflare_pages', 'excel_automation']);
});
```

- [ ] **Step 2:** → FAIL. **Step 3:** Sửa bố cục tĩnh 3 trang như Task 7, Step 3, và so bố cục. Ô chọn chủ đề: nếu đang có một dòng trống "chọn chủ đề", giữ nó ngoài danh sách `topics`. **Step 4:** Viết template và dữ liệu. Nhãn ô, chữ gợi ý, nhãn nút gửi, hộp báo thành công (phần chữ tĩnh) đều thành trường của `contactForm`. **Step 5:** `--check`, ghi; bỏ `todo` ở Task 9; `node --test tests/` → PASS.
- [ ] **Step 6: Kiểm trên trình duyệt:**
  - 4 câu hỏi mở, đóng;
  - nút "Nhận mẫu" chuyển sang Liên hệ và điền sẵn chủ đề (cả 3 mẫu);
  - mở 3 bài viết, `#ghi-chu/cloudflare_pages` mở thẳng;
  - gửi form với `fetch` giả trả `{success:true}`: hộp thành công hiện. Không gửi Telegram thật, không mở mailto;
  - so bố cục 3 trang × 2 cỡ.
- [ ] **Step 7: Điểm dừng.**

### Task 11: Worker dựng trang, sitemap, `run_worker_first`

**Files:**
- Create: `src/render/sitemap.js`
- Modify: `src/index.js`, `wrangler.jsonc` (`run_worker_first`), `content/default.json` (`updatedAt` ở `pages.home` và từng công cụ, lấy theo `public/sitemap.xml` hiện nay)
- Delete: `public/sitemap.xml` (Worker trả `/sitemap.xml`)
- Test: `tests/worker-pages.test.mjs`

**Interfaces:**
- Consumes: `renderHtml`, `routeFor`, `loadContent`.
- Produces: `sitemapXml(data): string`.

- [ ] **Step 1: Viết test hỏng**

```js
// env(kv): ASSETS giả đọc tệp trong public/ như Cloudflare phục vụ (thư mục thiếu '/' → 307, không có tệp → 404.html mã 404,
// có If-None-Match → 304), gắn header 'x-test-asset: 1', và nhớ phản hồi cuối cùng ở env.last; CONTENT giả trả kv.content
test('pages are rebuilt from KV content', async () => {
  const d = structuredClone(DEFAULT); d.site.header.brand = 'Tên Mới';
  const res = await worker.fetch(new Request('https://manh.info.vn/home'), env({ content: { version: 2, data: d } }));
  assert.equal(res.status, 200);
  assert.ok((await res.text()).includes('Tên Mới'));
  assert.equal(res.headers.get('etag'), null);
  assert.equal(res.headers.get('x-test-asset'), '1'); // các header khác của phản hồi tài sản được giữ
});
test('non-html, redirects, 304 and HEAD pass through untouched', async () => {
  for (const [path, init] of [['/js/main.js', {}], ['/tools/pdf-pro', {}], ['/home', { method: 'HEAD' }]]) {
    const e = env(), res = await worker.fetch(new Request('https://manh.info.vn' + path, init), e);
    assert.equal(res, e.last, path); // đúng phản hồi của ASSETS, không dựng lại
  }
  // If-None-Match bị bỏ trước khi hỏi ASSETS: trang dựng từ KV không được trả 304 theo bản tài sản
  const res = await worker.fetch(new Request('https://manh.info.vn/home', { headers: { 'If-None-Match': '"x"' } }), env());
  assert.equal(res.status, 200);
});
test('unknown path gets the rebuilt 404 page with status 404', async () => {
  const d = structuredClone(DEFAULT); d.site.notFound.title = 'Lạc rồi';
  const res = await worker.fetch(new Request('https://manh.info.vn/khong-co'), env({ content: { version: 2, data: d } }));
  assert.equal(res.status, 404);
  assert.ok((await res.text()).includes('Lạc rồi'));
});
test('sitemap lists home, visible in-site tools and the guide', async () => {
  const xml = sitemapXml(DEFAULT);
  assert.deepEqual([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]), [
    'https://manh.info.vn/home', 'https://manh.info.vn/tools/studio-xu-ly-anh-pro/', 'https://manh.info.vn/tools/ho-tro-tai/',
    'https://manh.info.vn/tools/pdf-pro/', 'https://manh.info.vn/tools/tien-ich-tra-cuu-vbhc/', 'https://manh.info.vn/src/huong-dan-su-dung']);
  assert.ok(xml.includes('<lastmod>2026-12-22</lastmod>'));
});
```

Có thêm 2 test trong tệp: các route `/api/contact`, `/studio-xu-ly-anh-pro`, `/huong-dan-su-dung` vẫn chạy như cũ (các test trong `contact.test.mjs` vẫn qua); và yêu cầu GET `/` (index.html) được trả nguyên.

- [ ] **Step 2:** → FAIL.
- [ ] **Step 3: Viết code.**
  - Chỉ dựng lại khi đủ 3 điều kiện: GET; phản hồi có mã 200, hoặc 404 khi có route 404; `content-type` là `text/html`. Khi dựng lại, giữ các header khác, bỏ `etag` và `content-length`.
  - Khi trình duyệt gửi `If-None-Match`, Worker bỏ header này trước khi hỏi `ASSETS`. Lý do: trang dựng từ KV khác bản tài sản, nên mã 304 của tài sản không còn đúng.
  - `/sitemap.xml` trả `application/xml; charset=utf-8`.
  - `run_worker_first`: `["/*", "!/js/*", "!/css/*", "!/og/*", "!/favicon.svg", "!/robots.txt"]`. Nếu `wrangler dev` báo không hiểu dấu `!`, dùng danh sách: `/home`, `/home.html`, `/404.html`, `/src/*`, `/tools/*`, `/sitemap.xml`, `/api/*` và 4 đường dẫn chuyển hướng cũ. Khi đó ghi một dòng `shortcut:` trong `wrangler.jsonc`: trang 404 của địa chỉ lạ là bản tĩnh, cập nhật khi chạy `sync-static`.
  - Sửa chú thích đầu `src/index.js` và `public/robots.txt` nếu nó trỏ tới sitemap.
- [ ] **Step 4:** `node --test tests/` → PASS.
- [ ] **Step 5:** Khởi động lại `wrangler dev`: dừng task `be0vajic9`, chạy lại lệnh cũ ở chế độ nền. Kiểm bằng `curl -s -o /dev/null -w "%{http_code} %{content_type}\n"` cho các đường dẫn `/home`, `/src/du-an`, `/tools/pdf-pro/`, `/khong-co`, `/sitemap.xml`, `/js/main.js`, `/`. Kết quả đúng: `200 text/html`, `200 text/html`, `200 text/html`, `404 text/html`, `200 application/xml`, `200 …javascript`, `200 text/html`. Thêm `curl -sI /home`: header CSP vẫn có.
- [ ] **Step 6: Điểm dừng.**

### Task 12: Kiểm toàn bộ trước khi xin deploy

- [ ] **Step 1:** `node --test tests/` → tất cả qua. `node scripts/sync-static.mjs --check` → không có tệp nào sẽ đổi.
- [ ] **Step 2:** Chụp lại bố cục mọi trang trong danh sách Task 2, Step 5, ở 2 cỡ; so với `before` → không lệch. Chụp thêm `/home` ở giao diện tối (đặt `site-theme=dark` trong localStorage rồi tải lại), xem mắt thường không có chỗ vỡ.
- [ ] **Step 3:** `read_console_messages` ở từng trang → không có lỗi mới.
- [ ] **Step 4:** Thử dữ liệu lạ tại chỗ:
  - tạm sửa `content/default.json` (đổi tên một dự án thành `<b>x</b> **đậm**`, ẩn công cụ PDF Pro);
  - xem trên `wrangler dev`: chữ hiện đúng, nút PDF Pro không còn, `/home#pdf-pro` mở trang Giới thiệu;
  - trả `default.json` về bản cũ, kiểm bằng `git diff --stat content/` để chắc đã trả hết.
- [ ] **Step 5: Báo cáo cho chủ website**, gồm:
  - kết quả test;
  - danh sách tệp đổi;
  - những lần dùng `--force`;
  - chỗ còn lệch bố cục (nếu có).

  Sau đó hỏi có commit, push và deploy không. Chưa có câu trả lời "có" thì không làm.
