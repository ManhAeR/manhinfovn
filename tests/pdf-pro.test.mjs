// Tests for the pure helpers of PDF Pro (public/js/pdf-pro.js, region "pdf-helpers"). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/js/pdf-pro.js', import.meta.url), 'utf8');
const region = src.match(/\/\/ #region pdf-helpers[\s\S]*?\/\/ #endregion pdf-helpers/);
assert.ok(region, 'pdf-helpers region not found in pdf-pro.js');
const { pdfParseRanges, pdfToPageSpace, pdfVisualSize, pdfImagePageSize } =
  new Function(region[0] + '\nreturn { pdfParseRanges, pdfToPageSpace, pdfVisualSize, pdfImagePageSize };')();

test('page ranges: open end, single pages, clamping, junk skipped', () => {
  assert.deepEqual(pdfParseRanges('1-3, 4-6, 7-', 10), [[1, 3], [4, 6], [7, 10]]);
  assert.deepEqual(pdfParseRanges('2,5', 10), [[2, 2], [5, 5]]);
  assert.deepEqual(pdfParseRanges('8-20', 10), [[8, 10]]);
  assert.deepEqual(pdfParseRanges('0-2', 10), [[1, 2]]);
  assert.deepEqual(pdfParseRanges('5-3, 11, abc, -4, 3-x', 10), []);
  assert.deepEqual(pdfParseRanges('', 10), []);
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
