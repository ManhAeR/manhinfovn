# Đưa trang quản trị lên web

Trang quản trị nằm ở `https://manh.info.vn/admin`. Chỉ email của bạn vào được: Cloudflare Access chặn ở cổng, Worker kiểm tra lại lần nữa.
Làm 4 bước dưới đây một lần, theo thứ tự. Chưa làm xong bước 3 thì `/admin` luôn báo "Không có quyền", web vẫn chạy bình thường.

## 1. Kho lưu nội dung (KV)

`wrangler.jsonc` đã khai báo kho `CONTENT` mà không ghi id. Lần `deploy` đầu tiên, wrangler tự tạo kho và gắn vào Worker.

Nếu wrangler báo không tự tạo được, tạo bằng tay rồi dán `id` nó in ra vào dòng `"kv_namespaces"` trong `wrangler.jsonc`:

```powershell
npx wrangler kv namespace create CONTENT
```

Dòng đó khi có id trông như sau: `"kv_namespaces": [{ "binding": "CONTENT", "id": "<id vừa tạo>" }],`

## 2. Cloudflare Access (khóa cửa /admin)

Theo giao diện Cloudflare One (tài liệu Cloudflare cập nhật 12/2026). Tên nút có thể lệch đôi chút khi Cloudflare đổi giao diện; tìm đúng chữ in đậm.

**2a. Bật Zero Trust (chỉ lần đầu).** Vào https://dash.cloudflare.com → chọn **Zero Trust** ở cột trái. Màn hình đầu tiên hỏi **team name**: đặt tên ngắn, ví dụ `manh` (team domain sẽ là `manh.cloudflareaccess.com`). Chọn gói **Free**. Cloudflare vẫn bắt nhập thẻ thanh toán ở bước này nhưng gói Free không bị trừ tiền.

**2b. Bật đăng nhập bằng mã gửi qua email.** **Zero Trust → Integrations → Identity providers** → **Add new identity provider** → **One-time PIN** → lưu. (Tổ chức mới không còn được bật sẵn One-time PIN.)

**2c. Tạo ứng dụng.** **Zero Trust → Access controls → Applications** → **Create new application** → **Self-hosted and private**.
- Tên ứng dụng: `Quản trị manh.info.vn`.
- **Add public hostname** 3 lần, Domain chọn `manh.info.vn`, Path lần lượt:
  - `admin`
  - `admin/*`
  - `api/admin/*`

  (Theo tài liệu, `admin/*` không gồm chính `/admin`, nên cần cả hai dòng đầu. `admin/*` cũng che luôn trang xem trước `/admin/xem-truoc/…`.)
- **Access policies**: tạo policy mới, tên `Chỉ chủ trang`, Action **Allow**, quy tắc **Include** → **Emails** → điền email của bạn. Không thêm ai khác.
- Đăng nhập: chỉ chọn **One-time PIN**. Bật **Apply instant authentication** để vào thẳng ô nhập email.
- **Session Duration**: `24 hours` (hết hạn thì đăng nhập lại bằng mã mới).
- Bấm **Create**.

**2d. Chép 2 giá trị cho bước 3.**
- **AUD**: **Access controls → Applications** → **Edit** ứng dụng vừa tạo → tab **Additional settings** → chép **Application Audience (AUD) Tag**.
- **Team domain**: **Zero Trust → Settings** xem team name; team domain là `<team name>.cloudflareaccess.com`.

## 3. Ba biến bí mật cho Worker

Chạy từng lệnh, dán giá trị khi được hỏi (wrangler không in giá trị ra màn hình):

```powershell
npx wrangler secret put ACCESS_TEAM_DOMAIN
```

```powershell
npx wrangler secret put ACCESS_AUD
```

```powershell
npx wrangler secret put ADMIN_EMAIL
```

- `ACCESS_TEAM_DOMAIN`: team domain ở bước 2, không có `https://`, ví dụ `manh.cloudflareaccess.com`.
- `ACCESS_AUD`: AUD tag ở bước 2.
- `ADMIN_EMAIL`: đúng email bạn điền trong policy.

## 4. Deploy và thử

```powershell
npx wrangler deploy
```

Trước khi đưa lên, wrangler tự chạy hết test (mục `build` trong `wrangler.jsonc`), cả khi Cloudflare tự triển khai sau `git push`. Test hỏng thì dừng, web giữ bản đang chạy; xem lý do ở nhật ký build trên Cloudflare.

Mở `https://manh.info.vn/admin`, nhập email, nhập mã Cloudflare gửi tới. Sửa thử một chữ (ví dụ dòng phụ ở Thanh trên), bấm **Lưu**, đợi khoảng 1 phút rồi mở trang chủ `/`.
Mỗi lần lưu, Telegram (bot của form liên hệ) báo một tin; đổi giá hoặc tài khoản Mời cà phê thì có dòng cảnh báo ghi giá trị cũ → mới.

**Đăng nhập Cloudflare xong mà trang báo "Không có quyền vào trang quản trị":** Worker không nhận vé. Chạy lệnh dưới, tải lại `/admin`, đọc dòng `admin: không cho vào: …`: nó nói biến nào không khớp (ACCESS_TEAM_DOMAIN, ACCESS_AUD hay ADMIN_EMAIL), rồi đặt lại biến đó bằng `npx wrangler secret put`. Team domain dán kiểu nào cũng được (`manh`, `manh.cloudflareaccess.com`, có hoặc không `https://`).

```powershell
npx wrangler tail --format pretty
```

## Cách dùng trang quản trị

Mở ra là **Tổng quan**: bài chờ duyệt, bài hẹn giờ, số bài AI đăng hôm nay, lượt đọc, lần lưu gần nhất và nút **Viết bài mới**. Menu trái chia 5 nhóm: Tin tức, Các trang, Công cụ và phần mềm, Khung website, Hệ thống. Trên điện thoại bấm **Menu** để mở.

- **Tìm ô cần sửa** (ô trên cùng của menu, hoặc Ctrl+K): gõ tên ô hoặc chữ đang hiện trên web, không cần dấu, bấm kết quả là tới đúng ô.
- **Khối**: bấm tên khối để mở ô sửa. Kéo tay nắm bên trái hoặc bấm mũi tên để đổi chỗ (điện thoại dùng mũi tên), bấm con mắt để ẩn hoặc hiện, bấm **…** để nhân bản, xóa. Ô ít dùng nằm trong **Ô nâng cao**.
- **Xem trước**: bản đang sửa (chưa lưu) hiện cạnh ô sửa, tự cập nhật khi gõ; màn hình hẹp thì mở phủ lên trang. Chọn được cỡ Điện thoại / Máy tính bảng / Máy tính và Sáng / Tối. Sáng/Tối ở đây cũng đổi giao diện site trên chính máy bạn đến 6 giờ hoặc 18 giờ kế tiếp. Bản xem trước nằm ở `/admin/xem-truoc/…`, chỉ bạn mở được.
- **Lưu (Ctrl+S)** ở thanh dưới: mở hộp liệt kê từng thay đổi (chữ cũ gạch, chữ mới xanh, mục thêm/xóa/đổi chỗ; bấm một dòng để mở đúng ô) và ô ghi chú. Ghi chú nằm trong Lịch sử và tin Telegram. **Hủy** bỏ mọi thay đổi chưa lưu.
- **Tìm & thay**: gõ cụm chữ vào ô tìm rồi bấm dòng **Tìm và thay** ở cuối kết quả. Tìm trên toàn site (trừ mã, biểu tượng, màu), thay từng ô hoặc thay tất cả. Thay xong vẫn phải bấm Lưu.

Nhóm **Hệ thống**, mục **Lịch sử và sao lưu**:

- **Lịch sử**: 20 lần lưu gần nhất (giờ, ghi chú, số thay đổi). "Nạp bản này để sửa" đưa bản cũ vào ô sửa; xem lại rồi bấm Lưu là khôi phục. Bản đang dùng vẫn còn trong lịch sử.
- **Tải bản sao lưu / Nạp bản sao lưu**: tải bản đang dùng trên web thành tệp `.json`; nạp lại tệp đó (hoặc `content/default.json`) thì nó thành bản đang sửa, bấm Lưu mới lên web. Tệp sai dạng bị từ chối, không đổi gì.

## Tiêu đề trình duyệt

Mục **Tiêu đề trình duyệt** ở menu trái sửa tiêu đề và mô tả của cả 19 trang: Trang chủ, 7 trang mục, 6 công cụ, Hướng dẫn sử dụng, Quản lý văn bản đến, Nhắc hết giờ làm việc, Tin công nghệ và trang 404.

- Tiêu đề (tối đa 80 ký tự, nên dưới 60) hiện trên tab trình duyệt, trên Google và khi chia sẻ link lên Facebook/Zalo. Mô tả tối đa 200 ký tự, nên dưới 160.
- `/` hiện tiêu đề của Trang chủ; `/#gioi-thieu`, `/#du-an`… và công cụ mở trong khung trang chủ hiện tiêu đề riêng.
- Trang 404 và Giới thiệu chỉ có tiêu đề, vì hai trang này không dùng mô tả và ảnh chia sẻ.
- **Ảnh khi chia sẻ link**: chọn một trong 15 ảnh có sẵn hoặc tải ảnh của bạn lên (tự cắt giữa về 1200 × 630 px). Đổi ảnh thì sửa cả mô tả ảnh.
- **Tên site khi chia sẻ link** nằm ở thẻ Trang chủ, dùng cho mọi trang.
- Bản sao lưu và lịch sử cũ thiếu phần mới thêm (tiêu đề công cụ, ảnh chia sẻ, chữ bốn trang ở mục dưới): nạp vào thì các phần đó giữ như đang dùng.

## Trang Hỗ trợ tải video, Quản lý văn bản đến, Nhắc hết giờ làm việc và Tin công nghệ

Ba mục **Quản lý văn bản đến**, **Nhắc hết giờ làm việc**, **Hỗ trợ tải video** (nhóm Công cụ và phần mềm) và mục **Đầu trang tin** (nhóm Tin tức) sửa chữ của `/update-qlvb/`, `/nhac-het-gio/`, `/tools/ho-tro-tai/` và `/tin/`: đầu trang, tính năng, các bước cài, câu hỏi thường gặp… Mục trong danh sách thêm, xóa, ẩn, đổi chỗ được. Đầu trang tin chỉ có tiêu đề và mô tả ở đầu trang, dùng chung cho đầu trang chủ.

- Viết `**chữ**` để in đậm (tiêu đề, nhãn nút thì không). Số thứ tự của các bước tự đánh.
- Nút tải và dòng ngày phát hành tự lấy từ GitHub; chữ sửa ở đây chỉ hiện khi chưa hỏi được GitHub.
- **Lịch sử cập nhật** của `/update-qlvb/` và `/nhac-het-gio/`: web hiện 5 bản mới nhất, tự xếp theo số phiên bản. Bản mới phát hành trên GitHub mà chưa có trong danh sách thì web tự thêm từ ghi chú phát hành (Nhắc hết giờ: từ tệp `nhac-thoi-gian/phien-ban.txt`). Muốn đổi chữ của bản đó: bấm **+ Thêm mục**, gõ đúng số phiên bản và nội dung; từ đó web dùng chữ ở đây, sửa ghi chú trên GitHub không còn đổi web. Không muốn hiện một bản: bấm **Ẩn** (xóa thì web lấy lại từ GitHub).
- Thanh tiêu đề của `/nhac-het-gio/` chỉ có logo và nút sáng/tối, không có các nút menu của mục **Thanh trên**.
- Ô dán link và nút Kiểm tra link của trang tải video gắn với mã nên không sửa ở đây.

## Ảnh & tệp

Mục **Ảnh & tệp** tải ảnh (JPG, PNG, WebP) và tệp (PDF, Word, Excel, PowerPoint, ZIP) lên, mỗi tệp tối đa 10 MB. Chọn tệp ngay tại chỗ dùng cũng được: ảnh đại diện (Giới thiệu → Thẻ giới thiệu), ảnh chia sẻ (Tiêu đề trình duyệt), tệp tải thẳng (khối Tài nguyên tặng).

- **Tải lên là có link `/tep/…` ngay, ai có link đều mở được.** Đừng tải tài liệu mật hay có thông tin cá nhân. Còn việc dùng tệp trên trang thì phải bấm Lưu.
- Ảnh JPG được thu về tối đa 2000 px và bỏ thông tin vị trí chụp; PNG, WebP giữ nguyên, trừ khi dùng làm ảnh đại diện hay ảnh chia sẻ. Không nhận tệp có macro (`.xlsm`, `.docm`), `.svg`, `.html`, `.exe`.
- Tệp đang dùng trên web thì không xóa được: bỏ ở chỗ dùng, Lưu, rồi xóa. Xóa xong, người đã mở link vẫn có thể thấy bản trong bộ nhớ đệm đến khoảng 1 ngày.
- Bản sao lưu `.json` **không gồm** ảnh và tệp: hãy giữ bản gốc trên máy. Khôi phục bản cũ dùng tệp đã xóa thì khi Lưu sẽ báo thiếu tệp.
- Tệp nằm trong kho KV `CONTENT` (gói miễn phí chứa tổng cộng 1 GB).

## Đổi mã, ẩn, xóa, sửa công cụ

- **Đổi mã** một công cụ, dự án hay bài viết đã có trên web: mã cũ tự ghi vào mục **Chuyển hướng mã**, link cũ đã chia sẻ (`/#pdf-pro`, `/#du-an/studio`) vẫn mở đúng mã mới. Xóa một dòng ở mục đó thì link cũ thôi chuyển.
- **Ẩn công cụ** trong Menu Công cụ: trên web ẩn luôn mọi thẻ dự án, nút và mục trỏ tới công cụ đó (nút "Liên quan" liệt kê chúng). Hiện lại thì tất cả có lại. Trang của công cụ (`/tools/…`) vẫn mở được bằng link trực tiếp; riêng trang Hỗ trợ tải video thì đóng hẳn (báo 404) khi công cụ ẩn. Muốn đưa trang này lên lại: hiện công cụ Tải video rồi Lưu.
- **Xóa công cụ**: hộp liệt kê mọi chỗ liên quan, chọn "Xóa cả N mục liên quan" (N là số mục) hoặc "Chỉ gỡ nút liên kết" (thẻ dự án giữ lại, mất nút).
- **Sửa công cụ** (nút Sửa): đổi đường dẫn hay mã thì mọi link trỏ tới công cụ đổi theo; đổi tên thì được hỏi có mở Tìm & thay để sửa các chỗ còn ghi tên cũ không.
- Chữ nhắc tới công cụ trong các đoạn văn không tự đổi: sửa tay hoặc dùng Tìm & thay.
- **Bộ cài đặt tin cậy của phần mềm Quản lý văn bản đến**: nút tải trỏ cố định vào gói của bản 2.8.1 (viết trong `public/update-qlvb/index.html`), dùng được cho các bản sau khi chứng chỉ chưa đổi. Mã SHA-256 và mã chứng chỉ ghi ở Câu hỏi thường gặp của `/update-qlvb/`. Ký phần mềm bằng chứng chỉ mới thì đổi cùng lúc cả link và hai mã, nếu không người tải sẽ tưởng gói bị tráo.
- **Số phiên bản phần mềm Quản lý văn bản đến**: viết `{phien-ban-qlvb}` ở bất kỳ ô chữ nào, web tự thay bằng số của bản đã phát hành trên GitHub, trùng với bản tải được (chậm nhất khoảng 10 phút sau khi phát hành). Không đọc được GitHub thì hiện chữ "mới nhất". Đừng gõ số bằng tay.
- **Số dự án**: viết `{so-du-an}` ở bất kỳ ô chữ nào, web tự thay bằng số dự án đang hiện (không tính dự án ẩn, dự án của công cụ đang ẩn).

## Cần biết

- **Từ lần Lưu đầu tiên, nội dung web nằm trong kho KV, không còn lấy từ `content/default.json`.** Sửa `default.json` rồi deploy sẽ không đổi gì trên web. Muốn đổi nội dung thì sửa ở `/admin`. Nếu cần sửa hàng loạt bằng code: tải bản trong kho về (`npx wrangler kv key get content --binding CONTENT --remote`), sửa, rồi ghi lại bằng `wrangler kv key put`, hoặc chép phần đã sửa vào `/admin`. `default.json` chỉ còn là bản dự phòng khi kho lỗi.
- **Số tài khoản nhận tiền Mời cà phê sửa được ở trang này**, nên hộp thư dùng để đăng nhập Access là chìa khóa duy nhất: dùng hộp thư riêng của bạn và bật xác minh 2 bước cho hộp thư đó.
- Hai tab cùng sửa: tab lưu sau được báo "đã đổi ở tab khác", không ghi đè. Bản đang sửa dở luôn được giữ trong trình duyệt; mở lại trang sẽ được hỏi khôi phục.
- **Dòng bản quyền** ở mục **Chân trang** dùng chung cho các trang (Studio ảnh và Hướng dẫn sử dụng không có dòng này); năm đứng sau dấu © tự lên theo năm hiện tại. Riêng `/quyen-rieng-tu/` viết thẳng trong mã, không sửa được ở `/admin`: đổi dòng bản quyền thì sửa cả tệp đó.
- Facebook/Zalo có thể còn giữ bản xem trước cũ của link một thời gian sau khi đổi tiêu đề, mô tả.
- Kho lỗi hoặc nội dung lưu bị hỏng thì web tự dùng nội dung mặc định trong `content/default.json`, không trắng trang. Lúc không đọc được kho, khung Mời cà phê chỉ hiện lời nhắn thử lại, không hiện số tài khoản (số trong `default.json` có thể đã cũ).

## Chạy thử trên máy

```powershell
npx wrangler dev --port 8787 --ip 127.0.0.1 --var ADMIN_DEV_EMAIL:dev@local
```

Mở `http://127.0.0.1:8787/admin`. Đăng nhập thử này chỉ chạy ở `127.0.0.1`/`localhost`, lưu vào kho trên máy và không gửi Telegram.

## Bài viết (tin công nghệ)

Bài nằm trong kho D1 `NEWS`, tách khỏi nội dung trang. Mục **Bài viết** trong `/admin` để viết, sửa, xem trước, đăng và gỡ. Trợ lý Ngọc Phương trên máy bạn (`D:\Tro-ly-AI`) gửi bài qua `/api/tin` sau khi bạn bấm **Duyệt** trên Telegram, bài viết theo ý tưởng của bạn lên web ngay, bài theo lịch lên web ở khung giờ kế tiếp (web giữ sẵn bài và tự hiện đúng giờ, dù máy bạn đang tắt), rồi lên trang Facebook mWeb - Tin tức công nghệ. Web nhận tối đa 30 bài cho mỗi ngày lên web qua `/api/tin`; bài bạn viết trong `/admin` không tính. Bài viết trong `/admin` lên web khi bạn bấm **Đăng lên web** hoặc hẹn giờ. Chưa có bài nào thì trang chủ vẫn là trang Giới thiệu như trước.

- **Hẹn giờ đăng**: mở bài, chọn ngày giờ (giờ trên máy bạn, trong vòng một năm), bấm **Hẹn giờ đăng**. Đến giờ bài tự hiện, không cần mở máy. **Thôi hẹn giờ** đưa bài về bản nháp.
- **Ảnh khi chia sẻ**: trợ lý gửi kèm ảnh bìa có tiêu đề bài; bài không có ảnh riêng thì dùng ảnh của chuyên mục. Địa chỉ ảnh: `/tin/anh/<tên-bài>.jpg`, chỉ mở được khi bài đang trên web. Ảnh riêng giữ 4 tháng rồi tự xóa cho kho khỏi đầy, sau đó dùng ảnh của chuyên mục.
- **Ảnh đại diện**: trợ lý vẽ riêng cho từng bài, cất trong kho **Ảnh & tệp**. Ảnh hiện ở đầu bài, danh sách tin và lúc chia sẻ link. Bài không có thì dùng hình của chuyên mục như trước. Sửa bài trong trang quản trị không làm mất ảnh này.
- **Nguồn ảnh**: dòng bắt đầu bằng `Ảnh: ` nằm ngay dưới một ảnh thì thành chú thích nguồn của ảnh đó.
- **Kho gần đầy**: kho miễn phí chứa 1 GB. Tối thứ Hai trợ lý xem một lần, dùng quá 70% thì nhắn bạn trên Telegram.
- **Cập nhật từ trợ lý**: phần mềm trong bài ra bản mới thì trợ lý hỏi bạn trên Telegram, bạn đồng ý mới thêm một đoạn "Cập nhật ngày…" lên đầu bài.
- **Link hỏng**: tối thứ Tư trợ lý thử các link trong bài, link nào chết thì hỏi bạn trên Telegram; bạn bấm **Thay link** thì web đổi đúng link đó trong bài và mục Nguồn.
- **Báo máy tìm kiếm**: bài vừa hiện thì trong một phút web tự báo Bing, Yandex và các máy tìm kiếm dùng IndexNow. Google không nhận cách này, Google đọc `sitemap.xml`. Khóa nằm ở `public/2dd68cf3c82c54f679e8534c7c15dc51.txt`, không phải bí mật, đừng xóa tệp này.
- **Ghim**: bài ghim đứng đầu trang chủ, mỗi lúc một bài; ghim bài khác thì bài cũ tự thôi. Gỡ bài là bỏ ghim.
- **Ảnh từ trợ lý**: bạn gửi ảnh chụp màn hình qua Telegram cho bài đang chờ duyệt, duyệt xong thì trợ lý cất ảnh vào kho **Ảnh & tệp** rồi đăng bài. Mỗi ảnh tối đa 2 MB.
- **Chèn ảnh**: chọn từ kho **Ảnh & tệp** rồi gõ mô tả vào giữa hai dấu `[ ]` (bắt buộc). Ảnh đang dùng trong bài thì không xóa khỏi kho được.
- **Nguồn**: dòng đầu là nguồn chính. Trợ lý không gửi được bài có nguồn chính trùng nguồn chính của bài đã có (link chỉ khác phần `#…`, `utm_…` hoặc dấu `/` cuối vẫn là trùng); các dòng sau dùng lại thoải mái. Mỗi bài tối đa 3 nguồn; bài cũ có nhiều hơn thì web chỉ hiện 3 nguồn đầu.
- **Bỏ bài này**: có thể ghi lý do, trợ lý đọc trước khi viết bài sau. Mục **Chủ đề gợi ý** ở menu trái, tối đa 20 dòng.
- **Danh sách bài** chia thẻ: Chờ duyệt, Hẹn giờ, Trên web, Đã gỡ hoặc bỏ. Ô soạn bài có nút in đậm, tiêu đề mục, danh sách, trích dẫn, link, ảnh, đếm chữ và xem trước bên cạnh.
- **Công cụ dùng kèm bài**: bài nói về PDF, mã QR, ảnh thẻ, CCCD, giọng đọc… thì cuối bài tự có khung dẫn tới công cụ cùng việc trên web này. Web dò ở tiêu đề, tóm tắt, thẻ, hoặc chữ nhắc từ 3 lần trong bài. Công cụ đang ẩn thì không hiện.
- **Dòng dưới tiêu đề bài**: "Đăng lúc 01:00, 02/01/2027 - Duyệt bởi MạnhNT - Đã xem: 7 lượt.", theo giờ Việt Nam; số lượt là **Lượt đọc** ở dưới. Cuối bài có hashtag, rồi câu "Bài do AI soạn, nếu sai **báo lại tôi.**": bấm phần in đậm là mở form Liên hệ điền sẵn tên bài. Bài bạn tự viết thì ghi "Viết bởi". Sửa bài đang trên web thì thành "Chỉnh sửa bởi MạnhNT lúc …". Tên lấy từ chân trang. Thẻ bài ở trang chủ và trang tin chỉ ghi giờ, ngày đăng.
- **Lượt đọc** là số gần đúng: tính khi bài hiện trên màn hình đủ 10 giây, mỗi thẻ trình duyệt một lần, không dùng cookie, không lưu địa chỉ người đọc. Web cộng riêng lượt đến từ Facebook, máy tìm kiếm, trang khác của web, mở thẳng link và nơi khác; trợ lý đọc số này để báo cáo tuần. Khối **Đọc nhiều** hiện khi có từ 3 bài đăng trong 30 ngày qua có người đọc.
- Ô tìm bài và link thẻ xem trong 1000 bài mới nhất. Bài mới hiện ngay trên trang chủ, trang tin; tìm thấy sau tối đa 10 phút; vào khối **Đọc nhiều**, tổng số trang và sitemap sau tối đa 1 giờ. Gỡ hay sửa bài trong `/admin` thì các danh sách này làm lại ngay (chậm nhất khoảng 1 phút). Nhờ giữ sẵn như vậy, kho có hàng chục nghìn bài vẫn không quá hạn mức đọc mỗi ngày của Cloudflare (`src/news/kept.js`).

Chạy thử trên máy, có cả cổng nhận bài:

```powershell
npx wrangler d1 migrations apply NEWS --local --persist-to .wrangler/tin-thu
```

```powershell
npx wrangler dev --port 8795 --ip 127.0.0.1 --var ADMIN_DEV_EMAIL:dev@local --var NEWS_PUBLISH_TOKEN:khoa-dang-bai-chi-dung-cho-ban-chay-thu --persist-to .wrangler/tin-thu
```

Đưa lên web lần đầu:

1. `npx wrangler d1 create manhinfovn-tin`, chép `database_id` nhận được vào `wrangler.jsonc` (đã làm 31/12/2026).
2. `npx wrangler d1 migrations apply NEWS --remote`. Mỗi lần thư mục `migrations/` có tệp mới cũng chạy lại lệnh này **trước** khi push.
3. Trên máy chạy Ngọc Phương: `python D:\Tro-ly-AI\dang_web.py --noi`. Lệnh tạo khóa ngẫu nhiên, ghi vào secret `NEWS_PUBLISH_TOKEN` của Worker và cất bản mã hóa ở `%USERPROFILE%\.manhinfo-khoa`. Chạy lại là đổi khóa. Bài gửi bằng khóa này lên web ngay, không qua bước duyệt ở `/admin`.
4. Deploy.
5. Ngọc Phương đăng thẳng lên `https://manh.info.vn`. Muốn thử trên máy thì đặt biến môi trường `NP_WEB=thu`: bài vào bản chạy thử ở cổng 8795.

## Canh máy chạy trợ lý AI

Mỗi phút máy chạy Ngọc Phương gửi một tín hiệu tới `/api/nhip` bằng khóa đăng bài. Quá 5 phút không thấy, website nhắn vào nhóm Telegram một lần; có tín hiệu lại thì trợ lý tự nhắn. Bấm **Thoát Trợ lý AI** thì website thôi canh.

- Bot của website (`TELEGRAM_BOT_TOKEN`) phải có trong nhóm. Chưa có thì tin đi vào `TELEGRAM_CHAT_ID`, và trợ lý ghi một dòng đỏ trong Nhật ký.
- Đưa lên web lần đầu: chạy `npx wrangler d1 migrations apply NEWS --remote` **trước**, rồi mới deploy.
