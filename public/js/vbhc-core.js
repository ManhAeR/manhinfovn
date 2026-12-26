/* Lõi xử lý của "Bộ tiện ích Chuẩn hóa & Tra cứu Dữ liệu Hành chính" (tools/tien-ich-tra-cuu-vbhc/).
   Chỉ có hàm thuần, không đụng tới trang: trang (js/tien-ich-vbhc.js), Web Worker (tools/tien-ich-tra-cuu-vbhc/vbhc-worker.js)
   và test (tests/vbhc.test.mjs) cùng dùng một bản. Mọi dữ liệu xử lý ngay trên máy, không gửi đi đâu. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.VBHC = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* =====================================================================
     1. DỮ LIỆU HÀNH CHÍNH: 34 ĐVHC cấp tỉnh (NQ 202/2025/QH15, mã theo QĐ 19/2025/QĐ-TTg, hiệu lực 01/07/2025)
     old: tỉnh cũ kèm mã 3 số trên CCCD; plates: ký hiệu biển số của tỉnh cũ (TT 79/2024, gộp theo tỉnh mới ở TT 51/2025).
     Diện tích, dân số: số liệu tham khảo của đề án sắp xếp.
     ===================================================================== */
  const P = (code, name, type, region, old, area, pop) => ({ code, name, type, region, status: old.length > 1 ? 'Sáp nhập' : 'Giữ nguyên', old, area, pop });
  const O = (name, code, plates) => ({ name, code, plates });
  const R1 = 'Đồng bằng sông Hồng', R2 = 'Trung du và miền núi phía Bắc', R3 = 'Bắc Trung Bộ',
    R4 = 'Duyên hải Nam Trung Bộ và Tây Nguyên', R5 = 'Đông Nam Bộ', R6 = 'Đồng bằng sông Cửu Long';
  const PROVINCES = [
    P('01', 'Thành phố Hà Nội', 'TP TW', R1, [O('Hà Nội', '001', ['29', '30', '31', '32', '33', '40'])], 3359.84, 8807523),
    P('04', 'Tỉnh Cao Bằng', 'Tỉnh', R2, [O('Cao Bằng', '004', ['11'])], 6700.39, 573119),
    P('08', 'Tỉnh Tuyên Quang', 'Tỉnh', R2, [O('Hà Giang', '002', ['23']), O('Tuyên Quang', '008', ['22'])], 13795.6, 1865270),
    P('11', 'Tỉnh Điện Biên', 'Tỉnh', R2, [O('Điện Biên', '011', ['27'])], 9539.93, 673091),
    P('12', 'Tỉnh Lai Châu', 'Tỉnh', R2, [O('Lai Châu', '012', ['25'])], 9068.73, 512601),
    P('14', 'Tỉnh Sơn La', 'Tỉnh', R2, [O('Sơn La', '014', ['26'])], 14109.83, 1404587),
    P('15', 'Tỉnh Lào Cai', 'Tỉnh', R2, [O('Lào Cai', '010', ['24']), O('Yên Bái', '015', ['21'])], 13257, 1778785),
    P('19', 'Tỉnh Thái Nguyên', 'Tỉnh', R2, [O('Bắc Kạn', '006', ['97']), O('Thái Nguyên', '019', ['20'])], 8375.3, 1799489),
    P('20', 'Tỉnh Lạng Sơn', 'Tỉnh', R2, [O('Lạng Sơn', '020', ['12'])], 8310.18, 881384),
    P('22', 'Thành phố Quảng Ninh', 'TP TW', R1, [O('Quảng Ninh', '022', ['14'])], 6231.27, 1523400),
    P('24', 'Thành phố Bắc Ninh', 'TP TW', R1, [O('Bắc Giang', '024', ['98']), O('Bắc Ninh', '027', ['99'])], 4713.75, 3989623),
    P('25', 'Tỉnh Phú Thọ', 'Tỉnh', R2, [O('Hòa Bình', '017', ['28']), O('Vĩnh Phúc', '026', ['88']), O('Phú Thọ', '025', ['19'])], 9361.4, 4022638),
    P('31', 'Thành phố Hải Phòng', 'TP TW', R1, [O('Hải Dương', '030', ['34']), O('Hải Phòng', '031', ['15', '16'])], 3194.7, 4664124),
    P('33', 'Tỉnh Hưng Yên', 'Tỉnh', R1, [O('Thái Bình', '034', ['17']), O('Hưng Yên', '033', ['89'])], 2514.8, 3567943),
    P('37', 'Tỉnh Ninh Bình', 'Tỉnh', R1, [O('Hà Nam', '035', ['90']), O('Nam Định', '036', ['18']), O('Ninh Bình', '037', ['35'])], 3942.6, 4412264),
    P('38', 'Tỉnh Thanh Hóa', 'Tỉnh', R3, [O('Thanh Hóa', '038', ['36'])], 11114.71, 4324783),
    P('40', 'Tỉnh Nghệ An', 'Tỉnh', R3, [O('Nghệ An', '040', ['37'])], 16486.49, 3831694),
    P('42', 'Tỉnh Hà Tĩnh', 'Tỉnh', R3, [O('Hà Tĩnh', '042', ['38'])], 5994.45, 1622901),
    P('44', 'Tỉnh Quảng Trị', 'Tỉnh', R3, [O('Quảng Bình', '044', ['73']), O('Quảng Trị', '045', ['74'])], 12700, 1870845),
    P('46', 'Thành phố Huế', 'TP TW', R3, [O('Thừa Thiên Huế', '046', ['75'])], 4947.11, 1432986),
    P('48', 'Thành phố Đà Nẵng', 'TP TW', R4, [O('Quảng Nam', '049', ['92']), O('Đà Nẵng', '048', ['43'])], 11859.6, 3065628),
    P('51', 'Tỉnh Quảng Ngãi', 'Tỉnh', R4, [O('Kon Tum', '062', ['82']), O('Quảng Ngãi', '051', ['76'])], 14832.6, 2161755),
    P('52', 'Tỉnh Gia Lai', 'Tỉnh', R4, [O('Bình Định', '052', ['77']), O('Gia Lai', '064', ['81'])], 21576.5, 3583693),
    P('56', 'Tỉnh Khánh Hòa', 'Tỉnh', R4, [O('Ninh Thuận', '058', ['85']), O('Khánh Hòa', '056', ['79'])], 8555.9, 2243554),
    P('66', 'Tỉnh Đắk Lắk', 'Tỉnh', R4, [O('Phú Yên', '054', ['78']), O('Đắk Lắk', '066', ['47'])], 18096.4, 3346853),
    P('68', 'Tỉnh Lâm Đồng', 'Tỉnh', R4, [O('Đắk Nông', '067', ['48']), O('Bình Thuận', '060', ['86']), O('Lâm Đồng', '068', ['49'])], 24233.1, 3872999),
    P('75', 'Thành phố Đồng Nai', 'TP TW', R5, [O('Bình Phước', '070', ['93']), O('Đồng Nai', '075', ['39', '60'])], 12737.2, 4491408),
    P('79', 'Thành phố Hồ Chí Minh', 'TP TW', R5, [O('Bình Dương', '074', ['61']), O('Bà Rịa - Vũng Tàu', '077', ['72']),
      O('Hồ Chí Minh', '079', ['41', '50', '51', '52', '53', '54', '55', '56', '57', '58', '59'])], 6772.6, 14002598),
    P('80', 'Tỉnh Tây Ninh', 'Tỉnh', R5, [O('Long An', '080', ['62']), O('Tây Ninh', '072', ['70'])], 8536.5, 3254170),
    P('82', 'Tỉnh Đồng Tháp', 'Tỉnh', R6, [O('Tiền Giang', '082', ['63']), O('Đồng Tháp', '087', ['66'])], 5938.7, 4370046),
    P('86', 'Tỉnh Vĩnh Long', 'Tỉnh', R6, [O('Bến Tre', '083', ['71']), O('Trà Vinh', '084', ['84']), O('Vĩnh Long', '086', ['64'])], 6296.2, 4257581),
    P('91', 'Tỉnh An Giang', 'Tỉnh', R6, [O('Kiên Giang', '091', ['68']), O('An Giang', '089', ['67'])], 9888.9, 4952238),
    P('92', 'Thành phố Cần Thơ', 'TP TW', R6, [O('Sóc Trăng', '094', ['83']), O('Hậu Giang', '093', ['95']), O('Cần Thơ', '092', ['65'])], 6360.8, 4199824),
    P('96', 'Tỉnh Cà Mau', 'Tỉnh', R6, [O('Bạc Liêu', '095', ['94']), O('Cà Mau', '096', ['69'])], 7942.4, 2606672),
  ];
  PROVINCES.forEach(p => { p.plates = p.old.flatMap(o => o.plates).sort(); });
  const shortName = (p) => p.name.replace(/^(Tỉnh|Thành phố) /, '');

  // 63 mã tỉnh cũ (3 số đầu CCCD = nơi đăng ký khai sinh, không đổi theo sáp nhập)
  const OLD_MAP = {};
  const OLD_LIST = [];
  const PLATE_MAP = {};
  PROVINCES.forEach(p => p.old.forEach(o => {
    const e = { oldCode: o.code, oldName: o.name, newCode: p.code, newName: p.name, status: p.status, plates: o.plates };
    OLD_MAP[o.code] = e;
    OLD_LIST.push(e);
    o.plates.forEach(pl => { PLATE_MAP[pl] = { plate: pl, oldName: o.name, newName: p.name, newCode: p.code, merged: p.status === 'Sáp nhập' }; });
  }));
  OLD_LIST.sort((a, b) => a.oldCode.localeCompare(b.oldCode));
  PLATE_MAP['80'] = { plate: '80', oldName: 'Cơ quan Trung ương', newName: 'Xe của cơ quan, tổ chức ở Trung ương', newCode: '', merged: false };

  // 13 đặc khu (ĐVHC cấp xã ở hải đảo, từ 01/07/2025)
  const SPECIAL_ZONES = [
    ['Vân Đồn', '22'], ['Cô Tô', '22'], ['Cát Hải', '31'], ['Bạch Long Vĩ', '31'], ['Cồn Cỏ', '44'], ['Hoàng Sa', '48'],
    ['Lý Sơn', '51'], ['Trường Sa', '56'], ['Phú Quý', '68'], ['Côn Đảo', '79'], ['Phú Quốc', '91'], ['Kiên Hải', '91'], ['Thổ Châu', '91'],
  ].map(([name, code]) => ({ name, provinceCode: code, province: PROVINCES.find(p => p.code === code).name }));

  /* =====================================================================
     2. TIỆN ÍCH CHUỖI
     ===================================================================== */
  // ký tự không có bề rộng: bỏ hẳn (đổi thành dấu cách thì "Nguy|ễn" bị tách đôi); dấu cách không ngắt dòng: dấu cách thường
  const stripInvisible = (s) => String(s == null ? '' : s).replace(/[\u200B\u200C\u200D\u2060\uFEFF]/g, '').replace(/\u00A0/g, ' ');
  const removeAccents = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  const fold = (s) => removeAccents(stripInvisible(s)).toLowerCase().replace(/\s+/g, ' ').trim();
  const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // \b của JS chỉ hiểu chữ ASCII: "Đ", "ủy" không có ranh giới. Dùng ranh giới theo chữ Unicode.
  const wordRe = (word, flags = 'giu') => new RegExp('(?<![\\p{L}\\p{N}])' + reEscape(word) + '(?![\\p{L}\\p{N}])', flags);
  // tiếng Việt không có luật hoa thường riêng nên giống toLocaleLowerCase('vi') mà nhanh hơn nhiều
  const lowerVi = (s) => s.toLowerCase();
  const upperVi = (s) => s.toUpperCase();
  const digitsOnly = (s) => String(s).replace(/\D/g, '');

  /* =====================================================================
     3. BẢNG CSV / TSV (có ngoặc kép, dấu phân cách trong ô, xuống dòng trong ô)
     ===================================================================== */
  function detectSep(firstLine) {
    const counts = { '\t': 0, ';': 0, ',': 0 };
    let q = false;
    for (const ch of firstLine) { if (ch === '"') q = !q; else if (!q && ch in counts) counts[ch]++; }
    return counts['\t'] ? '\t' : counts[';'] > counts[','] ? ';' : counts[','] ? ',' : '\t';
  }
  // at: nhận số thứ tự của từng dòng trả về, tính cả dòng trống
  function parseDelimited(text, sep, at) {
    const src = String(text).replace(/^\uFEFF/, '');
    if (!sep) sep = detectSep(src.replace(/^\s*\n/, '').split(/\r?\n/, 1)[0]);
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (q) {
        if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"' && cell === '') q = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && src[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    // ="0912..." là cách Excel giữ số 0 đầu: bỏ vỏ khi đọc lại
    // dấu ' mà csvCell thêm trước ô dạng công thức cũng bỏ khi đọc lại tệp do trang xuất ra
    return rows.filter((r, i) => r.some(c => c.trim() !== '') && (!at || at.push(i + 1))).map(r => r.map(c => c.replace(/^="(.*)"$/s, '$1').replace(/^'(?=[=+\-@])/, '').trim()));
  }
  // Ô CSV cho Excel: số dài hoặc có số 0 đầu bọc ="..." để Excel không xóa số 0 / đổi sang 1E+11
  function csvCell(val) {
    const s = String(val == null ? '' : val);
    const esc = s.replace(/"/g, '""');
    if (/^0\d+$/.test(s) || /^\d{10,}$/.test(s)) return '="' + esc + '"';
    // ô mà Excel sẽ chạy như công thức (=, +, -, @ ở đầu): thêm ' để Excel giữ là chữ; số thường như -5.000 vẫn là số
    if (s.length > 1 && /^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d.,]*\d[\d.,]*$/.test(s)) return '"\'' + esc + '"';
    if (/[",\n\r;\t]/.test(s)) return '"' + esc + '"';
    return s;
  }
  // bảng → chữ cho ô dán: ô có Tab, xuống dòng hoặc dấu " ở đầu phải bọc trong ngoặc kép, không thì parseDelimited đọc lại thành dòng khác
  const rowsToText = (rows) => rows.map(r => r.map(c => (/[\t\r\n]|^"/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c)).join('\t')).join('\n');
  // Tách cột bằng Tab, lưu UTF-16LE có BOM (xem toUtf16le): Excel mở đúng cột và đúng dấu tiếng Việt
  // dù máy đặt dấu phẩy hay dấu chấm phẩy để tách cột (CSV dấu phẩy dồn hết vào một cột trên máy kiểu Việt Nam)
  const toCsv = (headers, rows) => '\uFEFF' + [headers, ...rows].filter(Boolean).map(r => r.map(csvCell).join('\t')).join('\r\n');
  // chuỗi → byte UTF-16LE (ký tự \uFEFF ở đầu thành BOM FF FE)
  function toUtf16le(text) {
    const s = String(text), b = new Uint8Array(s.length * 2);
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2 * i] = c & 255; b[2 * i + 1] = c >> 8; }
    return b;
  }

  /* =====================================================================
     4. NGÀY THÁNG (Nghị định 30/2020: ngày < 10 và tháng 1, 2 thêm số 0)
     ===================================================================== */
  const EN_MONTHS = { jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
    aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12 };
  const VN_DAYS = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'];
  function isValidDate(y, m, d) {
    if (y < 1000 || y > 9999 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }
  const expandYear = (yy, pivot) => (yy >= 100 ? yy : yy <= pivot ? 2000 + yy : 1900 + yy);
  function serialToDate(serial) {
    const dt = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }
  // sau ngày chỉ được có giờ, buổi, tên thứ: "08:30", "8:30:00 SA", "T08:30:00.000Z", "lúc 8h30", "8 giờ 30 phút sáng", "(thứ Năm)". Còn chữ khác ("họp", "đến 7/3") thì không phải ô ngày, đổi là mất chữ
  const WEEKDAY = 'thứ (?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ nhật';
  const CLOCK = '(?:(?:vào\\s+)?lúc\\s+)?(?:\\d{1,2}(?::\\d{2}){1,2}(?:\\.\\d+)?\\s*(?:[ap]m|sa|ch|z|utc|giờ|[+-]\\d{2}:?\\d{2})?|\\d{1,2}\\s*(?:h|giờ)\\s*(?:\\d{1,2}(?:\\s*phút)?)?)';
  const TIME_TAIL = '(?:(?:T|[,\\s]\\s*)' + CLOCK + ')?(?:\\s*(?:buổi\\s+)?(?:sáng|trưa|chiều|tối))?(?:[,\\s]+(?:' + WEEKDAY + '|cn)|\\s*\\((?:' + WEEKDAY + '|cn)\\))?$';
  const DATE_ISO = new RegExp('^(\\d{4})[/\\-.](\\d{1,2})[/\\-.](\\d{1,2})' + TIME_TAIL, 'iu'), DATE_DMY = new RegExp('^(\\d{1,2})[/\\-.](\\d{1,2})[/\\-.](\\d{4}|\\d{2})' + TIME_TAIL, 'iu');
  const DATE_WORDS = new RegExp('(?:ng[aà]y\\s*)?(\\d{1,2})\\s*(?:th[aá]ng|thg)\\s*(\\d{1,2})(?!\\d)[,\\s/]*(?:n[aă]m\\s*)?(\\d{2,4})' + TIME_TAIL, 'iu');
  const DATE_HEAD = new RegExp('^(?:(?:' + WEEKDAY + ')[,\\s]+)?(?:ng[aà]y[\\s:]*)?(?=\\d)', 'iu');
  function parseVNDate(raw, amb = 'DMY', pivot = 35) {
    // "thứ Hai, ngày 5/3/2026.": bỏ tên thứ, chữ "ngày" và dấu cuối câu
    const cell = stripInvisible(raw).normalize('NFC').trim(), s = cell.replace(DATE_HEAD, '').replace(/\s*[.,;]+$/, '');
    if (!s) return { ok: false, kind: 'Trống', err: 'Dòng trống' };
    const done = (y, m, d, kind) => (isValidDate(y, m, d) ? { ok: true, y, m, d, kind } : { ok: false, kind, err: `Ngày không có trên lịch (${d}/${m}/${y})` });
    let m1;
    if (/^\d{5}$/.test(cell)) { // số ngày kiểu Excel: 46027 = 05/01/2026; "15000." thì không phải
      const n = +s;
      if (n >= 1 && n <= 80000) { const r = serialToDate(n); return { ok: true, ...r, kind: 'Số ngày Excel' }; }
    }
    if ((m1 = s.match(/^(\d{4})(\d{2})(\d{2})$/))) return done(+m1[1], +m1[2], +m1[3], 'YYYYMMDD');
    if ((m1 = s.match(DATE_ISO))) return done(+m1[1], +m1[2], +m1[3], 'ISO (YYYY-MM-DD)');
    if ((m1 = s.match(DATE_WORDS))) return done(expandYear(+m1[3], pivot), +m1[2], +m1[1], 'Chữ tiếng Việt');
    if ((m1 = s.match(/^(\d{1,2})\s+([a-z]{3,9})\.?[,\s]+(\d{4})$/i)) && EN_MONTHS[m1[2].toLowerCase()]) return done(+m1[3], EN_MONTHS[m1[2].toLowerCase()], +m1[1], 'Tiếng Anh');
    if ((m1 = s.match(/^([a-z]{3,9})\.?\s+(\d{1,2})[,\s]+(\d{4})$/i)) && EN_MONTHS[m1[1].toLowerCase()]) return done(+m1[3], EN_MONTHS[m1[1].toLowerCase()], +m1[2], 'Tiếng Anh');
    if ((m1 = s.match(DATE_DMY))) {
      const a = +m1[1], b = +m1[2], y = expandYear(+m1[3], pivot);
      let d, m;
      if (a > 12 && b <= 12) { d = a; m = b; } else if (b > 12 && a <= 12) { d = b; m = a; } else if (amb === 'MDY') { m = a; d = b; } else { d = a; m = b; }
      return done(y, m, d, a <= 12 && b <= 12 ? `Số (${amb === 'MDY' ? 'tháng trước' : 'ngày trước'})` : 'Số D/M/Y');
    }
    if ((m1 = s.match(/^(\d{1,2})[/\-.](\d{4})$/))) return done(+m1[2], +m1[1], 1, 'Tháng/Năm');
    return { ok: false, kind: 'Không nhận diện', err: 'Không đọc được ngày tháng' };
  }
  function formatVNDate(y, m, d, fmt = 'DD/MM/YYYY') {
    const dd = String(d).padStart(2, '0'), mm = String(m).padStart(2, '0');
    const mND = m <= 2 ? mm : String(m); // NĐ 30: chỉ tháng 1, 2 thêm số 0
    switch (fmt) {
      case 'DD-MM-YYYY': return `${dd}-${mm}-${y}`;
      case 'YYYY-MM-DD': return `${y}-${mm}-${dd}`;
      case 'DD/MM/YY': return `${dd}/${mm}/${String(y).slice(-2)}`;
      case 'ND30': return `ngày ${dd} tháng ${mND} năm ${y}`;
      case 'FULL_PAD': return `ngày ${dd} tháng ${mm} năm ${y}`;
      case 'FULL_DOW': return `${VN_DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ngày ${dd} tháng ${mND} năm ${y}`;
      default: return `${dd}/${mm}/${y}`;
    }
  }

  /* =====================================================================
     5. VIẾT HOA THEO NĐ 30/2020, ĐỊA CHỈ 2 CẤP (Luật 72/2025/QH15), CƠ QUAN, VIỆN DẪN VĂN BẢN
     ===================================================================== */
  const capWord = (w) => w.split(/([-'’])/).map(p => (p ? upperVi(p[0]) + lowerVi(p.slice(1)) : '')).join(''); // Ê-đê, H'Hen
  const titleCaseVN = (s) => s.split(' ').map(capWord).join(' ');
  const ADMIN_PREFIXES = ['tỉnh', 'thành phố', 'quận', 'huyện', 'thị xã', 'phường', 'xã', 'thị trấn', 'đặc khu', 'thôn', 'xóm', 'ấp', 'bản', 'làng',
    'buôn', 'tổ', 'tổ dân phố', 'khu phố', 'khu dân cư', 'khóm', 'đường', 'phố', 'đại lộ', 'ngõ', 'ngách', 'hẻm', 'kiệt', 'số', 'nhà', 'tầng', 'tòa nhà',
    'căn hộ', 'lô', 'khu đô thị', 'khu công nghiệp', 'số nhà', 'chung cư', 'khu tập thể', 'tiểu khu', 'khu vực'].sort((a, b) => b.length - a.length);
  // chỉ là từ chung khi có số theo sau: "Đội Cấn", "đường Tỉnh Đội" là tên riêng
  const NUMBERED = /^(?:(?:đường )?(?:quốc|tỉnh|huyện|hương) lộ|đường (?:tỉnh|huyện)|khu|đội|cụm)(?= (?:số )?\p{L}?\d)/u;
  // T., H., X., Đ. còn là chữ đệm viết tắt trong tên đường ("Nguyễn T. Minh Khai"): chỉ mở khi đứng đầu một đoạn; X., Đ. cả khi đứng ngay sau số ("12 Đ. Lê Lợi")
  const ADDRESS_ABBR = [ // [mẫu viết tắt, cụm đầy đủ]; mẫu so khớp có ranh giới chữ Unicode
    [/(?<![\p{L}\p{N}])TP\.?\s*(?=\p{L})/giu, 'thành phố '], [/(?<![\p{L}\p{N}])TT\.?\s+/gu, 'thị trấn '], [/(?<![\p{L}\p{N}])TX\.?\s+/gu, 'thị xã '],
    [/(?<![\p{L}\p{N}])TDP\.?\s*/giu, 'tổ dân phố '], [/(?<![\p{L}\p{N}])KP\.?\s+/gu, 'khu phố '], [/(?<![\p{L}\p{N}])ĐK\.?\s+/gu, 'đặc khu '],
    [/(?<![\p{L}\p{N}])P\.\s*/giu, 'phường '], [/(?<![\p{L}\p{N}])P\s+(?=\p{L})/gu, 'phường '], [/(?<=(?:^|[,;]|\s[-–]\s)\s*|\d[\p{L}\d/\-]*\s+)X\.\s*/giu, 'xã '], [/(?<=(?:^|[,;]|\s[-–]\s)\s*|\d[\p{L}\d/\-]*\s+)X\s+(?=\p{L})/gu, 'xã '],
    [/(?<![\p{L}\p{N}])Q\.\s*/giu, 'quận '], [/(?<![\p{L}\p{N}])Q\s+(?=\p{L}|\d)/gu, 'quận '], [/(?<=(?:^|[,;]|\s[-–]\s)\s*)H\.\s*/giu, 'huyện '], [/(?<=(?:^|[,;]|\s[-–]\s)\s*)H\s+(?=\p{L})/gu, 'huyện '],
    [/(?<=(?:^|[,;]|\s[-–]\s)\s*)T\.\s*/giu, 'tỉnh '], [/(?<=(?:^|[,;]|\s[-–]\s)\s*)T\s+(?=\p{L})/gu, 'tỉnh '], [/(?<=(?:^|[,;]|\s[-–]\s)\s*|\d[\p{L}\d/\-]*\s+)Đ\.\s*/giu, 'đường '],
  ];
  // "P5", "Q3", "P 12" đứng riêng một đoạn, hoặc đứng trước quận, thành phố; "P501", "P12 CT5", "Q3 Tower" là số phòng, tên tòa nhà. P12 ở ngay đầu địa chỉ
  // cũng là số phòng, trừ khi phần sau chỉ còn quận, thành phố, tỉnh. Đã ghi phường, quận bằng chữ thì giữ nguyên: [đã ghi, mẫu, cụm đầy đủ]
  const NUMBER_ABBR = [
    [/(?<!\p{L})(?:phường|(?<!thị |(?:nhà|nhà ở|căn hộ|chung cư|khu) (?=xã hội))xã(?! đàn)|thị trấn|đặc khu)\s/iu,
      /(?:(?<=(?:[,;]|\s[-–]\s)\s*)P\s*(?=\d{1,2}\s*(?:$|[,;]|[-–]\s|Q\s*\d|(?:quận|huyện|thị xã|thành phố|tỉnh)\s))|^\s*P\s*(?=\d{1,2}[\s,;–-]*(?:$|Q\s*\d|(?:quận|huyện|thị xã|thành phố|tỉnh)\s)))/giu, 'phường '],
    [/(?<!\p{L}|đường )(?:quận|huyện(?! lộ(?!\p{L})))\s/iu, /(?<=(?:^|[,;]|\s[-–]\s|phường \d{1,2})\s*)Q\s*(?=\d{1,2}\s*(?:$|[,;]|[-–]\s|(?:thành phố|tỉnh)\s))/giu, 'quận '],
  ];
  function capAdminSegment(part) {
    let p = lowerVi(part.trim()).replace(/(?<![\p{L}])(hcm|tphcm|sài gòn)(?![\p{L}])/gu, 'hồ chí minh');
    const out = [];
    const house = p.match(/^\d[\p{L}\d/\-]*(?=\s)/u); // "12 đường lê lợi": số nhà đứng đầu, không có chữ "số"
    if (house) { out.push(upperVi(house[0])); p = p.slice(house[0].length).trim(); }
    // "số 12 đường lê lợi": tiền tố + số nhà + tiền tố + tên riêng; chỉ tên riêng viết hoa
    while (p) {
      const pre = (p.match(NUMBERED) || [])[0] || ADMIN_PREFIXES.find(x => p === x || p.startsWith(x + ' '));
      if (!pre) { out.push(titleCaseVN(p)); break; }
      out.push(pre);
      p = p.slice(pre.length).trim();
      if (/^số \p{L}?\d/u.test(p)) { out.push('số'); p = p.slice(3).trim(); } // "tổ dân phố số 7"
      const num = p.match(/^[\p{L}\d/\-]*\d[\p{L}\d/\-]*(?=\s|$)/u);
      if (!num) { if (p) out.push(titleCaseVN(p)); break; } // sau tiền tố không có số: phần còn lại là tên riêng ('thành phố buôn ma thuột')
      out.push(upperVi(num[0])); p = p.slice(num[0].length).trim();
    }
    return out.join(' ').replace(/^thành phố Hồ Chí Minh$/, 'Thành phố Hồ Chí Minh');
  }
  function normalizeAddress(line, expandAbbr = true, capFirst = false) {
    let s = line;
    if (expandAbbr) {
      ADDRESS_ABBR.forEach(([re, full]) => { s = s.replace(re, full); });
      NUMBER_ABBR.forEach(([named, re, full]) => { if (!named.test(s)) s = s.replace(re, full); });
    }
    const bits = s.split(/\s*([,;]|\s[-–]\s)\s*/); // đoạn, dấu ngăn, đoạn, …
    let out = '';
    for (let i = 0; i < bits.length; i += 2) {
      const seg = capAdminSegment(bits[i]);
      if (seg) out += (out && (/[,;]/.test(bits[i - 1]) ? bits[i - 1] + ' ' : ` ${bits[i - 1].trim()} `)) + seg;
    }
    if (capFirst && out) out = upperVi(out[0]) + out.slice(1);
    return out;
  }
  const MERGED_OLD = PROVINCES.filter(p => p.status === 'Sáp nhập').flatMap(p => p.old.filter(o => o.name !== shortName(p)).map(o => ({ old: o.name, now: p.name })));
  // Cảnh báo địa chỉ còn theo 3 cấp cũ: từ 01/07/2025 chỉ còn tỉnh và xã/phường/đặc khu (Luật 72/2025/QH15)
  // tên tỉnh cũ hoặc mới, có hay không "tỉnh"/"thành phố" → { now: tỉnh mới, old: tên tỉnh cũ hoặc null }
  const provKey = (s) => fold(s).replace(/^(tinh|thanh pho|tp)\.?\s+/, '').replace(/^thua thien\s*-?\s*/, '');
  const PROV_BY_KEY = new Map(); // tên đang dùng xếp trước tên cũ
  for (const p of PROVINCES) PROV_BY_KEY.set(provKey(shortName(p)), { now: p, old: null });
  for (const p of PROVINCES) for (const o of p.old) { const k = provKey(o.name); if (!PROV_BY_KEY.has(k)) PROV_BY_KEY.set(k, { now: p, old: o.name }); }
  const provinceOf = (name) => PROV_BY_KEY.get(provKey(name)) || null;
  // tách địa chỉ thành các đoạn và chỉ ra đoạn xã, huyện, tỉnh
  function addressParts(addr) {
    const segs = normalizeAddress(stripInvisible(addr).replace(/\s+/g, ' ').trim(), true, false).split(',').map(x => x.trim()).filter(Boolean);
    let tinh = -1, prov = null;
    for (let i = segs.length - 1; i >= 0 && tinh < 0; i--) {
      if (i !== segs.length - 1 && !/^(tỉnh|thành phố)\s/i.test(segs[i])) continue;
      const p = provinceOf(segs[i]);
      if (p) { tinh = i; prov = p; }
    }
    let xa = -1, huyen = -1;
    segs.forEach((seg, i) => {
      if (i === tinh) return;
      const k = (lowerVi(seg).match(/^(xã|phường|thị trấn|đặc khu|quận|huyện(?! lộ(?!\p{L}))|thị xã|thành phố)\s/u) || [])[1];
      if (k === 'xã' || k === 'phường' || k === 'thị trấn' || k === 'đặc khu') xa = i;
      else if (k) huyen = i;
    });
    return { segs, tinh, prov, xa, huyen };
  }
  const communeSets = new WeakMap();
  // xã ghi trong địa chỉ có trong danh mục xã của tỉnh đó không (khi đã mở danh mục)
  function communeWarning(addr, communes) {
    if (!communes || !communes.length) return null;
    const a = addressParts(addr);
    if (a.xa < 0 || !a.prov || a.prov.old) return null;
    if (!communeSets.has(communes)) { // danh mục hơn 3.000 xã: chia theo tỉnh một lần cho cả bảng
      const sets = new Map();
      for (const c of communes) { if (!sets.has(c.provinceCode)) sets.set(c.provinceCode, new Set()); sets.get(c.provinceCode).add(stripLevel(c.name)); }
      communeSets.set(communes, sets);
    }
    const names = communeSets.get(communes).get(a.prov.now.code);
    return !names || names.has(stripLevel(a.segs[a.xa])) ? null // danh mục có thể ghi "Ba Đình" và để cấp ở cột riêng
      : `Không thấy "${a.segs[a.xa]}" trong danh mục xã của ${a.prov.now.name}`;
  }
  const stripLevel = (x) => fold(x).replace(/^(xa|phuong|thi tran|dac khu|quan|huyen|thi xa|thanh pho|tinh|tp)\.?\s+/, '');
  // Bảng chuyển đổi xã cũ → xã mới (người dùng mở tệp của tỉnh): cần cột xã cũ và xã mới; huyện cũ, tỉnh cũ, tỉnh mới nếu có
  function parseAddressMap(rows) {
    if (!rows.length) return [];
    const head = rows[0].map(fold);
    const OLD = /\b(cu|truoc)\b/, NEW = /\b(moi|sau)\b/, HUYEN = /huyen|quan|thi xa/, TINH = /tinh/, XA = /xa|phuong|dac khu|thi tran|don vi|ten/;
    const find = (ok) => head.findIndex(ok);
    const iHuyen = find(h => HUYEN.test(h) && OLD.test(h));
    const iTinhOld = find(h => TINH.test(h) && OLD.test(h)), iTinhNew = find(h => TINH.test(h) && NEW.test(h));
    const isCode = (h) => /\b(ma|code)\b/.test(h); // "Mã xã cũ" đứng trước "Tên xã cũ" trong bảng chính thức
    const iOld = find((h, i) => i !== iHuyen && !isCode(h) && !TINH.test(h) && XA.test(h) && OLD.test(h));
    const iNew = find(h => !isCode(h) && !TINH.test(h) && XA.test(h) && NEW.test(h));
    if (iOld < 0 || iNew < 0) throw new Error('Bảng chuyển đổi cần cột tên xã cũ và cột tên xã mới (tiêu đề có chữ "cũ"/"trước" và "mới"/"sau")');
    const out = [];
    let last = {};
    for (const r of rows.slice(1)) {
      const cell = (i, k) => { if (i < 0) return ''; const v = String(r[i] ?? '').trim(); if (v) last[k] = v; return v || last[k] || ''; }; // ô gộp trong Excel: chỉ dòng đầu nhóm có chữ
      const oldXa = String(r[iOld] ?? '').trim();
      const newXa = cell(iNew, 'n'), huyen = cell(iHuyen, 'h'), tinhOld = cell(iTinhOld, 'to'), tinhNew = cell(iTinhNew, 'tn');
      if (!oldXa || !newXa) continue;
      const pNew = tinhNew ? provinceOf(tinhNew) : tinhOld ? provinceOf(tinhOld) : null;
      out.push({ oldXa: stripLevel(oldXa), oldName: oldXa, oldHuyen: stripLevel(huyen), oldTinh: tinhOld ? provKey(tinhOld) : '', newXa: capAdminSegment(newXa), newTinh: pNew ? pNew.now.name : '' });
    }
    return out;
  }
  const provinceText = (p) => capAdminSegment(p.name);
  // Đổi địa chỉ 3 cấp cũ sang 2 cấp: bỏ huyện, tỉnh cũ → tỉnh mới, xã cũ → xã mới theo bảng chuyển đổi (nếu có)
  function convertAddress(addr, map = []) {
    const a = addressParts(addr);
    const notes = [];
    if (!a.segs.length) return { text: '', notes };
    let tinhNew = a.prov ? a.prov.now : null;
    let xaNew = a.xa >= 0 ? a.segs[a.xa] : null;
    if (a.xa >= 0 && map.length) {
      const k = stripLevel(a.segs[a.xa]), h = a.huyen >= 0 ? stripLevel(a.segs[a.huyen]) : '', t = a.prov ? provKey(a.prov.old || shortName(a.prov.now)) : '';
      let c = map.filter(m => m.oldXa === k);
      const narrow = (ok) => { const n = c.filter(ok); if (n.length) c = n; };
      if (h) narrow(m => m.oldHuyen === h);
      if (t) narrow(m => !m.oldTinh || m.oldTinh === t);
      if (tinhNew) narrow(m => !m.newTinh || m.newTinh === tinhNew.name);
      const ways = [...new Set(c.map(m => m.newXa + '|' + m.newTinh))];
      if (ways.length === 1) {
        xaNew = c[0].newXa;
        if (c[0].newTinh) tinhNew = PROVINCES.find(p => p.name === c[0].newTinh);
      } else if (ways.length > 1) notes.push(`"${a.segs[a.xa]}" có ${ways.length} cách đổi trong bảng: ghi rõ huyện, tỉnh cũ`);
      else notes.push(`Không thấy "${a.segs[a.xa]}" trong bảng chuyển đổi: giữ tên cũ, cần tra lại`);
    } else if (a.xa >= 0 && (a.huyen >= 0 || (a.prov && a.prov.old))) notes.push('Chưa mở bảng chuyển đổi xã: giữ tên xã cũ, cần tra lại');
    if (a.xa < 0) notes.push('Không thấy tên xã, phường');
    if (!a.prov) notes.push('Không nhận ra tỉnh, thành phố');
    let text = a.segs.map((seg, i) => (i === a.huyen ? null : i === a.xa ? xaNew : i === a.tinh && tinhNew ? provinceText(tinhNew) : seg)).filter(Boolean).join(', ');
    if (text) text = upperVi(text[0]) + text.slice(1);
    return { text, notes };
  }
  // mẫu so khớp tên tỉnh dựng sẵn một lần: bảng nghìn dòng không phải dựng lại ở từng dòng
  const OLD_PROV_RE = MERGED_OLD.map(m => ({ ...m, word: wordRe(lowerVi(m.old), 'u'), withLevel: new RegExp('(tỉnh|thành phố|tp\\.?)\\s*' + reEscape(lowerVi(m.old)), 'u') }));
  const CITY_RE = PROVINCES.filter(p => p.type === 'TP TW').map(p => ({ p, re: new RegExp('tỉnh\\s+' + reEscape(lowerVi(shortName(p))) + '(?![\\p{L}])', 'u') }));
  function checkAddress(addr, communes) {
    const s = lowerVi(stripInvisible(addr));
    const warns = [];
    const level = s.match(/(?<![\p{L}])(?<!đường )(quận|huyện(?! lộ(?!\p{L}))|thị xã)\s+[\p{L}\d]/u);
    if (level) warns.push(`Còn cấp huyện ("${level[1]}"): từ 01/07/2025 bỏ cấp huyện (Luật 72/2025/QH15), địa chỉ chỉ ghi xã/phường/đặc khu và tỉnh/thành phố`);
    if (/(?<![\p{L}])thị trấn\s+\p{L}/u.test(s)) warns.push('"Thị trấn" không còn: nay là xã (hoặc phường) sau sắp xếp');
    if (/(?<![\p{L}])thành phố\s+[\p{L} ]+,\s*tỉnh\s+\p{L}/u.test(s)) warns.push('"Thành phố thuộc tỉnh" là cấp huyện cũ: nay bỏ, chỉ ghi phường/xã và tỉnh');
    for (const m of OLD_PROV_RE) {
      if (m.word.test(s) && m.withLevel.test(s)) warns.push(`"${m.old}" đã sáp nhập: nay thuộc ${m.now}`);
    }
    // tỉnh lên thành phố trực thuộc Trung ương mà giữ tên (Bắc Ninh, Quảng Ninh, Đồng Nai)
    for (const { p, re } of CITY_RE) if (re.test(s)) warns.push(`"Tỉnh ${shortName(p)}" nay là ${p.name}`);
    if (/thừa thiên\s*-?\s*huế/u.test(s)) warns.push('"Thừa Thiên Huế" nay là Thành phố Huế');
    const cw = communeWarning(addr, communes);
    if (cw) warns.push(cw);
    return warns;
  }
  const ORG_DICT = [
    ['ủy ban nhân dân', 'Ủy ban nhân dân'], ['ubnd', 'Ủy ban nhân dân'], ['hội đồng nhân dân', 'Hội đồng nhân dân'], ['hđnd', 'Hội đồng nhân dân'],
    ['ủy ban mặt trận tổ quốc việt nam', 'Ủy ban Mặt trận Tổ quốc Việt Nam'], ['văn phòng chính phủ', 'Văn phòng Chính phủ'], ['chính phủ', 'Chính phủ'],
    ['quốc hội', 'Quốc hội'], ['thủ tướng chính phủ', 'Thủ tướng Chính phủ'], ['bộ tài chính', 'Bộ Tài chính'], ['bộ nội vụ', 'Bộ Nội vụ'],
    ['bộ giáo dục và đào tạo', 'Bộ Giáo dục và Đào tạo'], ['bộ y tế', 'Bộ Y tế'], ['bộ công an', 'Bộ Công an'], ['bộ quốc phòng', 'Bộ Quốc phòng'],
    ['bộ tư pháp', 'Bộ Tư pháp'], ['bộ xây dựng', 'Bộ Xây dựng'], ['bộ công thương', 'Bộ Công Thương'], ['bộ ngoại giao', 'Bộ Ngoại giao'],
    ['bộ nông nghiệp và môi trường', 'Bộ Nông nghiệp và Môi trường'], ['bộ khoa học và công nghệ', 'Bộ Khoa học và Công nghệ'],
    ['bộ văn hóa, thể thao và du lịch', 'Bộ Văn hóa, Thể thao và Du lịch'], ['sở nội vụ', 'Sở Nội vụ'], ['sở tài chính', 'Sở Tài chính'],
    ['sở giáo dục và đào tạo', 'Sở Giáo dục và Đào tạo'], ['sở y tế', 'Sở Y tế'], ['sở tư pháp', 'Sở Tư pháp'], ['sở xây dựng', 'Sở Xây dựng'],
    ['văn phòng ủy ban nhân dân', 'Văn phòng Ủy ban nhân dân'], ['văn phòng hđnd và ubnd', 'Văn phòng HĐND và UBND'],
    ['phòng văn hóa - xã hội', 'Phòng Văn hóa - Xã hội'], ['phòng kinh tế', 'Phòng Kinh tế'], ['phòng tư pháp', 'Phòng Tư pháp'],
    ['tòa án nhân dân', 'Tòa án nhân dân'], ['viện kiểm sát nhân dân', 'Viện kiểm sát nhân dân'], ['bảo hiểm xã hội việt nam', 'Bảo hiểm xã hội Việt Nam'],
    ['bảo hiểm xã hội', 'Bảo hiểm xã hội'], ['kho bạc nhà nước', 'Kho bạc Nhà nước'], ['ngân hàng nhà nước việt nam', 'Ngân hàng Nhà nước Việt Nam'],
    ['trường đại học', 'Trường Đại học'], ['trường trung học phổ thông', 'Trường Trung học phổ thông'], ['trường trung học cơ sở', 'Trường Trung học cơ sở'],
    ['trường tiểu học', 'Trường Tiểu học'], ['trường mầm non', 'Trường Mầm non'], ['bệnh viện đa khoa', 'Bệnh viện Đa khoa'],
    ['trung tâm y tế', 'Trung tâm Y tế'], ['trung tâm phục vụ hành chính công', 'Trung tâm Phục vụ hành chính công'], ['công an', 'Công an'],
  ].sort((a, b) => b[0].length - a[0].length).map(([k, v]) => [wordRe(k), v]);
  function orgCase(line) {
    let low = lowerVi(line);
    for (const [re, v] of ORG_DICT) low = low.replace(re, v);
    // tên riêng sau danh từ chỉ đơn vị hành chính: "thành phố hải phòng" → "thành phố Hải Phòng"
    // "xã hội" là một từ ("bảo trợ xã hội"), trừ khi là tên xã đứng sau cơ quan của xã: "ủy ban nhân dân xã hội sơn"
    low = low.replace(/(?<![\p{L}])(tỉnh|thành phố|phường|(?<=(?:nhân dân|Công an|đảng ủy|đảng bộ|chi bộ|tổ quốc|nông dân|phụ nữ|cựu chiến binh|đoàn thanh niên|quân sự|trạm y tế) )xã|xã(?!\s+hội(?!\p{L}))|đặc khu)\s+((?:\p{Ll}[\p{L}]*\s?)+)/gu, (m, pre, rest) => pre + ' ' + titleCaseVN(rest.trim()) + (rest.endsWith(' ') ? ' ' : ''));
    return low ? upperVi(low[0]) + low.slice(1) : low;
  }
  const sentenceCase = (s) => lowerVi(s).replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, m => upperVi(m));
  const slugId = (s) => removeAccents(s).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');

  // Viện dẫn văn bản (NĐ 30/2020): "Tên loại + số, ký hiệu + ngày tháng năm + cơ quan ban hành + trích yếu"
  const DOC_TYPES = { 'NĐ': 'Nghị định', 'TT': 'Thông tư', 'TTLT': 'Thông tư liên tịch', 'QĐ': 'Quyết định', 'NQ': 'Nghị quyết', 'CT': 'Chỉ thị',
    'KH': 'Kế hoạch', 'TB': 'Thông báo', 'HD': 'Hướng dẫn', 'BC': 'Báo cáo', 'TTr': 'Tờ trình', 'CTr': 'Chương trình', 'QC': 'Quy chế', 'QyĐ': 'Quy định', 'PA': 'Phương án', 'ĐA': 'Đề án', 'KL': 'Kết luận' };
  const TYPE_WORDS = Object.values(DOC_TYPES).concat(['Luật', 'Bộ luật', 'Pháp lệnh', 'Công văn']).sort((a, b) => b.length - a.length);
  const DOC_ABBR = [...Object.keys(DOC_TYPES), 'CV', 'GM', 'UBND', 'HĐND'], ABBR = `(?:${DOC_ABBR.join('|')})`;
  // 30/2020/NĐ-CP; 15/QĐ-UBND: quyết định cá biệt, công văn không có năm; 15/UBND; 27-NQ/TW: văn bản của Đảng
  const DOC_NO = `\\d+(?:\\/(?:\\d{4}\\/|[a-zđ][a-zđ\\d]*-|${ABBR}(?![\\p{L}\\d]))|-${ABBR}\\/\\p{L})`;
  const docSymbol = (k) => upperVi(k.replace(/\s+/g, '')).replace(/TTR/g, 'TTr').replace(/QYĐ/g, 'QyĐ').replace(/CTR/g, 'CTr').replace(/-TTG(?!\p{L})/gu, '-TTg');
  const knownAbbr = (k) => DOC_ABBR.some(x => upperVi(x) === upperVi(k));
  // "ttlt - btc - bnv", "QĐ- UBND" là một ký hiệu; "NĐ-CP - về công tác", "QĐ-UBND - cho phép" thì chữ sau dấu gạch là trích yếu, giữ nguyên:
  // chữ viết tắt gõ thường không đọc được thành tiếng Việt
  function joinSymbol(k, hasYear) {
    const p = k.split(/(\s*-\s*)/), known = hasYear || knownAbbr(p[0]), abbr = (x) => /^[a-zđ]{2,}\d*$/i.test(x) && !isSyllable(x);
    let i = 1;
    // đã có gạch viết liền ("12/KH-UBND") thì " - " là dấu ngăn trích yếu: "12/KH-UBND - PCCC năm 2026"
    const apart = () => /^\s+-\s+$/.test(p[i]) && i > 1 && p.slice(1, i).some(x => x === '-');
    while (i < p.length && !apart() && (p[i] === '-' || (i === 1 && knownAbbr(p[0]) && /^[a-zđ\d]{2,}$/i.test(p[2])) || /^[A-ZĐ\d]{2,}$/.test(p[i + 1]) || (known && abbr(p[i + 1])))) i += 2;
    const sym = p.slice(0, i).join('');
    return knownAbbr(p[0]) || (i > 1 && /^[a-zđ\d\s-]+$/i.test(sym)) ? docSymbol(sym) + p.slice(i).join('') : null; // "3/tháng-người" không phải ký hiệu
  }
  // "15/ubnd", "12/bc" chỉ là số văn bản khi đứng sau chữ "số" hay tên loại; "trang 12/bc", "lô 5/ct" thì không
  const BEFORE_NO = new RegExp(`(?<!\\p{L})(?:số|giấy mời|${TYPE_WORDS.join('|')}|${DOC_ABBR.join('|')})[\\s.:]*$`, 'iu');
  function normalizeCitation(line) {
    let s = stripInvisible(line).replace(/\s+/g, ' ').trim();
    const notes = [];
    if (!s) return { text: '', notes };
    // ký hiệu văn bản viết hoa: 30/2020/nđ-cp → 30/2020/NĐ-CP
    s = s.replace(/(\d+)\s*\/\s*(\d{4})\s*\/\s*([\p{L}\d]+(?:\s*-\s*[\p{L}\d]+)*)/gu, (m, n, y, k) => `${n}/${y}/${joinSymbol(k, true) ?? docSymbol(k.match(/^[^\s-]+/)[0]) + k.replace(/^[^\s-]+/, '')}`)
      .replace(/(?<![\d/.,-])(\d+)\s*\/\s*(\p{L}[\p{L}\d]*(?:\s*-\s*[\p{L}\d]+)*)/gu, (m, n, k, at, all) => { const x = joinSymbol(k); return x && (BEFORE_NO.test(all.slice(0, at)) || x === k || (/^[^\s-]+-/.test(x) && (!at || knownAbbr(x.split('-')[0])))) ? `${n}/${x}` : m; })
      .replace(/(?<![\d/.,-])(\d+)\s*-\s*(\p{L}+)\s*\/\s*(\p{L}[\p{L}\d]*)/gu, (m, n, k, by) => (knownAbbr(k) ? `${n}-${docSymbol(k)}/${docSymbol(by)}` : m));
    // tên loại viết tắt trước số: "NĐ 30/2020/NĐ-CP", "tt số 86/2024/TT-BTC"
    s = s.replace(new RegExp(`(?<!\\p{L})(TTLT|NĐ|TT|QĐ|NQ|CT|KH|TB|HD|BC|KL)\\.?\\s*(?:số\\s*)?(?=${DOC_NO})`, 'giu'), (m, t) => DOC_TYPES[upperVi(t)] + ' số ');
    // tên loại đầy đủ nhưng thiếu chữ "số"; viết hoa chữ đầu tên loại
    for (const t of TYPE_WORDS) s = s.replace(new RegExp('(?<![\\p{L}])' + reEscape(t) + `\\s+(?:số\\s*)?(?=${DOC_NO})`, 'giu'), t + ' số ');
    // ngày ban hành theo NĐ 30: ngày 5/3/2020 → ngày 05 tháng 3 năm 2020
    s = s.replace(/ngày\s+(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4})/giu, (m, d, mo, y) => (isValidDate(+y, +mo, +d) ? formatVNDate(+y, +mo, +d, 'ND30') : m));
    s = s.replace(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/giu, (m, d, mo, y) => (isValidDate(+y, +mo, +d) ? formatVNDate(+y, +mo, +d, 'ND30') : m));
    const hasNumber = [...s.matchAll(new RegExp(DOC_NO, 'giu'))].some(m => /\p{Lu}|\/\d{4}\//u.test(m[0])); // còn chữ thường: không phải số văn bản
    if (hasNumber) {
      if (!/ngày \d{2} tháng \d{1,2} năm \d{4}/.test(s)) notes.push('Thiếu ngày ban hành (ngày … tháng … năm …)');
      if (!/(?<![\p{L}])của\s+\p{L}/u.test(s)) notes.push('Thiếu cơ quan ban hành ("của …")');
      if (!/(?<![\p{L}])(về|quy định|hướng dẫn|ban hành)\s+\p{L}/u.test(s)) notes.push('Thiếu trích yếu ("về …")');
    } else notes.push('Không thấy số, ký hiệu văn bản dạng 30/2020/NĐ-CP, 15/QĐ-UBND hoặc 27-NQ/TW');
    s = upperVi(s[0]) + s.slice(1);
    return { text: s, notes };
  }

  /* =====================================================================
     6. HỌ, ĐỆM, TÊN & SẮP XẾP TIẾNG VIỆT
     ===================================================================== */
  const COMPOUND_SURNAMES = ['âu dương', 'tôn thất', 'tôn nữ', 'nguyễn phước', 'nguyễn phúc', 'hoàng phủ', 'công tôn', 'tư mã', 'gia cát', 'thượng quan', 'phạm phú', 'đặng trần', 'lê phạm'];
  // họ một chữ: chỉ dùng để biết chữ đầu của ô có đúng là họ không khi ẩn danh. Họ hiếm không có ở đây thì bị rút gọn thêm;
  // họ hay dùng làm tên gọi (Hoa, Quang, Giang) cố ý không ghi
  const SURNAMES = new Set('nguyễn trần lê phạm hoàng huỳnh phan vũ võ đặng bùi đỗ hồ ngô dương lý đào đoàn vương trịnh trương đinh lâm phùng mai tô hà tạ cao châu chu la lã lại lương lưu lục lò lô lù lùng ma mạc mã mạch nghiêm nông ngụy nhâm ninh ông phí phó quách quan quàng sùng sầm tăng tào tất thạch thái thân thẩm thiều thào tiêu tòng tôn tống triệu trà từ tưởng ty ứng vi vàng văn viên vừ xa bạch bàn bàng bế cà cấn chế chử chương cù cung cự diệp doãn đàm đậu đèo điêu đới đồng đổng đường giáp giàng hán hàn hầu hứa kha khổng khúc khuất khương kim kỷ cồ âu bồ cầm lường lầu nguyen tran le pham hoang huynh vu vo dang bui do ho ngo duong dao doan trinh dinh'.split(' '));
  function splitName(full, compound = true) {
    const words = stripInvisible(full).trim().split(/\s+/).filter(Boolean);
    if (!words.length) return { ho: '', dem: '', ten: '' };
    if (words.length === 1) return { ho: '', dem: '', ten: words[0] };
    let hoLen = 1;
    if (compound && words.length >= 3 && COMPOUND_SURNAMES.includes(lowerVi(words[0] + ' ' + words[1]))) hoLen = 2;
    return { ho: words.slice(0, hoLen).join(' '), dem: words.slice(hoLen, -1).join(' '), ten: words[words.length - 1] };
  }
  const joinName = (ho, dem, ten) => [ho, dem, ten].map(x => stripInvisible(x).trim()).filter(Boolean).join(' ');
  let collator = null;
  const coll = () => collator || (collator = new Intl.Collator('vi', { sensitivity: 'accent', numeric: true }));
  const compareVi = (a, b) => coll().compare(a, b);
  // Sắp theo Tên, rồi Đệm, rồi Họ (cách xếp danh sách thông dụng ở cơ quan, trường học)
  function compareVNName(a, b) {
    const x = splitName(a), y = splitName(b);
    return compareVi(x.ten, y.ten) || compareVi(x.dem, y.dem) || compareVi(x.ho, y.ho);
  }

  /* =====================================================================
     7. KIỂM TRA HỢP LỆ: CCCD, MST (TT 86/2024), BHXH (KH 3115), SĐT, EMAIL, HỌ TÊN, GIỚI TÍNH
     ===================================================================== */
  const MST_WEIGHTS = [31, 29, 23, 19, 17, 13, 7, 5, 3];
  const EMAIL_TYPOS = { 'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gamil.com': 'gmail.com',
    'yaho.com': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'hotmal.com': 'hotmail.com', 'outlok.com': 'outlook.com', 'gmail.com.vn': 'gmail.com' };
  function decodeCCCD(raw) {
    const s = digitsOnly(raw);
    if (s.length !== 12) return null;
    const gc = +s[3];
    const century = Math.floor(gc / 2) + 20; // 0/1: thế kỷ 20, 2/3: thế kỷ 21...
    return { digits: s, prov: s.slice(0, 3), gc, century, year: (century - 1) * 100 + +s.slice(4, 6), gender: gc % 2 === 0 ? 'Nam' : 'Nữ', serial: s.slice(6), place: OLD_MAP[s.slice(0, 3)] || null };
  }
  function validateCCCD(raw, now = new Date()) {
    const s = stripInvisible(raw).replace(/[\s.\-]/g, '');
    if (/^\d{9}$/.test(s)) return { status: 'warn', msg: 'CMND 9 số (cũ): cần đổi sang số định danh 12 số' };
    if (!/^\d{12}$/.test(s)) {
      // mọi số định danh bắt đầu bằng 0: Excel coi cột là số thì mất 1 số 0 (mã 0xx) hoặc 2 số 0 (mã 00x, như Hà Nội)
      const full = /^[1-9]\d{9,10}$/.test(s) ? s.padStart(12, '0') : '';
      if (full && decodeCCCD(full).place) return { status: 'err', msg: `Có ${s.length} chữ số, có thể Excel đã bỏ số 0 ở đầu: ${full}`, fix: full };
      return { status: 'err', msg: 'Số định danh cá nhân phải có đúng 12 chữ số' };
    }
    const c = decodeCCCD(s);
    if (!c.place) return { status: 'err', msg: `Mã nơi khai sinh "${c.prov}" không thuộc 63 mã tỉnh (001–096)` };
    const where = c.place.status === 'Sáp nhập' ? `${c.place.oldName} (nay thuộc ${c.place.newName})` : c.place.newName;
    const age = now.getFullYear() - c.year;
    if (c.year > now.getFullYear()) return { status: 'err', msg: `Năm sinh ${c.year} ở tương lai | ${c.gender} | ${where}` };
    if (age > 120) return { status: 'warn', msg: `Năm sinh ${c.year} (trên 120 tuổi) | ${c.gender} | ${where}` };
    return { status: 'ok', msg: `${c.gender}, sinh năm ${c.year} | Nơi khai sinh: ${where}` };
  }
  function mstCheckDigit(nine) {
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += +nine[i] * MST_WEIGHTS[i];
    const r = sum % 11;
    return { sum, rem: r, digit: r === 0 ? null : 10 - r };
  }
  function validateMST(raw) {
    const s = stripInvisible(raw).trim().replace(/\s/g, '');
    if (/^\d{12}$/.test(s)) {
      const v = validateCCCD(s);
      return v.status === 'err' ? { status: 'err', msg: 'MST cá nhân 12 số = số định danh, nhưng: ' + v.msg }
        : { status: 'ok', msg: 'MST cá nhân = số định danh 12 số (TT 86/2024/TT-BTC, từ 01/07/2025)' };
    }
    const clean = s.replace(/-/g, '');
    if (!/^\d{10}(\d{3})?$/.test(clean)) return { status: 'err', msg: 'MST tổ chức có 10 số, đơn vị phụ thuộc 13 số (NNNNNNNNNN-NNN); cá nhân dùng số định danh 12 số' };
    const ck = mstCheckDigit(clean);
    if (ck.digit === null) return { status: 'err', msg: `Sai chữ số kiểm tra (tổng ${ck.sum} chia hết cho 11)` };
    if (ck.digit !== +clean[9]) return { status: 'err', msg: `Sai chữ số thứ 10: là ${clean[9]}, đúng phải là ${ck.digit}` };
    if (clean.length === 13) {
      if (clean.slice(10) === '000') return { status: 'err', msg: '3 số đơn vị phụ thuộc không được là 000' };
      return { status: 'ok', msg: `MST đơn vị phụ thuộc hợp lệ (${clean.slice(0, 10)}-${clean.slice(10)})` };
    }
    return { status: 'ok', msg: 'MST 10 số hợp lệ' };
  }
  function validateBHXH(raw) {
    const s = stripInvisible(raw).replace(/[\s.\-]/g, '');
    if (/^\d{12}$/.test(s)) {
      const v = validateCCCD(s);
      return v.status === 'err' ? { status: 'err', msg: 'Mã BHXH 12 số = số định danh, nhưng: ' + v.msg } : { status: 'ok', msg: 'Dùng số định danh cá nhân làm mã BHXH (KH 3115)' };
    }
    if (/^\d{10}$/.test(s)) return { status: 'ok', msg: 'Mã số BHXH 10 số (đang chuyển sang số định danh 12 số)' };
    return { status: 'err', msg: 'Mã BHXH có 10 số, hoặc là số định danh 12 số' };
  }
  const CARRIERS = [[/^(086|096|097|098|03[2-9])$/, 'Viettel'], [/^(089|090|093|070|07[6-9])$/, 'MobiFone'], [/^(088|091|094|08[1-5])$/, 'VinaPhone'],
    [/^(092|052|056|058)$/, 'Vietnamobile'], [/^(099|059)$/, 'Gmobile'], [/^(087)$/, 'iTel'], [/^(055)$/, 'Wintel']];
  function normalizePhone(raw) {
    let s = stripInvisible(raw).replace(/[\s.\-()]/g, '');
    if (s.startsWith('+84')) s = '0' + s.slice(3);
    else if (s.startsWith('0084')) s = '0' + s.slice(4);
    else if (/^84\d{9,10}$/.test(s)) s = '0' + s.slice(2);
    else if (/^[1-9]\d{8}$/.test(s)) s = '0' + s; // Excel xóa mất số 0 đầu: 912345678
    return s;
  }
  function validatePhone(raw) {
    const s = normalizePhone(raw);
    if (!/^0\d{9,10}$/.test(s)) return { status: 'err', msg: 'SĐT di động có 10 số, máy bàn 11 số (02x…)', fix: null };
    if (s.length === 10) {
      const c = CARRIERS.find(([re]) => re.test(s.slice(0, 3)));
      if (!c) return { status: 'err', msg: `Đầu số "${s.slice(0, 3)}" không có ở Việt Nam` };
      const fixed = s !== digitsOnly(raw) ? s : null;
      return { status: 'ok', msg: `${c[1]} | ${s.slice(0, 4)} ${s.slice(4, 7)} ${s.slice(7)}`, fix: fixed };
    }
    if (s.startsWith('02')) return { status: 'ok', msg: `Máy bàn, mã vùng ${s.slice(0, /^02[48]/.test(s) ? 3 : 4)}`, fix: s !== digitsOnly(raw) ? s : null };
    return { status: 'err', msg: 'Độ dài hoặc đầu số không đúng' };
  }
  function validateEmail(raw) {
    const s = stripInvisible(raw).trim();
    if (/\s/.test(s)) return { status: 'err', msg: 'Email có khoảng trắng' };
    const m = s.match(/^([^\s@]+)@([^\s@]+\.[^\s@.]{2,})$/);
    if (!m || /\.\./.test(s) || /^\.|\.@/.test(s)) return { status: 'err', msg: 'Sai cú pháp email (thiếu @ hoặc tên miền)' };
    if (/[^\x21-\x7e]/.test(s)) return { status: 'warn', msg: 'Email có chữ có dấu hoặc ký tự lạ: thư có thể không tới' };
    const domain = m[2].toLowerCase();
    if (EMAIL_TYPOS[domain]) return { status: 'warn', msg: `Có thể gõ nhầm tên miền: ${m[1]}@${EMAIL_TYPOS[domain]}`, fix: `${m[1]}@${EMAIL_TYPOS[domain]}` };
    if (/\.(con|cmo|vm)$/i.test(domain)) return { status: 'warn', msg: 'Có thể gõ nhầm đuôi tên miền (.com / .vn)' };
    return { status: 'ok', msg: 'Email đúng cú pháp', fix: s !== s.toLowerCase() ? s.toLowerCase() : null };
  }
  function validateName(raw) {
    const s = stripInvisible(raw);
    const t = s.trim().replace(/\s+/g, ' ');
    if (/[0-9@#$%^&*()_+=<>?/{}[\]|\\]/.test(s)) return { status: 'err', msg: 'Có số hoặc ký tự lạ' };
    if (t.split(' ').length < 2) return { status: 'warn', msg: 'Chỉ có một từ: thiếu họ hoặc tên', fix: null };
    const warns = [];
    if (s !== String(raw)) warns.push('có ký tự ẩn');
    if (/\s{2,}/.test(s.trim()) || s !== s.trim()) warns.push('khoảng trắng thừa');
    if (s !== s.normalize('NFC')) warns.push('dấu tách rời (NFD)');
    if (t.length > 2 && t === upperVi(t)) warns.push('IN HOA toàn bộ');
    else if (t.length > 2 && t === lowerVi(t)) warns.push('in thường toàn bộ');
    else if (titleCaseVN(t) !== t) warns.push('viết hoa chưa đúng');
    const fixed = titleCaseVN(t.normalize('NFC'));
    if (warns.length) return { status: 'warn', msg: 'Cần chuẩn hóa: ' + warns.join(', '), fix: fixed };
    return { status: 'ok', msg: 'Họ tên chuẩn' };
  }
  function parseGender(raw) {
    const s = fold(raw);
    if (/^(nam|m|male|trai|1)$/.test(s)) return 'Nam';
    if (/^(nu|f|female|gai|0|2)$/.test(s)) return 'Nữ';
    return null;
  }
  function validateGender(raw) {
    const g = parseGender(raw);
    return g ? { status: 'ok', msg: g, fix: raw.trim() !== g ? g : null } : { status: 'err', msg: 'Giới tính ghi Nam hoặc Nữ' };
  }
  function validateDateCell(raw) {
    const d = parseVNDate(raw);
    if (!d.ok) return { status: 'err', msg: d.err };
    const out = formatVNDate(d.y, d.m, d.d);
    return { status: 'ok', msg: out, fix: out !== stripInvisible(raw).trim() ? out : null, date: d };
  }
  function detectType(val) {
    const s = stripInvisible(val).trim();
    if (s.includes('@')) return 'email';
    const dg = s.replace(/[\s.\-()]/g, '');
    if (/^\d{12}$/.test(dg)) return 'cccd';
    if (/^0\d{9}$/.test(dg) && validatePhone(dg).status === 'err' && validateMST(dg).status === 'ok') return 'mst'; // 0100109106: đầu số 010 không có, đúng số kiểm tra của MST
    if (/^(?:\+84|0084|84|0)\d{8,10}$/.test(dg)) return 'phone';
    if (/^\d{10}(-?\d{3})?$/.test(s.replace(/\s/g, ''))) return 'mst';
    if (parseGender(s)) return 'gender';
    if (/^\d{1,4}[/\-.]\d{1,2}[/\-.]\d{2,4}$/.test(s)
      || /^(?:[^,\d]+,\s*)?(?:ngày|thứ|chủ nhật|\d).*tháng|^tháng/iu.test(s) || (/^ngày[\s:]*\d/iu.test(s) && parseVNDate(s).ok)) return 'date';
    return 'name';
  }
  const TYPE_LABELS = { cccd: 'CCCD', mst: 'MST', bhxh: 'BHXH', phone: 'SĐT', email: 'Email', date: 'Ngày', name: 'Họ tên', gender: 'Giới tính', address: 'Địa chỉ', text: 'Chữ', skip: '' };
  // quy tắc của mẫu kiểm tra: { required, maxLen, allowed: [...] }; null = không vi phạm
  function ruleCheck(val, rule) {
    const v = stripInvisible(val).trim();
    if (!v) return rule.required ? { status: 'err', msg: 'Bắt buộc nhập' } : null;
    if (rule.maxLen && v.length > rule.maxLen) return { status: 'err', msg: `Dài ${v.length} ký tự, tối đa ${rule.maxLen}` };
    if (rule.allowed && rule.allowed.length && !rule.allowed.some(x => fold(x) === fold(v))) return { status: 'err', msg: `Không thuộc danh sách cho phép: ${rule.allowed.slice(0, 6).join(', ')}${rule.allowed.length > 6 ? '…' : ''}` };
    return null;
  }
  function validateByType(val, type, ctx = {}) {
    const v = String(val == null ? '' : val);
    if (!v.trim()) return { status: 'warn', type: TYPE_LABELS[type] || '', msg: 'Ô trống' };
    const t = type === 'auto' ? detectType(v) : type;
    const fn = { cccd: validateCCCD, mst: validateMST, bhxh: validateBHXH, phone: validatePhone, email: validateEmail, date: validateDateCell, gender: validateGender,
      address: (x) => {
        const norm = normalizeAddress(stripInvisible(x).replace(/\s+/g, ' ').trim(), true, true); // mở 'Q.3', 'TP.' trước khi soát cấp huyện
        const w = checkAddress(norm, ctx.communes), fix = lowerVi(norm[0] || '') + norm.slice(1) !== lowerVi(x.trim()[0] || '') + x.trim().slice(1) ? norm : null; // chỉ khác chữ hoa đầu ô: không gợi ý
        return w.length ? { status: 'warn', msg: w.join(' | '), fix } : { status: 'ok', msg: 'Địa chỉ 2 cấp', fix };
      },
      name: validateName, text: () => ({ status: 'ok', msg: 'Có dữ liệu' }) }[t] || validateName;
    return { ...fn(v), type: TYPE_LABELS[t], kind: t };
  }
  // null: tiêu đề không cho biết gì, phải nhìn giá trị; 'skip': biết là cột không cần kiểm, giá trị giống mã số cũng bỏ qua
  // cột "Tên …" là tên người khi sau "tên" là một trong các chữ này, hoặc không còn chữ nào. Cột tên khác (thuốc, thiết bị, đường…) mà coi là
  // họ tên thì nút sửa theo gợi ý đổi "DELL XPS" thành "Dell Xps"
  const PEOPLE = 'và|người|con(?! (?:dấu|đường|vật))|cháu|cha|mẹ|vợ|chồng|chủ (?:hộ|nhà|đất|xe|sở hữu|sử dụng|tài khoản|thẻ)|học sinh|hs|sinh viên|sv|học viên|thí sinh|ứng viên|nhân viên|nv|cán bộ|công chức|viên chức|công dân|cư dân|thành viên|đảng viên|đoàn viên|hội viên|giáo viên|giảng viên|phụ huynh|bệnh nhân|khách|lao động|đối tượng|đương sự|bị can|bị cáo|giám đốc|chủ tịch|bí thư|đại diện|lãnh đạo|kế toán|thủ quỹ|thư ký|thủ trưởng|tác giả|bác sĩ|luật sư|thật|khai sinh|thường gọi|gọi khác|đệm|lót|kh|gv|hv|đại biểu|hành khách|lái xe|tài xế|cổ đông|vận động viên|vđv|huấn luyện viên|hlv|cộng tác viên|tình nguyện viên|võ sinh|hộ gia đình';
  const PEOPLE_ACCENTED = 'bạn|bố|ông|bà|anh|chị|em|cô|chú|bé|trẻ|phó|[^,(]*trưởng'; // bỏ dấu thì lẫn: "bộ", "bản", "ống", "ảnh", "trường"
  const peopleRe = (list) => new RegExp(`(?<!\\p{L})t[êe]n(?:\\s+(?:${list})(?!\\p{L})|\\s*(?:[^\\p{L}\\s]|$))`, 'u');
  const PEOPLE_RE = peopleRe(PEOPLE + '|' + PEOPLE_ACCENTED), PEOPLE_PLAIN_RE = peopleRe(removeAccents(PEOPLE));
  const isPeopleHeader = (header) => { const h = lowerVi(stripInvisible(header).normalize('NFC')).trim(); return (h === removeAccents(h) ? PEOPLE_PLAIN_RE : PEOPLE_RE).test(h); };
  // như trên cho tiêu đề tiếng Anh: "Name", "Full name" là người; "Company name", "Username" thì không
  const PEOPLE_NAME = /(?:^|[^a-z\s_-]\s*|(?<![a-z])(?:full|first|last|middle|given|family|sur|nick|student|pupil|teacher|employee|staff|customer|client|patient|member|person|contact|father|mother|parent|child|owner)[\s_-]*)names?(?![a-z])/;
  function headerType(header) {
    const h = fold(header);
    if (/^noi cap|^ma (hoc sinh|sinh vien|hs|sv|nhan vien|nv)\b/.test(h)) return 'text';
    // số tiền, số ngày, tên đơn vị, tên hàng: không phải mã BHXH, ngày hay họ tên. "skip" chứ không "text": bản ẩn danh vẫn che chữ trong cột
    if (/^(muc|tien|luong|phi|so (tien|tai khoan|ngay|thang|nam|gio|lan))\b|^ngay (cong$|.*\btrong (thang|nam|ky)\b)/.test(h)) return 'skip';
    if (/^thoi gian\b/.test(h)) return null; // có khi là ngày, có khi là "5 năm 3 tháng"
    if (/\bten (don vi|co quan|to chuc|cong ty|doanh nghiep|truong|phong|ban|khoa|lop|nganh|hang|san pham|vat tu|du an|cong trinh|van ban|tai lieu|thu tuc)\b/.test(h) && !/ho ?ten|ho va ten/.test(h) && !/trưởng|tên bạn/i.test(String(header).normalize('NFC'))) return 'skip';
    if (/^ngay|\bnam sinh/.test(h)) return 'date'; // "Ngày cấp CCCD" là cột ngày, không phải cột CCCD
    if (/cccd|cmnd|dinh danh|can cuoc|so cmt/.test(h)) return 'cccd';
    if (/bhyt|bao hiem y te/.test(h) && !/bhxh|bao hiem xa hoi/.test(h)) return 'skip';
    if (/bhxh|bao hiem/.test(h)) return 'bhxh';
    if (/mst|ma so thue|tax/.test(h)) return 'mst';
    if (/sdt|dien thoai|phone|tel|di dong/.test(h)) return 'phone';
    if (/email|mail/.test(h)) return 'email';
    if (/gioi tinh|gender|^phai$/.test(h)) return 'gender';
    if (/dia chi|thuong tru|tam tru|address|noi o|noi sinh|que quan/.test(h)) return 'address';
    if (/ho ?ten|ho va ten/.test(h) || PEOPLE_NAME.test(h) || isPeopleHeader(header)) return 'name';
    if (/\bten\b|name/.test(h)) return 'skip';
    if (/ngay|^sinh|dob|date/.test(h)) return 'date';
    return null;
  }
  const guessColType = (header) => headerType(header) || 'skip';
  // loại của từng cột: theo tiêu đề, không nhận ra thì theo giá trị. Tiêu đề lạ ("Dân tộc", "Số con", "Ghi chú") mà giá trị giống họ tên
  // hay giới tính thì để "bỏ qua": chữ nào cũng giống họ tên, 0/1/2 nào cũng giống giới tính, và nút sửa theo gợi ý sẽ đổi cả cột.
  // Mã số dưới tiêu đề lạ phải đúng thật thì mới tính: "Doanh thu" 1250000000 không phải mã số thuế
  function guessColTypes(headers, rows, hasHead) {
    return headers.map((h, c) => {
      const byHead = h === MERGE_FROM ? 'skip' : hasHead && headerType(h);
      if (byHead) return byHead;
      const count = {};
      for (const r of rows.slice(0, 30)) {
        const v = (r[c] || '').trim();
        if (!v) continue;
        const d = detectType(v), digits = d === 'name' && /^[\d\s.,+\-]+$/.test(v); // chỉ có chữ số (số tiền, số lượng): không phải họ tên
        const t = digits || (hasHead && ['cccd', 'mst', 'phone', 'date'].includes(d) && validateByType(v, d).status === 'err') ? 'skip' : d;
        count[t] = (count[t] || 0) + 1;
      }
      const best = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || 'skip';
      return hasHead && (best === 'name' || best === 'gender') ? 'skip' : best;
    });
  }
  // Bản ẩn danh của bảng. Cột để "bỏ qua": ô nào có chữ thì che như họ tên (trừ "Nam", "Nữ"), thà che thừa còn hơn lộ tên.
  // kept: số thứ tự các cột người dùng đã tự chọn "Bỏ qua", chỉ che số và email; asName: các cột bị che theo cách trên
  function maskTable(headers, rows, types, kept = new Set()) {
    const asName = new Set();
    const out = rows.map(row => row.map((v, c) => {
      const t = types[c], gender = parseGender(v), words = /\p{L}/u.test(v) && !gender;
      if (words && t === 'skip' && !kept.has(c) && headers[c] !== MERGE_FROM) { asName.add(c); return maskValue(v, 'name'); }
      return maskValue(v, t === 'gender' && words ? 'name' : t === 'gender' && gender ? 'skip' : t);
    }));
    return { rows: out, asName: [...asName].sort((a, b) => a - b) };
  }
  // cột ngày sinh: cột ngày có chữ "sinh"; không có thì cột ngày đầu tiên không phải ngày cấp, ngày hết hạn, ngày ký…; -1 = không có
  function dobCol(headers, types) {
    const cols = types.map((t, c) => (t === 'date' ? c : -1)).filter(c => c >= 0), h = (c) => fold(headers[c] || '');
    return cols.find(c => /sinh|dob|birth/.test(h(c))) ?? cols.find(c => !/\b(cap|han|ky|vao|nop|lam|den|di)\b/.test(h(c))) ?? -1;
  }
  // cột được ghi mỗi năm: tiêu đề nói là ngày sinh, hoặc bảng không có tiêu đề
  const yearCol = (header) => !header || /sinh|dob|birth|^cot \d+$/.test(fold(header));
  // giấy tờ của người cao tuổi có thể chỉ ghi năm sinh: "1960" → 1960
  const birthYear = (v) => { const y = stripInvisible(v == null ? '' : v).trim(); return /^(19|20)\d{2}$/.test(y) && +y <= new Date().getFullYear() ? +y : null; };
  // Đối chiếu chéo trong một dòng: CCCD ↔ năm sinh ↔ giới tính
  function crossCheck(row, colTypes, idob = colTypes.indexOf('date'), yearOk = true) {
    const pick = (t) => { const i = colTypes.indexOf(t); return i < 0 ? null : row[i]; };
    const issues = [];
    const c = decodeCCCD(pick('cccd') || '') || decodeCCCD(pick('bhxh') || '');
    if (!c) return issues;
    const dob = idob < 0 ? null : row[idob];
    if (dob) {
      const y = yearOk && birthYear(dob), d = y ? { ok: true, y } : parseVNDate(dob);
      if (d.ok && d.y !== c.year) issues.push(`CCCD ghi năm sinh ${c.year}, cột ngày sinh là ${d.y}`);
    }
    const g = pick('gender');
    if (g && parseGender(g) && parseGender(g) !== c.gender) issues.push(`CCCD ghi giới tính ${c.gender}, cột giới tính là ${parseGender(g)}`);
    return issues;
  }
  // Rà cả bảng: trạng thái từng ô, từng dòng, trùng lặp trong cột, đối chiếu chéo, điểm chất lượng
  function validateTable(headers, rows, colTypes, opts = {}) {
    const seen = {};
    const cells = [];
    const rowStatus = [];
    const rowIssues = [];
    const colStats = colTypes.map(() => ({ ok: 0, warn: 0, err: 0 }));
    let score = 0, checked = 0;
    const rank = { ok: 0, warn: 1, err: 2 }, idob = dobCol(headers, colTypes);
    const birth = colTypes.map((t, c) => t === 'date' && yearCol(headers[c]));
    rows.forEach((row, r) => {
      let st = 'ok';
      const issues = [];
      cells[r] = colTypes.map((t, c) => {
        if (t === 'skip') return null;
        const val = row[c] == null ? '' : String(row[c]);
        const rule = (opts.rules || [])[c];
        const res = (rule && ruleCheck(val, rule)) || (birth[c] && birthYear(val) ? { status: 'ok', type: TYPE_LABELS.date, kind: t, msg: 'Chỉ có năm sinh' } : validateByType(val, t, opts));
        if (['cccd', 'phone', 'email', 'mst', 'bhxh'].includes(t) && val.trim()) {
          const key = t === 'phone' ? normalizePhone(val) : val.replace(/[\s.\-]/g, '').toLowerCase();
          (seen[c] || (seen[c] = new Map()));
          if (seen[c].has(key)) { res.dup = seen[c].get(key) + 1; if (res.status === 'ok') { res.status = 'warn'; res.msg = `Trùng với dòng ${res.dup}`; } }
          else seen[c].set(key, r);
        }
        colStats[c][res.status]++;
        checked++;
        score += res.status === 'ok' ? 1 : res.status === 'warn' ? 0.5 : 0;
        if (res.status !== 'ok') issues.push(`${headers[c] || 'Cột ' + (c + 1)}: ${res.msg}`);
        if (rank[res.status] > rank[st]) st = res.status;
        return res;
      });
      const cross = opts.cross === false ? [] : crossCheck(row, colTypes, idob, birth[idob]);
      if (cross.length) { st = 'err'; issues.push(...cross); }
      rowStatus[r] = st;
      rowIssues[r] = issues;
    });
    const count = (s) => rowStatus.filter(x => x === s).length;
    return { cells, rowStatus, rowIssues, colStats, score: checked ? Math.round((score / checked) * 100) : 100, totals: { ok: count('ok'), warn: count('warn'), err: count('err') } };
  }

  /* =====================================================================
     8. SO KHỚP GẦN ĐÚNG (FUZZY) & TRÙNG LẶP NHIỀU CỘT
     ===================================================================== */
  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  const tokenSort = (s) => s.split(' ').sort().join(' ');
  function similarity(a, b) {
    const x = fold(a), y = fold(b);
    if (!x && !y) return 1;
    const sim = (p, q) => 1 - levenshtein(p, q) / Math.max(p.length, q.length, 1);
    return Math.max(sim(x, y), sim(tokenSort(x), tokenSort(y)));
  }
  // Gom nhóm gần giống: ít mục thì so từng cặp; nhiều mục thì "láng giềng sau khi sắp xếp" (sorted neighbourhood), O(n log n)
  function fuzzyGroups(keys, threshold = 0.85, window = 12) {
    const n = keys.length;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const unite = (i, j) => { const a = find(i), b = find(j); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); };
    const folded = keys.map(fold);
    const tryPair = (i, j) => {
      if (find(i) === find(j)) return;
      const a = folded[i], b = folded[j];
      if (!a || !b) return;
      if (Math.abs(a.length - b.length) / Math.max(a.length, b.length) > 1 - threshold) return;
      if (similarity(a, b) >= threshold) unite(i, j);
    };
    if (n <= 1500) { for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) tryPair(i, j); }
    else {
      for (const keyOf of [(i) => folded[i], (i) => tokenSort(folded[i]), (i) => [...folded[i]].reverse().join('')]) {
        const order = [...Array(n).keys()].sort((i, j) => (keyOf(i) < keyOf(j) ? -1 : keyOf(i) > keyOf(j) ? 1 : 0));
        for (let a = 0; a < n; a++) for (let b = a + 1; b < Math.min(n, a + window); b++) tryPair(order[a], order[b]);
      }
    }
    const groups = new Map();
    for (let i = 0; i < n; i++) { const r = find(i); (groups.get(r) || groups.set(r, []).get(r)).push(i); }
    return [...groups.values()];
  }
  // Khóa so khớp của một giá trị theo các tùy chọn của tab Trùng lặp
  function matchKey(raw, o = {}) {
    let s = stripInvisible(raw);
    if (o.trim !== false) s = s.trim().replace(/\s+/g, ' ');
    if (o.punct) s = s.replace(/^[.,;:!?\-/\\()[\]"']+|[.,;:!?\-/\\()[\]"']+$/g, '').trim();
    if (o.phone) { const p = normalizePhone(s); if (/^0\d{9,10}$/.test(p)) s = p; }
    if (o.accents) s = removeAccents(s);
    if (o.caseIns !== false) s = lowerVi(s);
    return s;
  }
  // Rà trùng: items = [{raw, line}] hoặc dòng bảng; keyFn lấy chuỗi khóa; fuzzy: ngưỡng 0..1 hoặc 0 = so khớp chính xác
  // Khóa trống (chưa có số CCCD…) không giống dòng nào: mỗi dòng một nhóm
  const emptyKey = (k) => !k.replace(/[\s|]/g, '');
  function dedupe(items, keyFn, fuzzy = 0) {
    const keys = items.map(keyFn);
    let groups;
    if (fuzzy > 0) groups = fuzzyGroups(keys, fuzzy);
    else {
      const m = new Map();
      keys.forEach((k, i) => { if (emptyKey(k)) k = i; (m.get(k) || m.set(k, []).get(k)).push(i); });
      groups = [...m.values()];
    }
    return groups.sort((a, b) => a[0] - b[0]);
  }

  /* =====================================================================
     9. CHUYỂN BẢNG MÃ CŨ: TCVN3 (ABC) và VNI-Windows → Unicode dựng sẵn
     ===================================================================== */
  const TCVN3 = {
    '¸': 'á', 'µ': 'à', '¶': 'ả', '·': 'ã', '¹': 'ạ', '¨': 'ă', '¾': 'ắ', '»': 'ằ', '¼': 'ẳ', '½': 'ẵ', 'Æ': 'ặ', '©': 'â', 'Ê': 'ấ', 'Ç': 'ầ', 'È': 'ẩ',
    'É': 'ẫ', 'Ë': 'ậ', '®': 'đ', 'Ð': 'é', 'Ì': 'è', 'Î': 'ẻ', 'Ï': 'ẽ', 'Ñ': 'ẹ', 'ª': 'ê', 'Õ': 'ế', 'Ò': 'ề', 'Ó': 'ể', 'Ô': 'ễ', 'Ö': 'ệ',
    'Ý': 'í', '×': 'ì', 'Ø': 'ỉ', 'Ü': 'ĩ', 'Þ': 'ị', 'ã': 'ó', 'ß': 'ò', 'á': 'ỏ', 'â': 'õ', 'ä': 'ọ', '«': 'ô', 'è': 'ố', 'å': 'ồ', 'æ': 'ổ', 'ç': 'ỗ',
    'é': 'ộ', '¬': 'ơ', 'í': 'ớ', 'ê': 'ờ', 'ë': 'ở', 'ì': 'ỡ', 'î': 'ợ', 'ó': 'ú', 'ï': 'ù', 'ñ': 'ủ', 'ò': 'ũ', 'ô': 'ụ', '\u00AD': 'ư', 'ø': 'ứ',
    'õ': 'ừ', 'ö': 'ử', '÷': 'ữ', 'ù': 'ự', 'ý': 'ý', 'ú': 'ỳ', 'û': 'ỷ', 'ü': 'ỹ', 'þ': 'ỵ', '¡': 'Ă', '¢': 'Â', '§': 'Đ', '£': 'Ê', '¤': 'Ô', '¥': 'Ơ', '¦': 'Ư',
  };
  const tcvn3ToUnicode = (s) => String(s).replace(/[\u00A1-\u00FE]/g, ch => TCVN3[ch] || ch);
  // VNI: chữ gốc + ký tự dấu. Dựng bảng từ quy tắc thay vì gõ tay 134 dòng.
  const VNI = (() => {
    const pairs = [];
    const tones = ['ù', 'ø', 'û', 'õ', 'ï']; // sắc huyền hỏi ngã nặng (sau a e o u y ơ ư)
    const toneHat = ['á', 'à', 'å', 'ã', 'ä']; // sau â ê ô (dấu mũ "â" bị thay)
    const toneBreve = ['é', 'è', 'ú', 'ü', 'ë']; // sau ă (dấu trăng "ê" bị thay)
    const uni = (base, i) => ({ a: 'áàảãạ', e: 'éèẻẽẹ', o: 'óòỏõọ', u: 'úùủũụ', y: 'ýỳỷỹỵ', â: 'ấầẩẫậ', ê: 'ếềểễệ', ô: 'ốồổỗộ', ă: 'ắằẳẵặ', ơ: 'ớờởỡợ', ư: 'ứừửữự', i: 'íìỉĩị' })[base][i];
    const add = (vni, u) => { pairs.push([vni, u]); pairs.push([upperVi(vni), upperVi(u)]); };
    for (const b of 'aeouy') tones.forEach((t, i) => add(b + t, uni(b, i)));
    add('aâ', 'â'); add('eâ', 'ê'); add('oâ', 'ô'); add('aê', 'ă');
    for (const b of 'aeo') toneHat.forEach((t, i) => add(b + t, uni({ a: 'â', e: 'ê', o: 'ô' }[b], i)));
    toneBreve.forEach((t, i) => add('a' + t, uni('ă', i)));
    tones.forEach((t, i) => { add('ô' + t, uni('ơ', i)); add('ö' + t, uni('ư', i)); });
    add('ô', 'ơ'); add('ö', 'ư'); add('ñ', 'đ');
    ['í', 'ì', 'æ', 'ó', 'ò'].forEach((t, i) => add(t, uni('i', i)));
    pairs.push(['î', 'ỵ'], ['Î', 'Ỵ']);
    const map = new Map(pairs);
    const re = new RegExp([...map.keys()].sort((a, b) => b.length - a.length).map(reEscape).join('|'), 'g');
    return { map, re };
  })();
  const vniToUnicode = (s) => String(s).replace(VNI.re, m => VNI.map.get(m));
  // một tiếng viết được trong tiếng Việt (không xét dấu thanh, vì tên riêng như "Ea Sùp" vẫn đúng)
  const SYLLABLE = /^(?:ngh|ng|nh|ch|gh|gi|kh|ph|qu|th|tr|[bcdđghklmnpqrstvx])?(?:a(?:ch|ng|nh|[cimnoptuy])?|ă(?:ng|[cmnpt])|â(?:ng|[cmnptuy])|e(?:ng|[cmnopt])?|ê(?:ch|nh|[mnptu])?|i(?:ch|nh|[amnptu])?|iê(?:ng|[cmnptu])|oo(?:c|ng)|o(?:ng|[cimnpt])?|oa(?:ch|ng|nh|[cimnopty])?|oă(?:ng|[cmnt])|oe[not]?|ô(?:ng|[cimnpt])?|ơ[imnpt]?|u(?:ng|[acimnpt])?|uô(?:ng|[cimnt])|uâ(?:ng|[nty])|uê(?:ch|nh)?|uơ|uy(?:ch|nh|[anptu])?|uyê[nt]|ư(?:ng|[acimntu])?|ươ(?:ng|[cimnptu])|y|yê(?:ng|[mntu]))$/;
  const isSyllable = (w) => SYLLABLE.test(lowerVi(w).normalize('NFD').replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '').normalize('NFC'));
  // Đoán bảng mã theo dấu hiệu chỉ một bảng mã có; null = không rõ: "Hoàng", "LÊ", "cã" đúng cả ở Unicode lẫn ở bảng mã cũ
  function legacyClue(s) {
    const t = String(s);
    if (/[ăđĩũơưĂĐĨŨƠƯ\u0300-\u036f\u1EA0-\u1EF9]/.test(t)) return 'unicode'; // phông cũ không có các chữ này
    const VNI_RE = /[aeouyAEOUY][ùøûõïÙØÛÕÏ]|[aeoAEO][âáàåãäÂÁÀÅÃÄ]|[aA][êéèúüëÊÉÈÚÜË]|[ôöÔÖ][ùøûõïÙØÛÕÏ]|ñ|Ñ/g;
    const vni = t.match(VNI_RE) || [], notOa = (x) => !/^o[áàã]$/i.test(x), sure = vni.some(notOa), rest = t.replace(VNI_RE, ' ');
    // dấu TCVN3 không có trong chữ Việt Unicode, hoặc chữ hoa có dấu nằm cạnh chữ thường giữa từ ("NguyÔn", "tÊn")
    const TC_RE = /[¸µ¶·¹¨¾»¼½Æ©ÇË®ÐÎÏÑªÖ×ØÜÞßäå«¬÷þç\u00AD§¡¢£¤¥¦]|(?<=\p{Ll})[ÊÈÉÌÕÒÓÔÝ]|(?<=\p{L})[ÊÈÉÌÕÒÓÔÝ](?=\p{Ll})/gu, tc = (rest.match(TC_RE) || []).length;
    // các chữ có dấu hay ký hiệu mà phông cũ mượn chỗ
    const words = t.match(/[A-Za-z\u00A1-\u00FE]*[\u00A1-\u00FE][A-Za-z\u00A1-\u00FE]*/g) || [];
    if (!tc && !sure) { // "oà", "oá", "oã" không tính: Hoàng, Khoá, Hoãn
      if (/\p{Lu}\p{Ll}* Thò \p{Lu}/u.test(t)) return 'vni'; // chữ đệm "Thị"
      // có chữ không thành tiếng Việt ("Döông", "Bïi", "Vâ") mà đúng một bảng mã đổi được mọi chữ có dấu thành tiếng Việt
      if (words.every(isSyllable)) return null;
      const fits = [['tcvn3', tcvn3ToUnicode], ['vni', vniToUnicode]].filter(([, f]) => words.every(w => isSyllable(f(w))));
      return fits.length === 1 ? fits[0][0] : null;
    }
    const kind = tc >= vni.length || !sure ? 'tcvn3' : 'vni', conv = kind === 'tcvn3' ? tcvn3ToUnicode : vniToUnicode;
    // "30 × 40", "©", "François", "España": đổi ra không có chữ nào thành tiếng Việt thì là chữ đúng, trừ chữ viết tắt có Đ ("Q§", "§/c", "s®t") và số tiền ("500 ®")
    const real = words.some(w => w.length > 1 && w !== 'µm' && (kind === 'tcvn3' ? w.search(TC_RE) >= 0 : (w.match(VNI_RE) || []).some(notOa)) && isSyllable(conv(w)));
    return real || /\d\s?[®ñ](?!\p{L})|(?<!\p{L})(?:[§Ñ®ñ](?=\/)|[B-DF-HJ-NP-TV-XZ]+[§Ñ][B-DF-HJ-NP-TV-XZ]*(?!\p{L})|[§Ñ][B-DF-HJ-NP-TV-XZ]+(?!\p{L})|[b-df-hj-np-tv-xz]+[®ñ][b-df-hj-np-tv-xz]*(?!\p{L})|[®ñ][b-df-hj-np-tv-xz]+(?!\p{L}))/u.test(t) ? kind : null;
  }
  const detectLegacy = (s) => legacyClue(s) || 'unicode';
  // Cả danh sách: dòng không rõ đi theo các dòng rõ. Có dòng chắc chắn là Unicode, hoặc không dòng nào rõ, thì giữ nguyên chữ.
  function fixLegacyLines(lines, from = 'auto') {
    const clues = from === 'auto' ? lines.map(legacyClue) : [], n = (k) => clues.filter(x => x === k).length, uni = n('unicode');
    const unclear = uni || !(n('tcvn3') + n('vni')) ? 'unicode' : n('tcvn3') >= n('vni') ? 'tcvn3' : 'vni';
    return lines.map((s, i) => {
      const kind = from === 'auto' ? clues[i] || unclear : from;
      const out = { kind, text: (kind === 'tcvn3' ? tcvn3ToUnicode(s) : kind === 'vni' ? vniToUnicode(s) : String(s)).normalize('NFC') };
      // "Hoà Minh An": tên xã, phường đúng chính tả, hay "Hồ Minh An" gõ VNI. Không chắc thì giữ nguyên và báo cho người dùng
      if (from === 'auto' && !clues[i] && kind === 'unicode' && !uni && /^\s*H(?:oà|OÀ)(?:\s+\p{Lu}\p{L}*){2,3}\s*$/u.test(s)) out.maybe = vniToUnicode(s).trim().normalize('NFC');
      return out;
    });
  }
  const fixLegacy = (s, from) => fixLegacyLines([s], from)[0];

  /* =====================================================================
     10. ẨN DANH HÓA (MASKING) THÔNG TIN CÁ NHÂN
     ===================================================================== */
  function maskValue(val, type) {
    const s = String(val == null ? '' : val).trim();
    if (!s) return s;
    const t = type === 'auto' ? detectType(s) : type;
    const keep = (str, head, tail) => (str.length <= head + tail ? '*'.repeat(str.length) : str.slice(0, head) + '*'.repeat(str.length - head - tail) + str.slice(-tail));
    if (t === 'cccd' || t === 'bhxh') return keep(digitsOnly(s), 3, 3);
    if (t === 'mst') { const d = digitsOnly(s); return keep(d, 2, 2); }
    if (t === 'phone' && /\p{L}/u.test(s)) return maskValue(s, 'name'); // tên gõ nhầm cột, hay ghi kèm số
    if (t === 'phone') return keep(normalizePhone(s), 4, 3);
    if (t === 'email' && !/^[^\s@,;/|()<>]+@(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(s)) return maskValue(s, 'name'); // còn chữ hay số khác ngoài email
    if (t === 'email') { const [u, d] = s.split('@'); return (u ? u[0] + '***' : '') + (d ? '@' + maskValue(d, 'skip') : ''); }
    if (t === 'date') { const d = parseVNDate(s); return d.ok ? `**/**/${d.y}` : '**/**/****'; }
    // chữ đầu chỉ được giữ khi đúng là họ và sau nó còn một chữ nữa ("Bình 0912…", "Mai 0912…" là tên gọi), hoặc là số đã che
    if (t === 'name') {
      const n = splitName(titleCaseVN(maskValue(s, 'skip').replace(/\s+/g, ' '))), ho = lowerVi(n.ho.normalize('NFC')), rest = [...n.dem.split(' '), n.ten].filter(Boolean);
      const keepHo = /^[\d*]*\*[\d*]*$/.test(ho) || ((SURNAMES.has(ho) || COMPOUND_SURNAMES.includes(ho)) && /^\p{L}+[.,;:]?$/u.test((rest[0] || '').normalize('NFC')));
      return [keepHo ? n.ho : n.ho.slice(0, 1) + (n.ho && '.'), ...rest.map(w => w[0] + '.')].filter(Boolean).join(' ');
    }
    if (t === 'address') { const parts = s.split(','); return parts.length > 2 ? '***, ' + maskValue(parts.slice(-2).map(x => x.trim()).join(', '), 'skip') : '***'; }
    if (t === 'skip') { // cột không đánh dấu: giữ chữ, chỉ che email, SĐT và dãy từ 9 số trở lên (CMND, CCCD, tài khoản)
      // lấy trọn dãy số dù viết tách nhóm kiểu nào; chỉ để nguyên khi cả dãy là ngày hoặc số tiền từ 1 tỷ (1.250.000.000)
      const SEP = '[\\s.\\-‐‑–—()]', DATE = '(?:0?[1-9]|[12]\\d|3[01])[.-](?:0?[1-9]|1[0-2])[.-](?:19|20)\\d{2}|(?:19|20)\\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])';
      const ITEM = `(?:${DATE}|(?!84(?:\\.\\d{3}){3}(?!\\.?\\d))[1-9]\\d?(?:\\.\\d{3}){3,})`; // 84.912.345.678 là SĐT
      const plain = new RegExp(`^${ITEM}(?:${SEP}{1,5}${ITEM})*$`);
      return stripInvisible(s).replace(/(?<![^\s@,;])[^\s@,;]+(?=@)/g, u => u[0] + '***').replace(new RegExp(`\\(?\\+?\\d(?:${SEP}{0,5}\\d){8,}`, 'g'), (x) => {
        if (plain.test(x)) return x;
        const d = digitsOnly(x);
        return d.length === 12 ? maskValue(d, 'cccd') : /^(?:0|84)\d{9}$/.test(d) ? maskValue(d, 'phone') : keep(d, 3, 3);
      });
    }
    return keep(s, 1, 1);
  }

  /* =====================================================================
     11. TIỀN TỆ: đọc chuỗi tiền, định dạng, đọc số thành chữ
     ===================================================================== */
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
  function moneyToWords(amount) {
    const w = numberToWords(amount);
    return upperVi(w[0]) + w.slice(1) + ' đồng';
  }
  // Đọc chuỗi tiền gõ tay: "1.250.000đ", "1,5 triệu", "2tr5", "500k", "1 tỷ 200 triệu", "12.345,67"
  const NEGATIVE = /^\s*(?:[-−]\s?\d|\(\s*[\d.,\s]+\))/; // "-500.000", "(500.000)" kiểu kế toán
  function parseMoney(raw) {
    if (/^\s*[-−]\d/.test(raw)) return null; // không đọc "-500k" thành 500.000; "- 500k" là gạch đầu dòng
    let s = lowerVi(stripInvisible(raw).normalize('NFC')).replace(/vn[dđ]|đồng|(?<![\p{L}])dong(?![\p{L}])|₫|đ(?![\p{L}])/gu, ' ').trim();
    if (!s) return null;
    const UNIT = { 'tỷ': 1e9, 'ty': 1e9, 'tỉ': 1e9, 'triệu': 1e6, 'trieu': 1e6, 'tr': 1e6, 'm': 1e6, 'nghìn': 1e3, 'ngàn': 1e3, 'nghin': 1e3, 'ngan': 1e3, 'k': 1e3, 'n': 1e3 };
    const U = 'tỷ|tỉ|ty|triệu|trieu|tr|m|nghìn|ngàn|nghin|ngan|k|n';
    // số lẻ sau đơn vị ("2tr5") chỉ khi phía sau nó không có đơn vị khác: "1 tỷ 5 triệu" là 1 tỷ + 5 triệu, không phải 1,5 tỷ
    // số trước đơn vị: "1.250 triệu" là hàng nghìn (nhóm đủ 3 số), "2.5 triệu", "0.125 tỷ" là số lẻ
    const NUM = '[1-9]\\d{0,2}(?:\\.\\d{3})+(?:,\\d+)?|[1-9]\\d{0,2}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:[.,]\\d+)?';
    const numOf = (x) => { const g = x.match(/^[1-9]\d{0,2}(?:([.,])\d{3}(?!\d))+/); return parseFloat((g ? x.split(g[1]).join('') : x).replace(',', '.')); };
    const unitRe = new RegExp(`(?<![\\d.,])(${NUM})\\s*(${U})(?![\\p{L}])(?:\\s*(rưỡi|\\d{1,3})(?![\\d\\s]*(?:${U})(?![\\p{L}])))?`, 'gu');
    if (unitRe.test(s)) {
      let total = 0;
      s.replace(unitRe, (m, num, unit, tail) => {
        const v = numOf(num) * UNIT[unit];
        // "2tr5" = 2,5 triệu; "1tỷ2" = 1,2 tỷ
        const t = tail ? (tail === 'rưỡi' ? 0.5 : parseFloat('0.' + tail)) * UNIT[unit] : 0;
        total += v + t;
        return '';
      });
      return Math.round(total);
    }
    s = s.replace(/\s+/g, '');
    if (!/^\d[\d.,]*$/.test(s)) return null;
    const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
    let intPart = s;
    if (lastDot >= 0 && lastComma >= 0) intPart = s.slice(0, Math.max(lastDot, lastComma)); // 12.345,67 hoặc 12,345.67: bỏ phần lẻ
    else if (lastDot >= 0 || lastComma >= 0) {
      const i = Math.max(lastDot, lastComma);
      if (s.length - i - 1 !== 3) intPart = s.slice(0, i); // 1,5 là số lẻ; 1.234 là hàng nghìn
    }
    return Number(intPart.replace(/[.,]/g, ''));
  }
  // điều người dùng cần biết về một dòng tiền: số âm không đọc, phần lẻ đã bỏ; '' = không có gì
  function moneyNote(raw) {
    const n = parseMoney(raw), s = stripInvisible(raw);
    if (n == null) return NEGATIVE.test(s) ? 'Số âm: chưa đọc được, hãy bỏ dấu trừ hoặc dấu ngoặc' : '';
    const m = s.trim().match(/^[\d.,\s]*\d([.,])(\d{1,2}|\d{4,})(?=\s*(?:đ|₫|vn|đồng|$))/iu);
    return m && +m[2] ? `Đã bỏ phần lẻ ${m[1]}${m[2]}` : '';
  }
  const formatVND = (n) => (n == null || Number.isNaN(n) ? '' : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'));

  /* =====================================================================
     12. ÂM LỊCH ↔ DƯƠNG LỊCH (thuật toán của Hồ Ngọc Đức, múi giờ +7)
     ===================================================================== */
  const INT = Math.floor;
  function jdFromDate(dd, mm, yy) {
    const a = INT((14 - mm) / 12), y = yy + 4800 - a, m = mm + 12 * a - 3;
    let jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
    if (jd < 2299161) jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
    return jd;
  }
  function jdToDate(jd) {
    let b, c;
    if (jd > 2299160) { const a = jd + 32044; b = INT((4 * a + 3) / 146097); c = a - INT((b * 146097) / 4); } else { b = 0; c = jd + 32082; }
    const d = INT((4 * c + 3) / 1461), e = c - INT((1461 * d) / 4), m = INT((5 * e + 2) / 153);
    return [e - INT((153 * m + 2) / 5) + 1, m + 3 - 12 * INT(m / 10), b * 100 + d - 4800 + INT(m / 10)];
  }
  function newMoon(k) {
    const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = Math.PI / 180;
    let jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
    jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
    const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
    const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
    const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
    let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
    C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr) - 0.0004 * Math.sin(dr * 3 * Mpr);
    C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr)) - 0.0074 * Math.sin(dr * (M - Mpr));
    C1 = C1 + 0.0004 * Math.sin(dr * (2 * F + M)) - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
    C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
    const deltat = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
    return jd1 + C1 - deltat;
  }
  function sunLongitude(jdn) {
    const T = (jdn - 2451545.0) / 36525, T2 = T * T, dr = Math.PI / 180;
    const M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
    const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
    const DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M) + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
    let L = (L0 + DL) * dr;
    L -= Math.PI * 2 * INT(L / (Math.PI * 2));
    return L;
  }
  const TZ = 7;
  const getSunLong = (dayNumber) => INT((sunLongitude(dayNumber - 0.5 - TZ / 24) / Math.PI) * 6);
  const getNewMoonDay = (k) => INT(newMoon(k) + 0.5 + TZ / 24);
  function getLunarMonth11(yy) {
    const off = jdFromDate(31, 12, yy) - 2415021;
    const k = INT(off / 29.530588853);
    let nm = getNewMoonDay(k);
    if (getSunLong(nm) >= 9) nm = getNewMoonDay(k - 1);
    return nm;
  }
  function getLeapMonthOffset(a11) {
    const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
    let last, i = 1, arc = getSunLong(getNewMoonDay(k + i));
    do { last = arc; i++; arc = getSunLong(getNewMoonDay(k + i)); } while (arc !== last && i < 14);
    return i - 1;
  }
  function solarToLunar(dd, mm, yy) {
    const dayNumber = jdFromDate(dd, mm, yy);
    const k = INT((dayNumber - 2415021.076998695) / 29.530588853);
    let monthStart = getNewMoonDay(k + 1);
    if (monthStart > dayNumber) monthStart = getNewMoonDay(k);
    let a11 = getLunarMonth11(yy), b11 = a11, year;
    if (a11 >= monthStart) { year = yy; a11 = getLunarMonth11(yy - 1); } else { year = yy + 1; b11 = getLunarMonth11(yy + 1); }
    const day = dayNumber - monthStart + 1;
    const diff = INT((monthStart - a11) / 29);
    let leap = false, month = diff + 11;
    if (b11 - a11 > 365) {
      const leapDiff = getLeapMonthOffset(a11);
      if (diff >= leapDiff) { month = diff + 10; if (diff === leapDiff) leap = true; }
    }
    if (month > 12) month -= 12;
    if (month >= 11 && diff < 4) year -= 1;
    return { day, month, year, leap, jd: dayNumber };
  }
  function lunarToSolar(day, month, year, leap = false) {
    let a11, b11;
    if (month < 11) { a11 = getLunarMonth11(year - 1); b11 = getLunarMonth11(year); } else { a11 = getLunarMonth11(year); b11 = getLunarMonth11(year + 1); }
    const k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
    let off = month - 11;
    if (off < 0) off += 12;
    if (b11 - a11 > 365) {
      const leapOff = getLeapMonthOffset(a11);
      let leapMonth = leapOff - 2;
      if (leapMonth < 0) leapMonth += 12;
      if (leap && month !== leapMonth) return null; // năm này không nhuận tháng đó
      if (leap || off >= leapOff) off += 1;
    } else if (leap) return null;
    const [d, m, y] = jdToDate(getNewMoonDay(k + off) + day - 1);
    return { day: d, month: m, year: y };
  }
  const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
  const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
  const yearCanChi = (y) => `${CAN[(y + 6) % 10]} ${CHI[(y + 8) % 12]}`;
  const dayCanChi = (jd) => `${CAN[(jd + 9) % 10]} ${CHI[(jd + 1) % 12]}`;
  const monthCanChi = (m, y) => `${CAN[(y * 12 + m + 3) % 10]} ${CHI[(m + 1) % 12]}`;

  /* =====================================================================
     13. TỆP EXCEL .xlsx: đọc (giữ số 0 đầu, đổi ô ngày) và ghi (tô màu ô lỗi) mà không cần thư viện
     ===================================================================== */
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
  const colIndex = (ref) => { let n = 0; for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const colName = (i) => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const DATE_FMT_IDS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 50, 57]); // 45–47 là giờ:phút:giây, không phải ngày
  // có phần mềm ghi thẻ kèm tiền tố (<x:row>, <x:c>): bỏ tiền tố của không gian tên chính để các hàm dưới đọc như tệp của Excel
  function plainTags(xml) {
    const m = xml && xml.match(/\sxmlns:([\w.-]+)="[^"]*(?:spreadsheetml\/(?:2006\/)?main|package\/2006\/relationships)"/);
    return m ? xml.replace(new RegExp('(</?)' + reEscape(m[1]) + ':', 'g'), '$1') : xml;
  }
  // Mở tệp .xlsx: danh sách trang tính (sheet) và hàm đọc từng trang thành mảng dòng (chuỗi). Ô ngày đổi thành DD/MM/YYYY.
  async function openXlsx(buf) {
    const zip = await unzip(buf), z = { names: zip.names, text: async (name) => plainTags(await zip.text(name)) };
    const wb = (await z.text('xl/workbook.xml')) || '';
    const rels = (await z.text('xl/_rels/workbook.xml.rels')) || '';
    const relTarget = (id) => {
      const m = id && (rels.match(new RegExp('<Relationship\\b[^>]*Id="' + id + '"[^>]*Target="([^"]+)"')) || rels.match(new RegExp('<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="' + id + '"')));
      return m ? m[1].replace(/^\/?(xl\/)?/, 'xl/') : null;
    };
    let sheets = [...wb.matchAll(/<sheet\b([^>]*?)\/?>/g)].map(m => ({
      name: xmlUnescape((m[1].match(/\sname="([^"]*)"/) || [])[1] || ''),
      hidden: /\sstate="(hidden|veryHidden)"/.test(m[1]),
      path: relTarget((m[1].match(/\sr:id="([^"]+)"/) || [])[1]),
    })).filter(x => x.path && z.names.includes(x.path));
    if (!sheets.length) sheets = z.names.filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort().map((path, i) => ({ name: 'Sheet' + (i + 1), hidden: false, path }));
    if (!sheets.length) throw new Error('Tệp .xlsx không có trang tính');
    const base = /<workbookPr\b[^>]*\bdate1904="(1|true)"/.test(wb) ? 1462 : 0; // Excel cho Mac đếm ngày từ 1904
    let common = null; // chuỗi dùng chung và kiểu ô: đọc một lần cho mọi trang
    const first = Math.max(0, sheets.findIndex(x => !x.hidden));
    return { sheets: sheets.map(x => ({ name: x.name, hidden: x.hidden })), first, read: async (i = first) => {
      if (!sheets[i]) throw new Error('Không có trang tính số ' + (i + 1));
      if (!common) common = await readCommon(z);
      return readSheet(await z.text(sheets[i].path), { ...common, base });
    } };
  }
  async function readXlsx(buf, index) { const x = await openXlsx(buf); return x.read(index == null ? x.first : index); }
  // chữ trong ô: ghép các đoạn <t>; bỏ <t/> rỗng và phiên âm <rPh>
  const runText = (xml) => xmlUnescape([...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(t => t[1]).join(''));
  async function readCommon(z) {
    const sst = [];
    const ss = await z.text('xl/sharedStrings.xml');
    if (ss) for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) sst.push(runText(m[1]));
    const styles = (await z.text('xl/styles.xml')) || '';
    const customDate = new Set([...styles.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)].filter(m => /[dy]/i.test(xmlUnescape(m[2]).replace(/"[^"]*"|\\.|\[[^\]]*\]/g, ''))).map(m => +m[1]));
    const xfs = [...((styles.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/) || [])[1] || '').matchAll(/<xf\b[^>]*?numFmtId="(\d+)"/g)].map(m => +m[1]);
    const isDateStyle = (s) => { const id = xfs[s]; return id != null && (DATE_FMT_IDS.has(id) || customDate.has(id)); };
    return { sst, isDateStyle };
  }
  function readSheet(xml, { sst, isDateStyle, base }) {
    const rows = [];
    for (const rm of xml.matchAll(/<row\b[^>]*?(?:\sr="(\d+)")?[^>]*>([\s\S]*?)<\/row>/g)) {
      const r = rm[1] ? +rm[1] - 1 : rows.length;
      const row = [];
      for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cm[1], body = cm[2] || '';
        const ref = (attrs.match(/\sr="([A-Z]+\d+)"/) || [])[1];
        const t = (attrs.match(/\st="(\w+)"/) || [])[1];
        const s = +((attrs.match(/\ss="(\d+)"/) || [])[1] || 0);
        const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        let val = '';
        if (t === 's') val = sst[+v] ?? '';
        else if (t === 'inlineStr') val = runText(body);
        else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else if (v != null) {
          val = xmlUnescape(v);
          if (t !== 'str' && t !== 'e' && isDateStyle(s) && /^\d+(\.\d+)?$/.test(val)) { const d = serialToDate(Math.floor(+val) + base); val = formatVNDate(d.y, d.m, d.d); }
          else if (/^-?\d+\.\d{10,}$/.test(val)) val = String(+(+val).toFixed(10)); // 0.1+0.2 kiểu Excel
        }
        row[ref ? colIndex(ref) : row.length] = val;
      }
      rows[r] = Array.from(row, x => x ?? '');
    }
    const out = Array.from(rows, x => x || []);
    const width = out.reduce((m, r) => Math.max(m, r.length), 0); // no spread: 100k+ rows overflow the call stack
    return out.map(r => r.concat(Array(width - r.length).fill(''))).filter(r => r.some(c => String(c).trim() !== ''));
  }
  // CRC-32 cho ZIP
  const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  // [{name, data: Uint8Array}] → tệp ZIP không nén; {name, raw: {method, data, crc, size}}: phần đã nén sẵn, chép nguyên
  function zipStore(entries) {
    const enc = new TextEncoder();
    const chunks = [], central = [];
    let offset = 0;
    const le = (n, len) => { const a = new Uint8Array(len); for (let i = 0; i < len; i++) a[i] = (n >>> (8 * i)) & 0xFF; return a; };
    for (const e of entries) {
      const name = enc.encode(e.name), { method, data, crc, size } = e.raw || { method: 0, data: e.data, crc: crc32(e.data), size: e.data.length };
      const head = [le(0x04034b50, 4), le(20, 2), le(0x0800, 2), le(method, 2), le(0, 2), le(0x21, 2), le(crc, 4), le(data.length, 4), le(size, 4), le(name.length, 2), le(0, 2), name];
      const headLen = 30 + name.length;
      chunks.push(...head, data);
      central.push(le(0x02014b50, 4), le(20, 2), le(20, 2), le(0x0800, 2), le(method, 2), le(0, 2), le(0x21, 2), le(crc, 4), le(data.length, 4), le(size, 4),
        le(name.length, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(offset, 4), name);
      offset += headLen + data.length;
    }
    const cdSize = central.reduce((s, a) => s + a.length, 0);
    const end = [le(0x06054b50, 4), le(0, 2), le(0, 2), le(entries.length, 2), le(entries.length, 2), le(cdSize, 4), le(offset, 4), le(0, 2)];
    const all = [...chunks, ...central, ...end];
    const out = new Uint8Array(all.reduce((s, a) => s + a.length, 0));
    let p = 0;
    for (const a of all) { out.set(a, p); p += a.length; }
    return out;
  }
  const xmlEsc = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // Ghi .xlsx: mọi ô là chữ (giữ số 0 đầu của CCCD, SĐT); marks[r][c] = 'err' | 'warn' tô nền đỏ / vàng; dòng 1 là tiêu đề
  function writeXlsx(rows, marks = [], sheetName = 'Ket qua') {
    const STYLE = { err: 1, warn: 2, head: 3 };
    const width = rows.reduce((m, r) => Math.max(m, r.length), 1);
    const colW = Array.from({ length: width }, (_, c) => Math.min(60, Math.max(8, ...rows.slice(0, 500).map(r => String(r[c] ?? '').length + 2))));
    const sheetRows = rows.map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) => {
      const st = ri === 0 ? STYLE.head : STYLE[(marks[ri] || [])[ci]] || 0;
      return `<c r="${colName(ci)}${ri + 1}" t="inlineStr"${st ? ` s="${st}"` : ''}><is><t xml:space="preserve">${xmlEsc(v ?? '')}</t></is></c>`;
    }).join('') + '</row>').join('');
    const files = {
      '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
      '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEsc(sheetName).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
      'xl/styles.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="0"/><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFECACA"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFDE68A"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE0E7FF"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="49" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="0" fillId="2" borderId="0" applyFill="1" applyNumberFormat="1"/><xf numFmtId="49" fontId="0" fillId="3" borderId="0" applyFill="1" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="4" borderId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
      'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${colW.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${sheetRows}</sheetData></worksheet>`,
    };
    const enc = new TextEncoder();
    return zipStore(Object.entries(files).map(([name, xml]) => ({ name, data: enc.encode(xml) })));
  }

  /* =====================================================================
     13b. GỘP NHIỀU BẢNG & TRỘN DANH SÁCH VÀO MẪU WORD
     ===================================================================== */
  // tables: [{name, rows}] → một bảng. Ghép cột theo tên (không phân biệt hoa thường, dấu), cột lạ thêm vào cuối, cột chót ghi tệp nguồn.
  // partial: cột chỉ có ở một số tệp; empty: tệp không có dòng dữ liệu nào.
  function mergeTables(tables, hasHead = true) {
    const cols = new Map(), used = [], empty = []; // cols: khóa → {name, files}
    const filled = (v) => String(v ?? '').trim() !== '';
    for (const { name, rows: all } of tables) {
      const rows = all.filter(r => r.some(filled));
      const h = hasHead ? Math.max(0, rows.findIndex(r => r.filter(filled).length > 1)) : -1; // dòng tựa đề phía trên chỉ có 1 ô
      const data = rows.slice(h + 1);
      if (!data.length) { empty.push(name); continue; }
      const seen = {}, keys = [];
      const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
      for (let c = 0; c < width; c++) {
        const title = h >= 0 ? String(rows[h][c] ?? '').replace(/\s+/g, ' ').trim() : '';
        if (!title && !data.some(r => filled(r[c]))) { keys.push(null); continue; }
        const label = title || `Cột ${c + 1}`, k = fold(label), n = seen[k] = (seen[k] || 0) + 1, key = `${k}#${n}`; // #n: hai cột cùng tên trong một tệp
        if (!cols.has(key)) cols.set(key, { name: label, files: [] });
        cols.get(key).files.push(name);
        keys.push(key);
      }
      used.push({ name, keys, data });
    }
    const order = [...cols.keys()];
    return {
      headers: [...order.map(k => cols.get(k).name), MERGE_FROM],
      rows: used.flatMap(({ name, keys, data }) => { const at = order.map(k => keys.indexOf(k)); return data.map(r => [...at.map(c => (c < 0 ? '' : r[c] ?? '')), name]); }),
      partial: [...cols.values()].filter(c => c.files.length < used.length), empty,
    };
  }
  // cột nào của b mang tên từng cột của a (-1: không có); hai cột cùng tên thì ghép lần lượt
  function matchColumns(a, b) {
    const names = b.map(fieldKey), used = new Set();
    return a.map(h => { const k = fieldKey(h), i = names.findIndex((n, j) => n === k && !used.has(j)); used.add(i); return i; });
  }
  // Hai danh sách có dòng tiêu đề → một: cột của b xếp theo tên cột của a, cột chỉ có ở b thêm vào cuối. at: cột a ứng với cột nào của b (-1: không có).
  // Dòng dài hơn tiêu đề: thêm "Cột 4"… vào tiêu đề để ô thừa không mất và không nằm nhầm cột.
  function alignColumns(headA, rowsA, headB, rowsB) {
    const widen = (h, rows) => { const w = rows.reduce((m, r) => Math.max(m, r.length), h.length); return [...h, ...Array.from({ length: w - h.length }, (_, i) => `Cột ${h.length + i + 1}`)]; };
    const a = widen(headA, rowsA), b = widen(headB, rowsB), at = matchColumns(a, b), extra = b.map((_, j) => j).filter(j => !at.includes(j));
    return { head: [...a, ...extra.map(j => b[j])], at, rowsB: rowsB.map(r => [...at, ...extra].map(j => r[j] ?? '')) };
  }
  // Mẫu .docx có ô {{Tên cột}}: fields (các ô tìm thấy), fill(giá trị) → một tệp, fillAll([giá trị]) → một tệp, mỗi người một trang mới.
  // Ô không có trong giá trị được để nguyên. Word hay cắt chữ của một ô thành nhiều đoạn <w:t>: ghép lại theo từng đoạn văn rồi mới tìm.
  const MERGE_FROM = 'Tệp nguồn'; // tên cột cuối của bảng gộp
  const DOC_XML = 'word/document.xml', FIELD = /\{\{([^{}]+)\}\}/g;
  const fieldKey = (s) => fold(s).replace(/\s+/g, ' ').trim();
  function textGroups(xml) { // [[{start, end, text}]]: các đoạn chữ của từng đoạn văn
    const out = [[]];
    for (const m of xml.matchAll(/<w:t(?:\s[^>]*)?(?<!\/)>([^<]*)<\/w:t>|<\/?w:p[ >]/g)) {
      if (m[1] === undefined) out.push([]);
      else out.at(-1).push({ start: m.index, end: m.index + m[0].length, text: xmlUnescape(m[1]) });
    }
    return out.filter(g => g.length);
  }
  const joined = (g) => g.map(t => t.text).join('');
  function fillXml(xml, values) {
    let out = '', done = 0;
    for (const g of textGroups(xml)) {
      const hits = [...joined(g).matchAll(FIELD)].flatMap(m => { const v = values.get(fieldKey(m[1])); return v === undefined ? [] : [{ from: m.index, to: m.index + m[0].length, v }]; });
      if (!hits.length) continue;
      let at = 0;
      for (const t of g) { // chữ thay vào nằm ở đoạn có "{{" nên giữ kiểu chữ của đoạn đó
        const a = at, b = at += t.text.length;
        let s = '', p = a;
        for (const h of hits) {
          if (h.to <= a || h.from >= b) continue;
          s += t.text.slice(p - a, Math.max(p, h.from) - a) + (h.from >= a ? h.v : '');
          p = Math.min(b, h.to);
        }
        if (p === a && !s) continue;
        out += xml.slice(done, t.start) + '<w:t xml:space="preserve">' + xmlEsc(s + t.text.slice(p - a)) + '</w:t>';
        done = t.end;
      }
    }
    return out + xml.slice(done);
  }
  function breakBefore(body) { // đoạn văn đầu tiên sang trang mới (nằm trong ô bảng cũng được)
    const BR = '<w:pageBreakBefore/>';
    return body.replace(/<w:p(\s[^>]*?)?(\/>|>(?:<w:pPr\/>|<w:pPr>([\s\S]*?)<\/w:pPr>)?)/, (m, attrs = '', end, ppr = '') => {
      const [, first, rest] = ppr.replace(/<w:pageBreakBefore\b[^>]*\/>/, '').match(/^((?:<w:(?:pStyle|keepNext|keepLines)\b[^>]*\/>)*)([\s\S]*)$/); // thứ tự Word bắt buộc
      return `<w:p${attrs}><w:pPr>${first}${BR}${rest}</w:pPr>` + (end === '/>' ? '</w:p>' : '');
    });
  }
  async function openDocx(buf) {
    const z = await unzip(buf);
    if (!z.names.includes(DOC_XML)) throw new Error('Không phải tệp Word .docx');
    const parts = {};
    for (const n of z.names) if (/^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(n)) parts[n] = await z.text(n);
    const numbering = (await z.text('word/numbering.xml')) || '';
    const found = new Map(), side = new Set(); // side: ô ở đầu trang, chân trang
    for (const [n, xml] of Object.entries(parts)) for (const g of textGroups(xml)) for (const m of joined(g).matchAll(FIELD)) {
      const k = fieldKey(m[1]);
      if (!found.has(k)) found.set(k, m[1].replace(/\s+/g, ' ').trim());
      if (n !== DOC_XML) side.add(k);
    }
    const enc = new TextEncoder();
    const pack = (changed) => zipStore(z.names.map(name => (name in changed ? { name, data: enc.encode(changed[name]) } : { name, raw: z.raw(name) })));
    const asMap = (o) => new Map(Object.entries(o).map(([k, v]) => [fieldKey(k), String(v ?? '').replace(/\s+/g, ' ').trim()]));
    return {
      fields: [...found.values()],
      // danh sách đánh số tự động của Word chạy tiếp từ người này sang người sau khi gộp một tệp
      numbered: /<w:numPr>/.test(parts[DOC_XML]) && /<w:numFmt w:val="(?!bullet|none)/.test(numbering),
      fill(values) {
        const v = asMap(values);
        return pack(Object.fromEntries(Object.entries(parts).map(([n, xml]) => [n, fillXml(xml, v)])));
      },
      fillAll(list) {
        const xml = parts[DOC_XML], from = xml.indexOf('>', xml.indexOf('<w:body')) + 1;
        const close = xml.lastIndexOf('</w:body>'), lastBlock = Math.max(...['</w:p>', '</w:tbl>', '</w:sdt>'].map(t => xml.lastIndexOf(t)));
        const sect = xml.indexOf('<w:sectPr', Math.max(from, lastBlock)), to = sect < 0 ? close : sect;
        const body = xml.slice(from, to);
        if (list.length > 1) {
          if (side.size) throw new Error('Mẫu có ô điền ở đầu trang hoặc chân trang, mà một tệp Word chỉ có chung một đầu trang. Hãy chọn "Mỗi dòng một tệp".');
          if (body.includes('<w:sectPr')) throw new Error('Mẫu chia nhiều phần (section, ví dụ có cả trang dọc và ngang). Hãy chọn "Mỗi dòng một tệp".');
          if (body.length * list.length > 2e8) throw new Error('Danh sách quá dài so với mẫu này. Hãy chia nhỏ danh sách.');
        }
        let id = 1e6; // hình trong bản chép cần mã riêng
        const copy = breakBefore(body.replace(/<w:bookmark(?:Start|End)\b[^>]*\/>/g, '').replace(/\sw14:(?:paraId|textId)="[^"]*"/g, ''));
        const pages = list.map((o, i) => fillXml(i ? copy.replace(/(<wp:docPr\b[^>]*?\sid=")\d+/g, (m, a) => a + id++) : body, asMap(o)));
        return pack({ [DOC_XML]: xml.slice(0, from) + pages.join('') + xml.slice(to) });
      },
    };
  }

  /* =====================================================================
     14. ĐVHC CẤP XÃ (3.321 xã, phường, đặc khu): nạp từ tệp người dùng có (CSV/TSV/JSON/XLSX đã đọc thành dòng)
     ===================================================================== */
  const kindOf = (s) => (/^phường/i.test(s) ? 'Phường' : /^đặc khu/i.test(s) ? 'Đặc khu' : 'Xã');
  function parseCommunes(rows) {
    if (!rows.length) return [];
    const head = rows[0].map(fold);
    const find = (re) => head.findIndex(h => re.test(h));
    let iCode = find(/^ma( so)?( dvhc)?( cap)?( xa| phuong)?$|ma xa|ma phuong|ma dvhc|^code$/);
    let iName = find(/^ten( dvhc)?( cap)?( xa| phuong)?$|ten xa|ten phuong|ten dvhc|^name$/);
    let iProv = find(/tinh|thanh pho|province/);
    const iKind = find(/^(cap|loai|cap hanh chinh|cap dvhc|loai dvhc|type|level)$/);
    let start = 1;
    if (iCode < 0 || iName < 0) { // không có tiêu đề: đoán theo cột có mã 5 số
      start = 0;
      iCode = rows[0].findIndex(c => /^\d{5}$/.test(String(c).trim()));
      iName = iCode === 0 ? 1 : 0;
      iProv = -1;
    }
    if (iCode < 0) throw new Error('Không tìm thấy cột mã xã 5 số');
    const out = [];
    for (const r of rows.slice(start)) {
      const code = String(r[iCode] ?? '').trim().padStart(5, '0');
      const name = String(r[iName] ?? '').trim();
      if (!/^\d{5}$/.test(code) || !name) continue;
      const provRaw = iProv >= 0 ? String(r[iProv] ?? '').trim() : '';
      const prov = PROVINCES.find(p => p.code === provRaw.padStart(2, '0') || fold(p.name) === fold(provRaw) || fold(shortName(p)) === fold(provRaw));
      out.push({ code, name, province: prov ? prov.name : provRaw, provinceCode: prov ? prov.code : '', kind: kindOf(start && iKind >= 0 && String(r[iKind] ?? '').trim() || name) });
    }
    return out;
  }
  function searchCommunes(list, q, limit = 200) {
    const k = fold(q);
    if (!k) return list.slice(0, limit);
    return list.filter(c => c.code.startsWith(k) || fold(c.name + ' ' + c.province).includes(k)).slice(0, limit);
  }
  function lookupPlate(raw) {
    const s = upperVi(stripInvisible(raw)).replace(/[\s.\-]/g, '');
    const m = s.match(/^(\d{2})(?:[A-ZĐ]{1,2}\d?(?:\d{4,5})?)?$/);
    if (!m) return { ok: false, msg: 'Biển số dạng 29A-123.45 hoặc 2 số đầu (29, 51…)' };
    const e = PLATE_MAP[m[1]];
    if (!e) return { ok: false, msg: `Ký hiệu ${m[1]} không thuộc địa phương nào` };
    return { ok: true, ...e };
  }

  /* =====================================================================
     14b. ĐIỀN TỪ CCCD, THỐNG KÊ, ĐỐI CHIẾU 2 BẢNG, QR TRÊN CCCD GẮN CHIP
     ===================================================================== */
  // Điền giới tính còn trống theo CCCD; bảng chưa có cột ngày sinh thì thêm cột năm sinh theo CCCD
  function fillFromCccd(headers, rows, types) {
    const ic = types.indexOf('cccd'), ig = types.indexOf('gender'), addYear = dobCol(headers, types) < 0;
    if (ic < 0) return null;
    let gender = 0, year = 0;
    const out = rows.map(r => {
      const row = [...r];
      const c = decodeCCCD(row[ic] || '');
      const okC = c && c.place && c.year <= new Date().getFullYear();
      if (okC && ig >= 0 && !String(row[ig] || '').trim()) { row[ig] = c.gender; gender++; }
      if (addYear) { row.push(okC ? String(c.year) : ''); if (okC) year++; }
      return row;
    });
    return { headers: addYear ? [...headers, 'Năm sinh (theo CCCD)'] : [...headers], types: addYear ? [...types, 'text'] : [...types], rows: out, gender, year };
  }
  const AGE_BANDS = [[0, 5, 'Dưới 6 tuổi'], [6, 14, '6–14 tuổi'], [15, 17, '15–17 tuổi'], [18, 29, '18–29 tuổi'], [30, 44, '30–44 tuổi'], [45, 59, '45–59 tuổi'], [60, 79, '60–79 tuổi'], [80, 150, 'Từ 80 tuổi']];
  // Đếm theo giới tính, nhóm tuổi (tính đến ngày ref) và tỉnh nơi khai sinh (3 số đầu CCCD)
  function tableStats(rows, types, ref = new Date(), headers = []) {
    const ic = types.indexOf('cccd'), ig = types.indexOf('gender'), id = dobCol(headers, types), yearOk = yearCol(headers[id]);
    const ry = ref.getFullYear(), rm = ref.getMonth() + 1, rd = ref.getDate();
    const gender = { Nam: 0, 'Nữ': 0, 'Không rõ': 0 }, ages = AGE_BANDS.map(b => ({ label: b[2], count: 0 })), places = new Map();
    let noAge = 0, fromCccd = 0, yearOnly = 0;
    for (const r of rows) {
      const c0 = ic >= 0 ? decodeCCCD(r[ic] || '') : null, c = c0 && c0.place ? c0 : null;
      gender[(ig >= 0 && parseGender(r[ig] || '')) || (c && c.gender) || 'Không rõ']++;
      const y = id >= 0 && yearOk && birthYear(r[id]), d = id >= 0 ? parseVNDate(r[id] || '') : { ok: false };
      let age = null;
      if (y) { age = ry - y; yearOnly++; }
      else if (d.ok) age = ry - d.y - (rm < d.m || (rm === d.m && rd < d.d) ? 1 : 0);
      else if (c) { age = ry - c.year; fromCccd++; }
      const band = age == null ? -1 : AGE_BANDS.findIndex(b => age >= b[0] && age <= b[1]);
      if (band < 0) noAge++; else ages[band].count++;
      if (c) places.set(c.prov, (places.get(c.prov) || 0) + 1);
    }
    return { total: rows.length, gender, ages, noAge, fromCccd, yearOnly,
      birthPlaces: [...places].sort((a, b) => b[1] - a[1]).map(([code, count]) => ({ code, old: OLD_MAP[code].oldName, now: OLD_MAP[code].newName, count })) };
  }
  // Đối chiếu bảng A với bảng B theo cột khóa: chỉ có ở A, chỉ có ở B, có ở cả hai nhưng khác giá trị ở cột cùng tên
  function compareTables(a, b, keysA, keysB) {
    const key = (row, cols) => cols.map(c => matchKey(row[c] || '', { phone: true })).join(' | ');
    const mapB = new Map(), noKeyA = [], noKeyB = []; // dòng trống mọi cột khóa: không so được, vẫn phải báo
    let dupB = 0, dupA = 0;
    b.rows.forEach((r, j) => { const k = key(r, keysB); if (emptyKey(k)) return void noKeyB.push(j); if (mapB.has(k)) dupB++; else mapB.set(k, j); });
    const bCol = matchColumns(a.headers, b.headers), shared = bCol.map((y, x) => [x, y]).filter(([, y]) => y >= 0); // bCol: cột A ứng với cột nào của B
    const phoneCols = new Set(a.headers.map((h, x) => (guessColType(h) === 'phone' ? x : -1)));
    const same = (x, y, col) => (phoneCols.has(col) ? normalizePhone(x || '') === normalizePhone(y || '') : matchKey(x || '', {}) === matchKey(y || '', {})); // +84 912… = 0912…
    const both = [], onlyA = [], usedB = new Set(), seenA = new Set();
    a.rows.forEach((r, i) => {
      const k = key(r, keysA);
      if (emptyKey(k)) return void noKeyA.push(i);
      if (seenA.has(k)) dupA++;
      seenA.add(k);
      if (!mapB.has(k)) { onlyA.push(i); return; }
      const j = mapB.get(k);
      usedB.add(j);
      both.push({ a: i, b: j, diffs: shared.filter(([x, y]) => !same(r[x], b.rows[j][y], x)).map(([x, y]) => ({ col: a.headers[x], x, y, from: r[x] || '', to: b.rows[j][y] || '' })) });
    });
    const onlyB = b.rows.map((_, j) => j).filter(j => !usedB.has(j) && !emptyKey(key(b.rows[j], keysB)));
    return { both, onlyA, onlyB, dupA, dupB, noKeyA, noKeyB, bCol };
  }
  // Chuỗi trong mã QR mặt trước CCCD gắn chip: số định danh|số CMND cũ|họ tên|ngày sinh ddmmyyyy|giới tính|nơi thường trú|ngày cấp ddmmyyyy
  const QR_HEADERS = ['Số định danh', 'Số CMND cũ', 'Họ và tên', 'Ngày sinh', 'Giới tính', 'Nơi thường trú', 'Ngày cấp'];
  function parseCccdQr(raw) {
    const p = stripInvisible(raw).trim().split('|').map(x => x.trim());
    if (p.length < 5 || !/^\d{12}$/.test(p[0])) return null;
    const dmy = (x) => { const m = (x || '').match(/^(\d{2})(\d{2})(\d{4})$/); return m ? `${m[1]}/${m[2]}/${m[3]}` : x || ''; };
    return [p[0], p[1] || '', p[2] || '', dmy(p[3]), p[4] || '', p[5] || '', dmy(p[6])];
  }

  /* =====================================================================
     14c. TÍNH HẠN THEO NGÀY LÀM VIỆC (trừ thứ Bảy, Chủ nhật, nghỉ lễ, Tết)
     ===================================================================== */
  const isoOf = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const isoDate = (x) => { const [y, m, d] = x.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const addDays = (x, n) => new Date(isoDate(x).getTime() + n * 86400000).toISOString().slice(0, 10);
  const weekday = (x) => isoDate(x).getUTCDay();
  // Ngày nghỉ lễ, Tết theo Điều 112 Bộ luật Lao động 2019 và các lần sửa: thêm 24/11 từ năm 2026 (Nghị quyết 28/2026/QH16), 27/7 từ năm 2027.
  // Tết nghỉ mấy ngày trước mùng 1 và ngày liền kề 2/9 do Thủ tướng quyết định từng năm: có thông báo thì thêm một dòng vào LICH_NGHI.
  // Năm chưa có thông báo tạm tính 1 ngày trước Tết và ngày 1/9; người dùng sửa được danh sách ngay trên trang.
  const LICH_NGHI = { 2027: { truocTet: 2, quocKhanh: 3 } };
  function holidaysOfYear(y) {
    const out = [];
    const add = (date, name) => out.push({ date, name });
    add(isoOf(y, 1, 1), 'Tết Dương lịch');
    const t = lunarToSolar(1, 1, y), tet = isoOf(t.year, t.month, t.day);
    const { truocTet, quocKhanh } = { truocTet: 1, quocKhanh: 1, ...LICH_NGHI[y] };
    for (let i = -truocTet; i < 5 - truocTet; i++) add(addDays(tet, i), i < 0 ? 'Tết Âm lịch (ngày cuối năm)' : `Tết Âm lịch (mùng ${i + 1})`);
    const g = lunarToSolar(10, 3, y);
    add(isoOf(g.year, g.month, g.day), 'Giỗ Tổ Hùng Vương (10/3 âm lịch)');
    add(isoOf(y, 4, 30), 'Ngày Chiến thắng (30/4)');
    add(isoOf(y, 5, 1), 'Ngày Quốc tế Lao động (1/5)');
    if (y >= 2027) add(isoOf(y, 7, 27), 'Ngày Tổ quốc tri ân – Thương binh, liệt sĩ (27/7)');
    add(isoOf(y, 9, quocKhanh), 'Quốc khánh (ngày liền kề)');
    add(isoOf(y, 9, 2), 'Quốc khánh (2/9)');
    if (y >= 2026) add(isoOf(y, 11, 24), 'Ngày Văn hóa Việt Nam (24/11)');
    return out.sort((p, q) => p.date.localeCompare(q.date));
  }
  // opts: saturday (thứ Bảy vẫn làm việc), holidays (danh sách ISO, mặc định theo luật); lễ rơi vào ngày nghỉ tuần thì nghỉ bù,
  // trừ khi danh sách đã ghi sẵn ngày bù của nó (given: các ngày trong holidays là ngày nghỉ bù)
  function workCalendar(fromYear, toYear, opts = {}) {
    const weekend = (x) => { const w = weekday(x); return w === 0 || (w === 6 && !opts.saturday); };
    const off = new Set(opts.holidays || Array.from({ length: toYear - fromYear + 1 }, (_, i) => holidaysOfYear(fromYear + i).map(h => h.date)).flat());
    const comp = [], given = [...(opts.given || [])].sort();
    for (const x of [...off].sort()) if (weekend(x)) {
      const i = given.findIndex(g => g > x && g <= addDays(x, 14));
      if (i >= 0) { given.splice(i, 1); continue; }
      let n = addDays(x, 1);
      while (off.has(n) || weekend(n)) n = addDays(n, 1);
      off.add(n); comp.push(n);
    }
    return { isWork: (x) => !weekend(x) && !off.has(x), weekend, off, comp };
  }
  // Hạn giải quyết: n ngày làm việc tính từ ngày sau ngày nhận, hoặc n ngày lịch (mode 'calendar': ngày cuối rơi vào ngày nghỉ thì lùi sang ngày làm việc kế tiếp)
  function workingDeadline(start, n, opts = {}) {
    const y = +start.slice(0, 4);
    const cal = workCalendar(y - 1, y + Math.ceil(n / 200) + 1, opts);
    const skipped = [];
    let d = start;
    if (opts.mode === 'calendar') {
      d = addDays(start, n);
      while (!cal.isWork(d)) { skipped.push(d); d = addDays(d, 1); }
      return { end: d, skipped, comp: cal.comp };
    }
    let count = 0;
    while (count < n) { d = addDays(d, 1); if (cal.isWork(d)) count++; else skipped.push(d); }
    return { end: d, skipped, comp: cal.comp };
  }
  // số ngày làm việc từ sau ngày a đến hết ngày b
  function countWorkingDays(a, b, opts = {}) {
    if (b <= a) return 0;
    const cal = workCalendar(+a.slice(0, 4) - 1, +b.slice(0, 4) + 1, opts);
    let n = 0;
    for (let d = addDays(a, 1); d <= b; d = addDays(d, 1)) if (cal.isWork(d)) n++;
    return n;
  }

  /* =====================================================================
     15. QUY TRÌNH 1 CHẠM (PIPELINE) cho danh sách một cột
     ===================================================================== */
  const PIPE_STEPS = [
    { id: 'legacy', label: 'Đổi bảng mã TCVN3/VNI sang Unicode' },
    { id: 'clean', label: 'Chuẩn Unicode NFC, xóa khoảng trắng thừa' },
    { id: 'case', label: 'Viết hoa', option: ['name', 'address', 'org', 'upper', 'none'] },
    { id: 'phone', label: 'Chuẩn hóa SĐT (+84 → 0, bỏ dấu chấm)' },
    { id: 'date', label: 'Chuẩn hóa ngày (DD/MM/YYYY)' },
    { id: 'dedup', label: 'Bỏ trùng', option: ['exact', 'fuzzy'] },
    { id: 'sort', label: 'Sắp xếp A→Z', option: ['name', 'plain'] },
    { id: 'mask', label: 'Ẩn danh hóa (che CCCD, SĐT, email, tên)' },
  ];
  const PRESETS = {
    names: { label: 'Danh sách họ tên', steps: { legacy: 1, clean: 1, case: 'name', dedup: 'exact', sort: 'name' } },
    phones: { label: 'Danh sách số điện thoại', steps: { clean: 1, phone: 1, dedup: 'exact' } },
    addresses: { label: 'Địa chỉ theo 2 cấp', steps: { legacy: 1, clean: 1, case: 'address', dedup: 'exact' } },
    share: { label: 'Chia sẻ an toàn (ẩn danh)', steps: { clean: 1, mask: 1 } },
  };
  function runPipeline(lines, steps) {
    let out = lines.map(String);
    const log = [];
    if (steps.legacy) { let n = 0; out = fixLegacyLines(out).map((f, i) => { if (f.text !== out[i]) n++; return f.text; }); log.push(`Đổi bảng mã: ${n} dòng`); }
    if (steps.clean) out = out.map(l => stripInvisible(l).normalize('NFC').replace(/[ \t]+/g, ' ').trim());
    out = out.filter(l => l !== '');
    if (steps.case && steps.case !== 'none') out = out.map(l => (steps.case === 'name' ? titleCaseVN(l) : steps.case === 'address' ? normalizeAddress(l) : steps.case === 'org' ? orgCase(l) : upperVi(l)));
    if (steps.phone) out = out.map(l => { const p = normalizePhone(l); return /^0\d{9,10}$/.test(p) ? p : l; });
    if (steps.date) out = out.map(l => { const d = parseVNDate(l); return d.ok ? formatVNDate(d.y, d.m, d.d) : l; });
    if (steps.dedup) {
      const before = out.length;
      const groups = dedupe(out, (l) => matchKey(l, { accents: steps.dedup === 'fuzzy' }), steps.dedup === 'fuzzy' ? 0.88 : 0);
      out = groups.map(g => out[g[0]]);
      log.push(`Bỏ trùng: ${before - out.length} dòng`);
    }
    if (steps.sort) out = [...out].sort(steps.sort === 'name' ? compareVNName : compareVi);
    if (steps.mask) out = out.map(l => maskValue(l, 'auto'));
    return { lines: out, log };
  }

  /* =====================================================================
     16. SO SÁNH TRƯỚC/SAU (diff theo từ)
     ===================================================================== */
  function diffWords(a, b) {
    const x = String(a).split(/(\s+)/), y = String(b).split(/(\s+)/);
    if (x.length * y.length > 250000) return [{ op: 'del', text: a }, { op: 'ins', text: b }];
    const dp = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const out = [];
    const push = (op, text) => { const last = out[out.length - 1]; if (last && last.op === op) last.text += text; else out.push({ op, text }); };
    let i = 0, j = 0;
    while (i < x.length && j < y.length) {
      if (x[i] === y[j]) { push('eq', x[i]); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) push('del', x[i++]);
      else push('ins', y[j++]);
    }
    while (i < x.length) push('del', x[i++]);
    while (j < y.length) push('ins', y[j++]);
    return out;
  }

  /* =====================================================================
     17. BỘ TỰ KIỂM TRA (Self-Test): chạy được trong trang và trong node --test
     ===================================================================== */
  function selfTests() {
    const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`nhận ${JSON.stringify(a)}, cần ${JSON.stringify(b)}`); };
    const T = (name, fn) => ({ name, fn });
    return [
      T('34 tỉnh: 23 sáp nhập, 11 giữ nguyên, 63 mã cũ', () => { eq(PROVINCES.length, 34); eq(PROVINCES.filter(p => p.status === 'Sáp nhập').length, 23); eq(OLD_LIST.length, 63); }),
      T('Biển số: 51 → TP Hồ Chí Minh, 61 (Bình Dương cũ) → TP Hồ Chí Minh, 34 → Hải Phòng', () => { eq(lookupPlate('51F-123.45').newName, 'Thành phố Hồ Chí Minh'); eq(lookupPlate('61A').newName, 'Thành phố Hồ Chí Minh'); eq(lookupPlate('34A12345').newName, 'Thành phố Hải Phòng'); }),
      T('13 đặc khu', () => eq(SPECIAL_ZONES.length, 13)),
      T('CCCD 030095001234: Nam, 1995, Hải Dương → Hải Phòng', () => { const c = decodeCCCD('030095001234'); eq([c.gender, c.year, c.place.newName], ['Nam', 1995, 'Thành phố Hải Phòng']); }),
      T('CCCD thế kỷ 21: 001305000001 là Nữ, sinh 2005', () => { const c = decodeCCCD('001305000001'); eq([c.gender, c.year], ['Nữ', 2005]); }),
      T('CCCD mã tỉnh 099 bị báo lỗi', () => eq(validateCCCD('099095001234').status, 'err')),
      T('MST 0100109106 đúng, 0100109109 sai chữ số kiểm tra', () => { eq(validateMST('0100109106').status, 'ok'); eq(validateMST('0100109109').status, 'err'); }),
      T('MST 13 số: -001 đúng, -000 sai', () => { eq(validateMST('0100109106-001').status, 'ok'); eq(validateMST('0100109106-000').status, 'err'); }),
      T('TT 86/2024: MST cá nhân 12 số = số định danh, hợp lệ', () => eq(validateMST('030095001234').status, 'ok')),
      T('KH 3115: mã BHXH 12 số = số định danh; 10 số cũ vẫn nhận', () => { eq(validateBHXH('030095001234').status, 'ok'); eq(validateBHXH('0123456789').status, 'ok'); eq(validateBHXH('12345').status, 'err'); }),
      T('SĐT: +84 912 345 678 → 0912345678 (VinaPhone); 912345678 mất số 0 vẫn sửa được', () => { eq(normalizePhone('+84 912 345 678'), '0912345678'); eq(validatePhone('912345678').fix, '0912345678'); }),
      T('Email gõ nhầm gmial.com → gợi ý gmail.com', () => eq(validateEmail('an@gmial.com').fix, 'an@gmail.com')),
      T('Ngày: 29/02/2025 sai, 29/02/2024 đúng, 46027 = 05/01/2026', () => { eq(parseVNDate('29/02/2025').ok, false); eq(parseVNDate('29/02/2024').ok, true); const d = parseVNDate('46027'); eq(formatVNDate(d.y, d.m, d.d), '05/01/2026'); }),
      T('NĐ 30: ngày 05 tháng 01 năm 2026, ngày 15 tháng 3 năm 2026', () => { eq(formatVNDate(2026, 1, 5, 'ND30'), 'ngày 05 tháng 01 năm 2026'); eq(formatVNDate(2026, 3, 15, 'ND30'), 'ngày 15 tháng 3 năm 2026'); }),
      T('Viết hoa tên: "nguyễn   văn an" → "Nguyễn Văn An"', () => eq(titleCaseVN('nguyễn văn an'), 'Nguyễn Văn An')),
      T('Địa chỉ: "P. trần hưng đạo , TP. hải phòng" → "phường Trần Hưng Đạo, thành phố Hải Phòng"', () => eq(normalizeAddress('P. trần hưng đạo , TP. hải phòng'), 'phường Trần Hưng Đạo, thành phố Hải Phòng')),
      T('Địa chỉ: tên riêng bắt đầu bằng chữ giống tiền tố (Buôn Ma Thuột)', () => eq(normalizeAddress('số 3 đường lê duẩn, thành phố buôn ma thuột'), 'số 3 đường Lê Duẩn, thành phố Buôn Ma Thuột')),
      T('Địa chỉ: giữ "Thành phố Hồ Chí Minh" viết hoa chữ Thành', () => eq(normalizeAddress('TP. hồ chí minh'), 'Thành phố Hồ Chí Minh')),
      T('Luật 72/2025: cảnh báo địa chỉ còn quận/huyện và tỉnh đã sáp nhập', () => { eq(checkAddress('xã An Lâm, huyện Nam Sách, tỉnh Hải Dương').length, 2); eq(checkAddress('xã An Phú, Thành phố Hải Phòng').length, 0); }),
      T('Tên cơ quan: "ủy ban nhân dân thành phố hải phòng"', () => eq(orgCase('ủy ban nhân dân thành phố hải phòng'), 'Ủy ban nhân dân thành phố Hải Phòng')),
      T('Viện dẫn: "nđ 30/2020/nđ-cp ngày 5/3/2020 của chính phủ về công tác văn thư"', () => eq(normalizeCitation('nđ 30/2020/nđ-cp ngày 5/3/2020 của Chính phủ về công tác văn thư').text, 'Nghị định số 30/2020/NĐ-CP ngày 05 tháng 3 năm 2020 của Chính phủ về công tác văn thư')),
      T('Tách họ tên: "Tôn Nữ Thị Hà" → họ kép Tôn Nữ', () => eq(splitName('Tôn Nữ Thị Hà'), { ho: 'Tôn Nữ', dem: 'Thị', ten: 'Hà' })),
      T('Sắp xếp theo tên tiếng Việt: An < Ánh < Bình < Đức', () => eq(['Lê Đức', 'Trần Bình', 'Nguyễn Ánh', 'Phạm An'].sort(compareVNName), ['Phạm An', 'Nguyễn Ánh', 'Trần Bình', 'Lê Đức'])),
      T('Đối chiếu chéo: CCCD năm 1995 nhưng ngày sinh 1996, giới tính Nữ', () => eq(crossCheck(['030095001234', '15/05/1996', 'Nữ'], ['cccd', 'date', 'gender']).length, 2)),
      T('Trùng gần đúng: "Nguyễn Văn An" ≈ "Nguyen Van An" ≈ "Nguyễn Văn Ann"', () => eq(fuzzyGroups(['Nguyễn Văn An', 'Trần Bình', 'Nguyen Van An', 'Nguyễn Văn Ann'], 0.85).length, 2)),
      T('TCVN3: "Céng hoµ x· héi chñ nghÜa ViÖt Nam"', () => eq(tcvn3ToUnicode('Céng hoµ x· héi chñ nghÜa ViÖt Nam'), 'Cộng hoà xã hội chủ nghĩa Việt Nam')),
      T('VNI: "Ñoäc laäp - Töï do - Haïnh phuùc"', () => eq(vniToUnicode('Ñoäc laäp - Töï do - Haïnh phuùc'), 'Độc lập - Tự do - Hạnh phúc')),
      T('Nhận diện bảng mã TCVN3 / VNI / Unicode', () => eq([detectLegacy('§éc lËp'), detectLegacy('Vieät Nam'), detectLegacy('Việt Nam')], ['tcvn3', 'vni', 'unicode'])),
      T('Ẩn danh: CCCD 030******234, SĐT 0912***678', () => eq([maskValue('030095001234', 'cccd'), maskValue('0912345678', 'phone')], ['030******234', '0912***678'])),
      T('Đọc số: 1.250.000 → "Một triệu hai trăm năm mươi nghìn đồng"', () => eq(moneyToWords(1250000), 'Một triệu hai trăm năm mươi nghìn đồng')),
      T('Đọc số: 21, 105, 1.000.005, 2.000.000.000', () => eq([numberToWords(21), numberToWords(105), numberToWords(1000005), numberToWords(2e9)], ['hai mươi mốt', 'một trăm linh năm', 'một triệu không trăm linh năm', 'hai tỷ'])),
      T('Tiền gõ tay: "2tr5" = 2.500.000, "1,5 triệu", "500k", "1.234.567đ"', () => eq([parseMoney('2tr5'), parseMoney('1,5 triệu'), parseMoney('500k'), parseMoney('1.234.567đ')], [2500000, 1500000, 500000, 1234567])),
      T('Âm lịch: 29/01/2025 là mùng 1 Tết Ất Tỵ; 17/02/2026 là mùng 1 Tết', () => { const a = solarToLunar(29, 1, 2025), b = solarToLunar(17, 2, 2026); eq([a.day, a.month, a.year, yearCanChi(a.year)], [1, 1, 2025, 'Ất Tỵ']); eq([b.day, b.month], [1, 1]); }),
      T('Âm lịch: năm 2025 nhuận tháng 6; 1/6 nhuận 2025 = 25/07/2025', () => eq(lunarToSolar(1, 6, 2025, true), { day: 25, month: 7, year: 2025 })),
      T('QR CCCD gắn chip: tách 7 trường, ngày ddmmyyyy → dd/mm/yyyy', () => eq(parseCccdQr('030095001234|123456789|Nguyễn Văn An|12051995|Nam|Thôn 2, xã An Lão, huyện An Lão, Hải Phòng|15082021'), ['030095001234', '123456789', 'Nguyễn Văn An', '12/05/1995', 'Nam', 'Thôn 2, xã An Lão, huyện An Lão, Hải Phòng', '15/08/2021'])),
      T('Tết 2026: nghỉ 16/02 (cuối năm) đến 20/02 (mùng 4)', () => eq(holidaysOfYear(2026).filter(h => h.name.startsWith('Tết Âm')).map(h => h.date), ['2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19', '2026-02-20'])),
      T('Hạn 3 ngày làm việc từ thứ Sáu 13/02/2026 (qua Tết) = 25/02/2026', () => eq(workingDeadline('2026-02-13', 3).end, '2026-02-25')),
      T('Ngày lịch: 10 ngày từ 21/08/2026 rơi vào 31/08 (thứ Hai) nhưng 1–2/9 nghỉ → vẫn 31/08', () => eq(workingDeadline('2026-08-21', 10, { mode: 'calendar' }).end, '2026-08-31')),
      T('Đếm ngày làm việc 01/05 → 08/05/2026 = 5', () => eq(countWorkingDays('2026-05-01', '2026-05-08'), 5)),
      T('Đổi địa chỉ: bỏ huyện, Hải Dương → Thành phố Hải Phòng', () => eq(convertAddress('Thôn 2, xã Mẫu Cũ, huyện Nam Sách, tỉnh Hải Dương').text, 'Thôn 2, xã Mẫu Cũ, thành phố Hải Phòng')),
      T('Đổi địa chỉ theo bảng chuyển đổi: xã Mẫu Cũ → xã Mẫu Mới', () => eq(convertAddress('xã Mẫu Cũ, huyện Nam Sách, tỉnh Hải Dương', parseAddressMap([['Xã cũ', 'Huyện cũ', 'Tỉnh cũ', 'Xã mới'], ['Xã Mẫu Cũ', 'Huyện Nam Sách', 'Hải Dương', 'Xã Mẫu Mới']])).text, 'Xã Mẫu Mới, thành phố Hải Phòng')),
      T('Tiền nhiều đơn vị: "1 tỷ 5 triệu", "1 triệu 50 nghìn", "2tr5"', () => eq([parseMoney('1 tỷ 5 triệu'), parseMoney('1 tỷ 50 triệu'), parseMoney('1 triệu 50 nghìn'), parseMoney('1 tỷ 200 triệu'), parseMoney('2tr5'), parseMoney('3 triệu 2')], [1005000000, 1050000000, 1050000, 1200000000, 2500000, 3200000])),
      T('Danh mục xã: tên không kèm cấp, cấp ở cột riêng', () => { const l = parseCommunes([['Mã', 'Tên', 'Cấp', 'Tỉnh'], ['00004', 'Ba Đình', 'Phường', 'Hà Nội']]); eq([l[0].kind, checkAddress('phường Ba Đình, thành phố Hà Nội', l).length], ['Phường', 0]); }),
      T('Bảng chuyển đổi: bỏ qua cột mã xã', () => eq(parseAddressMap([['STT', 'Mã xã cũ', 'Tên xã cũ', 'Mã xã mới', 'Tên xã mới'], ['1', '10001', 'Xã A', '20001', 'Xã B']])[0].newXa, 'xã B')),
      T('Danh mục xã: báo xã không có trong tỉnh', () => eq(checkAddress('xã Không Có, tỉnh An Giang', [{ code: '30001', name: 'Xã Mỹ Hòa', provinceCode: '91' }]).length, 1)),
      T('Mẫu kiểm tra: bắt buộc nhập, giá trị cho phép', () => eq(validateTable(['A', 'B'], [['', 'X']], ['text', 'text'], { rules: [{ required: true }, { allowed: ['Có', 'Không'] }] }).cells[0].map(x => x.status), ['err', 'err'])),
      T('Điền từ CCCD: giới tính trống và cột năm sinh', () => { const f = fillFromCccd(['CCCD', 'Giới tính'], [['001305000001', '']], ['cccd', 'gender']); eq([f.rows[0], f.headers.length], [['001305000001', 'Nữ', '2005'], 3]); }),
      T('Thống kê: nhóm tuổi theo ngày sinh, giới tính theo CCCD', () => { const st = tableStats([['030095001234', '12/05/1995']], ['cccd', 'date'], new Date(2026, 0, 1)); eq([st.gender.Nam, st.ages[4].count, st.birthPlaces[0].old], [1, 1, 'Hải Dương']); }),
      T('Đối chiếu 2 bảng theo CCCD: thêm, bớt, đổi giá trị', () => { const r = compareTables({ headers: ['CCCD', 'SĐT'], rows: [['1', '090'], ['2', '091']] }, { headers: ['CCCD', 'SĐT'], rows: [['2', '099'], ['3', '092']] }, [0], [0]); eq([r.onlyA, r.onlyB, r.both[0].diffs[0].to], [[0], [1], '099']); }),
      T('CSV: ô có dấu phẩy và ngoặc kép', () => eq(parseDelimited('Tên,Ghi chú\n"Lê, An","nói ""chào"""'), [['Tên', 'Ghi chú'], ['Lê, An', 'nói "chào"']])),
    ];
  }
  function runSelfTests() {
    return selfTests().map(t => { try { t.fn(); return { name: t.name, ok: true }; } catch (e) { return { name: t.name, ok: false, err: e.message }; } });
  }

  return {
    PROVINCES, SPECIAL_ZONES,
    stripInvisible, isSyllable, removeAccents, fold, digitsOnly, lowerVi, upperVi,
    parseDelimited, rowsToText, csvCell, toCsv, toUtf16le,
    parseVNDate, formatVNDate, VN_DAYS,
    titleCaseVN, normalizeAddress, checkAddress, orgCase, sentenceCase, slugId, normalizeCitation,
    splitName, joinName, compareVi, compareVNName,
    decodeCCCD, validateCCCD, mstCheckDigit, detectType, validateByType, guessColType, guessColTypes, maskTable, validateTable,
    fuzzyGroups, dedupe, matchKey, fixLegacy, fixLegacyLines,
    maskValue, numberToWords, moneyToWords, parseMoney, moneyNote, formatVND,
    solarToLunar, lunarToSolar, yearCanChi, dayCanChi, monthCanChi,
    readXlsx, openXlsx, writeXlsx, unzip, xmlUnescape, crc32, zipStore, mergeTables, matchColumns, alignColumns, MERGE_FROM, openDocx,
    parseAddressMap, convertAddress,
    fillFromCccd, tableStats, compareTables, QR_HEADERS, parseCccdQr,
    holidaysOfYear, workCalendar, workingDeadline, countWorkingDays, addDays,
    parseCommunes, searchCommunes, lookupPlate,
    PIPE_STEPS, PRESETS, runPipeline, diffWords, runSelfTests,
  };
});
