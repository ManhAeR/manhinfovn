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

test('.xlsx from other programs: an empty shared text, a style without a number format, formatCode before numFmtId', async () => {
  const file = V.zipStore(Object.entries({
    'xl/workbook.xml': '<workbook><sheets><sheet name="A" sheetId="1" r:id="r1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst><si><t>Họ tên</t></si><si/><si xml:space="preserve"><t>Lê An</t></si><si><t>Hải Phòng</t></si></sst>',
    'xl/styles.xml': '<styleSheet><numFmts count="1"><numFmt formatCode="dd/mm/yyyy" numFmtId="164"/></numFmts><cellXfs count="4"><xf fontId="0"/><xf numFmtId="0"/><xf numFmtId="14"></xf><xf numFmtId="164"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c></row><row r="2"><c r="A2" s="1"><v>45000</v></c><c r="B2" s="2"><v>45000</v></c><c r="C2" s="3"><v>45000</v></c><c r="D2" s="0"><v>45000</v></c></row></sheetData></worksheet>',
  }).map(([name, t]) => ({ name, data: Buffer.from(t) })));
  assert.deepEqual(await V.readXlsx(file), [['Họ tên', '', 'Lê An', 'Hải Phòng'], ['45000', '15/03/2023', '15/03/2023', '45000']]);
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
  assert.equal(V.titleCaseVN('nguyễn thị lan (hoa)'), 'Nguyễn Thị Lan (Hoa)'); // the first letter, not the bracket
  assert.equal(V.normalizeAddress('số 5 Lê Lợi (Hồng Bàng), Hải Phòng'), 'số 5 Lê Lợi (Hồng Bàng), Hải Phòng');
  assert.equal(V.titleCaseVN('tổ 2b'), 'Tổ 2b');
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

test('signs and foreign names in correct text are not taken for an old font', () => {
  for (const s of ['30 × 40 cm', '10×20', '© 2026 An', '«Lan»', 'Nam · Lan', '5 µm', '1½ kg', '§ 5', 'Vinamilk®', 'Hoà Hoàng 3 × 4', 'Cá 3 × 4', 'Bé 2 × 3 m', 'Má «A»', 'François', 'Françoise Gonçalves', 'España', 'Muñoz', 'ESPAÑA', 'Haïti', 'Strauß', 'Ørsted', 'Österreich'])
    assert.equal(V.fixLegacy(s).text, s);
  assert.deepEqual(V.fixLegacyLines(['30 × 40 cm', 'Hoàng', 'François']).map(x => x.text), ['30 × 40 cm', 'Hoàng', 'François']);
  // abbreviations that are no syllable are still old fonts
  const old = { '§/c: 12': 'Đ/c: 12', '§T 0912': 'ĐT 0912', 'Q§-UBND': 'QĐ-UBND', 'N§-CP': 'NĐ-CP', 'Ñ/c: 12': 'Đ/c: 12', 'QÑ-UBND': 'QĐ-UBND', '¸o': 'áo', 'tÊn': 'tấn', '®Êt': 'đất', 'Ñaát': 'Đất', '®·': 'đã', 'ôû': 'ở', '500.000 ®': '500.000 đ', 'CHÆ DOØNG LOÃI': 'CHỈ DÒNG LỖI' };
  for (const [a, b] of Object.entries(old)) assert.equal(V.fixLegacy(a).text, b);
});

test('column types by header: names of things and amounts are not people, codes or dates', () => {
  const want = {
    'Tên đơn vị': 'skip', 'Tên cơ quan ban hành': 'skip', 'Tên trường': 'skip', 'Tên hàng hóa': 'skip', 'Tên công ty': 'skip', 'Tên khách hàng': 'name', 'Tên chủ hộ': 'name', 'Họ tên trưởng đơn vị': 'name', 'Tên lớp trưởng': 'name', 'Tên trưởng phòng': 'name',
    'Mức đóng BHXH': 'skip', 'Tiền lương đóng bảo hiểm': 'skip', 'Số tháng đóng BHXH': 'skip', 'Thời gian đóng BHXH': 'skip', 'Số thẻ bảo hiểm y tế': 'skip', 'Số sổ BHXH': 'bhxh',
    'Số ngày nghỉ': 'skip', 'Ngày nghỉ việc': 'date', 'Ngày công': 'skip', 'Ngày làm việc trong tháng': 'skip', 'Ngày công nhận': 'date', 'Số điện thoại': 'phone',
  };
  assert.deepEqual(Object.fromEntries(Object.keys(want).map(h => [h, V.guessColType(h)])), want);
  // no suggestion rewrites a school or an office, and the anonymous copy still hides a name written in such a column
  const head = ['STT', 'Tên đơn vị'], rows = [['1', 'Trường THCS Lê Lợi'], ['2', 'Nguyễn Văn An']], types = V.guessColTypes(head, rows, true);
  assert.ok(V.validateTable(head, rows, types).cells.flat().every(c => !c || !c.fix));
  assert.equal(V.maskTable(head, rows, types).rows[1][1], 'Nguyễn V. A.');
});

test('a birth column may hold only the year', () => {
  const head = ['Năm sinh', 'Số CCCD', 'Ngày cấp'], types = head.map(V.guessColType), now = new Date(2026, 0, 1);
  const check = (year) => V.validateTable(head, [[year, '030060001234', '15/08/2021']], types).rowIssues[0];
  assert.deepEqual(types, ['date', 'cccd', 'date']);
  assert.deepEqual(check('1960'), []);
  assert.deepEqual(check('1961'), ['CCCD ghi năm sinh 1960, cột ngày sinh là 1961']);
  for (const x of ['196', '0960', '2999']) assert.equal(check(x).length, 1, x);
  assert.equal(V.validateTable(head, [['1960', '030060001234', '2021']], types).rowIssues[0].length, 1); // an issue date needs its day
  const st = V.tableStats([['1960', '', ''], ['12/05/1995', '', '']], types, now, head);
  assert.deepEqual([st.noAge, st.yearOnly], [0, 1]);
  assert.equal(st.ages.find(a => a.label === '60–79 tuổi').count, 1);
});

test('a ward and a district written as P5, Q3 are read like P.5, Q.3', () => {
  assert.equal(V.normalizeAddress('12 Lê Lợi, P5, Q3, TPHCM'), '12 Lê Lợi, phường 5, quận 3, Thành phố Hồ Chí Minh');
  assert.equal(V.normalizeAddress('12 Lê Lợi, p 12, q10'), '12 Lê Lợi, phường 12, quận 10');
  assert.equal(V.normalizeAddress('12 Lê Lợi, P5 Q3'), '12 Lê Lợi, phường 5 quận 3');
  assert.equal(V.validateByType('12 Lê Lợi, P5, Q3, TPHCM', 'address').status, 'warn');
  assert.equal(V.normalizeAddress('P501 nhà A2, phường Láng'), 'P501 Nhà A2, phường Láng');
});

test('citations: numbers without a year, and TTg keeps its small g', () => {
  const full = V.normalizeCitation('qđ 15/qđ-ubnd ngày 1/2/2026 của UBND xã An Lão về việc khen thưởng');
  assert.deepEqual(full, { text: 'Quyết định số 15/QĐ-UBND ngày 01 tháng 02 năm 2026 của UBND xã An Lão về việc khen thưởng', notes: [] });
  assert.equal(V.normalizeCitation('công văn 123/ubnd-vp ngày 5/3/2026').text, 'Công văn số 123/UBND-VP ngày 05 tháng 3 năm 2026');
  assert.equal(V.normalizeCitation('tờ trình số 7/ttr-snv').text, 'Tờ trình số 7/TTr-SNV');
  assert.equal(V.normalizeCitation('quyết định 19/2025/qđ-ttg').text, 'Quyết định số 19/2025/QĐ-TTg');
  assert.equal(V.normalizeCitation('Quyết định 749/QĐ-TTg').text, 'Quyết định số 749/QĐ-TTg');
  assert.match(V.normalizeCitation('họp ngày 5/3-2026 về việc A').notes[0], /Không thấy số/);
});

test('an email with accented letters is pointed out', () => {
  for (const x of ['nguyễn@gmail.com', 'an@đơnvị.vn']) assert.equal(V.validateByType(x, 'email').status, 'warn', x);
  assert.equal(V.validateByType('an.nguyen@gmail.com', 'email').status, 'ok');
});

test('a ward is looked up in the list of its own province, with or without its level', () => {
  const list = [{ provinceCode: '01', name: 'Ba Đình' }, { provinceCode: '31', name: 'Xã An Lão' }];
  const said = (addr, l = list) => V.checkAddress(addr, l).filter(w => w.startsWith('Không thấy'));
  assert.deepEqual(said('phường Ba Đình, Hà Nội'), []);
  assert.deepEqual(said('xã An Lão, Hải Phòng'), []);
  assert.equal(said('xã An Lão, Hà Nội').length, 1);
  assert.deepEqual(said('xã An Lão, Cà Mau'), []); // no ward of that province in the list: nothing to say
  assert.equal(said('phường Ba Đình, Hà Nội', [{ provinceCode: '01', name: 'Phường Láng' }]).length, 1); // another list is not mixed up with the first
});

test('a header that says what it holds is never overruled by its values, and codes must be real ones', () => {
  const type = (head, ...vals) => V.guessColTypes([head], vals.map(v => [v]), true)[0];
  for (const h of ['Số thẻ BHYT', 'Số thẻ bảo hiểm y tế', 'Tiền thuế', 'Số tài khoản']) assert.equal(type(h, '0912345678', '0100109106', '1250000000'), 'skip', h);
  assert.equal(type('Doanh thu', '1250000000', '2350000000', '3150000000'), 'skip');
  assert.equal(type('Mã hồ sơ', '1234567890', '1234567891', '1234567892'), 'skip');
  assert.equal(type('Số giấy tờ', '030095001234', '001305000001', '999999999999'), 'cccd');
  assert.equal(type('Mã DN', '0100109106', '0100109106-001', '0100109109'), 'mst');
  assert.equal(type('Liên hệ', '0912345678', '0987654321', '0123456789'), 'phone');
  assert.equal(type('Thời gian', '12/05/2025', '13/05/2025'), 'date');
  assert.equal(type('Thời gian đóng BHXH', '5 năm 3 tháng', '2 năm'), 'skip');
  assert.equal(V.guessColTypes(['Cột 1'], [['999999999999']], false)[0], 'cccd'); // no header: a wrong number must still be shown
  assert.equal(V.guessColType('Ngày cấp thẻ BHYT'), 'date');
  assert.equal(V.guessColType('Mã số BHXH/BHYT'), 'bhxh');
  assert.deepEqual(['Tên bạn', 'Tên ban', 'Tên trường bạn học'].map(V.guessColType), ['name', 'skip', 'skip']);
});

test('only a birth column may hold a bare year', () => {
  const check = (head, v, type = 'date') => V.validateTable([head], [[v]], [type]).cells[0][0].status;
  assert.deepEqual([check('Ngày họp', '2025'), check('Ngày sinh', '1960'), check('Sinh năm', '1960'), check('Cột 1', '1960')], ['err', 'ok', 'ok', 'ok']);
  const head = ['Ngày họp', 'Số CCCD'], rows = [['2025', '030060001234']], types = ['date', 'cccd'];
  assert.deepEqual(V.validateTable(head, rows, types).rowIssues[0].filter(x => /năm sinh/.test(x)), []);
  assert.equal(V.tableStats(rows, types, new Date(2026, 0, 1), head).yearOnly, 0);
});

test('citations: Party numbers, short symbols and stray spaces', () => {
  const want = {
    'nghị quyết 27-nq/tw ngày 9/11/2022 của Ban Chấp hành Trung ương về nhà nước pháp quyền': 'Nghị quyết số 27-NQ/TW ngày 09 tháng 11 năm 2022 của Ban Chấp hành Trung ương về nhà nước pháp quyền',
    'quyết định 22-qđ/tw': 'Quyết định số 22-QĐ/TW',
    'kết luận 12-kl/tw': 'Kết luận số 12-KL/TW',
    'công văn 15/ubnd': 'Công văn số 15/UBND',
    'Quyết định số 15/QĐ- UBND': 'Quyết định số 15/QĐ-UBND',
    'nghị định 30/2020/nđ - cp': 'Nghị định số 30/2020/NĐ-CP',
    'thông tư 5/2020/TTLT - BTC - BNV': 'Thông tư số 5/2020/TTLT-BTC-BNV',
    'Nghị định 30/2020/NĐ-CP - về công tác văn thư': 'Nghị định số 30/2020/NĐ-CP - về công tác văn thư',
    'Quyết định số 15/QĐ-UBND - về việc A': 'Quyết định số 15/QĐ-UBND - về việc A',
    'mức 100/người - về việc A': 'Mức 100/người - về việc A',
    'lớp 12-a/b': 'Lớp 12-a/b',
    'mức 3/tháng-người': 'Mức 3/tháng-người',
    '15/sgdđt-vp': '15/SGDĐT-VP',
  };
  for (const [a, b] of Object.entries(want)) assert.equal(V.normalizeCitation(a).text, b);
  for (const a of ['Nghị quyết 27-NQ/TW', 'Công văn 15/UBND']) assert.ok(V.normalizeCitation(a).notes.every(n => !/Không thấy số/.test(n)), a);
  for (const a of ['mức 100/người', 'lớp 12-a/b', 'họp ngày 5/3-2026']) assert.match(V.normalizeCitation(a).notes[0], /Không thấy số/);
});

test('columns of a second list are matched by name, whatever their order', () => {
  assert.deepEqual(V.matchColumns(['Họ tên', 'CCCD'], ['cccd', 'Ghi chú', 'Họ  Tên']), [2, 0]);
  assert.deepEqual(V.matchColumns(['Tên', 'Tên', 'SĐT'], ['Tên', 'Tên']), [0, 1, -1]);
});

test('a very long cell is masked quickly and as before', () => {
  const t = performance.now();
  V.maskValue('x'.repeat(50000), 'skip');
  assert.ok(performance.now() - t < 1000);
  assert.equal(V.maskValue('a,an@b.vn;binh.tran@c.vn d@@e', 'skip'), 'a,a***@b.vn;b***@c.vn d***@@e');
});

test('rows with nothing to compare are never duplicates of each other', () => {
  assert.deepEqual(V.dedupe(['an', '', 'an', '', ' | ', ' | '], k => k), [[0, 2], [1], [3], [4], [5]]);
  assert.deepEqual(V.dedupe(['an | ', 'an | ', ' | '], k => k), [[0, 1], [2]]); // one empty column out of two still compares
});

test('row numbers count the empty lines, and an empty first line does not hide the separator', () => {
  const at = [];
  assert.deepEqual(V.parseDelimited('\nTên,CCCD\n\nAn,1\r\n"Bình\nLê",2\n\nCường,3', null, at), [['Tên', 'CCCD'], ['An', '1'], ['Bình\nLê', '2'], ['Cường', '3']]);
  assert.deepEqual(at, [2, 4, 5, 7]);
  assert.deepEqual(V.parseDelimited('\n\tCCCD\nAn\t1')[0], ['', 'CCCD']);
});

test('a "Tên …" column holds people only when its header says so', () => {
  const name = ['Tên', 'Tên con', 'Tên cha', 'Tên vợ/chồng', 'Tên người nhận', 'Tên chủ tài khoản', 'Tên thật', 'Tên bạn', 'Tên bố', 'Tên ông/bà', 'Tên (chữ in hoa)', 'Tên 1', 'Tên học viên', 'Tên bệnh nhân', 'Tên giám đốc', 'Tên lớp trưởng',
    'Họ, chữ đệm, tên khai sinh', 'Họ, chữ đệm và tên', 'Họ đệm tên', 'Tên nhân viên', 'Ten con', 'Ten nguoi nhan', 'ten hoc sinh', 'Tên đệm', 'Họ tên', 'Full name'];
  const skip = ['Tên thuốc', 'Tên thiết bị', 'Tên máy', 'Tên vật liệu', 'Tên đăng nhập', 'Tên ngân hàng', 'Tên thôn', 'Tên đường', 'Tên bệnh', 'Tên hồ sơ', 'Tên bộ', 'Tên ảnh', 'Tên con dấu', 'Tên chủ đề', 'Tên chi nhánh', 'Tên bản', 'Ten truong', 'Ten thuoc', 'Tên viết tắt'];
  for (const h of name) assert.equal(V.guessColType(h), 'name', h);
  for (const h of skip) assert.equal(V.guessColType(h), 'skip', h);
  assert.equal(V.guessColType('Quê quán (ghi tên xã, tỉnh)'), 'address');
  const head = ['Tên thiết bị'], rows = [['Laptop DELL XPS'], ['Nguyễn Văn An']], types = V.guessColTypes(head, rows, true);
  assert.ok(V.validateTable(head, rows, types).cells.flat().every(c => !c || !c.fix));
  assert.equal(V.maskTable(head, rows, types).rows[1][0], 'Nguyễn V. A.'); // still hidden in the anonymous copy
});

test('an address already written right is left alone', () => {
  for (const a of ['Số nhà 5, đường Trần Phú, phường Hà Đông, Hà Nội', 'Số nhà 12 ngõ 5 phố Huế, phường Hai Bà Trưng, Hà Nội', 'Khu phố số 3, phường An Khánh, Hồ Chí Minh', 'Căn hộ số 501, tòa nhà A1, phường Láng, Hà Nội',
    'Tiểu khu 5, xã Mộc Châu, Sơn La', 'Quốc lộ 1A, xã An Lão, Hải Phòng', 'Khu tập thể Kim Liên, phường Kim Liên, Hà Nội', 'Chung cư Hồ Gươm, phường Hà Đông, Hà Nội', 'Tỉnh lộ 8, xã Củ Chi, Thành phố Hồ Chí Minh',
    'Tổ 5, khu vực 3, phường Cái Răng, Cần Thơ', 'Đường tỉnh 354, xã An Lão, Hải Phòng', 'Đường số 5, phường An Phú, Hồ Chí Minh', 'Đội 5 thôn Đoài, xã Thư Lâm, Hà Nội', '12 Đội Cấn, phường Ba Đình, Hà Nội', '5 đường Tỉnh Đội, phường An Biên, Hải Phòng']) {
    assert.equal(V.validateByType(a, 'address').fix, null, a);
  }
  assert.equal(V.normalizeAddress('SỐ NHÀ 12B ĐƯỜNG LÊ LỢI'), 'số nhà 12B đường Lê Lợi');
  assert.equal(V.normalizeAddress('đường quốc lộ 1a, tổ 5 khu 2'), 'đường quốc lộ 1A, tổ 5 khu 2');
  assert.equal(V.convertAddress('Huyện lộ 5, xã An Lão, huyện An Lão, thành phố Hải Phòng').text, 'Huyện lộ 5, xã An Lão, thành phố Hải Phòng');
});

test('comparing two tables: columns of the same name pair up in order, rows without a key are reported', () => {
  const t = (...rows) => ({ headers: ['CCCD', 'Ghi chú', 'Ghi chú'], rows });
  assert.deepEqual(V.compareTables(t(['1', 'a', 'b']), t(['1', 'a', 'b']), [0], [0]).both[0].diffs, []);
  const r = V.compareTables(t(['1', 'a', 'b'], ['', 'c', 'd']), t([' ', 'x', 'y'], ['1', 'a', 'z']), [0], [0]);
  assert.deepEqual(r.both[0].diffs.map(d => [d.x, d.y, d.from, d.to]), [[2, 2, 'b', 'z']]);
  assert.deepEqual([r.noKeyA, r.noKeyB, r.onlyA, r.onlyB, r.bCol], [[1], [0], [], [], [0, 1, 2]]);
});

test('dates with a weekday, the word "ngày" or a full stop are read', () => {
  for (const s of ['ngày 5/3/2026', 'Ngày 05/03/2026', 'NGÀY: 5-3-2026', '05/03/2026.', 'thứ Hai, 5/3/2026', 'Thứ 5 ngày 5/3/2026', 'chủ nhật, ngày 5 tháng 3 năm 2026', '5 tháng 3/2026', 'ngày 2026-03-05']) {
    const d = V.parseVNDate(s);
    assert.deepEqual([d.y, d.m, d.d], [2026, 3, 5], s);
  }
  for (const s of ['3 tháng 2025', 'ngày', 'thứ Hai']) assert.match(V.parseVNDate(s).err, /Không đọc được/, s);
});

test('the area code of a landline has four digits outside Hà Nội and Hồ Chí Minh', () => {
  const code = (s) => V.validateByType(s, 'phone').msg;
  assert.match(code('0225 3123456'), /mã vùng 0225$/);
  assert.match(code('024 3734 5678'), /mã vùng 024$/);
  assert.match(code('02838212345'), /mã vùng 028$/);
});

test('an English "… name" column holds people only when its header says so', () => {
  for (const h of ['Name', 'Full name', 'FullName', 'first_name', 'Last Name', 'Surname', 'Student name', 'Name *', 'Employee Name (VN)', 'STT/Name']) assert.equal(V.guessColType(h), 'name', h);
  for (const h of ['Company name', 'Username', 'File name', 'Filename', 'Product name', 'Bank name']) assert.equal(V.guessColType(h), 'skip', h);
});

test('a note that starts with a date is no date: nothing after the date may be lost', () => {
  const notes = [['Ngày 5/3/2026 đã nộp hồ sơ, thiếu ảnh'], ['Ngày 6 tháng 3 năm 2026 bổ sung ảnh'], ['đã trả ngày 7 tháng 3 năm 2026']];
  assert.deepEqual(V.guessColTypes(['Ghi chú'], notes, true), ['skip']);
  assert.deepEqual(V.guessColTypes(['Lịch hẹn'], [['ngày 5/3/2026'], ['ngày 6 tháng 3 năm 2026']], true), ['date']);
  const lines = ['Ngày 5/3/2026 họp giao ban', 'thứ Hai, 5/3/2026 trực', 'ngày 5/3/2026 đến 7/3/2026', '5/3/2026 đến 7/3/2026', '2026-03-05 họp', 'ngày 5 tháng 3 năm 2026 họp'];
  for (const s of lines) assert.match(V.parseVNDate(s).err || '', /Không đọc được/, s);
  assert.deepEqual(V.runPipeline(lines, { date: true }).lines, lines);
  for (const s of ['5/3/2026 08:30', '5/3/2026 8:30:00 SA', '5/3/2026 8h30', 'ngày 5/3/2026 8 giờ 30 phút', '2026-03-05T08:30:00.000Z', '2026-03-05 00:00:00', '2026-03-05T08:30:00+07:00', 'ngày 5 tháng 3 năm 2026 08:30']) {
    const d = V.parseVNDate(s);
    assert.deepEqual([d.y, d.m, d.d], [2026, 3, 5], s);
  }
});

test('only a bare five-digit number is an Excel day number', () => {
  assert.equal(V.parseVNDate(' 46027 ').kind, 'Số ngày Excel');
  for (const s of ['15000.', '15000,', 'ngày 45000']) assert.match(V.parseVNDate(s).err || '', /Không đọc được/, s);
});

test('districts whose name starts with "Lộ…" are still districts', () => {
  assert.equal(V.convertAddress('xã Tú Đoạn, huyện Lộc Bình, tỉnh Lạng Sơn').text, 'Xã Tú Đoạn, tỉnh Lạng Sơn');
  for (const h of ['Lộc Bình', 'Lộc Hà', 'Lộc Ninh']) assert.match(V.checkAddress(`xã A, huyện ${h}, Lạng Sơn`)[0] || '', /Còn cấp huyện/, h);
  assert.deepEqual(V.checkAddress('huyện lộ 5, xã An Lão, Hải Phòng'), []);
});

test('P12 is a room when the address names its ward, and Q3 a block when it names its district', () => {
  const same = ['P12, chung cư CT5, phường Hoàng Liệt, Hà Nội', 'P5, xã An Lão, Hải Phòng', 'P5, thị trấn An Lão, Hải Phòng', 'Q3, phường 5, quận 10, Thành phố Hồ Chí Minh'];
  for (const a of same) assert.equal(V.normalizeAddress(a), a);
  assert.equal(V.normalizeAddress('P12, P. Hoàng Liệt, Hà Nội'), 'P12, phường Hoàng Liệt, Hà Nội');
  assert.match(V.normalizeAddress('12 Xã Đàn, P5, Q3'), /, phường 5, quận 3$/); // tên đường, không phải cấp xã
  assert.equal(V.normalizeAddress('12 Lê Lợi, P5, thị xã Sơn Tây'), '12 Lê Lợi, phường 5, thị xã Sơn Tây');
});

test('more headers that hold people', () => {
  for (const h of ['Tên KH', 'Tên KH (khách hàng)', 'Tên GV', 'Tên HV', 'Tên đại biểu', 'Tên hành khách', 'Tên lái xe', 'Tên tài xế', 'Tên cổ đông', 'Tên vận động viên', 'Tên VĐV', 'Tên võ sinh', 'Tên chủ sử dụng', 'Tên hộ gia đình', 'Tên gọi khác', 'Ten dai bieu'])
    assert.equal(V.guessColType(h), 'name', h);
  for (const h of ['Tên hồ sơ', 'Tên khóa học', 'Tên khu', 'Tên công viên', 'Tên kho', 'Ten ho so', 'Ten kho']) assert.equal(V.guessColType(h), 'skip', h);
});

test('old fonts: lower-case abbreviations with đ are read too', () => {
  const old = { 's®t 0912345678': 'sđt 0912345678', 'sè s®t': 'số sđt', '15/q®-ubnd': '15/qđ-ubnd', '30/2020/n®-cp': '30/2020/nđ-cp', '500.000 vn®': '500.000 vnđ', 'soá sñt': 'số sđt', '15/qñ-ubnd': '15/qđ-ubnd' };
  for (const [a, b] of Object.entries(old)) assert.equal(V.fixLegacy(a).text, b);
  for (const s of ['Vinamilk®', 'LG® 32 inch', 'Muñoz', 'España', 'Tên ® riêng']) assert.equal(V.fixLegacy(s).text, s);
});

test('citations: a short symbol needs its kind of document before it, spaced symbols are joined to the end', () => {
  const want = {
    'tỷ lệ 3/tt hộ nghèo': 'Tỷ lệ 3/tt hộ nghèo', 'lô 5/ct': 'Lô 5/ct', 'trang 12/bc': 'Trang 12/bc',
    'công văn 15/ubnd': 'Công văn số 15/UBND', 'báo cáo số 12/bc': 'Báo cáo số 12/BC', 'số: 12/bc': 'Số: 12/BC', 'kh 5/kh': 'Kế hoạch số 5/KH',
    'thông tư liên tịch 05/2020/ttlt - btc - bnv': 'Thông tư liên tịch số 05/2020/TTLT-BTC-BNV', 'nghị quyết 12/2024/nq - hđnd - vp': 'Nghị quyết số 12/2024/NQ-HĐND-VP',
    'công văn số 123 /ubnd - vp - th': 'Công văn số 123/UBND-VP-TH', 'văn bản 5/2024/vbhn - bnv': 'Văn bản 5/2024/VBHN-BNV',
    'quyết định 15/qđ-ubnd - cho phép thành lập': 'Quyết định số 15/QĐ-UBND - cho phép thành lập', 'nghị định 30/2020/nđ-cp - về công tác văn thư': 'Nghị định số 30/2020/NĐ-CP - về công tác văn thư',
  };
  for (const [a, b] of Object.entries(want)) assert.equal(V.normalizeCitation(a).text, b);
  assert.match(V.normalizeCitation('trang 12/bc').notes[0], /Không thấy số/);
  assert.ok(V.normalizeCitation('báo cáo số 12/bc').notes.every(n => !/Không thấy số/.test(n)));
});

test('two lists side by side: cells past the header keep a column of their own', () => {
  const r = V.alignColumns(['Tên', 'SĐT'], [['An', '1', 'ghi chú A']], ['SĐT', 'Tên', 'Email'], [['2', 'Bình', 'b@c.vn', 'ghi chú B'], ['3']]);
  assert.deepEqual(r.head, ['Tên', 'SĐT', 'Cột 3', 'Email', 'Cột 4']);
  assert.deepEqual(r.rowsB, [['Bình', '2', '', 'b@c.vn', 'ghi chú B'], ['', '3', '', '', '']]);
  assert.deepEqual(r.at, [1, 0, -1]);
});

test('citations: a subject after a finished symbol stays apart, and a bare fraction is no symbol', () => {
  const want = {
    'Kế hoạch số 12/KH-UBND - PCCC năm 2026': 'Kế hoạch số 12/KH-UBND - PCCC năm 2026',
    'Báo cáo số 45/BC-UBND - CCHC quý I': 'Báo cáo số 45/BC-UBND - CCHC quý I',
    '15/QĐ-UBND - 2024': '15/QĐ-UBND - 2024',
    'nghị định 30/2020/nđ-cp - PCCC': 'Nghị định số 30/2020/NĐ-CP - PCCC',
    'tỷ lệ 20/hs-gv': 'Tỷ lệ 20/hs-gv', 'phòng 3/a-b': 'Phòng 3/a-b', 'trang 12/bc - bảng 3': 'Trang 12/bc - bảng 3',
    'theo 15/qđ-ubnd': 'Theo 15/QĐ-UBND', 'công văn 15/sgdđt-vp': 'Công văn số 15/SGDĐT-VP',
  };
  for (const [a, b] of Object.entries(want)) assert.equal(V.normalizeCitation(a).text, b);
  for (const a of ['tỷ lệ 20/hs-gv', 'phòng 3/a-b']) assert.match(V.normalizeCitation(a).notes[0], /Không thấy số/);
});

test('dates followed by a weekday, a part of the day or "lúc" are read', () => {
  for (const s of ['5/3/2026 (thứ Năm)', '5/3/2026, thứ 5', '5/3/2026 (CN)', '5/3/2026 08:30 sáng', '5/3/2026 lúc 08:30', '5/3/2026 vào lúc 8h30', '5/3/2026 08:30 giờ', '5/3/2026 8 giờ 30 phút sáng', '5/3/2026 chiều', '5/3/2026, 08:30',
    '2026-03-05 08:30:00 UTC', 'ngày 5 tháng 3 năm 2026 lúc 08:30 (thứ Năm)']) {
    const d = V.parseVNDate(s);
    assert.deepEqual([d.y, d.m, d.d], [2026, 3, 5], s);
  }
  for (const s of ['5/3/2026 sáng họp', '5/3/2026 lúc họp', '5/3/2026 thứ Năm trực', '5/3/2026 chiều tối đi Huế']) assert.match(V.parseVNDate(s).err || '', /Không đọc được/, s);
});

test('P12 and Q3 are read as a ward and a district only when they stand alone', () => {
  assert.match(V.normalizeAddress('P12 CT5, Hoàng Liệt, Hà Nội'), /^P12 /);
  assert.match(V.normalizeAddress('P12 chung cư A, Hà Nội'), /^P12 /);
  assert.match(V.normalizeAddress('P12, chung cư CT5, Hoàng Liệt, Hà Nội'), /^P12, /);
  assert.match(V.normalizeAddress('Q3 Tower, 12 Lê Lợi'), /^Q3 /);
  assert.equal(V.normalizeAddress('P5, Q3, TP.HCM'), 'phường 5, quận 3, Thành phố Hồ Chí Minh');
  assert.equal(V.normalizeAddress('P5 Q3 TP.HCM'), 'phường 5 quận 3 thành phố Hồ Chí Minh');
  assert.equal(V.normalizeAddress('12 Lê Lợi, P5 TP.HCM'), '12 Lê Lợi, phường 5 thành phố Hồ Chí Minh');
});

test('"đường huyện", "huyện lộ" and "nhà ở xã hội" are no level of the address: P5, Q3 are still read', () => {
  assert.equal(V.normalizeAddress('12/5 đường huyện 10, P5, Q3'), '12/5 đường huyện 10, phường 5, quận 3');
  assert.equal(V.normalizeAddress('12 huyện lộ 5, P5, Q3'), '12 huyện lộ 5, phường 5, quận 3');
  assert.match(V.normalizeAddress('Chung cư nhà ở xã hội HQC, P5, Q8, TP.HCM'), /, phường 5, quận 8, /);
  assert.match(V.normalizeAddress('Chung cư xã hội, P5, Q8'), /, phường 5, quận 8$/);
  assert.equal(V.normalizeAddress('P12, xã Hội Sơn, Nghệ An'), 'P12, xã Hội Sơn, Nghệ An');
});

test('money: an amount after a unit is added, never read as its decimals', () => {
  const cases = { '5 triệu 30.000': 5030000, '1 triệu 5.000': 1005000, '5 triệu 30,000đ': 5030000, '5 triệu 30000': 5030000, '7 triệu 500.000 đồng': 7500000,
    '1 tỷ 2 trăm triệu': 1200000000, '2 triệu 3 trăm 50 nghìn': 2350000, '1 triệu 500': 1500000, '1 tỷ 2 trăm nghìn': 1000200000, '5 trăm nghìn': 500000, '1 triệu 2 trăm': 1200000, '2tr5.': 2500000, '1 tỷ, 5 triệu': 1005000000,
    '0,125': 0, '0.125': 0, '0,5': 0, '1.234,5': 1234, '500.000.': 500000, '500k': 500000, '12.345,67': 12345 };
  for (const [s, n] of Object.entries(cases)) assert.equal(V.parseMoney(s), n, s);
  for (const s of ['30.000 5 triệu', 'phòng 12 500k', '1.23.456', '1,2,3', '9007199254740993', '99999999999 tỷ']) assert.equal(V.parseMoney(s), null, s);
  assert.equal(V.moneyNote('0,125'), 'Đã bỏ phần lẻ ,125');
  assert.equal(V.moneyNote('abc 5k xyz'), 'Đã bỏ qua chữ: abc xyz');
  assert.match(V.moneyNote('9007199254740993'), /quá lớn/);
  for (const s of ['5 triệu 30.000', '- 500k', '2 triệu 5 trăm nghìn', '1.234.567đ', 'khoảng 5 triệu đồng', '1 tỷ và 5 triệu', '2 triệu rưỡi']) assert.equal(V.moneyNote(s), '', s);
});

test('the same words in two Unicode forms (NFC, NFD) are one value: duplicates, compare, table check', () => {
  const nfc = 'Nguyễn Thị Hường'.normalize('NFC'), nfd = nfc.normalize('NFD');
  assert.notEqual(nfc, nfd);
  assert.equal(V.matchKey(nfd), V.matchKey(nfc));
  assert.equal(V.matchKey(nfd, { caseIns: false }), V.matchKey(nfc, { caseIns: false }));
  const r = V.compareTables({ headers: ['Họ tên'.normalize('NFD'), 'Xã'], rows: [[nfc, 'Đông Hải']] }, { headers: ['Họ tên', 'Xã'], rows: [[nfd, 'Đông Hải'.normalize('NFD')]] }, [0], [0]);
  assert.deepEqual([r.onlyA, r.onlyB, r.both.map(x => x.diffs)], [[], [], [[]]]);
});

test('agency names: district names are capitalised, and capitals already typed are never lost', () => {
  const cases = {
    'ubnd huyện gia lâm': 'Ủy ban nhân dân huyện Gia Lâm', 'ủy ban nhân dân quận hải an': 'Ủy ban nhân dân quận Hải An', 'ubnd thị trấn trâu quỳ': 'Ủy ban nhân dân thị trấn Trâu Quỳ',
    'ubnd xã đặng xá, huyện gia lâm, thành phố hà nội': 'Ủy ban nhân dân xã Đặng Xá, huyện Gia Lâm, thành phố Hà Nội',
    'ubnd xã an lão huyện an lão': 'Ủy ban nhân dân xã An Lão huyện An Lão', 'ỦY BAN NHÂN DÂN HUYỆN GIA LÂM': 'Ủy ban nhân dân huyện Gia Lâm',
    'Ủy Ban Nhân Dân Huyện Gia Lâm': 'Ủy ban nhân dân huyện Gia Lâm', 'Huyện ủy an lão': 'Huyện ủy an lão', 'ban thường vụ huyện ủy': 'Ban thường vụ huyện ủy', 'văn phòng tỉnh ủy': 'Văn phòng tỉnh ủy',
    'CÔNG TY TNHH MINH PHÁT': 'Công ty TNHH minh phát', 'BAN CHỈ HUY QUÂN SỰ HUYỆN AN LÃO': 'Ban chỉ huy quân sự huyện An Lão',
  };
  for (const [s, want] of Object.entries(cases)) { assert.equal(V.orgCase(s), want, s); assert.equal(V.orgCase(s.normalize('NFD')), want, s + ' NFD'); }
  for (const s of ['Ủy ban nhân dân huyện Gia Lâm', 'Ủy ban nhân dân quận Hải An', 'Ủy ban nhân dân thị xã Sơn Tây', 'Ủy ban nhân dân thị trấn Trâu Quỳ', 'Sở Du lịch Hải Phòng', 'Công ty TNHH Minh Phát',
    'Sở Lao động - Thương binh và Xã hội', 'Trường Tiểu học Kim Đồng', 'Trung tâm Y tế huyện An Lão', 'Công an Thành phố Hải Phòng'.replace('Thành', 'thành')]) assert.equal(V.orgCase(s), s);
  assert.ok(V.orgDoubt('CÔNG TY TNHH MINH PHÁT') && !V.orgDoubt('ỦY BAN NHÂN DÂN HUYỆN GIA LÂM') && !V.orgDoubt('Công ty TNHH Minh Phát'));
});

test('dates: ddmmyyyy without separators; a month-first date is read and named as such', () => {
  const read = (s, amb) => { const d = V.parseVNDate(s, amb); return d.ok ? [V.formatVNDate(d.y, d.m, d.d), d.kind] : d.err; };
  assert.deepEqual(read('31122026'), ['31/12/2026', 'DDMMYYYY']);
  assert.deepEqual(read('05032026'), ['05/03/2026', 'DDMMYYYY']);
  assert.equal(read('31129999')[1], 'DDMMYYYY'); // "no end date" on papers
  assert.deepEqual(read('20261231'), ['31/12/2026', 'YYYYMMDD']);
  assert.deepEqual(read('20101112'), ['12/11/2010', 'YYYYMMDD']);
  assert.match(read('29022025'), /29\/2\/2025/);
  assert.match(read('31312026'), /31\/31\/2026/);
  assert.deepEqual(read('12/25/2026'), ['25/12/2026', 'Số (tháng trước, đã đảo)']);
  assert.deepEqual(read('25/12/2026'), ['25/12/2026', 'Số (ngày trước)']);
  assert.deepEqual(read('3/4/2026'), ['03/04/2026', 'Số (ngày trước)']);
  assert.deepEqual(read('3/4/2026', 'MDY'), ['04/03/2026', 'Số (tháng trước)']);
  assert.equal(V.validateTable(['Ngày sinh'], [['12/25/1995']], ['date']).cells[0][0].status, 'warn'); // read, but the user should look
});

test('phone: 1800 and 1900 service numbers are valid', () => {
  for (const s of ['19001234', '1800 1234', '1900.545.415', '19006035']) assert.equal(V.validateTable(['SĐT'], [[s]], ['phone']).cells[0][0].status, 'ok', s);
  for (const s of ['1900', '19001', '190012', '1700 1234', '190012345']) assert.equal(V.validateTable(['SĐT'], [[s]], ['phone']).cells[0][0].status, 'err', s);
});
