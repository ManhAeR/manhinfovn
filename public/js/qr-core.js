// Lõi của trang Tạo mã QR (tools/tao-ma-qr/): chữ nằm trong mã (link, Wi-Fi, danh thiếp) và các ô đen trắng của mã (ISO/IEC 18004).
// Hàm thuần, không đụng tới trang. Kiểm tra: tests/qr.test.mjs
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QRC = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* 1. CHỮ TRONG MÃ ======================================================== */
  const trim = (s) => String(s || '').trim();
  const link = (s) => (/^([a-z0-9-]+\.)+[a-z]{2,}([/?#:]\S*)?$/i.test(trim(s)) ? 'https://' : '') + trim(s);

  // mật khẩu giữ nguyên dấu cách ở hai đầu: có thể là một phần của mật khẩu
  const wifiText = (s) => String(s).replace(/[\\;,:"]/g, '\\$&');
  const wifi = ({ name, pass, type, hidden }) => (trim(name) ? `WIFI:T:${type};S:${wifiText(trim(name))};${type === 'nopass' ? '' : `P:${wifiText(pass)};`}${hidden ? 'H:true;' : ''};` : '');

  const cardText = (s) => trim(s).replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n');
  // các số gõ trong một ô, mỗi số một phần tử; bỏ máy lẻ (danh thiếp không có chỗ ghi) và số 0 trong ngoặc của "+84 (0)912…".
  // "x" là máy lẻ khi đứng riêng, không phải khi là chữ cuối của "Fax"
  function phones(s) {
    const text = trim(s).normalize('NFC').replace(/(?<!\p{L})(?:lẻ|nhánh|nội bộ|ext(?:ension)?|x|#)[\s.:]*\d+/giu, ' ').replace(/(\+\d{1,3}\s*)\(0\)/g, '$1');
    const out = [];
    for (const part of text.split(/[,;/|\n]/)) {
      let one = '';
      // cụm bắt đầu bằng + hoặc 0 là số mới khi số trước đã đủ: di động 10 chữ số, số bàn (02…) 11, số có mã nước 12 ký tự
      for (const t of part.match(/\+?\d+/g) || []) {
        if (one && (t[0] === '+' || (t[0] === '0' && one.length >= (one[0] === '+' ? 12 : one.startsWith('02') ? 11 : 10)))) { out.push(one); one = ''; }
        one += t;
      }
      out.push(one);
    }
    return out.filter((x) => x.length > 2); // "…/79" là cách viết tắt số thứ hai, không phải một số
  }
  function card({ name, org, title, phone, email, url, address }) {
    if (!trim(name)) return '';
    const line = (key, value) => (value ? [key + value] : []);
    return ['BEGIN:VCARD', 'VERSION:3.0',
      `N:;${cardText(name)};;;`, // cả họ tên ở ô "tên": điện thoại nào cũng hiện đúng thứ tự họ trước tên sau
      `FN:${cardText(name)}`,
      ...line('ORG:', cardText(org)), ...line('TITLE:', cardText(title)),
      ...phones(phone).map((x) => 'TEL;TYPE=CELL:' + x),
      ...line('EMAIL:', cardText(email)), ...line('URL:', cardText(link(url))),
      ...line('ADR:;;', trim(address) && cardText(address) + ';;;;'),
      'END:VCARD'].join('\r\n');
  }

  /* 2. Ô ĐEN TRẮNG: kiểu byte (UTF-8), mức sửa lỗi M (hỏng khoảng 15% vẫn đọc được) ===== */
  const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28]; // số byte sửa lỗi mỗi khối, theo cỡ 1–40
  const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49]; // số khối

  function rawBytes(v) { // số byte một mã cỡ v chứa được, tính cả phần sửa lỗi
    let bits = (16 * v + 128) * v + 64;
    if (v >= 2) { const n = Math.floor(v / 7) + 2; bits -= (25 * n - 10) * n - 55; if (v >= 7) bits -= 36; }
    return bits >> 3;
  }
  const dataBytes = (v) => rawBytes(v) - ECC[v] * BLOCKS[v];

  function mul(x, y) { // nhân trong GF(2^8), đa thức 0x11D
    let z = 0;
    for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; }
    return z;
  }
  function divisor(degree) {
    const out = new Array(degree - 1).fill(0).concat(1);
    for (let i = 0, root = 1; i < degree; i++, root = mul(root, 2)) for (let j = 0; j < degree; j++) out[j] = mul(out[j], root) ^ (out[j + 1] || 0);
    return out;
  }
  function remainder(data, div) {
    const out = div.map(() => 0);
    for (const b of data) { const f = b ^ out.shift(); out.push(0); div.forEach((d, i) => { out[i] ^= mul(d, f); }); }
    return out;
  }

  function codewords(bytes, v) {
    const cap = dataBytes(v), bits = [];
    const put = (value, n) => { for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16);
    for (const b of bytes) put(b, 8);
    put(0, Math.min(4, cap * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let pad = 0xEC; data.length < cap; pad ^= 0xEC ^ 0x11) data.push(pad);
    // chia khối, thêm byte sửa lỗi rồi xếp xen kẽ; khối ngắn đứng trước khối dài một byte
    const n = BLOCKS[v], short = n - (rawBytes(v) % n), size = Math.floor(rawBytes(v) / n) - ECC[v], div = divisor(ECC[v]);
    const parts = [];
    for (let i = 0, at = 0; i < n; i++) { const d = data.slice(at, at += size + (i < short ? 0 : 1)); parts.push({ d, e: remainder(d, div) }); }
    const out = [];
    for (let i = 0; i <= size; i++) for (const p of parts) if (i < p.d.length) out.push(p.d[i]);
    for (let i = 0; i < ECC[v]; i++) for (const p of parts) out.push(p.e[i]);
    return out;
  }

  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];

  // điểm phạt: mẫu nào ít vệt dài, ít mảng đặc, ít chỗ giống ô góc nhất thì máy quét dễ đọc nhất
  function penalty(m) {
    const n = m.length;
    let score = 0, dark = 0;
    for (const row of [...m, ...m.map((_, x) => m.map((r) => r[x]))]) {
      const s = row.map((b) => (b ? '1' : '0')).join('');
      for (const run of s.match(/0{5,}|1{5,}/g) || []) score += run.length - 2;
      for (let i = 0; i + 11 <= n; i++) { const w = s.slice(i, i + 11); if (w === '10111010000' || w === '00001011101') score += 40; }
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (m[y][x]) dark++;
      if (y && x && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) score += 3;
    }
    return score + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  }

  function encode(text) { // → mảng hàng, mỗi hàng là mảng true (đen) / false (trắng); chưa có viền trắng
    const bytes = new TextEncoder().encode(text);
    let v = 1;
    while (v <= 40 && bytes.length + (v < 10 ? 2 : 3) > dataBytes(v)) v++; // 4 bit kiểu + 8 hoặc 16 bit độ dài
    if (v > 40) throw new RangeError('Nội dung quá dài, không vừa một mã QR.');
    const n = v * 4 + 17, m = Array.from({ length: n }, () => new Array(n).fill(false)), fixed = m.map((r) => r.slice());
    const set = (x, y, on) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = !!on; fixed[y][x] = true; } };
    const square = (cx, cy, r, on) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) set(cx + dx, cy + dy, on(Math.max(Math.abs(dx), Math.abs(dy)))); };

    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [x, y] of [[3, 3], [n - 4, 3], [3, n - 4]]) square(x, y, 4, (d) => d !== 2 && d !== 4);
    if (v > 1) {
      const count = Math.floor(v / 7) + 2, step = Math.floor((v * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
      const at = [6, ...Array.from({ length: count - 1 }, (_, i) => n - 7 - (count - 2 - i) * step)];
      at.forEach((x, i) => at.forEach((y, j) => { if (!((!i && !j) || (!i && j === count - 1) || (i === count - 1 && !j))) square(x, y, 2, (d) => d !== 1); }));
    }
    if (v >= 7) {
      let rem = v;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      const bits = (v << 12) | rem;
      for (let i = 0; i < 18; i++) { const a = n - 11 + (i % 3), b = Math.floor(i / 3), on = (bits >>> i) & 1; set(a, b, on); set(b, a, on); }
    }
    const format = (mask) => {
      let rem = mask; // mức M có hai bit là 00
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const bits = ((mask << 10) | rem) ^ 0x5412, bit = (i) => (bits >>> i) & 1;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
      set(8, n - 8, true);
    };
    format(0); // giữ chỗ trước khi xếp dữ liệu

    const data = codewords(bytes, v);
    let i = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let k = 0; k < n; k++) for (const x of [right, right - 1]) {
        const y = ((right + 1) & 2) === 0 ? n - 1 - k : k;
        if (!fixed[y][x] && i < data.length * 8) { m[y][x] = !!((data[i >>> 3] >>> (7 - (i & 7))) & 1); i++; }
      }
    }
    const flip = (mask) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[mask](x, y) === 0) m[y][x] = !m[y][x]; };
    let best = 0, least = Infinity;
    for (let k = 0; k < 8; k++) { flip(k); format(k); const p = penalty(m); if (p < least) { least = p; best = k; } flip(k); }
    flip(best); format(best);
    return m;
  }

  // đường vẽ SVG: mỗi vệt đen trong một hàng là một thanh ngang; viền trắng 4 ô theo chuẩn
  const QUIET = 4;
  function svg(m) {
    const size = m.length + QUIET * 2;
    const d = m.map((row, y) => { let s = ''; for (let x = 0; x < row.length; x++) if (row[x] && !row[x - 1]) { let w = 1; while (row[x + w]) w++; s += `M${x + QUIET} ${y + QUIET}h${w}v1h-${w}z`; } return s; }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="1024" height="1024" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="#000" d="${d}"/></svg>`;
  }

  return { link, wifi, card, encode, svg, QUIET };
});
