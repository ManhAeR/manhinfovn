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

1. Vào https://one.dash.cloudflare.com (Zero Trust). Lần đầu, Cloudflare hỏi tên team: đặt một tên ngắn, ví dụ `manh`, rồi chọn gói **Free**.
2. **Access → Applications → Add an application → Self-hosted**.
3. **Application name**: `Quản trị manh.info.vn`. Thêm 2 **public hostname**:
   - Domain `manh.info.vn`, Path `admin`
   - Domain `manh.info.vn`, Path `api/admin`
4. **Policies → Add a policy**: Action **Allow**, Include **Emails**, điền email của bạn.
5. **Login methods**: để **One-time PIN** (Cloudflare gửi mã đăng nhập vào email).
6. Lưu. Mở lại ứng dụng vừa tạo, chép 2 giá trị:
   - **Application Audience (AUD) Tag** (một chuỗi dài chữ và số), ở tab Overview hoặc Basic information.
   - **Team domain**, dạng `manh.cloudflareaccess.com`, ở **Settings → Custom Pages** (hoặc dòng Team domain trong Settings).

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

Mở `https://manh.info.vn/admin`, nhập email, nhập mã Cloudflare gửi tới. Sửa thử một chữ (ví dụ dòng phụ ở Thanh trên), bấm **Lưu**, đợi khoảng 1 phút rồi mở `/home`.
Mỗi lần lưu, Telegram (bot của form liên hệ) báo một tin; đổi giá hoặc tài khoản Mời cà phê thì có dòng cảnh báo ghi giá trị cũ → mới.

## Cần biết

- **Từ lần Lưu đầu tiên, nội dung web nằm trong kho KV, không còn lấy từ `content/default.json`.** Sửa `default.json` rồi deploy sẽ không đổi gì trên web. Muốn đổi nội dung thì sửa ở `/admin`. Nếu cần sửa hàng loạt bằng code: tải bản trong kho về (`npx wrangler kv key get content --binding CONTENT --remote`), sửa, rồi ghi lại bằng `wrangler kv key put`, hoặc chép phần đã sửa vào `/admin`. `default.json` chỉ còn là bản dự phòng khi kho lỗi.
- **Số tài khoản nhận tiền Mời cà phê sửa được ở trang này**, nên hộp thư dùng để đăng nhập Access là chìa khóa duy nhất: dùng hộp thư riêng của bạn và bật xác minh 2 bước cho hộp thư đó.
- Lưu là lên web luôn (chưa có xem trước, đợt 3 sẽ có). Mọi bản lưu được giữ 20 bản gần nhất trong kho (`history:*`) để khôi phục ở đợt 3.
- Hai tab cùng sửa: tab lưu sau được báo "đã đổi ở tab khác", không ghi đè. Bản đang sửa dở luôn được giữ trong trình duyệt; mở lại trang sẽ được hỏi khôi phục.
- Facebook/Zalo có thể còn giữ bản xem trước cũ của link một thời gian sau khi đổi tiêu đề, mô tả.
- Kho lỗi hoặc nội dung lưu bị hỏng thì web tự dùng nội dung mặc định trong `content/default.json`, không trắng trang.

## Chạy thử trên máy

```powershell
npx wrangler dev --port 8787 --ip 127.0.0.1 --var ADMIN_DEV_EMAIL:dev@local
```

Mở `http://127.0.0.1:8787/admin`. Đăng nhập thử này chỉ chạy ở `127.0.0.1`/`localhost`, lưu vào kho trên máy và không gửi Telegram.
