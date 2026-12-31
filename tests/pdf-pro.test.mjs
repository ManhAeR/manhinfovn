// Tests for the pure helpers of PDF Pro (public/js/pdf-pro.js, region "pdf-helpers"). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const src = readFileSync(new URL('../public/js/pdf-pro.js', import.meta.url), 'utf8');
const region = src.match(/\/\/ #region pdf-helpers[\s\S]*?\/\/ #endregion pdf-helpers/);
assert.ok(region, 'pdf-helpers region not found in pdf-pro.js');
const { pdfSealPages, pdfHalfSize, pdfParseRanges, pdfToPageSpace, pdfVisualSize, pdfImagePageSize, pdfNupPlacement, pdfPresetMap, pdfPagesToEmbed, pdfRotateSplit, pdfMergeMarks, pdfSqueezeNext, PDF_SQUEEZE, pdfCopyRounds, pdfScaledRect, pdfVisibleBox, pdfFitToA4, pdfSheetNumber } =
  new Function(region[0] + '\nreturn { pdfSealPages, pdfHalfSize, pdfParseRanges, pdfToPageSpace, pdfVisualSize, pdfImagePageSize, pdfNupPlacement, pdfPresetMap, pdfPagesToEmbed, pdfRotateSplit, pdfMergeMarks, pdfSqueezeNext, PDF_SQUEEZE, pdfCopyRounds, pdfScaledRect, pdfVisibleBox, pdfFitToA4, pdfSheetNumber };')();

test('page ranges: open end, single pages; what is not a page of the file is named, never skipped quietly', () => {
  assert.deepEqual(pdfParseRanges('1-3, 4-6, 7-', 10), { ranges: [[1, 3], [4, 6], [7, 10]], bad: [] });
  assert.deepEqual(pdfParseRanges('2,5, 8 - 10', 10).ranges, [[2, 2], [5, 5], [8, 10]]);
  assert.deepEqual(pdfParseRanges('1-3, abc', 10), { ranges: [[1, 3]], bad: ['abc'] });
  assert.deepEqual(pdfParseRanges('8-20, 0-2, 5-3, 11, 11-, -4, 3-x', 10), { ranges: [], bad: ['8-20', '0-2', '5-3', '11', '11-', '-4', '3-x'] });
  assert.deepEqual(pdfParseRanges('', 10), { ranges: [], bad: [] });
});

// where a page-space point ends up on screen, per the PDF spec (/Rotate turns the page clockwise)
function toScreen(r, box, ux, uy) {
  const x = ux - box.x, y = uy - box.y;
  if (r === 90) return [y, box.width - x];
  if (r === 180) return [box.width - x, box.height - y];
  if (r === 270) return [box.height - y, x];
  return [x, y];
}

test('a point placed for the reader lands there on every page rotation', () => {
  const box = { x: 10, y: 20, width: 595, height: 842 };
  for (const r of [0, 90, 180, 270, -90, 450]) {
    const norm = ((r % 360) + 360) % 360;
    const [W, H] = pdfVisualSize(r, box);
    assert.deepEqual([W, H], norm % 180 ? [842, 595] : [595, 842], `size at ${r}`);
    for (const [vx, vy] of [[0, 0], [W - 30, 20], [W / 2, H - 28], [12.5, 400]]) {
      const at = pdfToPageSpace(r, box, vx, vy, 45);
      const [sx, sy] = toScreen(norm, box, at.x, at.y);
      assert.ok(Math.abs(sx - vx) < 1e-9 && Math.abs(sy - vy) < 1e-9, `rotation ${r}: (${vx}, ${vy}) went to (${sx}, ${sy})`);
      // text turned by at.rotate in page space shows at 45° (counter-clockwise) to the reader
      assert.equal(((at.rotate - norm - 45) % 360 + 360) % 360, 0);
    }
  }
});

test('image page size: A4 by orientation, or the picture size plus margins', () => {
  assert.deepEqual(pdfImagePageSize('a4-auto', 1000, 800, 0), [841.89, 595.28]);
  assert.deepEqual(pdfImagePageSize('a4-auto', 800, 1000, 0), [595.28, 841.89]);
  assert.deepEqual(pdfImagePageSize('a4-v', 2000, 100, 0), [595.28, 841.89]);
  assert.deepEqual(pdfImagePageSize('a4-h', 100, 2000, 0), [841.89, 595.28]);
  assert.deepEqual(pdfImagePageSize('orig', 800, 600, 10), [620, 470]);
});

test('n-up: a rotated page is drawn inside its cell, turned the way the reader sees it', () => {
  // drawPage: translate to (x, y), rotate counter-clockwise by `rotate`, then scale the page to width × height
  const map = (at, w, h, px, py) => {
    const t = at.rotate * Math.PI / 180, u = px * at.width / w, v = py * at.height / h;
    return [at.x + u * Math.cos(t) - v * Math.sin(t), at.y + u * Math.sin(t) + v * Math.cos(t)];
  };
  const cell = { x: 420.945, y: 0, w: 420.945, h: 595.28 }, w = 200, h = 100, m = 8;
  for (const r of [0, 90, 180, 270, -90, 450]) {
    const norm = ((r % 360) + 360) % 360, at = pdfNupPlacement(r, w, h, cell, m);
    const pts = [[0, 0], [w, 0], [0, h], [w, h]].map(([px, py]) => map(at, w, h, px, py));
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), eps = 1e-6;
    const L = Math.min(...xs), R = Math.max(...xs), B = Math.min(...ys), T = Math.max(...ys);
    assert.ok(L >= cell.x + m - eps && R <= cell.x + cell.w - m + eps && B >= cell.y + m - eps && T <= cell.y + cell.h - m + eps, `rotation ${r}: outside the cell`);
    assert.ok(Math.abs((L + R) / 2 - (cell.x + cell.w / 2)) < eps && Math.abs((B + T) / 2 - (cell.y + cell.h / 2)) < eps, `rotation ${r}: not centred`);
    // /Rotate turns the page clockwise: its top edge shows on top (0), right (90), bottom (180) or left (270)
    const [tx, ty] = map(at, w, h, w / 2, h), want = { 0: [(L + R) / 2, T], 90: [R, (B + T) / 2], 180: [(L + R) / 2, B], 270: [L, (B + T) / 2] }[norm];
    assert.ok(Math.abs(tx - want[0]) < eps && Math.abs(ty - want[1]) < eps, `rotation ${r}: top edge at (${tx}, ${ty}), want (${want})`);
  }
});

test('presets: a preset named "__proto__" survives save and load; bad JSON gives an empty map', () => {
  const saved = pdfPresetMap(JSON.stringify({ 'Báo cáo': { nup: '1' } }));
  saved['__proto__'] = { nup: '4' }; saved.constructor = { nup: '2' };
  const back = pdfPresetMap(JSON.stringify(saved));
  assert.deepEqual(Object.keys(back).sort(), ['Báo cáo', '__proto__', 'constructor'].sort());
  assert.equal(back['__proto__'].nup, '4');
  assert.equal(pdfPresetMap(null).constructor, undefined); // nothing inherited from Object.prototype
  for (const bad of ['{', 'null', '"x"', '']) assert.deepEqual(Object.keys(pdfPresetMap(bad)), []);
});

test('cover boxes and marks turn with the page and come back after a full turn', async () => {
  const { pdfRotateMarks } = new Function(region[0] + '\nreturn { pdfRotateMarks };')();
  const reds = [{ x: 0.1, y: 0.2, w: 0.3, h: 0.1 }];
  const anns = [
    { type: 'image', x: 0.5, y: 0.6, w: 0.2, h: 0.1, baseW: 0.4, baseH: 0.2, dataUrl: 'x' },
    { type: 'text', x: 0.1, y: 0.9, size: 20, baseSize: 10, text: 'A' },
    { type: 'arrow', x1: 0.1, y1: 0.1, x2: 0.4, y2: 0.2 },
    { type: 'rect', x: 0, y: 0, w: 0.5, h: 0.25 }
  ];
  // a clockwise quarter turn: a point (x, y) of the content goes to (1 - y, x)
  const r = pdfRotateMarks(reds, anns, 90, 0.75);
  const near = (a, b) => Object.keys(b).forEach(k => assert.ok(Math.abs(a[k] - b[k]) < 1e-9, `${k}: ${a[k]} ≠ ${b[k]}`));
  near(r.redactions[0], { x: 0.7, y: 0.1, w: 0.1, h: 0.3 });
  near(r.annotations[0], { x: 0.3, y: 0.5, w: 0.1, h: 0.2, rot: 90, baseW: 0.2, baseH: 0.4 });
  near(r.annotations[1], { x: 0.1, y: 0.1, rot: 90, size: 15, baseSize: 7.5 }); // width shrinks from 0.75 to 1 of the height: same px size
  near(r.annotations[2], { x1: 0.9, y1: 0.1, x2: 0.8, y2: 0.4 });
  near(r.annotations[3], { x: 0.75, y: 0, w: 0.25, h: 0.5 });
  // four quarter turns, or 90 + 270, bring everything back
  for (const back of [pdfRotateMarks(r.redactions, r.annotations, 270, 1 / 0.75), pdfRotateMarks(reds, anns, 360)]) {
    near(back.redactions[0], reds[0]);
    anns.forEach((a, i) => near(back.annotations[i], Object.fromEntries(Object.entries(a).filter(([, v]) => typeof v === 'number'))));
    assert.equal((back.annotations[0].rot || 0) % 360, 0);
  }
  assert.deepEqual(pdfRotateMarks(undefined, undefined, 90), { redactions: [], annotations: [] });
});

test('a half of a cut page keeps its own content when it is turned', () => {
  // the box of the half on the whole page, 0..1; a clockwise quarter turn moves a point (x, y) to (1 - y, x)
  const box = ({ splitPart: p, splitRatio: r }) => ({ left: [0, 0, r, 1], right: [r, 0, 1, 1], top: [0, 0, 1, r], bottom: [0, r, 1, 1] })[p];
  const turn = ([x1, y1, x2, y2]) => [1 - y2, x1, 1 - y1, x2];
  for (const splitPart of ['left', 'right', 'top', 'bottom']) for (const splitRatio of [0.5, 0.3]) for (const quarter of [1, 2, 3, 4]) {
    let want = box({ splitPart, splitRatio });
    for (let i = 0; i < quarter; i++) want = turn(want);
    box(pdfRotateSplit(splitPart, splitRatio, quarter * 90)).forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-9, `${splitPart} ${splitRatio} turned ${quarter * 90}`));
  }
});

test('marks put on every page: a page keeps its own, a moved or deleted one is not left behind', () => {
  const own = { type: 'text', text: 'riêng', x: 0.1, y: 0.1, hit: { x: 1 } }, sign = { type: 'text', text: 'ký', x: 0.5, y: 0.5 }, moved = { ...sign, x: 0.6 };
  assert.deepEqual(pdfMergeMarks([own], [], [sign]), [own, sign]);
  // the mark is on the page already (drawing adds "hit" to a text mark): not twice
  assert.deepEqual(pdfMergeMarks([own, { ...sign, hit: { x: 2 } }], [sign], [sign]), [own, sign]);
  assert.deepEqual(pdfMergeMarks([own, sign], [sign], [moved]), [own, moved]);
  assert.deepEqual(pdfMergeMarks([own, sign], [sign], []), [own]);
  assert.deepEqual(pdfMergeMarks(undefined, undefined, [sign]), [sign]);
});

test('several pages per sheet: picture pages keep their picture, blank pages do not stop the export', async () => {
  const { PDFDocument } = createRequire(import.meta.url)('../public/js/vendor/pdf-lib.min.js');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]).drawImage(await doc.embedPng(png), { x: 0, y: 0, width: 100, height: 100 });
  doc.addPage([595, 842]); // blank
  const sheet = await PDFDocument.create(), page = sheet.addPage([842, 595]);
  for (const e of await sheet.embedPages(await pdfPagesToEmbed(doc))) page.drawPage(e);
  assert.match(Buffer.from(await sheet.save({ useObjectStreams: false })).toString('latin1'), /\/Subtype \/Image/);
});

test('squeeze to a size: skips levels that cannot be enough, never goes back, ends after the last one', () => {
  const last = PDF_SQUEEZE.length - 1;
  assert.equal(pdfSqueezeNext(0, 10e6, 9e6), 1); // nearly there: the next level
  assert.ok(pdfSqueezeNext(0, 10e6, 3e6) > 1); // far off: some levels are skipped
  assert.equal(pdfSqueezeNext(0, 500e6, 1e6), last); // hopeless: straight to the lightest one
  for (let i = 0; i < last; i++) assert.ok(pdfSqueezeNext(i, 5e6, 4.9e6) > i);
  assert.equal(pdfSqueezeNext(last, 5e6, 1e6), -1);
  PDF_SQUEEZE.slice(1).forEach(([dpi, q], i) => assert.ok(dpi < PDF_SQUEEZE[i][0] && q < PDF_SQUEEZE[i][1]));
});

test('pages of one file are copied together; a page used twice goes in another round', () => {
  assert.deepEqual(pdfCopyRounds([3, 1, 3, 2, 3]), [[0, 1, 3], [2], [4]]);
  assert.deepEqual(pdfCopyRounds([]), []);
});

test('form fields and notes move with the page when it is fitted to A4', () => {
  assert.deepEqual(pdfScaledRect([10, 20, 110, 40], 0.5, 5, 7), [10, 17, 60, 27]);
});

test('a cropped page stays cropped when it is fitted to A4 or placed on a shared sheet', async () => {
  const L = createRequire(import.meta.url)('../public/js/vendor/pdf-lib.min.js');
  const doc = await L.PDFDocument.create(), pg = doc.addPage([595, 842]);
  pg.drawRectangle({ x: 0, y: 0, width: 50, height: 50 });
  pg.setCropBox(100, 300, 400, 400);
  assert.deepEqual(pdfVisibleBox(pg), { x: 100, y: 300, width: 400, height: 400 });
  const note = (rect) => doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Text', Rect: rect }));
  const inside = note([200, 400, 220, 420]), outside = note([0, 0, 20, 20]);
  pg.node.set(L.PDFName.of('Annots'), doc.context.obj([inside, outside]));
  pdfFitToA4(L, pg);
  const { width, height } = pg.getCropBox();
  assert.deepEqual([Math.round(width), Math.round(height)], [595, 842]);
  const k = 595.28 / 400, dy = (841.89 - 400 * k) / 2 - 300 * k;
  const rect = doc.context.lookup(inside).lookup(L.PDFName.of('Rect')).asArray().map((n) => n.asNumber());
  [200 * k - 100 * k, 400 * k + dy, 220 * k - 100 * k, 420 * k + dy].forEach((v, i) => assert.ok(Math.abs(rect[i] - v) < 1e-6));
  assert.equal(doc.context.lookup(outside).lookup(L.PDFName.of('F')).asNumber() & 2, 2, 'a note outside the crop is hidden');
  assert.ok(!doc.context.lookup(inside).has(L.PDFName.of('F')));
  // the drawing is cut at the old crop: a clip to 100 300 400 400 comes before the page's own content
  const ops = pg.node.Contents().asArray().map((r) => { const s = doc.context.lookup(r); return Buffer.from(s.getUnencodedContents ? s.getUnencodedContents() : s.getContents()).toString('latin1'); }).join('\n');
  assert.match(ops, /100 300 400 400 re\s+W\s+n/);
  // a page without a crop gets no clip; a crop box larger than the sheet counts as the sheet
  const plain = doc.addPage([595, 842]);
  plain.setCropBox(-10, -10, 900, 900);
  assert.deepEqual(pdfVisibleBox(plain), { x: 0, y: 0, width: 595, height: 842 });
});

test('contents page: names the number printed on the sheet, or the sheet itself when none is printed', () => {
  const at = (i, on, start, skip) => pdfSheetNumber(i, { on, start, skipFirst: skip });
  assert.equal(at(1, false, 5, true), 2); // no numbers printed: the second sheet
  assert.equal(at(1, true, 1, false), 2);
  assert.equal(at(1, true, 1, true), 1);
  assert.equal(at(1, true, 5, false), 6);
  assert.equal(at(0, true, 1, true), null); // the sheet left without a number
});

test('cross-page seal on the chosen pages: a part without any of them gets none', () => {
  const pages = [{ selected: true }, {}, { selected: true }];
  assert.deepEqual(pdfSealPages(pages, pages, 1, 4), [1, 3]); // after one page of contents
  assert.deepEqual(pdfSealPages([pages[1]], pages, 0, 1), []);
  assert.deepEqual(pdfSealPages([pages[2]], pages, 0, 1), [0]);
  assert.deepEqual(pdfSealPages([{}, {}], [{}, {}], 1, 3), [0, 1, 2]); // nothing chosen anywhere: the whole set
});

test('half of a photographed book spread is laid out by its own shape', () => {
  const size = (part, ratio) => pdfHalfSize({ splitPart: part, splitRatio: ratio }, 1600, 1130);
  assert.deepEqual(size('left', 0.5), [800, 1130]);
  assert.deepEqual([size('left', 0.25), size('right', 0.25)], [[400, 1130], [1200, 1130]]);
  assert.deepEqual([size('top', 0.5), size('bottom'), size()], [[1600, 565], [1600, 565], [1600, 1130]]);
  assert.deepEqual(pdfImagePageSize('a4-auto', ...size('right', 0.5), 0), [595.28, 841.89]);
});
