// Tạo mã QR (public/js/qr-core.js): chữ bên trong mã và các ô đen trắng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const Q = createRequire(import.meta.url)('../public/js/qr-core.js');

test('link: thiếu https:// thì thêm, chữ thường và số giữ nguyên', () => {
  assert.equal(Q.link(' manh.info.vn/tin '), 'https://manh.info.vn/tin');
  assert.equal(Q.link('https://a.vn/?q=1'), 'https://a.vn/?q=1');
  assert.equal(Q.link('mailto:a@b.vn'), 'mailto:a@b.vn');
  assert.equal(Q.link('Phòng họp số 2'), 'Phòng họp số 2');
  assert.equal(Q.link('12.500'), '12.500');
  assert.equal(Q.link('a@b.vn'), 'a@b.vn');
  assert.equal(Q.link('  '), '');
});

test('Wi-Fi: ký tự đặc biệt có dấu \\ đứng trước, mạng không mật khẩu ghi nopass', () => {
  assert.equal(Q.wifi({ name: 'Văn phòng; tầng 2', pass: 'a:b,c"d\\e', type: 'WPA' }), 'WIFI:T:WPA;S:Văn phòng\\; tầng 2;P:a\\:b\\,c\\"d\\\\e;;');
  assert.equal(Q.wifi({ name: 'Khách', pass: 'bỏ qua', type: 'nopass', hidden: true }), 'WIFI:T:nopass;S:Khách;H:true;;');
  assert.equal(Q.wifi({ name: '', pass: 'x', type: 'WPA' }), '');
});

test('danh thiếp: bỏ ô trống, giữ chữ có dấu, không cho chữ gõ vào tạo thêm dòng', () => {
  const v = Q.card({ name: 'Nguyễn Văn A', org: 'Phòng A; B', phone: '0900 000 000', email: '', url: 'vidu.vn', address: 'Số 1,\nHải Phòng' });
  assert.equal(v, 'BEGIN:VCARD\r\nVERSION:3.0\r\nN:;Nguyễn Văn A;;;\r\nFN:Nguyễn Văn A\r\nORG:Phòng A\\; B\r\nTEL;TYPE=CELL:0900000000\r\nURL:https://vidu.vn\r\nADR:;;Số 1\\,\\nHải Phòng;;;;\r\nEND:VCARD');
  assert.equal(Q.card({ name: 'A\r\nTEL:113' }).split('\r\n').length, 5);
  assert.equal(Q.card({ name: ' ', phone: '1' }), '');
});

test('danh thiếp: mỗi số điện thoại một dòng, bỏ máy lẻ và số 0 trong ngoặc sau mã nước', () => {
  const tel = (phone) => [...Q.card({ name: 'A', phone }).matchAll(/^TEL;TYPE=CELL:(.*)$/gm)].map((m) => m[1].trim());
  for (const [typed, want] of [
    ['0912 345 678', ['0912345678']],
    ['0912.345.678 - 0987.654.321', ['0912345678', '0987654321']],
    ['0912-345-678', ['0912345678']],
    ['0912 - 345 - 678', ['0912345678']],
    ['0912345678/0987654321', ['0912345678', '0987654321']],
    ['0912345678, 0987654321; +84 28 3822 1234', ['0912345678', '0987654321', '+842838221234']],
    ['0912 345 678 0987 654 321', ['0912345678', '0987654321']],
    ['028 3822 1234 (máy lẻ 12)', ['02838221234']],
    ['028 3822 1234 ext. 12', ['02838221234']],
    ['028 3822 1234 máy lẻ 12, 0912 345 678', ['02838221234', '0912345678']],
    ['(+84) 912 345 678', ['+84912345678']],
    ['+84 (0)912 345 678', ['+84912345678']],
    ['(028) 3822 1234', ['02838221234']],
    ['1900 1234', ['19001234']],
    ['113', ['113']],
    ['ĐT: 0912 345 678', ['0912345678']],
    ['ĐT: 0912 345 678 - Fax: 024 3825 1234', ['0912345678', '02438251234']],
    ['Fax 024 3825 1234', ['02438251234']],
    ['Max 0912 345 678', ['0912345678']],
    ['Next 0912 345 678', ['0912345678']],
    ['024 3825 1234 x12', ['02438251234']],
    ['02438251234x12', ['02438251234']],
    ['chưa có', []],
  ]) assert.deepEqual(tel(typed), want, typed);
});

const text = (m) => m.map((r) => r.map((b) => (b ? '#' : '.')).join('')).join('\n');
test('mã QR: cỡ theo độ dài, ba ô góc, quá dài thì báo', () => {
  assert.equal(Q.encode('https://manh.info.vn').length, 25);
  for (const [n, size] of [[14, 21], [15, 25], [26, 25], [27, 29], [2331, 177]]) assert.equal(Q.encode('a'.repeat(n)).length, size, `${n} chữ`);
  const rows = text(Q.encode('a')).split('\n');
  for (const r of [rows[0].slice(0, 8), rows[0].slice(-8).split('').reverse().join(''), rows[14].slice(0, 8)]) assert.equal(r, '#######.');
  assert.equal(Q.encode('ạ'.repeat(777)).length, 177, 'chữ có dấu chiếm 3 byte');
  assert.throws(() => Q.encode('a'.repeat(2332)), /dài/);
});

test('mã QR: bốn mẫu đã đọc lại đúng bằng bộ giải mã jsQR 1.4.0 (01/01/2027) không đổi', () => {
  const h = createHash('sha256');
  for (const n of [1, 60, 300, 1400]) h.update(JSON.stringify(Q.encode('Tiếng Việt có dấu, https://manh.info.vn/?a=1&b=2; '.repeat(40).slice(0, n))));
  assert.equal(h.digest('hex').slice(0, 16), '3fa12154ced116ad');
});
