// Lõi của bộ tiện ích dữ liệu hành chính (public/js/vbhc-core.js): bộ tự kiểm tra trong trang, đọc/ghi .xlsx, bảng lớn.
// Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { deflateRawSync } from 'node:zlib';

const V = createRequire(import.meta.url)('../public/js/vbhc-core.js');

test('every built-in self-test passes', () => {
  const failed = V.runSelfTests().filter(r => !r.ok);
  assert.deepEqual(failed, []);
});

test('validateTable: cross-check, duplicates, score and the cross option', () => {
  const head = ['Họ tên', 'CCCD', 'Ngày sinh', 'Giới tính', 'SĐT'];
  const types = head.map(V.guessColType);
  assert.deepEqual(types, ['name', 'cccd', 'date', 'gender', 'phone']);
  const rows = [
    ['Nguyễn Văn An', '030095001234', '12/05/1995', 'Nam', '0912345678'],
    ['Trần Thị Bình', '030095001234', '12/05/1996', 'Nữ', '+84 912 345 678'],
  ];
  const r = V.validateTable(head, rows, types);
  assert.equal(r.rowStatus[0], 'ok');
  assert.equal(r.rowStatus[1], 'err'); // năm sinh và giới tính lệch CCCD
  assert.equal(r.cells[1][1].dup, 1); // CCCD trùng dòng 1
  assert.equal(r.cells[1][4].dup, 1); // SĐT +84 = 0912…
  assert.ok(r.score > 0 && r.score < 100);
  assert.equal(V.validateTable(head, rows, types, { cross: false }).rowIssues[1].some(m => m.includes('CCCD ghi')), false);
});

test('xlsx written by the tool reads back with leading zeros and marks', async () => {
  const rows = [['Họ tên', 'CCCD', 'SĐT'], ['Lê <An> & "Bình"', '001305000001', '0912345678']];
  const bytes = V.writeXlsx(rows, [[], ['', 'err', 'warn']]);
  assert.deepEqual(await V.readXlsx(bytes.buffer), rows);
  const z = await V.unzip(bytes.buffer);
  const sheet = await z.text('xl/worksheets/sheet1.xml');
  assert.match(sheet, /r="B2" t="inlineStr" s="1"/); // ô lỗi tô đỏ
  assert.match(sheet, /r="C2" t="inlineStr" s="2"/); // ô cảnh báo tô vàng
});

// tệp như Excel lưu: nén deflate, chuỗi chung (sharedStrings), ô ngày là số kèm kiểu ngày
function zipDeflate(files) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let off = 0;
  const le = (n, len) => { const b = Buffer.alloc(len); b.writeUIntLE(n, 0, len); return b; };
  for (const [name, text] of Object.entries(files)) {
    const raw = enc.encode(text), data = deflateRawSync(raw), nm = Buffer.from(name);
    const crc = V.crc32(raw);
    const local = Buffer.concat([le(0x04034b50, 4), le(20, 2), le(0, 2), le(8, 2), le(0, 4), le(crc, 4), le(data.length, 4), le(raw.length, 4), le(nm.length, 2), le(0, 2), nm]);
    central.push(Buffer.concat([le(0x02014b50, 4), le(20, 2), le(20, 2), le(0, 2), le(8, 2), le(0, 4), le(crc, 4), le(data.length, 4), le(raw.length, 4), le(nm.length, 2), le(0, 6), le(0, 6), le(off, 4), nm])); // extra, comment, disk | internal, external attrs
    parts.push(local, data);
    off += local.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.concat([le(0x06054b50, 4), le(0, 4), le(central.length, 2), le(central.length, 2), le(cd.length, 4), le(off, 4), le(0, 2)]);
  return new Uint8Array(Buffer.concat([...parts, cd, end])).buffer;
}

test('reads a deflated Excel file: shared strings, date cells, sparse cells', async () => {
  const buf = zipDeflate({
    'xl/workbook.xml': '<workbook xmlns:r="r"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst><si><t>Họ tên</t></si><si><t>Ngày sinh</t></si><si><r><t>Nguyễn </t></r><r><t>Văn An</t></r></si></sst>',
    'xl/styles.xml': '<styleSheet><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>'
      + '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>12</v></c><c r="C2" s="1"><v>46027</v></c></row></sheetData></worksheet>',
  });
  assert.deepEqual(await V.readXlsx(buf), [['Họ tên', '', 'Ngày sinh'], ['Nguyễn Văn An', '12', '05/01/2026']]);
});

test('a 50,000-row table validates in reasonable time', () => {
  const rows = Array.from({ length: 50000 }, (_, i) => [`Người ${i}`, '0300950' + String(i).padStart(5, '0'), '12/05/1995', 'Nam', '09' + String(i).padStart(8, '0')]);
  const t0 = performance.now();
  const r = V.validateTable(['Họ tên', 'CCCD', 'Ngày sinh', 'Giới tính', 'SĐT'], rows, ['name', 'cccd', 'date', 'gender', 'phone']);
  const ms = performance.now() - t0;
  assert.equal(r.rowStatus.length, 50000);
  assert.ok(ms < 15000, `took ${Math.round(ms)} ms`);
});

test('fuzzy grouping on a large list uses the fast path and still finds near duplicates', () => {
  const keys = Array.from({ length: 5000 }, (_, i) => 'k' + (Math.imul(i + 1, 2654435761) >>> 0).toString(36).padStart(7, 'q') + 'z'.repeat(i % 3));
  keys.push(keys[42] + 'a'); // gõ thừa 1 chữ
  const groups = V.fuzzyGroups(keys, 0.85);
  assert.ok(groups.some(g => g.includes(42) && g.includes(5000)));
  assert.ok(groups.length > 4900, `${groups.length} groups: unrelated keys were merged`);
});

test('reads a workbook saved by Excel: sheet list, hidden sheet, text CCCD, date formulas', async () => {
  const { readFileSync } = await import('node:fs');
  const buf = readFileSync(new URL('./fixtures/excel-nhieu-sheet.xlsx', import.meta.url));
  const x = await V.openXlsx(buf);
  assert.deepEqual(x.sheets.map(s => [s.name, s.hidden]), [['Ghi chú', false], ['Danh sách', false], ['Ẩn', true]]);
  const rows = await x.read(1);
  assert.deepEqual(rows[1], ['Nguyễn Văn An', '030095001234', '12/05/1995', 'Nam', '1250000']);
  assert.equal(rows[2][2], '03/07/2005');
  assert.deepEqual(await V.readXlsx(buf), [['Trang này chỉ có ghi chú']]); // không chọn trang: trang hiện đầu tiên
  await assert.rejects(x.read(5));
});

test('working-day deadline: Saturdays, edited holidays, make-up day, calendar mode', () => {
  // 30/4/2022 là thứ Bảy: nghỉ bù thứ Hai 2/5 (1/5 Chủ nhật bù thứ Ba 3/5)
  const cal = V.workCalendar(2022, 2022);
  assert.deepEqual(cal.comp.filter(d => d.startsWith('2022-05')), ['2022-05-02', '2022-05-03']);
  assert.equal(V.workingDeadline('2022-04-29', 1).end, '2022-05-04');
  assert.equal(V.workingDeadline('2026-12-25', 1, { saturday: true }).end, '2026-12-26');
  assert.equal(V.workingDeadline('2026-12-31', 1, { holidays: [] }).end, '2027-01-01'); // danh sách ngày nghỉ người dùng xóa hết
  assert.equal(V.workingDeadline('2026-12-31', 1).end, '2027-01-04');
  assert.equal(V.workingDeadline('2026-04-20', 10, { mode: 'calendar' }).end, '2026-05-04'); // 20/4 + 10 ngày = 30/4 (lễ), 1/5 lễ, rồi thứ Bảy, Chủ nhật → thứ Hai 4/5
  assert.equal(V.countWorkingDays('2026-05-08', '2026-05-01'), 0);
});

test('address conversion: ambiguous mapping, merged-cell mapping files, unknown province', () => {
  const map = V.parseAddressMap([
    ['Tên xã cũ', 'Huyện cũ', 'Tỉnh cũ', 'Tên xã mới'],
    ['Xã An Hòa', 'Huyện Một', 'Hải Dương', 'Xã Mới Một'],
    ['Xã An Hòa', 'Huyện Hai', '', 'Xã Mới Hai'], // ô tỉnh gộp: lấy theo dòng trên
  ]);
  assert.equal(map[1].oldTinh, map[0].oldTinh);
  assert.equal(V.convertAddress('xã An Hòa, huyện Hai, tỉnh Hải Dương', map).text, 'Xã Mới Hai, thành phố Hải Phòng');
  assert.match(V.convertAddress('xã An Hòa, tỉnh Hải Dương', map).notes[0], /2 cách đổi/);
  assert.match(V.convertAddress('xã Gì Đó, tỉnh Không Có').notes.join(' '), /Không nhận ra tỉnh/);
  assert.throws(() => V.parseAddressMap([['A', 'B'], ['1', '2']]), /xã cũ/);
});

test('compare two tables: duplicate keys, empty keys, columns by header name', () => {
  const a = { headers: ['CCCD', 'Tên', 'SĐT'], rows: [['1', 'An', '090'], ['1', 'An', '090'], ['', 'Rỗng', ''], ['2', 'Bình', '091']] };
  const b = { headers: ['sđt', 'cccd'], rows: [['0912', '2'], ['093', '3'], ['094', '3'], ['+84 90', '1']] };
  const r = V.compareTables(a, b, [0], [1]);
  assert.deepEqual([r.onlyA, r.onlyB, r.dupA, r.dupB], [[], [1, 2], 1, 1]);
  assert.deepEqual(r.both.find(x => x.a === 0).diffs, []); // số điện thoại +84 90 = 090 // dòng trùng khóa vẫn được liệt kê, chỉ dòng đầu được so giá trị
  assert.deepEqual(r.both.find(x => x.a === 3).diffs.map(d => [d.col, d.from, d.to]), [['SĐT', '091', '0912']]);
});

test('QR string from a chip CCCD: rejects other strings, keeps missing fields empty', () => {
  assert.equal(V.parseCccdQr('https://example.com'), null);
  assert.equal(V.parseCccdQr('12345|a|b|c|d'), null);
  assert.deepEqual(V.parseCccdQr('001305000001||Trần Thị Bình|03072005|Nữ'), ['001305000001', '', 'Trần Thị Bình', '03/07/2005', 'Nữ', '', '']);
});

test('money: a small number after a big unit belongs to the next unit, not to the decimals', () => {
  const cases = { '1 tỷ 5 triệu': 1005000000, '1 tỷ 50 triệu': 1050000000, '1 triệu 50 nghìn': 1050000, '1 tỷ 200 triệu': 1200000000,
    '2tr5': 2500000, '1tỷ2': 1200000000, '3 triệu 2': 3200000, '2 triệu 5 trăm nghìn': 2500000, '500k': 500000, '1.250.000đ': 1250000 };
  for (const [s, n] of Object.entries(cases)) assert.equal(V.parseMoney(s), n, s);
  assert.equal(V.moneyToWords(V.parseMoney('1 tỷ 5 triệu')), 'Một tỷ không trăm linh năm triệu đồng');
});

test('official-style files: mapping with code columns, commune list with a separate level column', () => {
  const map = V.parseAddressMap([['STT', 'Mã xã cũ', 'Tên xã cũ', 'Mã huyện cũ', 'Tên huyện cũ', 'Mã xã mới', 'Tên xã mới'], ['1', '10001', 'Xã An Hòa', '101', 'Huyện Một', '20001', 'Xã Mới']]);
  assert.deepEqual([map[0].oldName, map[0].newXa], ['Xã An Hòa', 'xã Mới']);
  const list = V.parseCommunes([['Mã', 'Tên', 'Cấp', 'Tỉnh'], ['00004', 'Ba Đình', 'Phường', 'Hà Nội'], ['30001', 'Phú Quốc', 'Đặc khu', 'An Giang']]);
  assert.deepEqual(list.map(c => c.kind), ['Phường', 'Đặc khu']);
  assert.deepEqual(V.checkAddress('phường Ba Đình, thành phố Hà Nội', list), []);
  assert.equal(V.checkAddress('phường Không Có, thành phố Hà Nội', list).length, 1);
});

test('xlsx text runs: an empty <t/> and phonetic <rPh> do not swallow the next run', async () => {
  const buf = zipDeflate({
    'xl/workbook.xml': '<workbook><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst><si><r><t/></r><r><t>Nguyễn </t></r><r><t xml:space="preserve">Văn An</t></r><rPh><t>x</t></rPh></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t/><t>B</t></is></c></row></sheetData></worksheet>',
  });
  assert.deepEqual(await V.readXlsx(buf), [['Nguyễn Văn An', 'B']]);
});

test('CSV export: formula cells stay text, numbers stay numbers, tabs split columns, and it reads back', () => {
  assert.equal(V.csvCell('=1+1'), `"'=1+1"`);
  assert.equal(V.csvCell('+2+3'), `"'+2+3"`);
  assert.equal(V.csvCell('@SUM(A1)'), `"'@SUM(A1)"`);
  assert.equal(V.csvCell('=HYPERLINK("https://example.invalid","Xem")'), `"'=HYPERLINK(""https://example.invalid"",""Xem"")"`);
  assert.equal(V.csvCell('-5000'), '-5000');
  assert.equal(V.csvCell('-5.000.000'), '-5.000.000');
  assert.equal(V.csvCell('+84,5'), '"+84,5"'); // a comma still gets quoted, but no '
  assert.equal(V.csvCell('-'), '-');
  assert.equal(V.csvCell('0912345678'), '="0912345678"');
  assert.equal(V.csvCell('a\tb'), '"a\tb"');
  const rows = [['An', '=1+1'], ['Hà Nội, Ba Đình', '0912345678'], ['Ghi "chú"', '-500']];
  const text = V.toCsv(['Tên', 'Ghi chú'], rows);
  assert.equal(text.split('\r\n')[0], '\uFEFFTên\tGhi chú');
  const bytes = V.toUtf16le(text);
  assert.deepEqual([...bytes.slice(0, 4)], [0xFF, 0xFE, 0x54, 0x00]); // BOM, then "T"
  assert.deepEqual(V.parseDelimited(new TextDecoder('utf-16le').decode(bytes)), [['Tên', 'Ghi chú'], ...rows]);
});

test('a 200,000-row table writes and reads back without overflowing the call stack', async () => {
  const rows = Array.from({ length: 200000 }, (_, i) => [String(i)]);
  rows[5] = ['a', 'b']; // one wider row: every row is padded to 2 columns
  const back = await V.readXlsx(V.writeXlsx(rows).buffer);
  assert.equal(back.length, 200000);
  assert.deepEqual(back[0], ['0', '']);
});

test('money: thousands before a unit, decimals before a unit, "rưỡi"', () => {
  const cases = {
    '1.250 triệu': 1250e6, '1.200 tỷ đồng': 1200e9, '12.500k': 12.5e6, '1.234.567 nghìn': 1234567e3, '1.250,5 triệu': 1250.5e6,
    '2 triệu rưỡi': 2.5e6, '1 tỷ rưỡi': 1.5e9, '2.5 triệu': 2.5e6, '1,5 triệu': 1.5e6, '0.125 tỷ': 125e6, '2tr5': 2.5e6, '1tỷ2': 1.2e9,
    '1 tỷ 5 triệu': 1005e6, '500k': 500e3, '1.234.567đ': 1234567,
  };
  for (const [s, n] of Object.entries(cases)) { assert.equal(V.parseMoney(s), n, s); assert.equal(V.parseMoney(s.normalize('NFD')), n, s + ' NFD'); }
});

test('xlsx: an amount formatted with "VND" stays a number, a real custom date is read', async () => {
  const cell = (r, s, v) => `<c r="${r}" s="${s}"><v>${v}</v></c>`;
  const buf = zipDeflate({
    'xl/workbook.xml': '<workbook><sheets><sheet name="S" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="#,##0\\ &quot;VND&quot;"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/><numFmt numFmtId="166" formatCode="#,##0\\ \\d"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="166"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet1.xml': `<worksheet><sheetData><row r="1">${cell('A1', 1, 5000000)}${cell('B1', 2, 46027)}${cell('C1', 3, 45000)}</row></sheetData></worksheet>`,
  });
  assert.deepEqual(await V.readXlsx(buf), [['5000000', '05/01/2026', '45000']]);
});

test('column types by header: words inside other words do not count', () => {
  const want = {
    'Họ tên học sinh': 'name', 'Họ và tên sinh viên': 'name', 'Tên': 'name', 'HoTen': 'name', 'Mã học sinh': 'text', 'Mã sinh viên': 'text',
    'Số tiền phải nộp': 'skip', 'Phái': 'gender', 'Giới tính': 'gender', 'Ngày cấp CCCD': 'date', 'Nơi cấp CCCD': 'text', 'Số CCCD': 'cccd',
    'Ngày sinh': 'date', 'Năm sinh': 'date', 'NgaySinh': 'date', 'Nơi sinh': 'address', 'Quê quán': 'address', 'Mã số thuế': 'mst', 'SĐT': 'phone', 'Mã số BHXH': 'bhxh', 'Số lượng': 'skip',
  };
  assert.deepEqual(Object.fromEntries(Object.keys(want).map(h => [h, V.guessColType(h)])), want);
});

test('the birth date is the "sinh" column, not the first date column', () => {
  const head = ['CCCD', 'Ngày cấp', 'Ngày sinh'], types = head.map(V.guessColType), rows = [['030095001234', '15/08/2021', '12/05/1995']];
  assert.deepEqual(V.validateTable(head, rows, types).rowIssues[0], []);
  assert.equal(V.tableStats(rows, types, new Date(2026, 0, 1), head).ages.find(a => a.count).label, '30–44 tuổi');
  // only an issue date: no birth date to compare, and the birth year can still be filled in from the CCCD
  const h2 = head.slice(0, 2), t2 = types.slice(0, 2), r2 = [rows[0].slice(0, 2)];
  assert.deepEqual(V.validateTable(h2, r2, t2).rowIssues[0], []);
  assert.equal(V.fillFromCccd(h2, r2, t2).rows[0][2], '1995');
});

test('auto type: a tax code starting with 0 is not a phone number', () => {
  assert.equal(V.detectType('0100109106'), 'mst');
  assert.equal(V.detectType('0912345678'), 'phone');
  assert.equal(V.detectType('+84 912 345 678'), 'phone');
});

test('zero-width characters go away, a no-break space becomes a space, NFD dates are read', () => {
  assert.equal(V.stripInvisible('Nguy\u200Bễn\u00A0An\uFEFF'), 'Nguyễn An');
  const r = V.validateByType('Nguy\u200Bễn Văn An', 'name');
  assert.deepEqual([r.status, r.fix], ['warn', 'Nguyễn Văn An']); // still pointed out, so the hidden character gets cleaned
  const d = V.parseVNDate('ngày 5 tháng 3 năm 2020'.normalize('NFD'));
  assert.deepEqual([d.ok, d.y, d.m, d.d], [true, 2020, 3, 5]);
});

test('names that differ by tone keep one order', () => {
  assert.deepEqual(['Lê Văn Hạ', 'Trần Bá Hà', 'Lê An Hạ', 'Lê Hà'].sort(V.compareVNName), ['Lê Hà', 'Trần Bá Hà', 'Lê An Hạ', 'Lê Văn Hạ']);
});

test('a make-up day already in the list is not added a second time', () => {
  // 30/4/2028 is a Sunday: the law gives one weekday off after 1/5
  const holidays = ['2028-04-30', '2028-05-01'];
  assert.deepEqual(V.workCalendar(2028, 2028, { holidays }).comp, ['2028-05-02']);
  const c = V.workCalendar(2028, 2028, { holidays: [...holidays, '2028-05-02'], given: ['2028-05-02'] });
  assert.deepEqual([c.comp, c.isWork('2028-05-02'), c.isWork('2028-05-03')], [[], false, true]);
});

test('mergeTables: same column under another spelling, extra columns, title rows, file of each row', () => {
  const r = V.mergeTables([
    { name: 'a.xlsx', rows: [['DANH SÁCH TỔ 1', '', ''], ['Họ và tên', 'SĐT', ''], ['An', '0912', '']] },
    { name: 'b.csv', rows: [['SĐT ', 'HỌ VÀ TÊN', 'Ghi chú'], ['0987', 'Bình', 'mới']] },
  ]);
  assert.deepEqual(r.headers, ['Họ và tên', 'SĐT', 'Ghi chú', 'Tệp nguồn']);
  assert.deepEqual(r.rows, [['An', '0912', '', 'a.xlsx'], ['Bình', '0987', 'mới', 'b.csv']]);
  assert.deepEqual(r.partial, [{ name: 'Ghi chú', files: ['b.csv'] }]);
});

test('mergeTables: two columns of one name both kept, unnamed column with data kept, empty file and no-header mode', () => {
  const r = V.mergeTables([{ name: 'a', rows: [['Tên', 'Tên', ''], ['1', '2', '3']] }, { name: 'b', rows: [] }, { name: 'c', rows: [['Tên'], ['9']] }]);
  assert.deepEqual(r.headers, ['Tên', 'Tên', 'Cột 3', 'Tệp nguồn']);
  assert.deepEqual(r.rows, [['1', '2', '3', 'a'], ['9', '', '', 'c']]);
  assert.deepEqual(r.empty, ['b']);
  const plain = V.mergeTables([{ name: 'a', rows: [['x', 'y']] }, { name: 'b', rows: [['z']] }], false);
  assert.deepEqual(plain.rows, [['x', 'y', 'a'], ['z', '', 'b']]);
});

// a small .docx as Word writes it: compressed parts, a field cut into several runs, a picture that must come through untouched
const DOC = (body) => '<?xml version="1.0"?><w:document xmlns:w="w"><w:body>' + body + '<w:sectPr><w:pgSz w:w="11906"/></w:sectPr></w:body></w:document>';
const run = (t) => '<w:r><w:t xml:space="preserve">' + t + '</w:t></w:r>';
function docx(body, extra = {}) {
  const files = { '[Content_Types].xml': '<Types/>', 'word/document.xml': DOC(body), 'word/media/a.png': 'PNG\u0001data', ...extra };
  return V.zipStore(Object.entries(files).map(([name, t]) => { const plain = Buffer.from(t); return { name, raw: { method: 8, data: new Uint8Array(deflateRawSync(plain)), crc: V.crc32(plain), size: plain.length } }; }));
}
const docText = async (bytes, name = 'word/document.xml') => (await V.unzip(bytes)).text(name);

test('Word template: fields found once each, also when Word cut them into runs; not across paragraphs', async () => {
  const t = await V.openDocx(docx('<w:p>' + run('Kính gửi: {{Họ') + '<w:r><w:rPr><w:b/></w:rPr><w:t> tên</w:t></w:r>' + run('}} - {{SĐT}}, {{ họ TÊN }}') + '</w:p><w:p>' + run('{{Hở') + '</w:p><w:p>' + run('tên}}') + '</w:p>'));
  assert.deepEqual(t.fields, ['Họ tên', 'SĐT']);
  await assert.rejects(() => V.openDocx(V.writeXlsx([['a']])), /Word/);
});

test('Word template: values are put in, escaped, unknown fields stay, other files untouched', async () => {
  const t = await V.openDocx(docx('<w:p>' + run('A {{Họ') + run(' tên}} B {{SĐT}} C') + '<w:r><w:tab/><w:t/></w:r>' + run('{{Lạ}}') + '</w:p>', { 'word/header1.xml': '<w:hdr><w:p>' + run('{{SĐT}}') + '</w:p></w:hdr>' }));
  const out = t.fill({ 'họ TÊN': 'Lê & <An>\n$& $1', 'SĐT': '0912' });
  const x = await docText(out);
  const seen = [...x.matchAll(/<w:t(?:\s[^>]*[^\/>])?>([^<]*)<\/w:t>/g)].map(m => m[1]).join('|');
  assert.equal(seen, 'A Lê &amp; &lt;An&gt; $&amp; $1| B 0912 C|{{Lạ}}');
  assert.ok(x.includes('<w:tab/><w:t/>'));
  assert.ok((await docText(out, 'word/header1.xml')).includes('>0912<'));
  assert.equal(await docText(out, 'word/media/a.png'), 'PNG\u0001data');
});

test('Word template: many people in one file, each on a new page, one section at the end', async () => {
  const t = await V.openDocx(docx('<w:p w14:paraId="1A"><w:pPr><w:pStyle w:val="a"/><w:keepNext/><w:jc w:val="center"/></w:pPr><w:bookmarkStart w:id="0" w:name="b"/>' + run('{{Tên}}') + '<w:bookmarkEnd w:id="0"/></w:p>'));
  const x = await docText(t.fillAll([{ 'Tên': 'Một' }, { 'Tên': 'Hai' }, { 'Tên': 'Ba' }]));
  assert.ok(x.indexOf('Một') < x.indexOf('Hai') && x.indexOf('Hai') < x.indexOf('Ba'));
  assert.equal(x.match(/<w:pageBreakBefore\/>/g).length, 2);
  assert.equal(x.match(/<w:keepNext\/><w:pageBreakBefore\/><w:jc/g).length, 2); // the order Word's schema asks for
  assert.equal(x.match(/<w:sectPr>/g).length, 1);
  assert.ok(x.trimEnd().endsWith('</w:sectPr></w:body></w:document>'));
  assert.equal(x.match(/bookmarkStart/g).length, 1);
  assert.equal(x.match(/paraId/g).length, 1);
  // first thing is a table (Quốc hiệu) or an empty paragraph
  const tbl = await V.openDocx(docx('<w:tbl><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl><w:p>' + run('{{Tên}}') + '</w:p>'));
  assert.match(await docText(tbl.fillAll([{ 'Tên': 'x' }, { 'Tên': 'y' }])), /<w:tc><w:p\/>[\s\S]*<w:tc><w:p><w:pPr><w:pageBreakBefore\/><\/w:pPr><\/w:p>/);
  const head = await V.openDocx(docx('<w:p>' + run('a') + '</w:p>', { 'word/header1.xml': '<w:hdr><w:p>' + run('{{Tên}}') + '</w:p></w:hdr>' }));
  assert.throws(() => head.fillAll([{ 'Tên': 'x' }, { 'Tên': 'y' }]), /đầu trang/); // one file has one header for everybody
});

test('money in words: thousands of billions are one group', () => {
  const w = (n) => { const s = V.moneyToWords(n).replace(/ đồng$/, ''); return s[0].toLowerCase() + s.slice(1); };
  assert.equal(w(1_500_000_000_000), 'một nghìn năm trăm tỷ');
  assert.equal(w(1_005_000_000_000), 'một nghìn không trăm linh năm tỷ');
  assert.equal(w(1_000_000_000_001), 'một nghìn tỷ không trăm linh một');
  assert.equal(w(2_350_400_000), 'hai tỷ ba trăm năm mươi triệu bốn trăm nghìn');
  assert.equal(w(12_000_000_050_000), 'mười hai nghìn tỷ không trăm năm mươi nghìn');
  assert.equal(w(1_000_000_000), 'một tỷ');
});

test('house number before the street, names with an apostrophe', () => {
  assert.equal(V.normalizeAddress('12 đường lê lợi, phường hồng bàng, tp hải phòng'), '12 đường Lê Lợi, phường Hồng Bàng, thành phố Hải Phòng');
  assert.equal(V.normalizeAddress('12a/3 ngõ 5 phố huế'), '12A/3 ngõ 5 phố Huế');
  assert.equal(V.normalizeAddress('12 lê lợi'), '12 Lê Lợi');
  assert.equal(V.titleCaseVN("h'hen niê"), "H'Hen Niê");
  assert.equal(V.titleCaseVN('y’moan ê-nuôl'), 'Y’Moan Ê-Nuôl');
});

test('xlsx saved by Excel for Mac (1904 dates), time cells are not dates', async () => {
  const enc = new TextEncoder(), sheet = '<worksheet><sheetData><row r="1"><c r="A1" s="1"><v>44565</v></c><c r="B1" s="2"><v>0.5</v></c></row></sheetData></worksheet>';
  const file = (pr) => V.zipStore(Object.entries({
    'xl/workbook.xml': `<workbook>${pr}<sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/styles.xml': '<styleSheet><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="45"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet1.xml': sheet,
  }).map(([name, t]) => ({ name, data: enc.encode(t) }))).buffer;
  assert.deepEqual(await V.readXlsx(file('<workbookPr date1904="1"/>')), [['05/01/2026', '0.5']]);
  assert.deepEqual(await V.readXlsx(file('<workbookPr/>')), [['04/01/2022', '0.5']]);
});

test('Quảng Ninh, Bắc Ninh, Đồng Nai are cities under the central government', () => {
  const tw = V.PROVINCES.filter(p => p.type === 'TP TW').map(p => p.name);
  assert.equal(tw.length, 9);
  for (const n of ['Thành phố Quảng Ninh', 'Thành phố Bắc Ninh', 'Thành phố Đồng Nai']) assert.ok(tw.includes(n));
  assert.equal(V.SPECIAL_ZONES.find(z => z.name === 'Vân Đồn').province, 'Thành phố Quảng Ninh');
  assert.equal(V.convertAddress('xã Mẫu, huyện Tân Yên, tỉnh Bắc Giang').text, 'Xã Mẫu, thành phố Bắc Ninh');
  assert.equal(V.checkAddress('phường Mẫu, tỉnh Đồng Nai').length, 1); // nay là thành phố
  assert.equal(V.checkAddress('phường Mẫu, thành phố Đồng Nai').length, 0);
});

test('public holidays: 24/11 from 2026, 27/7 from 2027, Tết and Quốc khánh 2027 as announced', () => {
  const names = (y) => V.holidaysOfYear(y).map(h => h.date);
  assert.ok(!names(2025).includes('2025-11-24') && names(2026).includes('2026-11-24'));
  assert.ok(!names(2026).includes('2026-07-27') && names(2027).includes('2027-07-27'));
  assert.deepEqual(V.holidaysOfYear(2027).filter(h => h.name.startsWith('Tết Âm')).map(h => h.date), ['2027-02-04', '2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08']);
  assert.equal(V.workingDeadline('2027-01-28', 5).end, '2027-02-11'); // 9 và 10/02 nghỉ bù
  assert.equal(V.workingDeadline('2026-11-20', 3).end, '2026-11-26');
  assert.equal(V.workingDeadline('2027-07-26', 1).end, '2027-07-28');
  assert.equal(V.workingDeadline('2027-08-31', 1).end, '2027-09-01');
  assert.equal(V.workingDeadline('2027-09-01', 1).end, '2027-09-06'); // 2 và 3/9 nghỉ, rồi cuối tuần
});

test('the ready-made name list only drops exact repeats', () => {
  const names = ['Nguyễn Văn An', 'Nguyễn Văn Ân', 'Trần Thị Hoa', 'Trần Thị Hòa', 'Trần Thị Hoa'];
  assert.equal(V.runPipeline(names, V.PRESETS.names.steps).lines.length, 4);
});

test('plates: two digits alone, plates with Đ, junk refused', () => {
  assert.equal(V.lookupPlate('29').newName, 'Thành phố Hà Nội');
  assert.equal(V.lookupPlate('29-MĐ1 123.45').newName, 'Thành phố Hà Nội');
  for (const bad of ['00', '12345', '2', 'A29']) assert.equal(V.lookupPlate(bad).ok, false);
});

test('anonymised copy: ID numbers, phones and emails are covered in columns nobody typed', () => {
  assert.equal(V.maskValue('123456789', 'skip'), '123***789'); // số CMND cũ trong QR của CCCD
  assert.equal(V.maskValue('Liên hệ 0912 345 678 hoặc an@gmail.com', 'skip'), 'Liên hệ 0912***678 hoặc a***@gmail.com');
  assert.equal(V.maskValue('+84 912 345 678', 'skip'), '0912***678');
  for (const v of ['Tổ 3', '12', '12/05/1995', '1.250.000', '']) assert.equal(V.maskValue(v, 'skip'), v);
});

test('anonymised copy: numbers are covered however their digits are grouped', () => {
  const m = (v) => V.maskValue(v, 'skip');
  for (const v of ['0912 345678', '0912 34 56 78', '(091) 234 5678', '091.234.5678', '(+84) 912 345 678']) assert.equal(m('ĐT ' + v), 'ĐT 0912***678', v);
  for (const v of ['030 095 001 234', '0300 9500 1234', '030095001234']) assert.equal(m(v), '030******234', v);
  assert.equal(m('CMND 123 456 789'), 'CMND 123***789');
  assert.equal(m('123.456.789'), '123***789'); // số tiền hay số giấy tờ: không chắc thì che
  for (const v of ['1.250.000.000 đ', 'từ 12.05.1995 - 13.06.2001', '2026-12-24 2026-12-25']) assert.equal(m(v), v);
});

test('anonymised copy: a number is not left open because part of it looks like a date or money', () => {
  const m = (v) => V.maskValue(v, 'skip');
  for (const v of ['84.912.345.678', '0912 - 345 - 678', '(091) - 234 5678', '0912\u200b345\u200b678', '0912—345—678']) assert.equal(m(v), '0912***678', v);
  assert.equal(m('10-10-2012-345678'), '101********678');
  assert.equal(m('2012-10-10-12345'), '201*******345');
  for (const v of ['12.05.1995 - 13.06.2001', '1.250.000.000 - 2.500.000.000 đ']) assert.equal(m(v), v);
});

test('old-font detection leaves correct Unicode names alone, one by one or as a list', () => {
  const ho = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Bùi', 'Ngô', 'Đoàn'], dem = ['Văn', 'Thị', 'Minh', 'Thanh', 'Khoá'], ten = ['An', 'Hoàng', 'Hà', 'Loan', 'Toàn', 'Vân', 'Hoà', 'Tôn'];
  const names = ho.flatMap(a => dem.flatMap(b => ten.map(c => `${a} ${b} ${c}`)));
  const all = [...names, ...names.map(V.upperVi), 'Hoàng', 'LÊ VÂN ANH', 'Lê Khoá', 'xã Hoàng Mai'];
  for (const s of all) assert.equal(V.fixLegacy(s).text, s);
  assert.deepEqual(V.fixLegacyLines(all).map(x => x.text), all);
  assert.deepEqual(V.runPipeline(['LÊ VĂN HOÀNG', 'Hoàng', 'Lê Khoá'], { legacy: 1 }).lines, ['LÊ VĂN HOÀNG', 'Hoàng', 'Lê Khoá']);
});

test('old fonts are still converted; a line that could be either follows the rest of the list', () => {
  assert.equal(V.fixLegacy('§éc lËp').text, 'Độc lập');
  assert.equal(V.fixLegacy('NguyÔn V¨n An').text, 'Nguyễn Văn An');
  assert.equal(V.fixLegacy('Vieät Nam').text, 'Việt Nam');
  assert.deepEqual(V.fixLegacyLines(['NguyÔn V¨n An', 'cã', '']).map(x => x.text), ['Nguyễn Văn An', 'có', '']); // "cã" alone is not clear
  assert.deepEqual(V.fixLegacyLines(['Nguyeãn Vaên An', 'Hoàng']).map(x => x.text), ['Nguyễn Văn An', 'Hồng']);
  assert.deepEqual(V.fixLegacyLines(['Nguyễn Văn An', 'NguyÔn V¨n B', 'Hoàng']).map(x => x.text), ['Nguyễn Văn An', 'Nguyễn Văn B', 'Hoàng']); // mixed list: unclear lines stay
});

test('"xã hội" in the name of an office is not a commune', () => {
  assert.equal(V.orgCase('bảo hiểm xã hội việt nam'), 'Bảo hiểm xã hội Việt Nam');
  assert.equal(V.orgCase('sở lao động - thương binh và xã hội'), 'Sở lao động - thương binh và xã hội');
  assert.equal(V.orgCase('trung tâm bảo trợ xã hội tỉnh an giang'), 'Trung tâm bảo trợ xã hội tỉnh An Giang');
  assert.equal(V.orgCase('ủy ban nhân dân xã hội sơn'), 'Ủy ban nhân dân xã Hội Sơn'); // a commune named Hội …
  assert.equal(V.orgCase('ubnd xã an lão'), 'Ủy ban nhân dân xã An Lão');
});

test('a middle initial in a street name is not a province, district, commune or street', () => {
  assert.equal(V.normalizeAddress('12 Nguyễn T. Minh Khai, P. 5, Q. 3, TP.HCM', true, true), '12 Nguyễn T. Minh Khai, phường 5, quận 3, Thành phố Hồ Chí Minh');
  assert.equal(V.normalizeAddress('số 5 đường Lê H. Phong, X. An Lão, H. An Lão, T. An Giang'), 'số 5 đường Lê H. Phong, xã An Lão, huyện An Lão, tỉnh An Giang');
  assert.equal(V.normalizeAddress('8 Nguyễn Đ. Chiểu'), '8 Nguyễn Đ. Chiểu');
  assert.equal(V.normalizeAddress('12 Đ. Lê Lợi'), '12 đường Lê Lợi');
  assert.equal(V.normalizeAddress('thôn 2 X. An Lão'), 'thôn 2 xã An Lão');
});

test('a column with a header nobody knows is never taken for names or genders', () => {
  const heads = ['Họ và tên', 'Dân tộc', 'Số con', 'Ghi chú', 'Số giấy tờ'];
  const rows = [['Nguyễn Văn An', 'Kinh', '1', 'đã nộp hồ sơ', '030095001234'], ['Trần Thị Bình', 'Tày', '2', 'chưa nộp', '001305000001']];
  assert.deepEqual(V.guessColTypes(heads, rows, true), ['name', 'skip', 'skip', 'skip', 'cccd']);
  assert.deepEqual(V.guessColTypes(['Cột 1', 'Cột 2'], [['Nguyễn Văn An', 'Nam'], ['Trần Thị Bình', 'Nữ']], false), ['name', 'gender']); // no header: the values are all there is
  assert.deepEqual(V.guessColTypes([V.MERGE_FROM], [['a@b.vn']], true), ['skip']);
});

test('a table put into the paste box reads back the same: line breaks, tabs and quotes in cells', () => {
  const rows = [['Họ tên', 'Ghi chú'], ['An', 'dòng 1\ndòng 2'], ['"Bình"', 'a\tb'], ['Cường', 'cao 5"'], ['Dung', '']];
  assert.deepEqual(V.parseDelimited(V.rowsToText(rows)), rows);
  const t = (all) => ({ headers: all[0], rows: all.slice(1) }), r = V.compareTables(t(rows), t(V.parseDelimited(V.rowsToText(rows))), [0], [0]);
  assert.deepEqual([r.onlyA.length, r.onlyB.length], [0, 0]);
});

test('reads an Excel file whose tags carry a namespace prefix', async () => {
  const NS = 'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const buf = zipDeflate({
    'xl/workbook.xml': `<x:workbook ${NS} xmlns:r="r"><x:sheets><x:sheet name="S" sheetId="1" r:id="rId1"/></x:sheets></x:workbook>`,
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/sharedStrings.xml': `<x:sst ${NS}><x:si><x:t>Họ tên</x:t></x:si></x:sst>`,
    'xl/worksheets/sheet1.xml': `<x:worksheet ${NS}><x:sheetData><x:row r="1"><x:c r="A1" t="s"><x:v>0</x:v></x:c></x:row><x:row r="2"><x:c r="A2" t="inlineStr"><x:is><x:t>An</x:t></x:is></x:c></x:row></x:sheetData></x:worksheet>`,
  });
  assert.deepEqual(await V.readXlsx(buf), [['Họ tên'], ['An']]);
});

test('CCCD that lost its leading zeros in Excel: says so and gives the full number', () => {
  const r = V.validateCCCD('30095001234');
  assert.equal(r.status, 'err');
  assert.match(r.msg, /số 0/);
  assert.equal(r.fix, '030095001234');
  assert.equal(V.validateCCCD('1305000001').fix, '001305000001'); // Hà Nội loses two
  assert.equal(V.validateCCCD('99095001234').fix, undefined); // no such province code
  assert.equal(V.validateCCCD('03009500123').fix, undefined); // the zero is there: another digit is missing
});

test('money: a negative amount is not read as a positive one, dropped decimals are said', () => {
  assert.equal(V.parseMoney('-500000'), null);
  assert.equal(V.parseMoney('-500k'), null);
  assert.equal(V.parseMoney('- 500k'), 500000); // a dash that starts a list line
  assert.match(V.moneyNote('-500k'), /âm/);
  assert.match(V.moneyNote('(500.000)'), /âm/);
  assert.match(V.moneyNote('12.345,67'), /phần lẻ/);
  for (const s of ['12.345,00', '1.234.567đ', '2tr5', '1,5 triệu', 'abc']) assert.equal(V.moneyNote(s), '', s);
});

test('an anonymous copy hides names in columns whose header nobody knows', () => {
  const heads = ['Họ và tên', 'Người liên hệ', 'Số con', 'Giới', 'Ghi chú', 'Ghi chú', V.MERGE_FROM];
  const late = Array.from({ length: 40 }, () => ['Nguyễn Văn An', '', '1', 'Nam', '12/05/1995', '1.250.000', 'xa A.xlsx']);
  const rows = [...late, ['Phạm Thị Dung', 'Trần Thị Bình', '2', 'Nữ', 'Lê Văn Cường', 'Đỗ Thị Giang', 'xa B.xlsx']]; // names after row 30
  const types = ['name', 'skip', 'skip', 'gender', 'skip', 'skip', 'skip'];
  const out = V.maskTable(heads, rows, types);
  assert.deepEqual(out.rows[0], ['Nguyễn V. A.', '', '1', 'Nam', '12/05/1995', '1.250.000', 'xa A.xlsx']);
  assert.deepEqual(out.rows[40], ['Phạm T. D.', 'Trần T. B.', '2', 'Nữ', 'Lê V. C.', 'Đỗ T. G.', 'xa B.xlsx']);
  assert.deepEqual(out.asName, [1, 4, 5]);
  const kept = V.maskTable(heads, rows, types, new Set([4])); // the user chose to keep this column, not its namesake
  assert.deepEqual(kept.rows[40].slice(4, 6), ['Lê Văn Cường', 'Đỗ T. G.']);
  assert.deepEqual(kept.asName, [1, 5]);
});

test('a cell with a name and a number or an email hides them all', () => {
  const one = (v, type = 'skip') => V.maskTable(['Liên hệ'], [[v]], [type]).rows[0][0];
  for (const type of ['skip', 'name']) {
    assert.equal(one('0912345678 gọi mẹ', type), '0912***678 G. M.');
    assert.equal(one('030095001234 Nguyễn Văn An', type), '030******234 N. V. A.');
  }
  for (const v of ['an.nguyen@gmail.com Trần Thị Bình 0912345678', 'Trần Thị Bình sinh tháng 5, 0912345678', 'an.nguyen@gmail.com;binh.tran@gmail.com', 'Zalo 0912 345 678, an.nguyen@gmail.com']) {
    for (const out of [one(v), one(v, 'name'), one(v, 'email'), V.maskValue(v, 'auto')]) assert.doesNotMatch(out, /Bình|345|nguyen|tran@/, v + ' -> ' + out);
  }
  assert.equal(V.maskValue('an@gmail.com', 'email'), 'a***@gmail.com');
  assert.doesNotMatch(V.maskValue('12 Lê Lợi, xã An Lão, 0912345678', 'address'), /345/);
});

test('names, numbers and emails glued together without a space are hidden too', () => {
  for (const v of ['an.nguyen@gmail.com/binh.tran@gmail.com', 'an.nguyen@gmail.com|0912345678', 'an.nguyen@gmail.com-binh.tran@gmail.com', 'an.nguyen@gmail.com/TrầnBình gọi', '0912345678-Bình gọi', 'an.nguyen@gmail.com(Bình) gọi']) {
    for (const out of [V.maskTable(['Liên hệ'], [[v]], ['skip']).rows[0][0], V.maskValue(v, 'name'), V.maskValue(v, 'email'), V.maskValue(v, 'auto')]) assert.doesNotMatch(out, /Bình|binh|345|nguyen|tran/i, v + ' -> ' + out);
  }
  assert.doesNotMatch(V.maskValue('Zalo an.nguyen@gmail.com/binh.tran@gmail.com', 'skip'), /nguyen|tran/); // a column the user chose to keep
  assert.equal(V.maskValue('an@so-noi-vu.hanoi.gov.vn', 'email'), 'a***@so-noi-vu.hanoi.gov.vn');
  assert.equal(V.maskValue('Lê Thị Hoàng Yến', 'name'), 'Lê T. H. Y.');
});

test('two pieces of personal data joined by any sign never stay readable', () => {
  const parts = ['an.nguyen@gmail.com', 'binh.tran@hanoi.gov.vn', '0912345678', '030095001234', 'nguyenvanbinh', 'Trần Thị Bình', '38256789']; // the last: a landline without its area code
  const seps = ['', ' ', '/', '|', '-', '.', ',', ';', ':', '_', '+', '(', ')', '<', '>', '"', "'", '=', '*', '#', '&', ' - ', '\n', '\t'];
  const leaks = [];
  for (const a of parts) for (const b of parts) for (const sep of seps) {
    const v = a + sep + b;
    // "…@gmail.com.nguyenvanbinh" and "…@gmail.comnguyenvanbinh" read as one correct address: no rule can tell
    if (a.includes('@') && b === 'nguyenvanbinh' && (sep === '' || sep === '.')) continue;
    const amounts = !/\p{L}/u.test(v) && v.includes('38256789'); // only figures in an unlabelled column: fewer than 9 digits may be an amount, kept on purpose
    const outs = { auto: V.maskValue(v, 'auto'), name: V.maskValue(v, 'name'), email: V.maskValue(v, 'email'), phone: V.maskValue(v, 'phone'), table: amounts ? '' : V.maskTable(['Liên hệ'], [[v]], ['skip']).rows[0][0] };
    for (const [k, out] of Object.entries(outs)) if (/nguyen|tran|binh|Thị|Bình|345|5001|2567/i.test(out)) leaks.push(`${k}: ${JSON.stringify(v)} -> ${out}`);
    const kept = V.maskValue(v, 'skip'); // a column the user chose to keep: its words stay, numbers and emails do not
    if (/an\.nguyen|binh\.tran/i.test(kept)) leaks.push(`skip: ${JSON.stringify(v)} -> ${kept}`);
  }
  assert.deepEqual(leaks, []);
  for (const v of ['an.nguyen/hn@gmail.com', 'an.nguyen(hn)@gmail.com']) assert.doesNotMatch(V.maskValue(v, 'skip'), /nguyen/);
});

test('an address split by dashes or semicolons is read like one split by commas', () => {
  assert.equal(V.normalizeAddress('Xã An Hòa - H. An Dương - TP. Hải Phòng'), 'xã An Hòa - huyện An Dương - thành phố Hải Phòng');
  assert.equal(V.normalizeAddress('thôn 2; X. An Lão; H. An Lão; T. An Giang'), 'thôn 2; xã An Lão; huyện An Lão; tỉnh An Giang');
  assert.equal(V.normalizeAddress('12-14 Lê Lợi , P. 5,, Q. 3'), '12-14 Lê Lợi, phường 5, quận 3');
  assert.equal(V.normalizeAddress('số 5 Lê H. Phong - P. 1'), 'số 5 Lê H. Phong - phường 1');
});

test('a commune named Hội … after any office of a commune keeps its capital', () => {
  assert.equal(V.orgCase('ĐẢNG ỦY XÃ HỘI HỢP'), 'Đảng ủy xã Hội Hợp');
  assert.equal(V.orgCase('trạm y tế xã hội an'), 'Trạm y tế xã Hội An');
  assert.equal(V.orgCase('ỦY BAN MẶT TRẬN TỔ QUỐC XÃ HỘI SƠN'), 'Ủy ban mặt trận tổ quốc xã Hội Sơn');
  assert.equal(V.orgCase('hội nông dân xã hội sơn'), 'Hội nông dân xã Hội Sơn');
  assert.equal(V.orgCase('phòng văn hóa xã hội phường hồng bàng'), 'Phòng văn hóa xã hội phường Hồng Bàng');
});

test('an .xlsx with prefixed tags opens whatever other names it declares first', async () => {
  const enc = new TextEncoder(), main = 'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', x14 = 'xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main"';
  for (const ns of [`${main} ${x14}`, `${x14} ${main}`]) {
    const zip = V.zipStore([
      ['xl/workbook.xml', `<x:workbook ${ns} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><x:sheets><x:sheet name="A" sheetId="1" r:id="rId1"/></x:sheets></x:workbook>`],
      ['xl/_rels/workbook.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'],
      ['xl/worksheets/sheet1.xml', `<x:worksheet ${ns}><x:sheetData><x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t>Tên</x:t></x:is></x:c><x:c r="B1"><x:v>5</x:v></x:c></x:row></x:sheetData></x:worksheet>`],
    ].map(([name, xml]) => ({ name, data: enc.encode(xml) })));
    assert.deepEqual(await V.readXlsx(zip.arrayBuffer ? new Uint8Array(await zip.arrayBuffer()) : zip), [['Tên', '5']]);
  }
});

test('a name typed into a phone or gender column is hidden in the anonymous copy', () => {
  const one = (v, type) => V.maskTable(['Cột'], [[v]], [type]).rows[0][0];
  assert.equal(one('Trần Thị Bình', 'phone'), 'Trần T. B.');
  assert.equal(one('0912 345 678', 'phone'), '0912***678');
  assert.equal(one('+84912345678', 'phone'), '0912***678');
  assert.doesNotMatch(one('0912345678 (Trần Thị Bình)', 'phone'), /Bình|345/);
  assert.equal(one('Trần Thị Bình', 'gender'), 'Trần T. B.');
  for (const v of ['Nam', 'nữ', '1', '']) assert.equal(one(v, 'gender'), v);
});

test('a bare number in the gender column is hidden, whatever its length', () => {
  const one = (v) => V.maskTable(['Giới tính'], [[v]], ['gender']).rows[0][0];
  for (const v of ['38256789', '3825 6789', '0912345678', '030095001234', '12/05/1995']) assert.doesNotMatch(one(v), /\d.*\d.*\d/, v + ' -> ' + one(v));
  for (const v of ['Nam', 'nữ', '1', '0', '']) assert.equal(one(v), v);
});

test('a given name in front of a number or other words is not kept as a surname', () => {
  const m = (v) => V.maskValue(v, 'name');
  for (const v of ['Bình 0912345678', 'Bình gọi 0912345678', 'Mai 0912345678', 'Mai (0912345678)', 'Mai - 0912345678', 'Bình (vợ)', 'Hoa gọi lại', 'Quang nhà bên']) assert.doesNotMatch(m(v), /Bình|Mai|Hoa|Quang|345/, v + ' -> ' + m(v));
  assert.equal(m('Mai Văn Nam'), 'Mai V. N.');
  assert.equal(m('Lê Bình, 0912345678'), 'Lê B. 0.');
  assert.equal(m('Nguyen Van An'), 'Nguyen V. A.');
  assert.equal(m('NGUYỄN VĂN AN'.normalize('NFD')).normalize('NFC'), 'Nguyễn V. A.');
  assert.equal(m('Tôn Nữ Thị Ninh'), 'Tôn Nữ T. N.');
});

test('one old-font name alone is recognised when its letters make no Vietnamese syllable', () => {
  const pairs = { 'Bïi Minh An': 'Bùi Minh An', 'Khæng Kim Lan': 'Khổng Kim Lan', 'Vâ Minh An': 'Võ Minh An', 'Döông Minh An': 'Dương Minh An', 'Tröông Kim An': 'Trương Kim An', 'Höông': 'Hương', 'Trònh Minh Lan': 'Trịnh Minh Lan', 'Hoà Thò Lan': 'Hồ Thị Lan' };
  for (const [old, right] of Object.entries(pairs)) assert.equal(V.fixLegacy(old).text, right);
  // correct Unicode that only looks odd: foreign and minority names, misplaced tone marks, place names
  for (const s of ['Müller', 'José', 'Björn', 'Zoë', 'Niê Y Blô', 'Ea Sùp', 'Krông Pa', 'Buôn Hô', 'Voòng A Sáng', 'Hòang Lan', 'Tôan', 'Qúy', 'Gía', 'xoóng', 'Pô Kô', 'Mêhicô', 'thò tay', 'VÂN ANH', 'Yên Bái', 'Quý', 'Ngoéo'])
    assert.equal(V.fixLegacy(s).text, s);
});

test('a lone name that could be VNI is left alone but pointed out', () => {
  assert.deepEqual(V.fixLegacy('Hoà Minh An'), { kind: 'unicode', text: 'Hoà Minh An', maybe: 'Hồ Minh An' });
  assert.equal(V.fixLegacy('Hoà Minh An', 'vni').text, 'Hồ Minh An');
  for (const s of ['Hoàng Minh An', 'Lê Khoá', 'Nguyễn Văn Hoà', 'xã Hoà Bình', 'Hoà giải ở cơ sở']) assert.equal(V.fixLegacy(s).maybe, undefined, s);
});
