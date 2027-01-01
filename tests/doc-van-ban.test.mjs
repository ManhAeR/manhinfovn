// Đọc văn bản thành tiếng (public/js/doc-van-ban-core.js): chia câu và đổi chữ viết thành chữ đọc.
// Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const D = require('../public/js/doc-van-ban-core.js'), V = require('../public/js/vbhc-core.js');
const same = (want) => { for (const [a, b] of Object.entries(want)) assert.equal(D.spoken(a), b, a); };
const parts = (s) => D.segments(s).map((x) => x.text);

test('numbers are read the Vietnamese way', () => same({
  'Có 21 hồ sơ': 'Có hai mươi mốt hồ sơ',
  'Tổng 1.250.000 người': 'Tổng một triệu hai trăm năm mươi nghìn người',
  'Đạt 12,5 điểm': 'Đạt mười hai phẩy năm điểm',
  'Đạt 8,05 điểm': 'Đạt tám phẩy không năm điểm',
  'Tăng 15% so với 2025': 'Tăng mười lăm phần trăm so với hai nghìn không trăm hai mươi lăm',
  'Từ 10-15 người': 'Từ mười đến mười lăm người',
  'giai đoạn 2021 - 2025': 'giai đoạn hai nghìn không trăm hai mươi mốt đến hai nghìn không trăm hai mươi lăm',
  'Lạnh -5°C': 'Lạnh âm năm độ xê',
  'Phiên bản 1.4.2': 'Phiên bản một chấm bốn chấm hai',
  'Trực 24/7': 'Trực hai mươi tư trên bảy',
  'Gồm 05 bản': 'Gồm năm bản',
}));

test('phone numbers and long codes are read digit by digit', () => same({
  'Gọi 0973032890': 'Gọi không chín bảy, ba không ba, hai tám chín không',
  'Gọi 0973 032 890 nhé': 'Gọi không chín bảy ba, không ba hai, tám chín không nhé',
  'Gọi 0225.3842.117': 'Gọi không hai hai năm, ba tám bốn hai, một một bảy',
  'Gọi 1900 1234': 'Gọi một chín không không, một hai ba bốn',
  'CCCD 030095001234': 'xê xê xê dê không ba không, không chín năm, không không một, hai ba bốn',
}));

test('dates and times', () => same({
  'Ngày 05/03/2026 họp': 'Ngày năm tháng ba năm hai nghìn không trăm hai mươi sáu họp',
  'hạn 15/4/2026': 'hạn ngày mười lăm tháng tư năm hai nghìn không trăm hai mươi sáu',
  'ngày 5 tháng 4 năm 2026': 'ngày năm tháng tư năm hai nghìn không trăm hai mươi sáu',
  'từ ngày 01/3 đến ngày 05/3': 'từ ngày một tháng ba đến ngày năm tháng ba',
  'tháng 4/2026': 'tháng tư năm hai nghìn không trăm hai mươi sáu',
  'Quý I/2026': 'Quý một năm hai nghìn không trăm hai mươi sáu',
  'Thứ 4 nghỉ, thứ 2 làm': 'Thứ tư nghỉ, thứ hai làm',
  'lúc 8h30': 'lúc tám giờ ba mươi phút',
  'lúc 08:00': 'lúc tám giờ',
  'từ 7h30 - 11h': 'từ bảy giờ ba mươi phút đến mười một giờ',
  'nghỉ lễ 30/4 và 1/5': 'nghỉ lễ ba mươi tháng tư và một tháng năm',
  'Mã 31/02/2026': 'Mã ba mươi mốt trên hai trên hai nghìn không trăm hai mươi sáu',
}));

test('money and units', () => same({
  'Nộp 1.250.000đ': 'Nộp một triệu hai trăm năm mươi nghìn đồng',
  'Nộp 500.000 VNĐ': 'Nộp năm trăm nghìn đồng',
  'Giá 50k': 'Giá năm mươi nghìn',
  'Giá 1,5 tỷ': 'Giá một phẩy năm tỷ',
  'Giá 100 USD': 'Giá một trăm đô la Mỹ',
  'Rộng 120 m2, xa 5km': 'Rộng một trăm hai mươi mét vuông, xa năm ki lô mét',
  'Chạy 60 km/h': 'Chạy sáu mươi ki lô mét trên giờ',
  'Lãi 0,5%/tháng': 'Lãi không phẩy năm phần trăm trên tháng',
  'Bản đồ tỷ lệ 1:500': 'Bản đồ tỷ lệ một trên năm trăm',
  'Giá 20.000 đồng/m2': 'Giá hai mươi nghìn đồng trên mét vuông',
}));

test('document symbols: the number, the year in words, every letter by its name', () => same({
  'số 15/QĐ-UBND': 'số mười lăm quy đê u bê en nờ dê',
  'Quyết định số 15/QĐ-UBND ngày 05/3/2026': `Quyết định số mười lăm quy đê u bê en nờ dê ngày năm tháng ba ${Y26}`,
  'Nghị định số 30/2020/NĐ-CP của Chính phủ': 'Nghị định số ba mươi, năm hai nghìn không trăm hai mươi, en nờ đê xê pê của Chính phủ',
  'Luật số 72/2025/QH15': 'Luật số bảy mươi hai, năm hai nghìn không trăm hai mươi lăm, quy hát mười lăm',
  '01/2025/UBTVQH15': 'một, năm hai nghìn không trăm hai mươi lăm, u bê tê vê quy hát mười lăm',
  'Nghị quyết số 27-NQ/TW': 'Nghị quyết số hai mươi bảy en nờ quy tê vê kép',
  'Quyết định 1234/QĐ-TTg': 'Quyết định một nghìn hai trăm ba mươi tư quy đê tê tê giê',
  'Công văn số 12/ABX-KTX': 'Công văn số mười hai a bê ích ca tê ích',
  '3/Tháng, 10-KM': 'ba, Tháng, mười ca em mờ',
}))

test('abbreviations are read letter by letter, ordinary capitals stay words', () => same({
  'UBND xã và HĐND xã': 'u bê en nờ dê xã và hát đê en nờ dê xã',
  'Bộ GD&ĐT, Sở LĐ-TB&XH': 'Bộ giê dê và đê tê, Sở e lờ đê tê bê và ích hát',
  'CCCD, BHYT, BHXH, SĐT': 'xê xê xê dê, bê hát i dài tê, bê hát ích hát, ét sì đê tê',
  'TTYT, CATP, UBKT, VPUBND, TƯ': 'tê tê i dài tê, xê a tê pê, u bê ca tê, vê pê u bê en nờ dê, tê ư',
  'ubnd xã, cccd, bhyt': 'u bê en nờ dê xã, xê xê xê dê, bê hát i dài tê', 'theo ý TTg': 'theo ý tê tê giê',
  'HTX, TNHH, KTXH': 'hát tê ích, tê en nờ hát hát, ca tê ích hát',
  'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM': 'cộng hòa xã hội chủ nghĩa việt nam',
  'Tệp PDF, cổng USB': 'Tệp pê dê ép, cổng u ét sì bê',
  'Xe BMW R': 'Xe bê em mờ vê kép R',
}));

test('short forms before a name, money and "v.v." are still said in full', () => same({
  'TP. Hồ Chí Minh': 'thành phố Hồ Chí Minh',
  'TP.HCM': 'thành phố Hồ Chí Minh',
  'UBND TP Hải Phòng, các phường của TP': 'u bê en nờ dê thành phố Hải Phòng, các phường của thành phố',
  'Đ/c Nguyễn Văn An': 'đồng chí Nguyễn Văn An',
  'ThS. Lê Bình, PGS.TS. Trần Hà, TS Lê An': 'thạc sĩ Lê Bình, phó giáo sư, tiến sĩ Trần Hà, tiến sĩ Lê An',
  'V/v nghỉ lễ': 'về việc nghỉ lễ',
  'KT. CHỦ TỊCH': 'ký thay chủ tịch',
  '5 USD, đơn vị tính: VNĐ': 'năm đô la Mỹ, đơn vị tính: đồng',
  'bút, vở, v.v.': 'bút, vở, vân vân',
}))

test('Roman numerals only after a word that counts', () => same({
  'Chương II, Mục IV': 'Chương hai, Mục bốn',
  'Đại hội XIII': 'Đại hội mười ba',
  'I. Mục đích': 'một. Mục đích',
  'Vitamin C, anh Vi': 'Vitamin C, anh Vi',
}));

test('list marks, points of a law and leftover signs', () => same({
  'a) Thành phần': 'a, Thành phần',
  'b) Số lượng': 'bê, Số lượng',
  'điểm đ khoản 2 Điều 5': 'điểm đê khoản hai Điều năm',
  '- Kính gửi: “Các phòng”': 'Kính gửi: Các phòng',
  'Nam/Nữ & khách': 'Nam, Nữ và khách',
  'Thư: ab@manh.info.vn': 'Thư: ab a còng manh chấm info chấm vn',
  'Xem https://manh.info.vn/tools/': 'Xem manh chấm info chấm vn gạch chéo tools',
  'Xong 🎉 rồi': 'Xong rồi',
}));

test('text typed with separate accents (macOS) reads the same', () => {
  const s = 'Quyết định số 15/QĐ-UBND ngày 05/03/2026';
  assert.equal(D.spoken(s.normalize('NFD')), D.spoken(s));
});

test('sentences: cut at the end of a sentence, never after an abbreviation or inside a number', () => {
  assert.deepEqual(parts('Xin chào. Hôm nay trời đẹp! Đi chơi không?'), ['Xin chào.', 'Hôm nay trời đẹp!', 'Đi chơi không?']);
  assert.deepEqual(parts('Họp tại TP. Hải Phòng với ThS. Lê Bình. Hết.'), ['Họp tại TP. Hải Phòng với ThS. Lê Bình.', 'Hết.']);
  assert.deepEqual(parts('Tổng 1.250.000 đồng, xem manh.info.vn nhé.'), ['Tổng 1.250.000 đồng, xem manh.info.vn nhé.']);
  assert.deepEqual(parts('1. Mục đích\n2. Yêu cầu'), ['1. Mục đích', '2. Yêu cầu']);
});

test('sentences: a line broken in the middle (pasted from a PDF) is one sentence, a list is not', () => {
  assert.deepEqual(D.segments('Căn cứ Luật Tổ chức chính quyền địa phương ngày\nmười sáu tháng sáu').map((x) => x.say), ['Căn cứ Luật Tổ chức chính quyền địa phương ngày mười sáu tháng sáu']);
  assert.deepEqual(parts('Gồm có\na) giấy\nb) bút'), ['Gồm có', 'a) giấy', 'b) bút']);
  assert.deepEqual(parts('bút\nvở\nthước'), ['bút', 'vở', 'thước']);
  assert.deepEqual(parts('tiêu đề\n\nnội dung'), ['tiêu đề', 'nội dung']);
});

test('sentences: positions point into the text, blank ones are left out, long ones are cut at a comma', () => {
  const s = '  Một.\n\n---\n***\n Hai ba. ';
  assert.deepEqual(D.segments(s).map((x) => s.slice(x.start, x.end)), ['Một.', 'Hai ba.']);
  assert.deepEqual(D.segments(s).map((x) => x.endsParagraph), [true, true]);
  const long = Array.from({ length: 40 }, (_, i) => `việc thứ ${i} phải làm xong`).join(', ') + '.';
  const cut = D.segments(long);
  assert.ok(cut.length > 3 && cut.every((x) => x.end - x.start <= D.MAX_SEGMENT), String(cut.map((x) => x.end - x.start)));
  assert.ok(cut.slice(0, -1).every((x) => x.text.endsWith(',')));
  assert.equal(cut.map((x) => x.text).join(' '), long);
  assert.ok(D.segments('a'.repeat(3000)).every((x) => x.text.length <= D.MAX_SEGMENT));
  assert.deepEqual(D.segments(' \n '), []);
});

test('nothing unreadable is left for the voice: no digits, no doubled spaces', () => {
  for (const s of ['Số 15/QĐ-UBND ngày 5/3/2026, 12:30, 1.250.000đ (50%) [x2] A4 H5N1 3x4 4.0 1/2 2^3 №7 10^5', 'IV.2.1 a1b2 0,5-1,5 m³ 1e5 ½ x²', '00 000 0 0,0 -0 1,234,567.89']) {
    const t = D.spoken(s);
    assert.ok(!/\p{N}/u.test(t), t); assert.ok(!/\s{2}|^\s|\s$/.test(t), t);
  }
});

test('a hard text does not hang the page', () => {
  const t0 = Date.now();
  for (const s of ['1'.repeat(20000), '1.'.repeat(10000), 'A'.repeat(20000), 'a/'.repeat(10000), '1-'.repeat(10000), ' '.repeat(50000), 'Đ/'.repeat(9000), 'a@'.repeat(9000)]) D.segments(s);
  D.segments('Quyết định số 15/QĐ-UBND ngày 05/03/2026 của UBND TP. Hải Phòng. '.repeat(3000));
  assert.ok(Date.now() - t0 < 30000, `${Date.now() - t0} ms`);
});

test('text files: UTF-8, UTF-16 and old Windows Vietnamese', () => {
  const bytes = (...b) => new Uint8Array(b).buffer;
  assert.equal(D.decodeText(new TextEncoder().encode('\uFEFFTiếng Việt').buffer), 'Tiếng Việt');
  assert.equal(D.decodeText(bytes(0xFF, 0xFE, 0x41, 0, 0xEA, 0)), 'Aê');
  assert.equal(D.decodeText(bytes(0x56, 0x69, 0xEA, 0xF2, 0x74)), 'Việt'); // windows-1258: "ê" + a separate dot below
});

test('Word files: paragraphs, tabs and line breaks; deleted text and codes are left out', async () => {
  const xml = '<w:document><w:body><w:p><w:r><w:t>Số</w:t><w:tab/><w:t xml:space="preserve"> 15 &amp; 16</w:t></w:r></w:p>'
    + '<w:p><w:r><w:t>Dòng</w:t><w:br/><w:t>dưới</w:t></w:r><w:del><w:r><w:delText>bỏ</w:delText></w:r></w:del><w:r><w:instrText>PAGE</w:instrText></w:r></w:p><w:p/>'
    + '<mc:AlternateContent><mc:Choice><w:p><w:r><w:t>Hộp</w:t></w:r></w:p></mc:Choice><mc:Fallback><w:p><w:r><w:t>Hộp</w:t></w:r></w:p></mc:Fallback></mc:AlternateContent></w:body></w:document>';
  const zip = V.zipStore([{ name: 'word/document.xml', data: new TextEncoder().encode(xml) }]);
  const buf = zip instanceof Blob ? await zip.arrayBuffer() : zip;
  assert.equal(await D.docxText(buf), 'Số 15 & 16\nDòng\ndưới\n\nHộp');
  await assert.rejects(D.docxText(new TextEncoder().encode('không phải zip '.repeat(9)).buffer), /docx/);
});

test("the user's own readings: exact capitals, whole words, longest first, before every other rule", () => {
  const d = D.dictionary('VNeID = vi en i đi\nCA = công an\n\nCA TP = công an thành phố\nP.TCKT=phòng tài chính kế toán\n  Nguyen  Van A = Nguyễn Văn A  \nC++ = xê cộng cộng\n$& = tiền');
  assert.deepEqual(d.bad, []);
  assert.equal(d.size, 7);
  const want = {
    'Mở VNeID, ca trực, CASIO': 'Mở vi en i đi, ca trực, casio', 'CA xã và CA TP họp': 'công an xã và công an thành phố họp',
    'Gửi P.TCKT nhé': 'Gửi phòng tài chính kế toán nhé', 'Anh Nguyen Van A': 'Anh Nguyễn Văn A', 'Học C++ đi': 'Học xê cộng cộng đi', 'Có $& đây': 'Có tiền đây',
  };
  for (const [a, b] of Object.entries(want)) assert.equal(D.spoken(a, d), b, a);
  assert.equal(D.spoken('Mở VNeID'.normalize('NFD'), D.dictionary('VNeID = ví điện tử'.normalize('NFD'))), 'Mở ví điện tử');
  assert.equal(D.segments('Mở VNeID. Hết.', d)[0].say, 'Mở vi en i đi.');
  assert.equal(D.spoken('UBND xã', D.dictionary('UBND = ủy ban\nủy ban = sai')), 'ủy ban xã'); // a reading is not replaced again
});

test("the user's own readings: lines without a reading are named, an empty list changes nothing", () => {
  assert.deepEqual(D.dictionary('VNeID\nA =\n= b\nOK = được').bad, [1, 2, 3]);
  assert.equal(D.spoken('Có 5 bản', D.dictionary('')), 'Có năm bản');
  assert.equal(D.spoken('Có 5 bản', D.dictionary(' \n ')), 'Có năm bản');
});

const worker = readFileSync(new URL('../public/tools/doc-van-ban/giong-doc.worker.js', import.meta.url), 'utf8');
const { stretch, VOICES, FILES } = new Function('self', worker + ';return { stretch, VOICES, FILES };')({ location: { href: 'https://x.vn/tools/doc-van-ban/' } });
test('speed: the sound gets shorter or longer by the speed chosen, with the same pitch and loudness', () => {
  const wave = Float32Array.from({ length: 22050 }, (_, i) => 0.5 * Math.sin(i * 2 * Math.PI * 200 / 22050));
  for (const speed of [0.6, 0.9, 1.3, 1.8]) {
    const y = stretch(wave, speed), mid = y.subarray(2000, y.length - 2000);
    assert.equal(y.length, Math.round(22050 / speed));
    let up = 0, peak = 0;
    for (let i = 1; i < mid.length; i++) { if (mid[i - 1] < 0 && mid[i] >= 0) up++; peak = Math.max(peak, Math.abs(mid[i])); }
    assert.ok(Math.abs(up / mid.length * 22050 - 200) < 4, `${speed}: ${up / mid.length * 22050} Hz`);
    assert.ok(peak > 0.45 && peak < 0.55, `${speed}: ${peak}`);
  }
  assert.equal(stretch(wave, 1), wave);
  for (const n of [0, 1, 300, 1500]) for (const v of [0.6, 1.8]) { const y = stretch(new Float32Array(n).fill(0.1), v); assert.equal(y.length, Math.round(n / v)); assert.ok(y.every((x) => Number.isFinite(x) && x < 0.11)); }
});

test('voices: the page, the worker and the samples name the same ones', () => {
  const page = readFileSync(new URL('../public/tools/doc-van-ban/index.html', import.meta.url), 'utf8');
  const listed = [...page.match(/<select id="dv-voice"[\s\S]*?<\/select>/)[0].matchAll(/<option value="([\w-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(listed.sort(), Object.keys(VOICES).sort());
  for (const [id, v] of Object.entries(VOICES)) {
    assert.ok(FILES[v.model], id);
    assert.ok(readFileSync(new URL(`../public/tools/doc-van-ban/mau/${id}.mp3`, import.meta.url)).length > 10000, id);
  }
});

test('the engine files the site serves are the ones the worker checks', () => {
  const dir = new URL('../public/tools/doc-van-ban/', import.meta.url), src = readFileSync(new URL('giong-doc.worker.js', dir), 'utf8');
  const own = [...src.matchAll(/url: '(giong\/[^']+)', size: (\d+), sha256: '([0-9a-f]{64})'/g)];
  assert.equal(own.length, 2);
  for (const [, url, size, sha] of own) {
    const body = readFileSync(new URL(url, dir));
    assert.equal(body.length, +size, url); assert.equal(createHash('sha256').update(body).digest('hex'), sha, url);
  }
});

const Y26 = 'năm hai nghìn không trăm hai mươi sáu';
test('ranges of dates written with a dash', () => same({
  'nghỉ từ 30/4-1/5': 'nghỉ từ ba mươi tháng tư đến một tháng năm',
  'từ 01/3-05/3/2026': `từ một tháng ba đến ngày năm tháng ba ${Y26}`,
  'từ ngày 01/3 - 05/3/2026': `từ ngày một tháng ba đến ngày năm tháng ba ${Y26}`,
  '07/01/2026-10/01/2026': `ngày bảy tháng một ${Y26} đến ngày mười tháng một ${Y26}`,
  '07.01.2026 - 10.01.2026': `ngày bảy tháng một ${Y26} đến ngày mười tháng một ${Y26}`,
  'ngày 5-7/3/2026': `ngày năm đến ngày bảy tháng ba ${Y26}`,
  'ngày 15-20/3': 'ngày mười lăm đến hai mươi tháng ba',
  'họp 5/3-7/3': 'họp năm tháng ba đến bảy tháng ba',
  'tháng 1-3/2026': `tháng một đến tháng ba ${Y26}`,
  '01/2026-03/2026': `tháng một ${Y26} đến tháng ba ${Y26}`,
  'khoảng 1/2-2/3 diện tích': 'khoảng một phần hai, hai phần ba diện tích',
}));

test('land line numbers with the area code apart', () => same({
  'Gọi (0225) 3842117': 'Gọi không hai hai năm, ba tám bốn, hai một một bảy',
  'Gọi (0225)3842117': 'Gọi không hai hai năm, ba tám bốn, hai một một bảy',
  'Gọi 0225-3842117.': 'Gọi không hai hai năm, ba tám bốn, hai một một bảy.',
  'Gọi 024 38421170': 'Gọi không hai bốn, ba tám bốn, hai một một, bảy không',
  'Gọi (0225) 3.842.117': 'Gọi không hai hai năm, ba, tám bốn hai, một một bảy',
  'Gọi 02253.842.117': 'Gọi không hai hai năm ba, tám bốn hai, một một bảy',
}));

test('money signs after the number, and thousands kept apart by spaces', () => same({
  'Lệ phí 100$': 'Lệ phí một trăm đô la', 'Lệ phí 1.500 €/năm': 'Lệ phí một nghìn năm trăm ơ rô trên năm', 'Giá $100': 'Giá một trăm đô la',
  'Nộp 50 000 đồng': 'Nộp năm mươi nghìn đồng', 'Có 1 250 000 người': 'Có một triệu hai trăm năm mươi nghìn người', 'Rộng 12 500 m2': 'Rộng mười hai nghìn năm trăm mét vuông',
  'Có 1 250 345 người': 'Có một triệu hai trăm năm mươi nghìn ba trăm bốn mươi lăm người',
  'Phòng 101 102 103': 'Phòng một trăm linh một một trăm linh hai một trăm linh ba', 'Tổ 5 120 người': 'Tổ năm một trăm hai mươi người',
}));

test('a turn, a course, a session of a year is no month', () => same({
  'Tuyển dụng đợt 2/2026': `Tuyển dụng đợt hai, ${Y26}`, 'Khóa 1/2026': `Khóa một, ${Y26}`, 'Kỳ họp lần 3/2026': `Kỳ họp lần ba, ${Y26}`, 'học kỳ 2/2026': `học kỳ hai, ${Y26}`,
  'báo cáo tháng 2/2026': `báo cáo tháng hai ${Y26}`, 'trong 2/2026': `trong tháng hai ${Y26}`,
}));

test('đ/c is an address before a colon or a house number, else a comrade', () => same({
  'Đ/c: 12 Lê Lợi': 'địa chỉ: mười hai Lê Lợi', 'Đ/c số 5 Lê Lợi': 'địa chỉ số năm Lê Lợi', 'Đ/c: Số 5 Lê Lợi': 'địa chỉ: Số năm Lê Lợi',
  'Đ/c Nguyễn Văn An': 'đồng chí Nguyễn Văn An', 'gồm các đ/c: An, Bình': 'gồm các đồng chí: An, Bình',
}));

test('map scales, ranges with decimals, rows of Roman numerals, hours written with g', () => same({
  'Bản đồ 1:10.000': 'Bản đồ một trên mười nghìn', 'lúc 8:30, họp': 'lúc tám giờ ba mươi phút, họp',
  'giá 1.500-2.000 đồng': 'giá một nghìn năm trăm đến hai nghìn đồng', '1,5-2,5 tấn': 'một phẩy năm đến hai phẩy năm tấn', '0,5 - 1 ha': 'không phẩy năm đến một héc ta', '1,5-2 tấn': 'một phẩy năm đến hai tấn',
  '5.000-3.000': 'năm nghìn, ba nghìn',
  'Phụ lục I và II': 'Phụ lục một và hai', 'thế kỷ XX, XXI': 'thế kỷ hai mươi, hai mươi mốt', 'thế kỷ XX-XXI': 'thế kỷ hai mươi đến hai mươi mốt', 'thế kỷ XX và Việt Nam': 'thế kỷ hai mươi và Việt Nam',
  'Quý I, II/2026': `Quý một, hai ${Y26}`, 'quý I-II': 'quý một đến hai', 'Quý III và IV/2026': `Quý ba và bốn ${Y26}`, 'quý 1-2026': `quý một ${Y26}`,
  'họp lúc 8g': 'họp lúc tám giờ', 'họp 14g ngày 5/3': 'họp mười bốn giờ ngày năm tháng ba', 'từ 8g đến 10g': 'từ tám giờ đến mười giờ', '6g sáng': 'sáu giờ sáng', 'họp 8g-10g': 'họp tám giờ đến mười giờ', 'từ 8g30 đến 10g': 'từ tám giờ ba mươi phút đến mười giờ',
  'giảm từ 10g đến 5g muối': 'giảm từ mười gam đến năm gam muối', 'Gói 12g': 'Gói mười hai gam',
}));

test('a long sentence is not cut between a word and its number', () => {
  const head = 'Ủy ban nhân dân thành phố đề nghị các cơ quan đơn vị địa phương nghiêm túc thực hiện nội dung', tail = ' và báo cáo kết quả về văn phòng để tổng hợp';
  for (let n = 0; n < 30; n++) for (const [mid, re] of [[' ngày 05/3/2026', /ngày năm tháng ba năm/], [' gọi 0973 032 890', /không chín bảy ba, không ba hai, tám chín không/], [' dài 15 km', /mười lăm ki lô mét/]]) {
    const say = D.segments(head + ' ' + 'a'.repeat(n) + mid + tail).map((x) => x.say);
    assert.ok(say.some((x) => re.test(x)), say.join(' | ')); assert.doesNotMatch(say.join(' '), /ngày ngày/);
  }
});

test('Word files: a passage moved with Track Changes is read once', async () => {
  const xml = '<w:document><w:body><w:moveFromRangeStart w:id="1"/><w:p><w:pPr><w:rPr><w:moveFrom w:id="2"/></w:rPr></w:pPr><w:moveFrom w:id="3" w:author="A"><w:r><w:t>Đoạn dời</w:t></w:r></w:moveFrom></w:p><w:moveFromRangeEnd w:id="1"/>'
    + '<w:p><w:r><w:t>Giữa</w:t></w:r></w:p><w:p><w:moveTo w:id="4"><w:r><w:t>Đoạn dời</w:t></w:r></w:moveTo></w:p></w:body></w:document>';
  const zip = V.zipStore([{ name: 'word/document.xml', data: new TextEncoder().encode(xml) }]);
  assert.equal(await D.docxText(zip instanceof Blob ? await zip.arrayBuffer() : zip), 'Giữa\nĐoạn dời');
});

// the worker with a small store, small files and an engine that makes no sound
function fakeWorker({ broken, wave } = {}) {
  const store = new Map(), waiting = new Map(), got = [], data = (n) => new TextEncoder().encode('tệp ' + n);
  const cache = { match: async (k) => store.get(k)?.clone(), put: async (k, r) => { store.set(k, r); }, delete: async (k) => store.delete(k.url || k), keys: async () => [...store.keys()].map((url) => ({ url })) };
  const caches = { open: async () => cache, delete: async () => store.clear() };
  const self = { location: { href: 'https://x.vn/tools/doc-van-ban/giong-doc.worker.js' } };
  const ort = { env: { wasm: {} }, Tensor: class {}, InferenceSession: { create: async (b) => { if (broken && new TextDecoder().decode(b) === 'tệp ' + broken) throw new Error('hết bộ nhớ'); return { release: async () => {}, run: async () => ({ output: { data: wave || new Float32Array(10), dispose() {} } }) }; } } };
  const F = new Function('self', 'caches', 'fetch', 'importScripts', 'ort', 'WebAssembly', 'createPiperPhonemize', 'postMessage', worker + ';return FILES;')(self, caches,
    async (url) => { got.push(url); return new Response(data(url)); }, () => {}, ort, { compile: async () => ({}) }, async (o) => ({ callMain: () => o.print('{"phoneme_ids":[1]}') }), (m) => { if (!('progress' in m)) waiting.get(m.id)(m); });
  for (const [n, f] of Object.entries(F)) { f.url = n; f.size = data(n).length; f.sha256 = createHash('sha256').update(data(n)).digest('hex'); }
  let id = 0;
  return { store, got, post: (m) => self.onmessage({ data: m }), call: (op, d) => new Promise((done) => { waiting.set(++id, done); self.onmessage({ data: { ...d, op, id } }); }), last: () => id };
}
test('a voice removed and fetched again in one visit is whole again, for the next visit without a network', async () => {
  const w = fakeWorker();
  await w.call('load', { voice: 'vais' });
  assert.equal(w.store.size, 4);
  const gone = (await w.call('remove', { voice: 'vais' })).result;
  assert.deepEqual([w.store.size, gone.vais.mb, gone['thu-ha'].mb], [0, 67, 81]);
  const back = (await w.call('load', { voice: 'vais' })).result;
  assert.deepEqual([w.store.size, back.voices.vais.mb, back.voices['thu-ha'].mb], [4, 0, 77]);
  await w.call('load', { voice: 'thu-ha' });
  assert.equal(w.got.filter((u) => u === 'ort').length, 2); // the second set takes the shared files from the store
});
test('a second set that does not open leaves the first one closed, and says so', async () => {
  const w = fakeWorker({ broken: 'cake' });
  await w.call('load', { voice: 'vais' });
  assert.match((await w.call('load', { voice: 'thu-ha' })).error, /chưa chạy được/);
  assert.equal((await w.call('status')).result.vais.open, false);
  assert.ok((await w.call('load', { voice: 'vais' })).result.voices.vais.open);
});
test('sentences made ahead and no longer wanted are skipped, later ones are made', async () => {
  const w = fakeWorker(); await w.call('load', { voice: 'vais' });
  const say = () => w.call('synth', { text: 'a', speed: 1, voice: 'vais' }), all = [say(), say(), say()];
  w.post({ op: 'drop', ids: [w.last() - 2, w.last()] });
  all.push(say());
  assert.deepEqual((await Promise.all(all)).map((m) => 'result' in m), [false, true, false, true]);
});

test('a day after the name of a weekday is a date, a share after "secondly" is not', () => same({
  'Thứ Hai, 26/10: họp': 'Thứ Hai, hai mươi sáu tháng mười: họp', 'Thứ Hai (26/10)': 'Thứ Hai, hai mươi sáu tháng mười', 'Thứ 2, 26/10': 'Thứ hai, hai mươi sáu tháng mười',
  'Sáng thứ Sáu 9/10 họp giao ban': 'Sáng thứ Sáu chín tháng mười họp giao ban', 'Chủ nhật, 5/4': 'Chủ nhật, năm tháng tư',
  'Thứ hai, 2/3 số hộ đồng ý': 'Thứ hai, hai phần ba số hộ đồng ý', 'lần thứ ba, 4/5 xã đạt': 'lần thứ ba, bốn trên năm xã đạt',
}));

test('capitals nobody can say as a word are spelled, foreign words in capitals stay words', () => same({
  BQLDA: 'bê quy e lờ dê a', ASXH: 'a ét sì ích hát',
  UNESCO: 'unesco', ANDROID: 'android', FACEBOOK: 'facebook', CHROME: 'chrome', ENGLISH: 'english', 'QUYẾT ĐỊNH': 'quyết định',
}));

test('standards carry a year after the colon, a scale does not', () => same({
  'TCVN 9001:2015': 'tê xê vê en nờ chín nghìn không trăm linh một, năm hai nghìn không trăm mười lăm',
  'TCVN ISO 9001:2015': 'tê xê vê en nờ i ét sì o chín nghìn không trăm linh một, năm hai nghìn không trăm mười lăm',
  'QCVN 01:2021/BXD': 'quy xê vê en nờ một, năm hai nghìn không trăm hai mươi mốt bê ích dê',
  'tỉ lệ 1:2000': 'tỉ lệ một trên hai nghìn',
}));

test('numbers written the English way, with a decimal point', () => same({
  '1,234.56': 'một nghìn hai trăm ba mươi tư phẩy năm mươi sáu', '1,234,567.5': 'một triệu hai trăm ba mươi tư nghìn năm trăm sáu mươi bảy phẩy năm',
  '1,234': 'một phẩy hai ba bốn', 'dài 1,234. Hết': 'dài một phẩy hai ba bốn. Hết',
}));

test('TƯ is a word inside a line of capitals, an abbreviation elsewhere', () => same({
  'BỘ TƯ PHÁP': 'bộ tư pháp', 'THÔNG TƯ': 'thông tư', 'DỰ ÁN ĐẦU TƯ CÔNG': 'dự án đầu tư công', 'theo THÔNG TƯ này': 'theo thông tư này',
  'Hội nghị TƯ 8': 'Hội nghị tê ư tám', 'Bí thư TƯ Đảng': 'Bí thư tê ư Đảng', 'BCH TƯ': 'bê xê hát tê ư',
}));

test('Ho Chi Minh City in its usual short forms', () => same(Object.fromEntries(
  ['TP.HCM', 'TPHCM', 'Tp.HCM', 'Tp. HCM', 'T.P HCM', 'T.P. HCM', 'TP.  HCM', 'thành phố HCM', 'Thành phố HCM'].map((x) => [`Ở ${x} nhé`, 'Ở thành phố Hồ Chí Minh nhé']))));

test('a Vietnamese word in capitals with a small last letter stays a word', () => {
  for (const w of ['NGHị', 'CHủ', 'NỘi', 'CHÍNh']) assert.equal(D.spoken(`Về ${w} này`).toLowerCase(), `về ${w.toLowerCase()} này`);
  same({ 'theo ý TTg': 'theo ý tê tê giê' });
});

test('after a weekday: a share, a mark and 24/7 are no dates', () => same({
  'Thứ hai, 2/3 học sinh đạt': 'Thứ hai, hai phần ba học sinh đạt', 'Thứ ba, 1/3 dân số': 'Thứ ba, một phần ba dân số', 'Thứ Sáu, 3/4 lớp nghỉ': 'Thứ Sáu, ba phần tư lớp nghỉ',
  'xếp thứ hai, 8/10 điểm': 'xếp thứ hai, tám trên mười điểm', 'đứng thứ ba, 9/10.': 'đứng thứ ba, chín trên mười.',
  'mở cửa cả chủ nhật, 24/7': 'mở cửa cả chủ nhật, hai mươi tư trên bảy', 'ngày 24/7': 'ngày hai mươi tư tháng bảy',
  'Thứ Hai, 2/3: họp': 'Thứ Hai, hai tháng ba: họp', 'Thứ Hai 2/3 nghỉ': 'Thứ Hai hai tháng ba nghỉ', 'Thứ Hai (2/3), 8h họp': 'Thứ Hai, hai tháng ba, tám giờ họp', 'Thứ Sáu 9/10 8h họp': 'Thứ Sáu chín tháng mười tám giờ họp', 'Thứ Hai, 26/10 các đơn vị nộp': 'Thứ Hai, hai mươi sáu tháng mười các đơn vị nộp',
}));

test("the user's own readings inside a document symbol", () => {
  const d = D.dictionary('QĐ = quyết định\nNĐ = nghị định\nTW = trung ương\nBXD = bộ xây dựng\nCP = Chính phủ\n7/QĐ-ABC = số đặc biệt');
  for (const [a, b] of Object.entries({
    'số 15/QĐ-UBND': 'số mười lăm quyết định u bê en nờ dê', '05/2020/NĐ-CP': 'năm, năm hai nghìn không trăm hai mươi, nghị định Chính phủ', '27-NQ/TW': 'hai mươi bảy en nờ quy trung ương',
    'QCVN 01:2021/BXD': 'quy xê vê en nờ một, năm hai nghìn không trăm hai mươi mốt bộ xây dựng', 'theo 7/QĐ-ABC': 'theo số đặc biệt', '3/TB-VP': 'ba tê bê vê pê', 'QĐ này': 'quyết định này',
  })) assert.equal(D.spoken(a, d), b, a);
  assert.equal(D.spoken('15/QĐ-UBND', D.dictionary('UBND = ủy ban\nủy ban = sai')), 'mười lăm quy đê ủy ban'); // still read once
});

test('abbreviations that look like words, in capitals or small letters', () => same({
  'TBYT, VTYT, NVYT, CBYT, DAĐT': 'tê bê i dài tê, vê tê i dài tê, en nờ vê i dài tê, xê bê i dài tê, dê a đê tê', 'thuế VAT 8%': 'thuế vê a tê tám phần trăm',
  'attp, atgt, antt': 'a tê tê pê, a tê giê tê, a en nờ tê tê', 'PYTHON, MYTH, ĐOÀN': 'python, myth, đoàn',
}));

test('money after a slash is money, not a document symbol', () => same({
  'tỷ giá 26000/USD': 'tỷ giá hai mươi sáu nghìn, đô la Mỹ', '500/VNĐ': 'năm trăm, đồng',
}));

test('at 1× the models themselves read at a natural pace: no sound is stretched, and the recorded samples are played to match', async () => {
  // [length, syllables a second with it, syllables a second in the sample of mau/], without the pauses, 6 sentences, 26/12/2026; people reading aloud: 5.22 (Pellegrino 2011). Another length needs a new measurement
  const measured = { vais: [1, 4.86, 4.86], 'ngoc-lan': [1.06, 4.83, 5.16], 'minh-anh': [1.95, 5.06, 6.24], 'quang-huy': [1.9, 5.2, 6.04], 'thu-ha': [1.6, 4.85, 5.53], 'yen-nhi': [0.78, 4.88, 4.31] };
  const samplePace = new Function('return ' + readFileSync(new URL('../public/js/doc-van-ban.js', import.meta.url), 'utf8').match(/SAMPLE_PACE = (\{.*?\});/)[1])();
  const w = fakeWorker(); await w.call('load', { voice: 'thu-ha' });
  for (const [voice, { length, model }] of Object.entries(VOICES)) {
    const [measuredLength, now, inSample] = measured[voice];
    assert.equal(length, measuredLength, voice);
    assert.ok(Math.abs((samplePace[voice] || 1) - now / inSample) < 0.01, voice);
    if (model === 'cake') assert.equal((await w.call('synth', { text: 'a', speed: 1.8, voice })).result.length, Math.round(10 / 1.8), voice);
  }
});

test('the near silence a voice leaves around a sentence is cut short, the speech itself is kept whole', async () => {
  const S = 22050, hiss = (i) => 0.002 * Math.sin(i * 2.1), tone = (i) => 0.3 * Math.sin(i * 0.06);
  const made = async (wave) => { const w = fakeWorker({ wave }); await w.call('load', { voice: 'vais' }); return (await w.call('synth', { text: 'a', speed: 1, voice: 'vais' })).result; };
  const y = await made(Float32Array.from({ length: 2.2 * S }, (_, i) => (i < 0.8 * S || i > 1.8 * S ? hiss(i) : tone(i))));
  assert.ok(Math.abs(y.length / S - 1.3) < 0.03, String(y.length / S)); // 0.15 s left on each side of the 1 s spoken
  assert.ok(Math.abs(y.filter((v) => Math.abs(v) > 0.01).length / S - 1) < 0.03);
  for (const wave of [Float32Array.from({ length: S }, (_, i) => tone(i)), new Float32Array(S), new Float32Array(10).fill(0.1)]) assert.equal((await made(wave)).length, wave.length); // no silence, only silence, very short: left alone
});
