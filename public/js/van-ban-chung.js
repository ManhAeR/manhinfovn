// Phần dùng chung của Dữ liệu hành chính (js/vbhc-core.js) và Đọc văn bản (js/doc-van-ban-core.js): để riêng cho trang Đọc văn bản
// khỏi tải cả bộ dữ liệu hành chính. Hàm thuần, không đụng tới trang. Kiểm tra: tests/vbhc.test.mjs, tests/doc-van-ban.test.mjs
(function (root, api) {
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.VBCHUNG = api;
})(typeof self !== 'undefined' ? self : this, (function () {
  'use strict';

  /* 1. CHỮ ================================================================ */
  // ký tự không có bề rộng: bỏ hẳn (đổi thành dấu cách thì "Nguy|ễn" bị tách đôi); dấu cách không ngắt dòng: dấu cách thường
  const stripInvisible = (s) => String(s == null ? '' : s).replace(/[\u200B\u200C\u200D\u2060\uFEFF]/g, '').replace(/\u00A0/g, ' ');
  // tiếng Việt không có luật hoa thường riêng nên giống toLocaleLowerCase('vi') mà nhanh hơn nhiều
  const lowerVi = (s) => s.toLowerCase();
  const upperVi = (s) => s.toUpperCase();
  // một tiếng viết được trong tiếng Việt (không xét dấu thanh, vì tên riêng như "Ea Sùp" vẫn đúng)
  const SYLLABLE = /^(?:ngh|ng|nh|ch|gh|gi|kh|ph|qu|th|tr|[bcdđghklmnpqrstvx])?(?:a(?:ch|ng|nh|[cimnoptuy])?|ă(?:ng|[cmnpt])|â(?:ng|[cmnptuy])|e(?:ng|[cmnopt])?|ê(?:ch|nh|[mnptu])?|i(?:ch|nh|[amnptu])?|iê(?:ng|[cmnptu])|oo(?:c|ng)|o(?:ng|[cimnpt])?|oa(?:ch|ng|nh|[cimnopty])?|oă(?:ng|[cmnt])|oe[not]?|ô(?:ng|[cimnpt])?|ơ[imnpt]?|u(?:ng|[acimnpt])?|uô(?:ng|[cimnt])|uâ(?:ng|[nty])|uê(?:ch|nh)?|uơ|uy(?:ch|nh|[anptu])?|uyê[nt]|ư(?:ng|[acimntu])?|ươ(?:ng|[cimnptu])|y|yê(?:ng|[mntu]))$/;
  const isSyllable = (w) => SYLLABLE.test(lowerVi(w).normalize('NFD').replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '').normalize('NFC'));

  /* 2. ĐỌC SỐ THÀNH CHỮ =================================================== */
  const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  function read3(n, full) {
    const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), u = n % 10;
    const out = [];
    if (full || h) out.push(DIGITS[h], 'trăm');
    if (t === 0 && u && (full || h)) out.push('linh');
    if (t === 1) out.push('mười'); else if (t > 1) out.push(DIGITS[t], 'mươi');
    if (u) out.push(u === 1 && t > 1 ? 'mốt' : u === 4 && t > 1 ? 'tư' : u === 5 && t > 0 ? 'lăm' : DIGITS[u]);
    return out.join(' ');
  }
  // Đọc số nguyên không âm (tới hàng tỷ tỷ) thành chữ: 1.250.000 → "một triệu hai trăm năm mươi nghìn"
  function numberToWords(num) {
    const n = BigInt(String(num).replace(/\D/g, '') || '0');
    if (n === 0n) return 'không';
    const UNITS = ['', ' nghìn', ' triệu'];
    // đọc phần dưới 1 tỷ; full: đứng sau phần tỷ nên nhóm trăm đọc đủ "không trăm"
    const below = (x, full) => {
      const parts = [];
      for (let i = 2; i >= 0; i--) {
        const g = Math.floor(x / 1000 ** i) % 1000;
        if (g) parts.push(read3(g, full || parts.length > 0) + UNITS[i]);
      }
      return parts.join(' ');
    };
    // 1.500 tỷ là "một nghìn năm trăm tỷ": đọc số tỷ như một số riêng rồi mới thêm chữ "tỷ"
    const read = (x, full) => {
      const high = x / 1000000000n, low = Number(x % 1000000000n);
      return [high ? read(high, full) + ' tỷ' : '', low ? below(low, full || high > 0n) : ''].filter(Boolean).join(' ');
    };
    return read(n, false);
  }

  /* 3. TỆP ZIP (.xlsx, .docx) ============================================= */
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  async function inflateRaw(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function unzip(buf) {
    const b = new Uint8Array(buf);
    let eocd = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Không đọc được tệp: cần đúng định dạng .xlsx hoặc .docx, không đặt mật khẩu (tệp .xls, .doc cũ: mở rồi lưu lại dạng mới)');
    const count = u16(b, eocd + 10);
    let p = u32(b, eocd + 16);
    const files = {};
    const dec = new TextDecoder();
    for (let n = 0; n < count; n++) {
      if (u32(b, p) !== 0x02014b50) break;
      const method = u16(b, p + 10), csize = u32(b, p + 20), nlen = u16(b, p + 28), elen = u16(b, p + 30), clen = u16(b, p + 32), loc = u32(b, p + 42);
      const name = dec.decode(b.subarray(p + 46, p + 46 + nlen));
      const start = loc + 30 + u16(b, loc + 26) + u16(b, loc + 28);
      files[name] = { method, data: b.subarray(start, start + csize), crc: u32(b, p + 16), size: u32(b, p + 24) };
      p += 46 + nlen + elen + clen;
    }
    return {
      names: Object.keys(files),
      raw: (name) => files[name],
      async text(name) {
        const f = files[name];
        if (!f) return null;
        const raw = f.method === 0 ? f.data : f.method === 8 ? await inflateRaw(f.data) : null;
        if (!raw) throw new Error('Kiểu nén trong tệp chưa hỗ trợ');
        return dec.decode(raw);
      },
    };
  }
  const xmlUnescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, '&');

  return { stripInvisible, lowerVi, upperVi, isSyllable, numberToWords, unzip, xmlUnescape };
})());
