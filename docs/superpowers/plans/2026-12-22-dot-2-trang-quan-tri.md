# Đợt 2: trang quản trị, API lưu, Cloudflare Access — kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chủ website mở `manh.info.vn/admin`, sửa mọi phần (thanh trên, menu Công cụ, chân trang, Mời cà phê, 404, tiêu đề/mô tả trang, khối của 7 trang mục), bấm Lưu (hoặc Ctrl+S) thì web đổi sau khoảng 1 phút; chỉ chủ website vào được.

**Architecture:** Worker thêm 2 lối: `/admin` (trả `public/admin/index.html`) và `/api/admin/content` (GET đọc, PUT lưu), cả hai qua một hàm kiểm tra JWT của Cloudflare Access. Bản lưu nằm ở KV `CONTENT` (`content`, `history:<savedAt>`, `history-index`), đợt 1 đã đọc sẵn khóa `content`. Form trong `public/js/admin.js` dựng từ mô tả trường (`schema`) do API trả về, nên chỉ có một nguồn mô tả là `src/render/blocks.js` + `src/admin/schema.js`.

**Tech Stack:** Cloudflare Worker (JS module), KV, Cloudflare Access (Zero Trust), WebCrypto (RS256), JS thuần trong trình duyệt, Tailwind dựng sẵn, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-22-trang-quan-tri-noi-dung-design.md` (mục 5, 6.1, 6.3, 6.4, 5.8 ý 2, 4, 6; mục 12 đợt 2).

## Global Constraints

- Không script nội tuyến, không `onclick=` (CSP `script-src 'self'`): `admin.js` là tệp riêng, gắn sự kiện bằng `addEventListener`.
- Mọi chữ người sửa nhập được escape khi dựng trang (đã có ở `src/render/*`); form trong trang quản trị gán bằng `.value` / `textContent`, không `innerHTML` với dữ liệu.
- Liên kết chỉ nhận `https://`, `mailto:`, `#…` hoặc đường dẫn trong site (bắt đầu `/`, không `//`, không `/\`): đúng quy tắc `safeHref` trong `src/render/util.js`.
- API chỉ nhận JSON ≤ 512 KB, `Origin` là chính site; mọi trả lời `/admin*` và `/api/admin/*` có `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Robots-Tag: noindex`.
- Thiếu `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` hoặc `ADMIN_EMAIL`, hay JWT sai → 403.
- Mỗi lần lưu: 3 lượt ghi KV (`history:<savedAt>`, `history-index`, `content`), thêm 1 lượt xóa khi lịch sử quá 20 bản.
- Gửi Telegram lỗi không làm hỏng việc lưu; lưu bằng đăng nhập thử trên máy (`ADMIN_DEV_EMAIL`) không gửi Telegram.
- Không thêm thư viện. Chữ trên giao diện bằng tiếng Việt.
- Không sửa `public/index.html`. Chạy `node scripts/sync-static.mjs --check` sạch sau mỗi task chạm vào `src/render/`.

## Review Focus

1. Hai tab cùng sửa: tab lưu sau phải gặp 409, không ghi đè (test ở Task 4).
2. Dữ liệu lưu có ô mà hàm dựng không biết, hoặc sai kiểu (chuỗi `"false"` ở ô bật/tắt): phải bị chặn khi lưu (Task 1, Task 2).
3. Khóa ký của Access đổi (kid mới): Worker tải lại danh sách khóa một lần rồi mới từ chối (Task 3).
4. Trang quản trị trên điện thoại 375 px: mọi nút bấm được, không tràn ngang (kiểm trên trình duyệt ở Task 5).
5. Xóa công cụ đang được dự án liên kết: hỏi lại và gỡ liên kết ở dự án, không để nút trỏ vào `/home#<mã đã xóa>` (Task 5).

## Ruling trước khi làm (cần chủ website biết)

- **Xem trước** dời sang đợt 3 cùng ý 7 (xem trước theo cỡ màn hình): một khung xem trước làm 2 lần là phí. Đợt 2 lưu thẳng; lưu nhầm thì sửa lại và lưu tiếp, mọi bản lưu nằm trong `history:*` để đợt 3 khôi phục.
- **Ctrl+S** ở đợt 2 mở hộp xác nhận "Lưu N thay đổi?"; đợt 3 thay bằng cửa sổ xem từng thay đổi + ghi chú (ý 3).
- **Kiểm tra khi lưu** chỉ làm ở Worker (trả danh sách lỗi, trang quản trị hiện và nhảy tới ô lỗi); trình duyệt chỉ chặn những gì ô nhập tự làm được (`maxlength`, `required`). Một bộ luật thay cho hai bản phải giữ khớp nhau.
- **Đăng nhập thử trên máy:** biến `ADMIN_DEV_EMAIL` chỉ có tác dụng khi địa chỉ là `127.0.0.1` hoặc `localhost`; truyền bằng `wrangler dev --var`, không ghi vào tệp.

---

### Task 1: Mô tả trường cho mọi phần + kiểm tra hình dạng dữ liệu

**Files:**
- Create: `src/admin/schema.js`, `src/render/icon-names.json`, `tests/admin-schema.test.mjs`
- Modify: `scripts/lucide-subset.mjs` (ghi thêm `src/render/icon-names.json`), `tests/render.test.mjs` (test "block fields describe the default content exactly" chuyển sang dùng `shapeProblems`)

**Interfaces:**
- Produces:
  - `SITE_FIELDS`: `{ header, tool, footer, coffee, notFound, meta }`, mỗi cái là mảng field `{ name, kind, fields?, label? }` cùng kiểu với `BLOCK_TYPES[type].fields`. `header` gồm `nav` (list: key, label, icon, hidden) và `toolsMenu` (group: label, icon, after). `tool`: key, name, desc, icon, href, open, hidden, updatedAt. `meta`: title, description, imageAlt.
  - Kiểu mới `choice` (field có `options: [...]`) cho `tool.open` (`frame`, `tab`) và `toolsMenu.after` (7 mã trang mục).
  - `LABELS`: tên ô → nhãn tiếng Việt (`title: 'Tiêu đề'`, `desc: 'Mô tả'`, …); field có `label` riêng thì dùng `label`.
  - `schema()` → `{ blocks: { [type]: { label, fields } }, site: SITE_FIELDS, labels: LABELS, choices: { icons, svgIcons, accents, illustrations, widths: [4,5,6,7,8,12], sections: SECTION_KEYS } }` (JSON được, không có hàm).
  - `shapeProblems(data) → string[]`: luật của test hiện có (ô không khai báo, sai kiểu theo `kind`), áp cho `site.header`, `site.tools[]`, `site.footer`, `site.coffee`, `site.notFound`, `pages.*.meta` và khối mọi trang; mục list có thể có `hidden`; `pages.*.updatedAt` được phép.

- [ ] **Step 1: Viết test hỏng** `tests/admin-schema.test.mjs`:
  - `shapeProblems(DEFAULT)` deep-equal `[]`.
  - Thêm `site.footer.la = 'x'` → có `'footer.la: no field'`; `site.tools[0].hidden = 'false'` → có dòng chứa `tools[].hidden: bool but string`.
  - `JSON.parse(JSON.stringify(schema()))` deep-equal `schema()`; `Object.keys(schema().blocks)` deep-equal `Object.keys(BLOCK_TYPES)`.
  - Mọi `name` của field (đi sâu vào `fields`) có nhãn: `f.label || LABELS[f.name]` khác rỗng (field list chữ thuần không tên thì bỏ qua).
  - `icon-names.json` trùng danh sách tên icon trong `public/js/vendor/lucide.min.js` (đọc bằng cách tìm khóa của bảng icon trong tệp).
- [ ] **Step 2:** `node --test tests/admin-schema.test.mjs` → FAIL (không có `src/admin/schema.js`).
- [ ] **Step 3:** Viết `src/admin/schema.js`; chạy `node scripts/lucide-subset.mjs` để có `icon-names.json` (vendor không đổi: `git diff --stat public/js/vendor` rỗng). Test cũ trong `render.test.mjs` gọi `shapeProblems(DEFAULT)` thay cho bản `walk` riêng.
- [ ] **Step 4:** `node --test tests/` → toàn bộ PASS; `node scripts/sync-static.mjs --check` → "mọi tệp đã khớp default.json".

### Task 2: Luật kiểm tra khi lưu

**Files:**
- Create: `src/admin/validate.js`, `tests/admin-validate.test.mjs`

**Interfaces:**
- Consumes: `shapeProblems`, `schema().choices` (Task 1); `isContent`, `SECTION_KEYS` (`src/content.js`).
- Produces: `validate(data) → { path: string, msg: string }[]` (rỗng là hợp lệ; `path` dạng `pages.du-an.blocks.0.items.2.title`, `site.tools.3.key` để trang quản trị tìm ô); `framePaths(data) → string[]` (đường dẫn các công cụ mở trong khung, chưa ẩn).

Luật (msg tiếng Việt):
- `!isContent(data)` → một lỗi `path: ''`, dừng. Mỗi dòng của `shapeProblems` → một lỗi.
- `meta.title` ≤ 70 ký tự, `meta.description` ≤ 200, ô `text`/`rich` khác ≤ 5000.
- Ô `href`: rỗng hoặc `safeHref(v) === v`.
- Ô `icon`: `svg:<tên trong SVGS>` hoặc tên trong `icon-names.json`. `accent` ∈ ACCENTS, `illustration` ∈ ILLUSTRATIONS ∪ PICTURES, `width` ∈ 4,5,6,7,8,12 (khối trong Cột ghép không cần width).
- Mỗi trang tối đa 1 khối mỗi loại `projects`, `articles`, `contactForm`, `faq` (tính cả khối trong Cột ghép); mã khối trong một trang không trùng, dạng `^[a-z0-9_-]{1,40}$`; mã dự án/bài viết trong một khối không trùng, cùng dạng.
- `site.header.nav`: đúng 7 mã của SECTION_KEYS, mỗi mã một lần.
- `site.tools[]`: `key` dạng `^[a-z0-9-]{1,40}$`, không trùng nhau, không trùng SECTION_KEYS, khác `top`; `open` ∈ `frame`, `tab`; `frame` → `href` là đường dẫn trong site; `tab` → `https://` hoặc đường dẫn trong site.
- `site.coffee`: `price` số nguyên 1.000–10.000.000; `account` `^\d{6,20}$`; `bankCode` `^[A-Z0-9]{2,12}$`; `cups` 1–6 số nguyên 1–99.

- [ ] **Step 1: Viết test hỏng**: `validate(DEFAULT)` → `[]`; mỗi luật một ca sai trên bản `structuredClone(DEFAULT)` và kiểm `path` đúng: href `javascript:alert(1)` ở nút hồ sơ, href `//evil.com`, tool key `du-an`, tool key `top`, 2 tool cùng key, 2 khối `faq` ở trang `lien-he`, meta title 71 ký tự, icon `khong-co`, nav thiếu `lien-he`, tool `frame` với `https://example.com`, `account: '09abc'`, `price: 0`. Chữ `<script>` trong một ô text **không** là lỗi (hàm dựng escape). `framePaths(DEFAULT)` deep-equal 4 đường dẫn `/tools/…/` hiện có.
- [ ] **Step 2:** `node --test tests/admin-validate.test.mjs` → FAIL.
- [ ] **Step 3:** Viết `src/admin/validate.js` (đi theo `schema()` giống `shapeProblems`, gom lỗi theo `path`).
- [ ] **Step 4:** `node --test tests/` → PASS.

### Task 3: Kiểm tra đăng nhập Cloudflare Access

**Files:**
- Create: `src/admin/access.js`, `tests/admin-access.test.mjs`

**Interfaces:**
- Produces: `adminEmail(request, env) → Promise<{ email, dev } | null>`.
  - Có `env.ADMIN_DEV_EMAIL` và hostname là `127.0.0.1`/`localhost` → `{ email: ADMIN_DEV_EMAIL, dev: true }`.
  - Ngược lại cần đủ `ACCESS_TEAM_DOMAIN` (dạng `ten.cloudflareaccess.com`), `ACCESS_AUD`, `ADMIN_EMAIL`; JWT ở header `Cf-Access-Jwt-Assertion`; khóa từ `https://<team>/cdn-cgi/access/certs` (`{ keys: [jwk có kid] }`), nhớ trong isolate 10 phút, gặp `kid` lạ thì tải lại 1 lần.
  - Đạt khi: `alg` RS256, chữ ký đúng (`crypto.subtle.verify('RSASSA-PKCS1-v1_5', …)`), `aud` (chuỗi hoặc mảng) có `ACCESS_AUD`, `iss === 'https://' + team`, `exp` > bây giờ, `nbf` ≤ bây giờ + 60 giây, `email` (không phân biệt hoa thường) bằng `ADMIN_EMAIL`. Lỗi mạng hay JWT hỏng → `null`, không ném lỗi.

- [ ] **Step 1: Viết test hỏng**: tạo cặp khóa RSA bằng `crypto.subtle.generateKey`, hàm `sign(payload, {kid})` ký JWT; thay `globalThis.fetch` trả `{ keys: [jwk] }` cho đúng URL certs và đếm số lần gọi. Ca: JWT đúng → `{ email, dev: false }`; sai `aud`, hết hạn, sai email, sửa 1 ký tự chữ ký, `alg: 'none'`, không có header, thiếu `ACCESS_AUD` → `null`; `kid` mới sau khi đã nhớ khóa cũ → tải lại (fetch gọi lần 2) rồi đạt; `ADMIN_DEV_EMAIL` với `http://127.0.0.1:8787/admin` → `{ dev: true }`, với `https://manh.info.vn/admin` → `null` (không có JWT).
- [ ] **Step 2:** `node --test tests/admin-access.test.mjs` → FAIL.
- [ ] **Step 3:** Viết `src/admin/access.js`.
- [ ] **Step 4:** `node --test tests/` → PASS.

### Task 4: API lưu, lịch sử, Telegram, đường vào /admin

**Files:**
- Create: `src/admin/api.js`, `tests/admin-api.test.mjs`, `tests/fixtures/fake-env.mjs` (ASSETS giả lấy ra từ `tests/worker-pages.test.mjs` + KV giả trong bộ nhớ có `get(key, 'json')`, `put`, `delete`)
- Modify: `src/index.js` (gọi `handleAdmin` trước mọi lối khác; tách `sendTelegram(env, text) → Promise<boolean>` ra từ form liên hệ để dùng chung), `tests/worker-pages.test.mjs` (dùng fake-env), `wrangler.jsonc` (`kv_namespaces` `CONTENT`), `public/robots.txt` (`Disallow: /admin`)

**Interfaces:**
- Consumes: `adminEmail` (Task 3), `validate`, `framePaths` (Task 2), `schema` (Task 1), `loadContent`/`isContent`/`DEFAULT` (`src/content.js`).
- Produces: `handleAdmin(request, env, ctx) → Promise<Response | null>` (`null` khi đường dẫn không thuộc `/admin*` hay `/api/admin/*`); `changedPaths(a, b) → string[]` (đường dẫn các lá khác nhau, dùng lại ở đợt 3).

Hành vi:
- Không qua `adminEmail` → 403 `{ error: 'Không có quyền vào trang quản trị.' }` cho API, chữ thường cho `/admin`.
- `GET /admin` hoặc `/admin/` → `ASSETS` `/admin/` (tức `public/admin/index.html`), thêm 3 header ở Global Constraints. Đường dẫn khác dưới `/admin` → 404.
- `GET /api/admin/content` → `{ version, savedAt, data, schema: schema() }`; KV trống hoặc hỏng → `version: 'default'`, `data: DEFAULT`, `savedAt: null`.
- `PUT /api/admin/content` với `{ version, data }`:
  - `Origin` khác site hoặc thiếu → 403; quá 512 KB (theo `Content-Length` và sau khi đọc) → 413; không phải JSON → 400.
  - `version` khác bản đang lưu → 409 `{ error: 'Nội dung đã đổi ở tab khác…' }`.
  - `validate(data)` có lỗi, hoặc một `framePaths` mà `ASSETS` không trả 200 → 400 `{ problems }` (lỗi đường dẫn có `path` của công cụ, msg "Trang chưa có trên web").
  - Ghi theo thứ tự `history:<savedAt>` = `{ savedAt, email, data }` → `history-index` (mới nhất đầu, tối đa 20; khóa rơi ra bị xóa) → `content` = `{ version: crypto.randomUUID(), savedAt, data }`; trả `{ version, savedAt }`. `shortcut:` hai lần lưu cùng lúc vẫn có thể lọt qua kiểm tra version (KV không có giao dịch); một người sửa thì đủ, nhiều người thì chuyển sang Durable Object.
  - `ctx.waitUntil(sendTelegram(…))` trừ khi `dev`: dòng giờ Việt Nam, email, số chỗ thay đổi (`changedPaths`); thêm dòng cảnh báo `⚠️ Mời cà phê – <ô>: <cũ> → <mới>` cho mỗi ô `price`, `bankCode`, `account`, `holder` đổi.

- [ ] **Step 1: Viết test hỏng** `tests/admin-api.test.mjs` (gọi `worker.fetch` với env giả, `ctx = { waitUntil: (p) => waits.push(p) }`):
  - Không JWT: `/admin` và `GET /api/admin/content` → 403; `/admin` không lộ HTML.
  - `ADMIN_DEV_EMAIL` trên `http://127.0.0.1/`: `GET /api/admin/content` → 200, `version: 'default'`, có `schema.blocks.projects`, header `cache-control: no-store`; `GET /admin` → 200 HTML có `id="admin-app"`.
  - PUT đúng (đổi `site.header.tagline`) → 200; KV `content.data` có tagline mới; `history-index` dài 1; `GET /home` chứa tagline mới.
  - PUT với `version` cũ → 409, KV không đổi. PUT thân 600 KB → 413. PUT `Origin: https://evil.com` → 403. PUT href `javascript:` → 400, `problems[0].path` đúng. PUT công cụ `frame` trỏ `/tools/khong-co/` → 400.
  - 21 lần lưu liên tiếp → `history-index` dài 20, khóa cũ nhất bị xóa khỏi KV.
  - Đăng nhập thật (JWT giả của Task 3) + đổi `coffee.account` → một tin Telegram (fetch giả tới `api.telegram.org`) có `0973032890 →`; fetch Telegram ném lỗi → vẫn 200. Đăng nhập thử → không gọi Telegram.
- [ ] **Step 2:** `node --test tests/admin-api.test.mjs` → FAIL.
- [ ] **Step 3:** Viết `src/admin/api.js`, nối vào `src/index.js`, tách `sendTelegram` (test `tests/contact.test.mjs` vẫn PASS), thêm KV vào `wrangler.jsonc`, `Disallow: /admin` vào robots.
- [ ] **Step 4:** `node --test tests/` → PASS; `wrangler dev` khởi động được với `kv_namespaces` mới (nếu wrangler 4.176 đòi `id`, ghi Ruling và dùng id thật do chủ website tạo, chạy trên máy với `--local`).

### Task 5: Trang quản trị

**Files:**
- Create: `public/admin/index.html`, `public/js/admin.js`
- Modify: `tailwind.config.js` (thêm 2 tệp trên vào `content`), `public/css/tailwind.css` (dựng lại bằng tailwindcss 3.4.17 có sẵn trong npx cache), `tests/csp.test.mjs` nếu nó liệt kê trang

**Interfaces:**
- Consumes: `GET`/`PUT /api/admin/content` (Task 4), `schema()` (Task 1), `problems[].path` (Task 2).

Giao diện (mục 6.3 của spec):
- Cột trái (trên điện thoại là thanh chọn trên cùng): Thanh trên, Menu Công cụ, Chân trang, Mời cà phê, Trang 404, Trang chủ (tiêu đề, mô tả), 7 trang mục (nhãn lấy từ `nav`).
- Form dựng từ field: `text` → ô một dòng (dài hơn 80 ký tự thì ô nhiều dòng), `rich` → ô nhiều dòng (nhắc `**chữ**` là in đậm), `number`, `bool` → hộp tích, `icon`/`accent`/`illustration`/`choice` → hộp chọn, `href` → ô có gợi ý quy tắc, `group` → khung con, `list` → các mục với Thêm, Nhân bản, Lên, Xuống, Xóa (hỏi lại); list chữ thuần → mỗi mục một ô; `blocks` (Cột ghép) → danh sách khối lồng một tầng. Mỗi ô có `data-path` khớp `path` của `validate`.
- Trang mục: tiêu đề + mô tả trang; danh sách khối (loại, dòng tóm tắt, độ rộng, Sửa, Ẩn/Hiện, Lên, Xuống, Nhân bản, Xóa); **Thêm khối** chọn loại → khối rỗng (`''`, `[]`, `false`, `{}` theo field) có mã mới, đặt dưới khối đang mở hoặc cuối trang; loại đã đủ 1 khối/trang thì mờ.
- Thanh trên: 7 mục chỉ sửa nhãn, biểu tượng, ẩn/hiện, thứ tự (không thêm/xóa, không sửa mã).
- Menu Công cụ: danh sách công cụ với Thêm, Sửa, Ẩn/Hiện, Lên, Xuống, Xóa. Xóa công cụ mà một dự án đang trỏ `/home#<mã>` → hỏi lại và bỏ `link` của dự án đó.
- Trong form một dự án: nút **Đưa vào menu Công cụ** → hỏi đường dẫn trang (mặc định `/tools/<mã dự án>/`) → thêm công cụ `{ key: mã dự án, name: title, desc: desc, icon: detailIcon || 'wrench', href, open: 'frame', hidden: false }` cuối menu và đặt `link = { label: 'Mở công cụ', href: '/home#<mã>' }` (thẻ dự án đã mở link bằng `target="_top"`).
- Nhân bản khối/mục: mã mới (`<mã>-2`, `-3`… cho tới khi không trùng).
- **Lưu** (nút ở thanh dưới cố định + Ctrl+S): hỏi "Lưu N thay đổi?" (N = số lá khác bản đã tải); nếu `coffee.account` đổi thì bắt gõ lại số mới, sai thì không lưu. 400 → khung danh sách lỗi, bấm một dòng thì mở đúng phần và focus ô `data-path`. 409 → báo "Nội dung đã đổi ở tab khác" kèm nút Tải lại. 200 → "Đã lưu, web đổi trong khoảng 1 phút", xóa nháp.
- Nháp trên máy (ý 2): mỗi lần sửa (chậm 500 ms) ghi `localStorage['admin-draft'] = { version, data, at }`; mở trang thấy nháp khác bản trên web → hỏi "Khôi phục bản đang sửa dở (lúc …)?", nói thêm nếu `version` khác. Còn thay đổi chưa lưu mà rời trang → `beforeunload` cảnh báo.

- [ ] **Step 1:** Viết `public/admin/index.html` (khung, `<div id="admin-app">`, nạp `/js/admin.js` bằng `defer`) và `public/js/admin.js`; thêm vào `tailwind.config.js`, dựng lại CSS.
- [ ] **Step 2:** Dừng máy chủ 8787 của tôi (`brgf2oa25`), chạy lại `wrangler dev --port 8787 --ip 127.0.0.1 --var ADMIN_DEV_EMAIL:dev@local`.
- [ ] **Step 3: Kiểm trên trình duyệt** (1280 và 375 px), mỗi ý ra kết quả thấy được:
  - Đổi dòng phụ thanh trên → Lưu → `/home` hiện chữ mới.
  - Trang Giới thiệu: thêm khối Văn bản, đưa lên đầu, độ rộng 6, ẩn một khối → trang đúng thứ tự, khối ẩn không hiện; lọc dự án, cửa sổ chi tiết, câu hỏi, form liên hệ vẫn chạy.
  - Ẩn mục "Hành trình" trên thanh trên → menu không còn mục đó.
  - Dự án mới + Đưa vào menu Công cụ với `/tools/pdf-pro/` → menu Công cụ có mục mới, `/home#<mã>` mở PDF Pro trong khung, nút trên thẻ dự án chạy. Đường dẫn `/tools/khong-co/` → lỗi "Trang chưa có trên web", bấm lỗi nhảy tới ô.
  - Href `javascript:alert(1)` → bị chặn; tiêu đề `<b>x</b>` hiện như chữ.
  - Sửa rồi tải lại trang → được hỏi khôi phục nháp; lưu xong tải lại → không hỏi.
  - Ctrl+S mở hộp xác nhận. Hai tab: tab 2 lưu sau → báo đã đổi ở tab khác.
  - Đổi số tài khoản Mời cà phê → phải gõ lại; gõ sai → không lưu.
  - Console không có lỗi mới.
- [ ] **Step 4:** Xóa bản lưu thử trên máy: `wrangler kv key delete content --binding CONTENT --local` (và các khóa `history*`), `/home` trở lại như cũ; `node --test tests/` PASS; `sync --check` sạch; 33 ảnh bố cục khớp (CSS vừa dựng lại).

### Task 6: Hướng dẫn đưa lên web + bản chạy thử qt/

**Files:**
- Create: `docs/huong-dan-trang-quan-tri.md`
- Modify: `src/index.js` (chú thích đầu tệp: 3 biến mới), `qt/` (chép lại như đợt 1, giữ `qt/wrangler.jsonc` tên `manhinfovn-qt`)

Nội dung hướng dẫn, từng bước chủ website tự làm:
1. Tạo KV: `npx wrangler kv namespace create CONTENT`, dán `id` vào `wrangler.jsonc`.
2. Zero Trust → Access → Applications → Self-hosted: tên miền `manh.info.vn`, đường dẫn `admin` và `api/admin`; policy Allow, Include: Emails = email của chủ website; đăng nhập bằng mã gửi qua email (One-time PIN). Chép **Application Audience (AUD) Tag** và **team domain**.
3. `npx wrangler secret put ACCESS_TEAM_DOMAIN`, `… ACCESS_AUD`, `… ADMIN_EMAIL`.
4. Deploy, mở `manh.info.vn/admin`, đăng nhập, sửa thử một chữ, lưu, chờ 1 phút.
5. Lưu ý: số tài khoản Mời cà phê sửa được ở đây, nên hộp thư dùng đăng nhập Access phải là hộp thư riêng có bật xác minh 2 bước; Facebook/Zalo có thể giữ bản xem trước cũ của link một thời gian.

- [ ] **Step 1:** Viết hướng dẫn; chép `qt/`; `cd qt && node --test tests/` PASS.
- [ ] **Step 2:** Tự review cả đợt (không có subagent khi chưa được cho phép) theo `requesting-code-review/code-reviewer.md`, sửa lỗi nặng bằng test RED→GREEN, ghi ledger.
