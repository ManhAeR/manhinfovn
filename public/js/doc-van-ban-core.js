// Lõi của trang Đọc văn bản (tools/doc-van-ban/): chia câu, đổi chữ viết thành chữ đọc ("15%" → "mười lăm phần trăm"), đọc tệp .txt, .docx.
// Hàm thuần, không đụng tới trang; dùng số thành chữ và bộ mở tệp của van-ban-chung.js. Kiểm tra: tests/doc-van-ban.test.mjs
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./van-ban-chung.js'));
  else root.DVB = factory(root.VBCHUNG);
})(typeof self !== 'undefined' ? self : this, function (V) {
  'use strict';

  /* 1. TỪ ĐIỂN ============================================================ */
  const LETTERS = { A: 'a', Ă: 'á', Â: 'ớ', B: 'bê', C: 'xê', D: 'dê', Đ: 'đê', E: 'e', Ê: 'ê', F: 'ép', G: 'giê', H: 'hát', I: 'i', J: 'gi', K: 'ca', L: 'lờ', M: 'mờ', N: 'nờ', O: 'o', Ô: 'ô', Ơ: 'ơ',
    P: 'pê', Q: 'quy', R: 'rờ', S: 'ét', T: 'tê', U: 'u', Ư: 'ư', V: 'vê', W: 'vê kép', X: 'ích', Y: 'i dài', Z: 'dét' };
  const spell = (w) => [...V.upperVi(w)].map((c) => LETTERS[c] || c).join(' ');
  // tên loại văn bản trong số, ký hiệu: 15/QĐ-UBND
  const KINDS = { NĐ: 'nghị định', TT: 'thông tư', TTLT: 'thông tư liên tịch', QĐ: 'quyết định', NQ: 'nghị quyết', CT: 'chỉ thị', KH: 'kế hoạch', TB: 'thông báo', HD: 'hướng dẫn', BC: 'báo cáo', TTR: 'tờ trình',
    CTR: 'chương trình', QC: 'quy chế', QYĐ: 'quy định', PA: 'phương án', ĐA: 'đề án', KL: 'kết luận', CV: 'công văn', GM: 'giấy mời', VBHN: 'văn bản hợp nhất' };
  // chỉ đúng khi nằm trong ký hiệu văn bản ("CP" ở ngoài còn là cổ phần)
  const ISSUERS = { CP: 'chính phủ', VP: 'văn phòng', CA: 'công an', TTG: 'thủ tướng' };
  const WORDS = {
    UBND: 'ủy ban nhân dân', HĐND: 'hội đồng nhân dân', TTG: 'thủ tướng', TW: 'trung ương', TƯ: 'trung ương', VPCP: 'văn phòng chính phủ', MTTQ: 'mặt trận tổ quốc', UBMTTQ: 'ủy ban mặt trận tổ quốc',
    BTC: 'bộ tài chính', BNV: 'bộ nội vụ', BGDĐT: 'bộ giáo dục và đào tạo', BYT: 'bộ y tế', BCA: 'bộ công an', BQP: 'bộ quốc phòng', BTP: 'bộ tư pháp', BXD: 'bộ xây dựng', BCT: 'bộ công thương', BNG: 'bộ ngoại giao',
    BNNMT: 'bộ nông nghiệp và môi trường', BKHCN: 'bộ khoa học và công nghệ', BVHTTDL: 'bộ văn hóa, thể thao và du lịch', BLĐTBXH: 'bộ lao động, thương binh và xã hội', BTTTT: 'bộ thông tin và truyền thông',
    BTNMT: 'bộ tài nguyên và môi trường', BGTVT: 'bộ giao thông vận tải', BKHĐT: 'bộ kế hoạch và đầu tư', BNNPTNT: 'bộ nông nghiệp và phát triển nông thôn', NHNN: 'ngân hàng nhà nước', KBNN: 'kho bạc nhà nước',
    SNV: 'sở nội vụ', STC: 'sở tài chính', SGDĐT: 'sở giáo dục và đào tạo', SYT: 'sở y tế', STP: 'sở tư pháp', SXD: 'sở xây dựng', SCT: 'sở công thương', SKHCN: 'sở khoa học và công nghệ', SNNMT: 'sở nông nghiệp và môi trường',
    QĐ: 'quyết định', NĐ: 'nghị định', NQ: 'nghị quyết', TTLT: 'thông tư liên tịch', KH: 'kế hoạch', CV: 'công văn', TTR: 'tờ trình', VBHN: 'văn bản hợp nhất',
    BHXH: 'bảo hiểm xã hội', BHYT: 'bảo hiểm y tế', BHTN: 'bảo hiểm thất nghiệp', CCCD: 'căn cước công dân', CMND: 'chứng minh nhân dân', MST: 'mã số thuế', SĐT: 'số điện thoại', ĐT: 'điện thoại', STT: 'số thứ tự',
    THCS: 'trung học cơ sở', THPT: 'trung học phổ thông', GDĐT: 'giáo dục và đào tạo', CNTT: 'công nghệ thông tin', CCHC: 'cải cách hành chính', TTHC: 'thủ tục hành chính', ĐVHC: 'đơn vị hành chính', QLVB: 'quản lý văn bản',
    PCCC: 'phòng cháy chữa cháy', ATTP: 'an toàn thực phẩm', ATGT: 'an toàn giao thông', ANTT: 'an ninh trật tự', QPAN: 'quốc phòng an ninh', KTXH: 'kinh tế xã hội', XHCN: 'xã hội chủ nghĩa', NSNN: 'ngân sách nhà nước',
    CBCC: 'cán bộ, công chức', CBCCVC: 'cán bộ, công chức, viên chức', HTX: 'hợp tác xã', DN: 'doanh nghiệp', TNHH: 'trách nhiệm hữu hạn', MTV: 'một thành viên', CTCP: 'công ty cổ phần', HĐ: 'hợp đồng', HĐLĐ: 'hợp đồng lao động',
    GCN: 'giấy chứng nhận', QSDĐ: 'quyền sử dụng đất', GPMB: 'giải phóng mặt bằng', XDCB: 'xây dựng cơ bản', NTM: 'nông thôn mới', TNCS: 'thanh niên cộng sản', LHPN: 'liên hiệp phụ nữ', CCB: 'cựu chiến binh',
    BCH: 'ban chấp hành', BCĐ: 'ban chỉ đạo', BTV: 'ban thường vụ', TDP: 'tổ dân phố', TP: 'thành phố', TX: 'thị xã', HCM: 'hồ chí minh', VN: 'việt nam', VND: 'đồng', VNĐ: 'đồng', USD: 'đô la Mỹ', EUR: 'ơ rô',
    TS: 'tiến sĩ', THS: 'thạc sĩ', GS: 'giáo sư', PGS: 'phó giáo sư', BS: 'bác sĩ', KS: 'kỹ sư', LS: 'luật sư', NXB: 'nhà xuất bản', AI: 'ây ai', IT: 'ai ti', OK: 'ô kê',
  };
  const L = '(?<![\\p{L}\\p{N}])', R = '(?![\\p{L}\\p{N}])';
  // viết tắt có dấu chấm, dấu gạch; chạy trước mọi quy tắc khác
  const SHORT = [
    [/v\.\s?v(?:\.{3}|…|\.)?/giu, 'vân vân'], [/v\/v/giu, 'về việc '], [/(?<!(?:các|những)\s)đ\/c\.?\s*(?=:|\d|(?:số|thôn|xóm|ấp|tổ|khu|ngõ|đường|phố)\s)/giu, 'địa chỉ '], [/đ\/c\.?/giu, 'đồng chí '], [/t\/m\.?/giu, 'thay mặt '],
    [/TP\.?\s?HCM/gu, 'thành phố Hồ Chí Minh'], [/(?:TP|Tp|T\.P)\.?\s*(?=\p{Lu})/gu, 'thành phố '], [/(?:TX|Tx)\.\s*(?=\p{Lu})/gu, 'thị xã '], [/(?:TT|Tt)\.\s*(?=\p{Lu}\p{Ll})/gu, 'thị trấn '],
    [/Q\.\s*(?=\d|\p{Lu}\p{Ll})/gu, 'quận '], [/P\.\s*(?=\d{1,2}(?!\d))/gu, 'phường '],
    [/PGS[.,\s]*TS\.?/giu, 'phó giáo sư, tiến sĩ'], [/GS[.,\s]*TS\.?/giu, 'giáo sư, tiến sĩ'], [/PGS\./gu, 'phó giáo sư'], [/GS\./gu, 'giáo sư'], [/Th\.?S\.?(?!\p{L})/gu, 'thạc sĩ'], [/TS\./gu, 'tiến sĩ'], [/BS\./gu, 'bác sĩ'], [/KS\./gu, 'kỹ sư'],
    [/KT\./gu, 'ký thay'], [/TM\./gu, 'thay mặt'], [/TL\./gu, 'thừa lệnh'], [/TUQ\./gu, 'thừa ủy quyền'],
  ].map(([re, w]) => [new RegExp(L + '(?:' + re.source + ')', re.flags), w]);
  const UNITS = { km: 'ki lô mét', m: 'mét', cm: 'xen ti mét', mm: 'mi li mét', dm: 'đề xi mét', km2: 'ki lô mét vuông', m2: 'mét vuông', cm2: 'xen ti mét vuông', m3: 'mét khối', cm3: 'xen ti mét khối', ha: 'héc ta',
    kg: 'ki lô gam', g: 'gam', mg: 'mi li gam', l: 'lít', ml: 'mi li lít', h: 'giờ', s: 'giây', kW: 'ki lô oát', kWh: 'ki lô oát giờ', W: 'oát', KB: 'ki lô bai', MB: 'mê ga bai', GB: 'gi ga bai', TB: 'tê ra bai', Hz: 'héc', px: 'pích xeo' };
  for (const u of ['km', 'km2', 'cm', 'mm', 'kg', 'ml', 'ha', 'm2', 'm3']) UNITS[u.toUpperCase()] = UNITS[u]; // "5 KM", "120 M2"
  const UNIT = '(?:' + Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|') + ')';
  const UNIT_AFTER_NUMBER = new RegExp(`(?<=\\d)\\s*(${UNIT})(?:\\/(${UNIT}))?${R}`, 'gu'), PER_UNIT = new RegExp(`(?<=\\p{L})\\/(${UNIT})${R}`, 'gu');

  /* 2. SỐ ================================================================= */
  const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  const each = (d) => [...d].map((c) => DIGITS[c]).join(' ');
  const int = (n) => V.numberToWords(n);
  const month = (m) => (+m === 4 ? 'tư' : int(+m));
  // phần lẻ: 12,25 "phẩy hai mươi lăm"; 8,05 và 3,1416 đọc từng số
  const fraction = (f) => (f.length > 2 || f[0] === '0' ? each(f) : int(f));
  const plain = (n) => (n.length > 2 && n[0] === '0' ? each(n) : int(n)); // "05" là năm, "007" đọc từng số
  function groups(d) { // 0973032890 → 097 303 2890
    const out = [];
    while (d.length > 4) { out.push(d.slice(0, 3)); d = d.slice(3); }
    return [...out, d].map(each).join(', ');
  }
  const NUMBER = /([1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d+))?(?![\d]|\.\d)|([1-9]\d{0,2}(?:,\d{3}){2,})(?:\.(\d+))?(?!\d)|(\d+),(\d+)|\d+(?:\.\d+)*/g;
  const number = (m, dot, dotF, comma, commaF, i, f) => ' ' + (dot || comma ? int((dot || comma).replace(/\D/g, '')) + (dotF || commaF ? ' phẩy ' + fraction(dotF || commaF) : '')
    : i ? plain(i) + ' phẩy ' + fraction(f) : m.split('.').map(plain).join(' chấm ')) + ' ';
  // "1 250 000", "12 500 m2"; "phòng 101 102 103" là ba số
  const SPACED = /(?<![\d.,/-]|\d )([1-9]\d{0,2})((?: \d{3})+)(?![\d/]|[.,-]\d| \d)/g, COUNTABLE = new RegExp(`^\\s?(?:đ|₫|đồng|vnđ|vnd|usd|đô la|%|[$€]|${UNIT})${R}`, 'iu');
  const ROMAN = /^(?=[IVXL])(?:XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/;
  function roman(r) {
    const N = { I: 1, V: 5, X: 10, L: 50 };
    return [...r].reduce((sum, c, i) => sum + (N[c] < (N[r[i + 1]] || 0) ? -N[c] : N[c]), 0);
  }
  const COUNTED = /(?<=(?:^|[^\p{L}])(?:chương|mục|phần|khóa|khoá|đại hội|thứ|thế kỷ|thế kỉ|hạng|loại|cấp|bậc|nhiệm kỳ|phụ lục|tập|nhóm|khu vực|vùng|đợt|giai đoạn)\s+)[IVXL]+(?:(?:\s*[,–-]\s*|\s+(?:và|đến|hoặc)\s+)[IVXL]+)*(?![\p{L}\p{N}])/giu; // cả dãy: "Phụ lục I và II", "thế kỷ XX-XXI"

  /* 3. NGÀY, GIỜ, SỐ KÝ HIỆU ============================================== */
  const validDate = (d, m, y) => +m >= 1 && +m <= 12 && +d >= 1 && +d <= new Date(+y, +m, 0).getDate();
  const isYear = (y) => +y >= 1900 && +y <= 2099;
  const afterWord = (all, at, re) => re.test(all.slice(Math.max(0, at - 40), at));
  const DAY_SAID = /(?:^|[^\p{L}])(?:ngày|mùng|mồng)\s*$/iu, DAY_AHEAD = /(?:^|[^\p{L}])(?:ngày|mùng|mồng|từ|đến|trước|sau|hết|sáng|trưa|chiều|tối|hôm|lễ)\s*$/iu;
  const NO_AHEAD = /(?:^|[^\p{L}])(?:số|nghị định|thông tư|liên tịch|quyết định|nghị quyết|chỉ thị|luật|kế hoạch|công văn|pháp lệnh|hướng dẫn|thông báo|báo cáo|tờ trình|đợt|khóa|khoá|lần|kỳ|kì|tập|vòng|phiên)[\s:]*$/iu;
  const HOLIDAYS = new Set(['3/2', '27/2', '8/3', '26/3', '30/4', '1/5', '1/6', '27/7', '19/8', '2/9', '20/10', '20/11', '22/12']);
  const SYMBOL = /(?<![\p{L}\d/.,-])(\d{1,6})(?:\/(\d{4})(?=\/))?([/-])(\p{Lu}[\p{L}\d]*(?:[-/]\p{Lu}[\p{L}\d]*)*)(?![\p{L}\d])/gu;
  function symbol(m, no, year, sep, sym, at, all) {
    const [kind, ...by] = sym.split(/[-/]/), K = V.upperVi(kind), known = K in KINDS;
    if (sep === '-' ? !(known && sym.includes('/')) : !known && !/^(?:\p{Lu}{2,}|(?:UBTV)?QH\d+)$/u.test(kind)) return m; // "3/Tháng", "10-KM"
    const out = [int(no)];
    if (year) out.push('năm ' + int(year));
    if (known && !afterWord(all, at, new RegExp(KINDS[K] + '\\s*(?:số)?[\\s:]*$', 'iu'))) out.push(KINDS[K]);
    // "Nghị định số 30/2020/NĐ-CP ngày 05/3/2020 của Chính phủ": cơ quan được nói ngay sau, không đọc hai lần
    if (!/^[^.;\n]{0,45}\scủa\s/u.test(all.slice(at + m.length))) {
      for (const c of known ? by : [kind, ...by]) {
        const C = V.upperVi(c), q = C.match(/^(UBTV)?QH(\d+)$/);
        out.push(q ? (q[1] ? 'ủy ban thường vụ ' : '') + 'quốc hội khóa ' + int(q[2]) : KINDS[C] || ISSUERS[C] || WORDS[C] || spell(c));
      }
    }
    return out.join(', ');
  }
  const QUARTERS = /(?<!\p{L})(quý)\s+((?:I{1,3}|IV|[1-4])(?:(?:\s*[,–-]\s*|\s+(?:và|đến)\s+)(?:I{1,3}|IV|[1-4])(?![\p{L}\d]))*)(?:\s*[/-]\s*(\d{4}))?(?![\p{L}\d])/giu;
  const DASH = '\\s*[-–—]\\s*', DM = '\\d{1,2}/\\d{1,2}(?:/(?:\\d{4}|\\d{2}))?(?![\\d/]|[.,]\\d)';
  const LONG_DATES = new RegExp(`(?<![\\d/.,-])(\\d{1,2}([/.])\\d{1,2}\\2\\d{4}|\\d{1,2}/\\d{4})${DASH}(?=(?:\\d{1,2}([/.])\\d{1,2}\\3|\\d{1,2}/)\\d{4}(?![\\d/]|[.,]\\d))`, 'g');
  const DATES = new RegExp(`(?<![\\d/.,-])(\\d{1,2}(?:/\\d{1,2})?)${DASH}(${DM})(?!-\\d)`, 'g');
  function dateRanges(s) { // "01/3-05/3/2026", "5-7/3/2026", "30/4-1/5" → "… đến …"; "1/2-2/3" là phân số
    return s.replace(LONG_DATES, '$1 đến ').replace(/(?<=(?:^|[^\p{L}])tháng\s+\d{1,2})\s*[-–—]\s*(?=\d{1,2}\/\d{4}(?![\d/]))/giu, ' đến tháng ')
      .replace(DATES, (x, a, b, at, all) => {
        const [d1, m1] = a.split('/'), [d2, m2, y] = b.split('/'), said = afterWord(all, at, DAY_AHEAD);
        if (!validDate(d2, m2, 2000) || !validDate(d1, m1 || m2, 2000) || (!m1 && +d1 >= +d2)) return x;
        if (!y && !said && (!m1 || (!HOLIDAYS.has(`${+d1}/${+m1}`) && +d1 <= +m1 && +d2 <= +m2))) return x;
        return `${+d1}${m1 ? ` tháng ${+m1}` : ''} đến ${y ? b : `${+d2} tháng ${+m2}`}`;
      });
  }
  const HOUR_AHEAD = /(?:^|[^\p{L}])(?:lúc|họp|hồi|vào|từ|đến|trước|sau)\s*$/iu, HOUR_BEHIND = /^\s*(?:sáng|trưa|chiều|tối|đêm|ngày|hôm|thứ)(?!\p{L})/iu, WEIGHED = /^\s*(?:muối|đường|bột|thuốc|thịt|cá|chất|đạm|gạo|vàng)(?!\p{L})/iu;
  function datesAndTimes(s) {
    const full = (d, m, y, at, all) => `${afterWord(all, at, DAY_SAID) ? '' : 'ngày '}${int(+d)} tháng ${month(m)} năm ${int(+y)}`;
    return dateRanges(s)
      .replace(/(?<![\d/.-])(\d{4})-(\d{2})-(\d{2})(?![\d-])/g, (x, y, m, d, at, all) => (validDate(d, m, y) ? full(d, m, y, at, all) : x))
      .replace(/(?<![\d/]|\d[.-])(\d{1,2})([/.-])(\d{1,2})\2(\d{4})(?![\d/]|[.-]\d)/g, (x, d, sep, m, y, at, all) => (validDate(d, m, y) && isYear(y) ? full(d, m, y, at, all) : x))
      .replace(/(?<![\d/]|\d[.-])(\d{1,2})\/(\d{1,2})\/(\d{2})(?![\d/]|[.-]\d)/g, (x, d, m, y, at, all) => (validDate(d, m, 2000 + +y) ? full(d, m, y, at, all) : x))
      .replace(QUARTERS, (x, q, row, y) => `${q} ${row.replace(/\s*[–-]\s*/g, ' đến ').replace(/IV|I{1,3}|[1-4]/gi, (n) => int(/\d/.test(n) ? n : roman(V.upperVi(n))))}${y ? ' năm ' + int(y) : ''}`)
      .replace(/(?<![\d/]|\d[.,-])(tháng\s+)?(\d{1,6})\s*[/-]\s*(\d{4})(?![\d/]|[.,-]\d)/giu, (x, t, n, y, at, all) => (!isYear(y) || (!t && /-/.test(x)) ? x // "tháng 4/2026"; "Thông tư 86/2024"
        : +n >= 1 && +n <= 12 && (t || !afterWord(all, at, NO_AHEAD)) ? `${t || 'tháng '}${month(n)} năm ${int(y)}` : `${t || ''}${int(n)}, năm ${int(y)}`))
      .replace(/(?<![\d/]|\d[.,-])(\d{1,2})\/(\d{1,2})(?![\d/]|[.,-]\d|\s*%)/g, (x, d, m, at, all) => (validDate(d, m, 2000) && (HOLIDAYS.has(`${+d}/${+m}`) || afterWord(all, at, DAY_AHEAD)) ? `${int(+d)} tháng ${month(m)}` : x))
      .replace(/(?<=(?:^|[^\p{L}])(?:thứ|tháng)\s+)0?4(?![\d.,/]\d|\d)/giu, 'tư')
      .replace(/(?<![\d:.,])([01]?\d|2[0-4])\s*(?:(h|giờ)\s*|:|g)([0-5]\d)(?::([0-5]\d))?(?:\s*(?:phút|p|'))?(?![\d:\p{L}]|[.,]\d)/giu, (x, h, w, mi, sec, at, all) => (!w && afterWord(all, at, /t[ỷỉ] (?:lệ|số)\s*$/iu) ? x
        : `${int(+h)} giờ${+mi || +sec ? ` ${int(+mi)} phút` : ''}${+sec ? ` ${int(+sec)} giây` : ''}`))
      .replace(/(?<![\d:.,])(\d{1,2})\s*h(?![\p{L}\d])/gu, (x, h) => int(+h) + ' giờ')
      // "họp 14g", "8g - 10g sáng"; còn lại g là gam
      .replace(/(?<![\d:.,])([01]?\d|2[0-4])\s*g(?:\s*(?:[-–—]|đến)\s*([01]?\d|2[0-4])\s*g)?(?![\p{L}\d/])/gu, (x, a, b, at, all) => {
        const rest = all.slice(at + x.length, at + x.length + 12);
        return !WEIGHED.test(rest) && (afterWord(all, at, HOUR_AHEAD) || HOUR_BEHIND.test(rest)) ? int(+a) + ' giờ' + (b ? ` đến ${int(+b)} giờ` : '') : x;
      });
  }

  /* 4. ĐỔI CẢ CÂU ========================================================= */
  const WEB = /(?<![\p{L}\d@])(?:https?:\/\/[^\s<>"“”]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|(?:[a-z0-9-]+\.)+(?:vn|com|net|org|info|edu|gov|io)(?![\p{L}\d])(?:\/[^\s<>"“”]*)?)/giu;
  const web = (m) => {
    const u = m.replace(/[.,;:!?)\]'»]+$/, ''), tail = m.slice(u.length);
    return u.replace(/^https?:\/\/(?:www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/$/, '').replace(/[@./_-]/g, (c) => ({ '@': ' a còng ', '.': ' chấm ', '/': ' gạch chéo ', _: ' gạch dưới ', '-': ' gạch ngang ' }[c])) + tail;
  };
  const value = (x) => Number((/^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(x) ? x.replace(/\./g, '') : /^[1-9]\d{0,2}(?:,\d{3}){2,}$/.test(x) ? x.replace(/,/g, '') : x).replace(',', '.'));
  const range = (m, a, unit, b, at, all) => (/\d\s*[-–—]\s*$/.test(all.slice(Math.max(0, at - 4), at)) || /^\s*[-–—]\s*\d/.test(all.slice(at + m.length)) || (!unit && value(a) >= value(b)) ? `${a}${unit}, ${b}` : `${a}${unit} đến ${b}`);
  function capitals(w) { // "UBND" → từ đầy đủ; "QUYẾT ĐỊNH" → chữ thường; "PDF" → đọc từng chữ
    const up = V.upperVi(w), caps = w === up;
    if (WORDS[up] && (caps || (w.length >= 4 && !V.isSyllable(w)))) return WORDS[up];
    if (!caps) return w;
    return V.isSyllable(w) || (w.length > 3 && /[AEIOUYĂÂÊÔƠƯ]/.test(up.normalize('NFD'))) ? V.lowerVi(w) : spell(w);
  }
  // cách đọc riêng người dùng tự ghi, mỗi dòng "viết = đọc"; đúng chữ hoa, chữ thường ("CA" là công an, "ca" trực thì không), cụm dài xét trước
  function dictionary(text) {
    const says = new Map(), bad = [], tidy = (x) => x.normalize('NFC').replace(/\s+/g, ' ').trim();
    String(text).split(/\r?\n/).forEach((line, i) => {
      if (!line.trim()) return;
      const [, a, b] = line.match(/^([^=]*)=(.*)$/) || [], key = tidy(a || ''), say = tidy(b || '');
      if (key && say) says.set(key, say); else bad.push(i + 1);
    });
    const one = (k) => (/^[\p{L}\p{N}]/u.test(k) ? L : '') + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (/[\p{L}\p{N}]$/u.test(k) ? R : '');
    const re = says.size && new RegExp([...says.keys()].sort((a, b) => b.length - a.length).map(one).join('|'), 'gu');
    return { size: says.size, bad, apply: (s) => (re ? s.replace(re, (m) => says.get(m)) : s) };
  }
  // chữ giọng đọc sẽ đọc: chỉ còn chữ cái và dấu ngắt , . ; : ? !
  function spoken(text, dict) {
    let s = V.stripInvisible(text).normalize('NFC').replace(/\s+/g, ' ').trim();
    s = ' ' + (dict ? dict.apply(s) : s);
    s = s.replace(/№/g, 'số ').replace(/(?<=\p{L})²/gu, '2').replace(/(?<=\p{L})³/gu, '3').replace(/[²³]/g, (c) => ' mũ ' + (c === '²' ? 2 : 3)).replace(/[\p{No}\p{Nl}]/gu, (c) => ' ' + c.normalize('NFKC').replace('⁄', '/') + ' ')
      .replace(/^\s*(?:[-–—•*+●○▪■►➢✓✔→]+\s+|[•●○▪■►➢✓✔]+\s*)/u, ' ')
      .replace(/^ ([IVXL]+)(?=\.(?:\s|\d))/, (m, r) => (ROMAN.test(r) && r !== 'L' ? ' ' + int(roman(r)) : m)).replace(/^ ([a-zđ])[).](?=\s)/iu, (m, c) => ' ' + spell(c) + ',')
      .replace(WEB, web);
    for (const [re, w] of SHORT) s = s.replace(re, w);
    s = s.replace(SYMBOL, symbol)
      // điện thoại viết cách nhóm, rồi số dài viết liền (CCCD, tài khoản)
      .replace(/(?<![\d.,/-])(\+84|\(?0\d{1,4}\)?|1[89]00)((?:[ .-]|(?<=\)))(?:\d{7,8}|\d[ .]\d{3}[ .]\d{3})|(?:[ .-]\d{2,4}){1,4})(?![\d/%]|[.,-]\d)/g, (m, head, rest) => {
        const n = (head + rest).replace(/\D/g, '').length, ok = head[0] === '1' ? n >= 8 && n <= 10 && !rest.includes('-') : head[0] === '+' ? n >= 10 && n <= 12 : n >= 9 && n <= 11;
        return ok ? (head[0] === '+' ? 'cộng ' : '') + [head, ...rest.trim().split(/[ .-]/)].map((x) => x.replace(/\D/g, '')).map((x) => (x.length > 6 ? groups(x) : each(x))).filter(Boolean).join(', ') : m;
      })
      .replace(SPACED, (m, a, rest, at, all) => (/ 000$/.test(rest) || (rest.length > 4 && a.length < 3) || COUNTABLE.test(all.slice(at + m.length)) ? a + rest.replace(/ /g, '') : m))
      .replace(/(?<![\d.,])\d{8,}(?![\d]|[.,]\d)/g, (d) => (d[0] === '0' || d.length >= 10 ? groups(d) : d));
    s = datesAndTimes(s.replace(/(?<=\p{L}\s*\d{1,2})\s+[-–—]\s+(?=\d{1,2}(?:h|:))/gu, ' đến ').replace(/(?<=\d(?:h|:)\d{0,2})\s*[-–—]\s*(?=\d{1,2}(?:h|:))/g, ' đến '))
      .replace(COUNTED, (row) => row.replace(/[IVXL]+/g, (r) => (ROMAN.test(r) && r !== 'L' ? int(roman(r)) : r)).replace(/\s*[–-]\s*/g, ' đến '))
      .replace(/(?<=(?:^|[^\p{L}])[Đđ]iểm\s+)[a-zđ](?![\p{L}\p{N}])/gu, spell)
      .replace(/(\d+(?:[.,]\d+)*)(\s?%|\s?°C)?\s*[-–—]\s*(\d+(?:[.,]\d+)*)/g, (m, a, unit = '', b, at, all) => range(m, a, unit, b, at, all))
      .replace(/(?<=[\s(])[-−](?=\d)/g, 'âm ')
      .replace(/(?<![\d/])([1-3])\/([2-4])(?![\d/])/g, (m, a, b) => (a < b ? `${int(a)} phần ${month(b)}` : m))
      .replace(/(\d+)tr(\d)(?!\d)/g, '$1,$2 triệu').replace(/(?<=\d)\s?tr(?:\.?\s?đ)?(?!\p{L})/gu, (m) => (/đ/.test(m) ? ' triệu đồng' : ' triệu')).replace(/(?<=\d)k(?![\p{L}\d])/giu, ' nghìn')
      .replace(/(?<=\d)\s?(?:đ|₫)(?![\p{L}\d])/gu, ' đồng').replace(/(?<![\d.,$€])(\d[\d.,]*\d|\d)\s?([$€])(?!\d)/g, (m, n, c) => n + (c === '$' ? ' đô la' : ' ơ rô')).replace(/\$\s?(\d[\d.,]*\d|\d)/g, '$1 đô la').replace(/€\s?(\d[\d.,]*\d|\d)/g, '$1 ơ rô')
      .replace(UNIT_AFTER_NUMBER, (m, a, b) => ' ' + UNITS[a] + (b ? ' trên ' + UNITS[b] : '')).replace(PER_UNIT, (m, a) => ' trên ' + UNITS[a])
      .replace(/(?<=\d|%|đồng|đô la|ơ rô|nghìn|triệu|tỷ|mét|gam|lít|héc ta|vuông|khối)\s?\/\s?(?=\p{Ll})/gu, ' trên ').replace(/(?<=\d)\s*:\s*(?=\d)/g, ' trên ')
      .replace(/%/g, ' phần trăm ').replace(/‰/g, ' phần nghìn ').replace(/°\s?C(?!\p{L})/gu, ' độ xê ').replace(/°\s?F(?!\p{L})/gu, ' độ ép ').replace(/°/g, ' độ ')
      .replace(/(?<=\d)\s*[x×*]\s*(?=\d)/g, ' nhân ').replace(/(?<=\d)\s*\/\s*(?=\d)/g, ' trên ').replace(/(?<=\d)\s*\^\s*(?=\d)/g, ' mũ ')
      .replace(/≥/g, ' lớn hơn hoặc bằng ').replace(/≤/g, ' nhỏ hơn hoặc bằng ').replace(/>\s*(?=\d)/g, ' lớn hơn ').replace(/<\s*(?=\d)/g, ' nhỏ hơn ').replace(/~\s*(?=\d)/g, ' khoảng ')
      .replace(NUMBER, number)
      .replace(/\p{L}{2,}/gu, capitals)
      .replace(/&/g, ' và ').replace(/\+/g, ' cộng ').replace(/=/g, ' bằng ').replace(/@/g, ' a còng ')
      .replace(/\s[-–—]+\s|[()[\]{}|/→]/g, ', ').replace(/(?:\.{2,}|…)(?=\s*$)/, '.').replace(/\.{2,}|…/g, ', ')
      .replace(/[^\p{L}\p{M}\s,.;:?!]/gu, ' ');
    return s.replace(/\s+/g, ' ').replace(/\s+(?=[,.;:?!])/g, '').replace(/[,;:](?=[.?!])|([,;:])[,;:]+/g, '$1').replace(/([.?!])[,.;:?!]+/g, '$1').replace(/^[\s,.;:?!]+/, '').replace(/[\s,;:]+$/, (m) => m.trim().slice(0, 1).replace(/[,;:]/, ''));
  }

  /* 5. CHIA CÂU: vị trí tính trên chính chuỗi đưa vào ====================== */
  const MAX_SEGMENT = 120; // câu dài hơn thì cắt ở dấu phẩy: giọng đọc phải tạo xong cả đoạn mới phát được
  const NOT_AN_END = new Set(['tp', 't.p', 'tx', 'tt', 'ths', 'ts', 'pgs', 'gs', 'pgs.ts', 'gs.ts', 'bs', 'ks', 'ls', 'kt', 'tm', 'tl', 'tuq', 'q', 'p', 'h', 'đ', 'tr', 'mr', 'mrs', 'ms', 'dr', 'st', 'đ/c', 'no']);
  function paragraphs(text) { // dòng bị ngắt giữa câu (chép từ PDF) nối lại với dòng trên
    const out = [];
    for (const m of text.matchAll(/[^\r\n]+/g)) {
      const line = m[0].trim();
      if (!line) continue;
      const start = m.index + m[0].indexOf(line), end = start + line.length, prev = out.at(-1);
      const joins = prev && prev.last >= 40 && !/[.!?:;…]$/.test(text.slice(prev.end - 1, prev.end)) && /^\p{Ll}(?![).])/u.test(line) && /^[^\S\r\n]*(?:\r\n|\r|\n)[^\S\r\n]*$/.test(text.slice(prev.end, start));
      if (joins) { prev.end = end; prev.last = line.length; } else out.push({ start, end, last: line.length });
    }
    return out;
  }
  function sentenceEnds(p) { // các chỗ hết câu trong một đoạn văn
    const ends = [];
    for (const m of p.matchAll(/[.!?…]+["'”’»)\]]*(?=\s)/g)) {
      const to = m.index + m[0].length, next = p.slice(to, to + 12).trimStart();
      if (/^\p{Ll}/u.test(next)) continue;
      if (m[0][0] === '.') {
        const word = p.slice(Math.max(0, m.index - 12), m.index).match(/[^\s(“"]*$/)[0], first = m.index === word.length;
        if (NOT_AN_END.has(V.lowerVi(word)) || /^\p{Lu}$/u.test(word) || (first && /^(?:[\dIVXL.]{1,6}|\p{L})$/u.test(word))) continue; // "ThS.", "A. Bình", "1. Mục đích"
      }
      ends.push(to);
    }
    return [...ends, p.length];
  }
  function segments(text, dict) {
    const out = [];
    for (const par of paragraphs(text)) {
      const p = text.slice(par.start, par.end);
      let from = 0, last = null;
      const add = (a, b) => {
        const raw = p.slice(a, b), t = raw.trim(), say = t && spoken(t, dict);
        if (!say || !/\p{L}/u.test(say)) return;
        const start = par.start + a + raw.indexOf(t);
        out.push(last = { start, end: start + t.length, text: t, say, endsParagraph: false });
      };
      for (const end of sentenceEnds(p)) {
        while (end - from > MAX_SEGMENT) {
          const part = p.slice(from, from + MAX_SEGMENT), soft = [...part.matchAll(/[,;:](?=\s)/g)].at(-1)?.index ?? -1;
          // không tách số khỏi chữ đứng cạnh: "ngày | 05/3", "0973 | 032 890", "15 | km"
          const apart = [...p.slice(from, from + MAX_SEGMENT + 1).matchAll(/(?<=[^\d\s])\s(?=[^\d\s])/g)].at(-1)?.index ?? -1, gap = apart >= 40 ? apart : part.lastIndexOf(' ');
          const cut = from + (soft >= 40 ? soft + 1 : gap >= 40 ? gap : MAX_SEGMENT);
          add(from, cut); from = cut;
        }
        add(from, end); from = end;
      }
      if (last) last.endsParagraph = true;
    }
    return out;
  }

  /* 6. TỆP ================================================================ */
  function decodeText(buf) {
    const b = new Uint8Array(buf), utf16 = b[0] === 0xFF && b[1] === 0xFE ? 'utf-16le' : b[0] === 0xFE && b[1] === 0xFF ? 'utf-16be' : null;
    if (utf16) return new TextDecoder(utf16).decode(b).normalize('NFC');
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b).normalize('NFC'); } catch { return new TextDecoder('windows-1258').decode(b).normalize('NFC'); }
  }
  async function docxText(buf) {
    const xml = await (await V.unzip(buf)).text('word/document.xml');
    if (xml == null) throw new Error('Không phải tệp Word .docx');
    let out = '';
    // hộp chữ được Word ghi hai lần (Choice và Fallback); đoạn đã dời khi theo dõi thay đổi còn nằm ở chỗ cũ (moveFrom); <w:tab w:val=…/> là mốc căn lề, không phải dấu tab
    for (const m of xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '').replace(/<w:moveFrom\b[^>]*(?<!\/)>[\s\S]*?<\/w:moveFrom>/g, '').matchAll(/<w:t(?:\s[^>]*)?(?<!\/)>([^<]*)<\/w:t>|(<w:tab\/>)|(<w:noBreakHyphen\/>)|<w:(?:br|cr)\b[^>]*\/>|<\/w:p>|<w:p(?:\s[^>]*)?\/>/g)) {
      out += m[1] !== undefined ? V.xmlUnescape(m[1]) : m[2] ? ' ' : m[3] ? '-' : '\n';
    }
    return out.replace(/[^\S\n]{2,}/g, ' ').normalize('NFC').trim();
  }

  return { spoken, dictionary, segments, decodeText, docxText, MAX_SEGMENT };
});
