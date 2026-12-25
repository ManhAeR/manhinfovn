# Trang quản trị nội dung manh.info.vn — thiết kế

Ngày: 22/12/2026 · Trạng thái: đã làm xong (12/2026). Tài liệu này giữ lại để biết ý định ban đầu; bản làm thật khác vài chỗ (trang chủ ở `/` chứ không phải `/home`, có tải ảnh lên, có sửa tiêu đề trang). Cách dùng hiện nay: `docs/huong-dan-trang-quan-tri.md`.

## 1. Mục đích

Chủ website (MạnhNT) muốn tự sửa **mọi thông tin hiển thị trên website** theo ý mình mà không phải sửa code hay deploy lại:
- thanh trên (cả menu Công cụ), chân trang, tiêu đề và mô tả trang;
- trong 7 trang mục (Giới thiệu, Năng lực, Hành trình, Dự án, Dịch vụ, Ghi chú, Liên hệ): **thêm, sửa, xóa, cập nhật, sắp xếp vị trí các khối**, và thêm, bớt mục trong từng khối;
- menu Công cụ: tự đổi tên, đường dẫn, thứ tự; khi bổ sung dự án mới thì liên kết ngay dự án đó vào menu và mở được trong khung trang chủ (`/home#<mã>`).

Hiện nay mỗi lần đổi nội dung phải sửa tay nhiều file HTML, `public/js/home.js` và `public/js/main.js`
(đổi tên phần mềm Quản lý văn bản đến phải sửa 13 chỗ); bố cục từng trang và danh sách trang mở trong khung trang chủ (`HOME_PAGES`) viết cứng trong code.

## 2. Mục tiêu, không làm, không được xảy ra

**Mục tiêu**
- Trang `manh.info.vn/admin`, chỉ chủ website đăng nhập được, dùng được trên điện thoại.
- Mọi chữ, liên kết, biểu tượng hiển thị trên trang chủ, 7 trang mục, thanh trên, chân trang, cửa sổ Mời cà phê và trang 404 đều sửa được (ngoại lệ ở mục 5.1).
- Mỗi trang mục là một **danh sách khối** có thứ tự: thêm khối (chọn loại), sửa, xóa, ẩn/hiện, đưa lên/xuống, chọn độ rộng.
- Trong khối có danh sách (dự án, bài viết, mốc, câu hỏi, thẻ…): thêm, xóa, đổi thứ tự mục.
- Menu Công cụ: thêm, xóa, ẩn/hiện, đổi tên, mô tả, biểu tượng, đường dẫn, thứ tự; công cụ mở trong khung trang chủ.
- Thêm dự án mới có thể kèm công cụ: một thao tác vừa tạo thẻ dự án vừa thêm vào menu Công cụ.
- Xem trước trước khi lưu; Lưu thì web đổi (chậm nhất khoảng 1 phút); khôi phục 1 trong 20 lần lưu gần nhất.
- Các tiện ích Nhóm A và tính năng Nhóm B ở mục 5.8, 5.9.

**Không làm (lần này)**
- Không sửa nội dung bên trong các công cụ (Studio, PDF Pro, Dữ liệu hành chính, Tải video) và trang Hướng dẫn; không viết công cụ mới từ trang quản trị: trang công cụ phải có sẵn trên web, trang quản trị chỉ liên kết tới nó.
- Không tạo trang mục mới: 7 trang mục cố định, chỉ đổi nhãn, biểu tượng, thứ tự, ẩn/hiện trên menu.
- Không tự thiết kế loại khối mới, màu, kiểu chữ: chỉ dùng các loại khối có sẵn (mục 5.3).
- Không tải ảnh lên: dự án mới chọn 1 trong các hình minh họa có sẵn; ảnh chia sẻ link (`og/*.jpg`) giữ nguyên.
- Không sửa `public/index.html` (trang gốc tạm).
- Một người sửa; không có nhiều tài khoản hay phân quyền.

**Không được xảy ra**
- Người khác sửa được nội dung, kể cả khi gọi thẳng API.
- Chữ nhập vào chạy như HTML/JS (chèn mã độc); đường dẫn `javascript:` hay trang ngoài bị nhúng vào khung trang chủ.
- Web trắng hoặc vỡ khi kho dữ liệu lỗi hay nội dung lưu bị sai.
- Trang trông khác hiện nay khi chưa ai sửa gì.
- Các chức năng đang chạy (lọc dự án, cửa sổ chi tiết, câu hỏi bấm mở, form liên hệ, nút Nhận mẫu, sao chép email, chuyển mục trong khung trang chủ) hỏng khi khối hay mục menu bị đổi chỗ.

## 3. Ràng buộc

- Hạ tầng sẵn có: Cloudflare Worker `manhinfovn` (`src/index.js`) phục vụ `public/`; deploy bằng wrangler, không có bước build, không có package.json.
- Gói miễn phí Cloudflare: Workers 100.000 lượt/ngày; KV 100.000 lượt đọc, 1.000 lượt ghi/ngày, độ trễ đồng bộ tối đa khoảng 60 giây; D1 100.000 dòng ghi/ngày. Không đếm lượt bấm bằng KV (hết lượt ghi).
- Telegram: bot và biến `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` đã có (form liên hệ).
- CSP (`public/_headers`): không chạy script nội tuyến; `frame-src` chỉ cho chính site (và TikTok, Turnstile) → khung trang chủ chỉ mở được trang trong site.
- Biểu tượng Lucide chỉ có 116 icon đang dùng (`scripts/lucide-subset.mjs`); thanh trên dùng SVG vẽ sẵn.
- Giao diện dùng Tailwind dựng sẵn (`public/css/tailwind.css`): khối chỉ dùng class đã có trong tệp này.
- `main.js` chạy trong `<head>` trước khi trang vẽ: danh sách trang của khung phải có sẵn khi nó chạy.
- Test chạy bằng `node --test tests/`.

## 4. Các hướng đã cân nhắc

| Hướng | Ưu | Nhược |
|---|---|---|
| 1. Sửa tệp `content.json` trong Git | Ít việc nhất, có lịch sử Git | Phải deploy mỗi lần sửa, không có form |
| **2. Trang quản trị trên Worker + KV, khóa bằng Cloudflare Access** (đã chọn) | Sửa trên web, thấy kết quả sau ~1 phút, dùng Worker có sẵn | Phải tự làm lịch sử, khôi phục và trình dựng khối |
| 3. CMS dựa trên Git (Decap/Sveltia) | Form có sẵn, lịch sử Git | Cần máy chủ OAuth trung gian và deploy tự động; khó làm sắp xếp khối tự do |

Chủ website chọn hướng 2 (22/12/2026), cho thêm, bớt mục, sắp xếp được khối, sửa được mọi thông tin và menu Công cụ.

## 5. Nội dung sửa được

### 5.1 Nguyên tắc
- Sửa được: mọi chữ hiển thị (tiêu đề, đoạn, nhãn nút, nhãn ô nhập, chữ gợi ý trong ô, tên bộ lọc, lời nhắc khi rê chuột), liên kết, biểu tượng, thứ tự.
- Ngoại lệ: thông báo do JS hiện tạm thời (toast, lỗi form, trạng thái đang gửi); nội dung bên trong các công cụ; nhãn cho trình đọc màn hình lấy theo chữ hiển thị tương ứng, không có ô riêng.
- Chữ thường; xuống dòng được giữ; `**chữ**` thành in đậm. Liên kết là ô riêng, chỉ nhận `https://`, `mailto:` hoặc đường dẫn trong site (bắt đầu bằng `/`, không phải `//`).
- Biểu tượng chọn trong bộ icon có sẵn.

### 5.2 Thuộc tính chung của mọi khối
- Loại khối, mã khối (tự sinh), ẩn/hiện.
- Độ rộng trên máy tính: toàn hàng, 2/3, 1/2, 1/3 (lưới 12 cột như hiện nay). Trên điện thoại luôn toàn hàng.

### 5.3 Thư viện loại khối (lấy từ các phần đang có trên web)

| Loại khối | Nội dung sửa được | Đang có ở |
|---|---|---|
| Tiêu đề trang | Huy hiệu nhỏ, tiêu đề lớn, đoạn mở đầu | đầu mọi trang |
| Hồ sơ | Trạng thái, dòng phụ, lời chào, họ tên, chức danh, đoạn giới thiệu, các nút (nhãn, biểu tượng, đích) | Giới thiệu |
| Địa điểm & email | Nơi ở, dòng mô tả, email, nhãn nút sao chép | Giới thiệu |
| Văn bản | Biểu tượng, tiêu đề, các đoạn | Giới thiệu |
| Lưới thẻ | Tiêu đề khối; thẻ (biểu tượng hoặc emoji, tiêu đề, nhãn, đoạn) | Nguyên tắc, Công cụ hằng ngày, Dịch vụ |
| Chỉ số | Mục (biểu tượng, con số, nhãn, ghi chú) | Năng lực, Giới thiệu |
| Kỹ năng | Nhóm (tiêu đề, biểu tượng) → kỹ năng | Năng lực |
| Dòng thời gian | Mốc (năm, nhãn, tiêu đề, đoạn) | Hành trình |
| Dự án | Nhóm lọc (tên, mã); dự án: nhóm lọc, nhãn, tiêu đề, mô tả ngắn, dòng trạng thái, hình minh họa (chọn), nút (nhãn), chi tiết (nhãn, tiêu đề, mô tả, tính năng[], thẻ[]), **công cụ liên kết** (mục 5.5) | Dự án |
| Bài viết | Bài: mã, chủ đề, ngày, thời gian đọc, tiêu đề, tóm tắt, các đoạn | Ghi chú |
| Mẫu biểu tặng | Tiêu đề, lời dẫn; mẫu (biểu tượng, tiêu đề, đoạn, nhãn nút, chủ đề liên hệ điền sẵn) | Dịch vụ |
| Câu hỏi thường gặp | Câu (hỏi, đáp) | Liên hệ |
| Form liên hệ | Tiêu đề, lời dẫn, nhãn và chữ gợi ý từng ô, danh sách chủ đề, nhãn nút gửi | Liên hệ |

Giới hạn để chức năng không hỏng: mỗi trang tối đa 1 khối Dự án, 1 Bài viết, 1 Form liên hệ, 1 Câu hỏi thường gặp.

### 5.4 Thanh trên
Áp dụng cho 5 trang dùng chung kiểu: trang chủ, 404, Tải video, PDF Pro, Dữ liệu hành chính (cả menu trên điện thoại).
- Chữ trên logo, tên thương hiệu, dòng phụ.
- 7 mục trang (Giới thiệu … Liên hệ): nhãn, biểu tượng, thứ tự, ẩn/hiện; đích đến cố định.
- Nút Công cụ: nhãn, biểu tượng, vị trí trong menu.
- Lời nhắc của nút Sáng/Tối và nút menu điện thoại.
- Biểu tượng menu chọn từ bộ Lucide có sẵn (thay cho SVG vẽ tay hiện nay, chọn icon gần nhất để trông như cũ).

### 5.5 Menu Công cụ và khung trang chủ
- Mỗi công cụ: **mã** (dùng trên địa chỉ: `/home#<mã>`), tên, mô tả ngắn, biểu tượng, **đường dẫn**, cách mở, ẩn/hiện, thứ tự.
- Cách mở:
  - *Trong khung trang chủ* (mặc định): chỉ nhận đường dẫn trong site. Khi lưu, Worker kiểm tra trang đó có thật (trả 200); không có thì báo "trang chưa có trên web" và không lưu.
  - *Tab mới*: cho link ngoài (`https://…`), vì trang ngoài không nhúng được vào khung.
- Mã: chữ thường, số, gạch nối; không trùng mã 7 trang mục, mã công cụ khác hay từ dành riêng (`top`). Đổi mã của công cụ đã có thì mã cũ tự chuyển sang mã mới (mục 5.8, ý 5).
- **Thêm dự án mới kèm công cụ**: trong form dự án có mục "Công cụ liên kết": chọn một công cụ trong menu, hoặc nhập đường dẫn mới và bật "Thêm vào menu Công cụ". Khi bật, công cụ mới được tạo với tên, mô tả, biểu tượng lấy từ dự án (sửa lại được) và đặt cuối menu. Thẻ dự án có nút "Mở công cụ" dẫn tới `/home#<mã>`.
- Xóa công cụ đang được dự án liên kết: hỏi lại và gỡ liên kết ở dự án.
- Danh sách trang của khung trang chủ (`HOME_PAGES`) = 7 trang mục + các công cụ có cách mở "trong khung".

### 5.6 Chân trang, Mời cà phê, 404
- Chân trang (5 trang trên): dòng bản quyền, email, link website, link GitHub (để trống thì ẩn nút), nhãn nút Mời cà phê và Lên đầu trang, các lời nhắc.
- Mời cà phê (mọi trang có nút này, kể cả Studio và Hướng dẫn): lời mời, giá, ngân hàng, số tài khoản, tên chủ tài khoản, nội dung chuyển khoản. Đổi số tài khoản phải gõ lại để xác nhận.
- Trang 404: tiêu đề, lời nhắn, các nút.

### 5.7 Tiêu đề và mô tả trang
Cho trang chủ (`/home`), 7 trang mục và 404:
- Tiêu đề trang: chữ trên tab trình duyệt (`<title>`), dùng luôn cho `og:title`. Trang mục mở trong trang chủ nên tab hiện tiêu đề trang mục như hiện nay ("Dự án — MạnhNT").
- Mô tả trang: `meta description`, `og:description`; trang chủ thêm mô tả ảnh chia sẻ (`og:image:alt`).
- Kiểm tra độ dài: tiêu đề ≤ 70 ký tự, mô tả ≤ 200 ký tự (cảnh báo khi vượt 160).
- Trang quản trị nhắc: Facebook/Zalo có thể còn giữ bản xem trước cũ của link một thời gian.

### 5.8 Tiện ích của trang quản trị (Nhóm A — chủ website chọn 22/12/2026)
1. **Tìm và thay trên toàn website**: gõ một cụm chữ → danh sách mọi chỗ có cụm đó (trang › khối › ô, có đoạn chữ xung quanh); thay từng chỗ hoặc thay tất cả; có phân biệt hoa/thường; thay xong vẫn là nháp, phải Lưu.
2. **Tự lưu nháp trên máy**: mỗi lần sửa, bản đang sửa lưu vào bộ nhớ trình duyệt (localStorage) kèm `version` gốc; mở lại thì hỏi "Khôi phục bản đang sửa dở?"; nếu bản trên web đã đổi từ lúc đó (khác `version`) thì nói rõ, và khi Lưu sẽ gặp 409 như mục 6.1. Lưu thành công thì xóa nháp.
3. **Xem thay đổi và ghi chú trước khi lưu**: bấm Lưu → cửa sổ liệt kê từng thay đổi (trang › khối › ô; chữ cũ gạch, chữ mới tô xanh; khối thêm/xóa/đổi chỗ) và ô ghi chú (không bắt buộc). Ghi chú hiện trong Lịch sử.
4. **Báo Telegram**: mỗi lần lưu, khôi phục hoặc nhập bản sao lưu, Worker gửi tin qua bot sẵn có: thời điểm, email, ghi chú, số thay đổi. Đổi giá hoặc tài khoản Mời cà phê có tin cảnh báo riêng ghi rõ giá trị cũ → mới. Gửi Telegram lỗi không làm hỏng việc lưu.
5. **Giữ link cũ khi đổi mã**: đổi mã dự án, bài viết, công cụ → mã cũ được ghi vào danh sách chuyển hướng; mở `/home#<mã cũ>` hay `#du-an/<mã cũ>` tự chuyển sang mã mới. Danh sách này xem và xóa được trong trang quản trị.
6. **Nhân bản khối/mục, Ctrl+S để Lưu**: nút Nhân bản tạo bản sao ngay dưới (mã mới tự sinh); Ctrl+S mở cửa sổ ở ý 3.
7. **Xem trước theo cỡ màn hình và giao diện**: khung xem trước trong trang quản trị, chuyển Điện thoại (375 px) / Máy tính bảng (768 px) / Máy tính (1280 px) và Sáng / Tối; nút mở trong tab mới.
8. **Tải bản sao lưu và nhập lại**: tải toàn bộ nội dung thành tệp `.json`; nhập tệp → kiểm tra cấu trúc → thành bản nháp (xem ở ý 3 rồi mới Lưu).

### 5.9 Tính năng thêm (Nhóm B — chủ website chọn 22/12/2026)
9. **Hẹn giờ hiện/ẩn**: khối, dự án, bài viết, công cụ, dòng thông báo có thêm "Hiện từ" và "Ẩn từ" (giờ Việt Nam, tùy chọn). Ngoài khoảng đó Worker không dựng mục ấy (chậm nhất khoảng 1 phút do đệm). Trang quản trị gắn nhãn "Hẹn giờ" / "Đã hết hạn".
10. **Dòng thông báo toàn site**: nằm dưới thanh trên của các trang dùng chung kiểu: chữ, liên kết (tùy chọn), kiểu (thông tin / chú ý), hẹn giờ, có nút đóng (người xem đóng thì không hiện lại thông báo đó trên máy họ). Mỗi lúc tối đa 1 thông báo hiện.
11. **Kiểm tra sức khỏe nội dung**: nút "Kiểm tra" liệt kê: link trong site không có thật (Worker hỏi `env.ASSETS`), mã trỏ tới dự án/công cụ đã xóa, trang thiếu mô tả, tiêu đề/mô tả quá dài, khối rỗng, mục hẹn giờ đã hết hạn. Bấm vào một dòng thì nhảy tới ô cần sửa. Chạy tự động trước khi Lưu; lỗi nặng (link trong site hỏng, mã trỏ sai) chặn Lưu, còn lại chỉ cảnh báo.
12. **Thống kê nhỏ**: đếm theo ngày số lời nhắn liên hệ gửi thành công, số lần bấm "Nhận mẫu" (theo mẫu), "Mở công cụ" (theo công cụ), "Xem chi tiết" dự án và "Đọc toàn văn" bài viết. Chỉ đếm số, không lưu IP, trình duyệt hay nội dung. Trang quản trị hiện 30 ngày gần nhất. Lượt xem trang: liên kết sang Cloudflare Web Analytics.
13. **Sitemap tự cập nhật**: `sitemap.xml` do Worker dựng từ dữ liệu, giữ danh sách địa chỉ như hiện nay (`/home`, Hướng dẫn) cộng các công cụ trong site đang hiện ở menu Công cụ. Trang mục không vào sitemap (đang `noindex`, mở qua `/home#…`). `lastmod` của `/home` là lần lưu gần nhất có thay đổi trang chủ hoặc trang mục; của công cụ là lần lưu gần nhất có thay đổi mục công cụ đó.

## 6. Cách hoạt động

### 6.1 Dữ liệu
- `content/default.json` trong repo: toàn bộ nội dung, thứ tự khối, menu và công cụ hiện tại, tách nguyên văn từ HTML, `home.js`, `main.js`. Worker đóng gói tệp này.
- Cấu trúc: `{ site: { header, tools[], footer, coffee, notFound }, pages: { home: { meta }, "trang-chu": { meta, blocks[] }, … } }`; khối: `{ id, type, width, hidden, …trường của loại }`.
- KV namespace `CONTENT`:
  - `content`: `{ version, savedAt, data }` — bản đang dùng.
  - `history:<savedAt>`: bản cũ; `history-index`: mảng 20 mã gần nhất (không dùng KV list).
  - `draft`: bản nháp để xem trước.
- Trong dữ liệu nội dung có thêm: `redirects` (mã cũ → mã mới, ý 5), `banner` (ý 10), `showFrom`/`showUntil` ở khối, mục, công cụ (ý 9), `updatedAt` của từng trang (ý 13).
- Mỗi bản lịch sử lưu kèm `{ note, email, changes }` (ý 3).
- D1 database `STATS` (ý 12): bảng `counts(day TEXT, event TEXT, key TEXT, n INTEGER, PRIMARY KEY(day, event, key))`; ghi bằng `INSERT … ON CONFLICT DO UPDATE SET n = n + 1`; xóa dòng cũ hơn 400 ngày mỗi khi trang quản trị mở mục Thống kê (không cần lịch chạy định kỳ).
- Nội dung hiển thị = `KV.content.data` nếu đọc được và qua kiểm tra cấu trúc, ngược lại `default.json`.
- Lưu gửi kèm `version` đang sửa; nếu bản trên KV đã khác thì báo "nội dung đã đổi ở tab khác" (409), không ghi đè. Mỗi lần lưu 3 lượt ghi.

### 6.2 Hiển thị
- Worker chạy trước tài sản cho: `/home`, `/home.html`, `/src/*` (đã có), `/404.html`, các trang công cụ và Hướng dẫn (cho thanh trên/chân trang và Mời cà phê), `/admin*`, `/api/admin/*` (thêm vào `run_worker_first`). Header bảo mật trong `_headers` vẫn giữ trên phản hồi.
- Worker lấy trang gốc từ `env.ASSETS`, dùng `HTMLRewriter`:
  - Vùng nội dung chính của trang mục (phần tử có `data-c-blocks`): thay bằng HTML dựng từ danh sách khối; mỗi loại khối một hàm mẫu trong `src/render.js`; mọi chữ được escape.
  - Thanh trên, menu Công cụ, menu điện thoại, chân trang, 404: dựng lại từ dữ liệu bằng hàm mẫu.
  - `<head>`: thay `<title>` và nội dung thẻ `meta` ở mục 5.7.
  - Chèn `<script type="application/json" id="site-data">` **ngay trước** thẻ nạp `main.js`, chứa: danh sách trang của khung (`HOME_PAGES`), cấu hình Mời cà phê, và (trang có khối Dự án/Bài viết) chi tiết dự án, bài viết.
- `main.js` đọc `HOME_PAGES` và cấu hình Mời cà phê từ `#site-data`; trang trong khung đọc của khung ngoài khi có. Không có `#site-data` (không qua Worker) thì dùng bản mặc định viết sẵn trong `main.js` như hiện nay. `home.js` đọc chi tiết dự án/bài viết từ `#site-data` thay cho `PROJECTS_DATA`/`ARTICLES_DATA`.
- Hàm mẫu sinh đúng markup và class đang dùng, để CSS và JS hiện có chạy như cũ; JS gắn sự kiện theo `data-action` hoặc tìm phần tử khi trang mở, nên không phụ thuộc thứ tự khối.
- HTML tĩnh trong `public/` giữ nguyên nội dung hiện tại làm bản dự phòng khi không có Worker.
- Có thể đệm (Cache API) dữ liệu khoảng 60 giây để giảm lượt đọc KV — để người làm quyết.
- Hẹn giờ (ý 9): Worker so `showFrom`/`showUntil` với giờ hiện tại (UTC+7) khi dựng; mục ngoài khoảng bị bỏ qua (cả trong `#site-data` và sitemap).
- Chuyển hướng mã (ý 5): `#site-data` chứa `redirects`; `main.js` thay mã cũ bằng mã mới trên địa chỉ (`history.replaceState`) trước khi chọn trang cho khung.
- Dòng thông báo (ý 10): Worker dựng ngay dưới thanh trên; nút đóng lưu mã thông báo vào localStorage.
- Sitemap (ý 13): thêm `/sitemap.xml` vào `run_worker_first`; Worker dựng từ dữ liệu.
- Thống kê (ý 12): `POST /api/stat` nhận `{ event, key }`, chỉ chấp nhận sự kiện trong danh sách cố định và `key` có trong dữ liệu hiện tại; giới hạn lượt theo IP bằng một ratelimit riêng `STAT_LIMIT` (30 lượt/60 giây; `CONTACT_LIMIT` 3 lượt quá chặt cho việc này), không lưu IP. Trang gửi bằng `navigator.sendBeacon`. Lời nhắn liên hệ thành công do Worker tự đếm.

### 6.3 Trang quản trị
- `public/admin/index.html` + `public/js/admin.js`; giao diện cùng kiểu site.
- Cột trái: Thanh trên, Menu Công cụ, Chân trang & Mời cà phê, Trang 404, Trang chủ (tiêu đề, mô tả), 7 trang mục.
- Trang mục: ô tiêu đề và mô tả trang; danh sách khối theo thứ tự (loại, tiêu đề, độ rộng, Sửa, Ẩn/Hiện, Lên, Xuống, Xóa); **Thêm khối** mở danh sách loại khối, khối mới thêm ngay dưới khối đang chọn hoặc cuối trang.
- Sửa một khối: form theo loại khối; danh sách trong khối có Thêm, Xóa (hỏi lại), Lên, Xuống.
- Menu Công cụ: danh sách công cụ với Thêm, Sửa, Ẩn/Hiện, Lên, Xuống, Xóa.
- Thanh dưới cố định: **Xem trước**, **Lưu** (Ctrl+S), **Lịch sử**, **Kiểm tra**, **Tìm & thay**; menu phụ: Tải bản sao lưu, Nhập bản sao lưu, Chuyển hướng mã, Thống kê. Cảnh báo khi rời trang mà chưa lưu.
- Xem trước: lưu nháp vào KV `draft`, mở `/admin/xem-truoc/<trang>` trong tab mới; Worker trả trang chủ hoặc trang mục dựng từ bản nháp (trang mục có thêm `<base href="/src/">`; `to-home.js` bỏ qua chuyển hướng khi đường dẫn bắt đầu bằng `/admin/`).
- Kiểm tra trước khi lưu (ở trình duyệt và lặp lại ở Worker): ô bắt buộc, độ dài tối đa, link hợp lệ, icon có trong bộ hiện có, giới hạn khối mục 5.3, mã dự án/bài viết/công cụ không trùng và chỉ gồm `a-z0-9-_`, đường dẫn công cụ mở trong khung có thật.

### 6.4 Bảo mật
- Cloudflare Access (Zero Trust, gói miễn phí) bảo vệ `manh.info.vn/admin*` và `manh.info.vn/api/admin/*`; chỉ email của chủ website, đăng nhập bằng mã gửi qua email. Chủ website tự tạo trong bảng điều khiển theo hướng dẫn từng bước.
- Worker vẫn tự kiểm tra mọi yêu cầu `/admin*` và `/api/admin/*`: JWT ở header `Cf-Access-Jwt-Assertion`, chữ ký theo khóa công khai của team Access, `aud` đúng, `email` đúng. Biến môi trường: `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ADMIN_EMAIL`. Thiếu biến hoặc JWT sai → 403.
- API chỉ nhận JSON ≤ 512 KB, `Origin` là chính site; trả về `no-store`, `nosniff`.
- Số tài khoản ngân hàng đổi được qua trang quản trị, nên bảo vệ đăng nhập (Access) là lớp chắn duy nhất cho thông tin nhận tiền: tài liệu hướng dẫn nhắc bật xác minh bằng email riêng của chủ website.

## 7. Kiểm thử

- Dựng trang chủ, 7 trang mục, 404 từ `default.json` cho ra chữ hiển thị, `<title>`, thẻ meta trùng khớp HTML hiện tại; ảnh chụp màn hình máy tính và điện thoại giống bản hiện tại.
- `HOME_PAGES` từ `default.json` trùng danh sách hiện có trong `main.js`; test liên kết (`tests/links.test.mjs`) đọc từ dữ liệu.
- Đổi thứ tự, ẩn, xóa, thêm khối mỗi loại → trang dựng đúng, các chức năng ở mục 2 vẫn chạy.
- Thêm dự án kèm công cụ mới (đường dẫn trong site) → có trong menu Công cụ, `/home#<mã>` mở trang đó trong khung, nút "Mở công cụ" chạy; đường dẫn không có thật → không lưu; link ngoài → mở tab mới, không vào khung.
- Chữ có `<script>`, `"`, `**` lồng nhau, link `javascript:` hay `//evil.com` → bị chặn hoặc hiện như chữ thường.
- API: thiếu/sai JWT → 403; sai `version` → 409; quá cỡ → 413; sai cấu trúc hoặc vượt giới hạn → 400; KV lỗi → trang vẫn hiện bằng `default.json`.
- Lịch sử giữ 20 bản; khôi phục đưa đúng bản cũ lên.
- Tìm & thay: tìm đúng mọi chỗ (kể cả chữ trong danh sách lồng nhau, meta, menu), thay tất cả cho đúng kết quả, không đụng mã/đường dẫn trừ khi chọn.
- Nháp trên máy: sửa → tải lại trang → được hỏi khôi phục; lưu xong không hỏi nữa.
- Telegram: lưu, khôi phục, nhập → có tin; đổi tài khoản/giá → tin cảnh báo; Telegram lỗi → lưu vẫn thành công.
- Đổi mã → `#du-an/<mã cũ>` và `/home#<mã cũ>` mở đúng mục mới.
- Hẹn giờ: mục chưa tới giờ và đã hết giờ không hiện, kể cả trong `#site-data` và sitemap.
- Kiểm tra sức khỏe: mỗi loại lỗi ở ý 11 được phát hiện; lỗi nặng chặn Lưu.
- Thống kê: sự kiện hoặc mã lạ → bỏ qua; cộng dồn đúng theo ngày; không có cột nào chứa IP hay nội dung.
- Sitemap hợp lệ, `lastmod` đổi khi trang tương ứng đổi.

## 8. Để người làm quyết định

Cấu trúc chi tiết từng loại khối trong JSON; tên hàm mẫu; có đệm Cache API hay không; giao diện chi tiết của form;
cách tách nội dung từ HTML (viết tay hay bằng script một lần); có kéo thả hay chỉ nút Lên/Xuống; chọn icon Lucide thay cho SVG vẽ tay ở thanh trên.

## 9. Các lựa chọn do tôi (Claude) đề xuất, chưa được chủ website xác nhận riêng

- Khối chỉ chọn từ 13 loại có sẵn; 4 độ rộng khối; điện thoại luôn toàn hàng.
- Mỗi trang tối đa 1 khối Dự án, Bài viết, Form liên hệ, Câu hỏi thường gặp.
- 7 trang mục cố định (không tạo trang mục mới); công cụ thì thêm được.
- Công cụ mở trong khung chỉ nhận trang trong site và trang đó phải có thật; link ngoài mở tab mới.
- Biểu tượng thanh trên chuyển sang bộ Lucide để chọn được trong trang quản trị.
- Thông báo tạm do JS hiện (toast, lỗi form) không sửa trong trang quản trị.
- Thanh trên/chân trang chỉ áp dụng cho 5 trang dùng chung kiểu; Studio và Hướng dẫn chỉ nhận cấu hình Mời cà phê.
- Web đổi chậm nhất khoảng 1 phút sau khi Lưu (giới hạn của KV).
- Lưu 20 bản lịch sử; có Ẩn/Hiện để tạm giấu mà không xóa.
- Thống kê dùng D1, giữ 400 ngày; chỉ đếm 5 loại sự kiện ở ý 12.
- Mỗi lúc tối đa 1 dòng thông báo toàn site.
- Lỗi nặng ở kiểm tra sức khỏe chặn Lưu; lỗi nhẹ chỉ cảnh báo.
- Không tải ảnh lên.

## 10. Đã trả lời

- "Head" = toàn bộ thanh trên, cùng tiêu đề trang và mô tả trang (chủ website, 22/12/2026) → mục 5.4, 5.7.
- Mọi thông tin trên trang đều sửa được; menu Công cụ tự đổi tên, đường dẫn, thứ tự và liên kết vào khung trang chủ khi thêm dự án mới (chủ website, 22/12/2026) → mục 5.1, 5.5.
- Thêm Nhóm A (ý 1–8) và Nhóm B (ý 9–13) (chủ website, 22/12/2026) → mục 5.8, 5.9.

## 11. Cập nhật theo kế hoạch đợt 1 (22/12/2026)

Kế hoạch đợt 1 (file đã xóa, còn trong lịch sử git) chốt chi tiết hơn và thay một số điểm ở trên:
- Ghép vùng đánh dấu `<!--c:tên-->` bằng chuỗi thay cho HTMLRewriter (mục 6.2); cùng hàm dựng cả tệp tĩnh trong `public/`.
- `main.js`/`home.js` không giữ dữ liệu mặc định; mọi trang có sẵn `#site-data` (mục 6.2).
- Độ rộng khối 4, 5, 6, 7, 8, 12 cột (mục 5.2); thêm loại khối "Cột ghép" chứa nhiều khối xếp dọc, một tầng (mục 5.3).
- Icon thanh trên giữ SVG hiện có (tên `svg:…`), Lucide chọn thêm được từ đợt 2 (mục 5.4).
- Màu nhấn của thẻ chọn trong bảng màu đang dùng.

## 12. Chia đợt làm

Mỗi đợt deploy và kiểm tra trên web thật được.
1. Tách nội dung ra `default.json`; Worker dựng lại mọi phần từ dữ liệu (khối, thanh trên, menu Công cụ, `HOME_PAGES`, chân trang, Mời cà phê, 404, meta, sitemap). Web trông y như bây giờ.
2. Trang quản trị (sửa mọi phần, khối, menu Công cụ), API lưu, Cloudflare Access, báo Telegram (ý 4), nháp trên máy (ý 2), nhân bản và Ctrl+S (ý 6).
3. Xem trước theo cỡ màn hình (ý 7), xem thay đổi và ghi chú (ý 3), lịch sử, khôi phục, tải/nhập bản sao lưu (ý 8), tìm & thay (ý 1), chuyển hướng mã (ý 5).
4. Hẹn giờ (ý 9), dòng thông báo (ý 10), kiểm tra sức khỏe (ý 11).
5. Thống kê (ý 12) với D1.
