// Tests for the pure helpers of Studio (public/js/studio.js, the "studio-helpers" regions). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8');
const regions = [...read('studio.js').matchAll(/\/\/ #region studio-helpers[\s\S]*?\/\/ #endregion studio-helpers/g)].map((m) => m[0]);
const slug = read('main.js').match(/^ *const stripVN = .*\n *const slugifyVN = .*$/m);
assert.ok(regions.length && slug, 'studio-helpers or slugifyVN not found');
const { parseNameList, uniqueName, detectExifGps, detectMetadata, formatBatchName, injectPngPhys, jpegWithDpi, keepEffect, effectFileName } =
  new Function([slug[0], ...regions].join('\n') + '\nreturn { parseNameList, uniqueName, detectExifGps, detectMetadata, formatBatchName, injectPngPhys, jpegWithDpi, keepEffect, effectFileName };')();

const text = (s) => [...s].map((c) => c.charCodeAt(0));
const be32 = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const buf = (...bytes) => new Uint8Array(bytes.flat()).buffer;
const chunk = (type, data = []) => [be32(data.length), text(type), data, 0, 0, 0, 0].flat();
const PNG = [0x89, 0x50, 0x4E, 0x47, 13, 10, 26, 10], IHDR = chunk('IHDR', Array(13).fill(1));
// JPEG with one APP1 "Exif" block whose first directory holds one entry with this tag; little: byte order of the block
const exif = (tag, little = true) => {
  const n = (v, size) => { const a = Array.from({ length: size }, (_, i) => (v >>> (8 * i)) & 255); return little ? a : a.reverse(); };
  return buf(0xFF, 0xD8, 0xFF, 0xE1, 0, 36, text('Exif'), 0, 0, little ? [0x49, 0x49] : [0x4D, 0x4D], n(42, 2), n(8, 4), n(1, 2), n(tag, 2), Array(24).fill(0));
};

test('GPS in a photo is found in both byte orders, and a cut file does not throw', () => {
  for (const little of [true, false]) {
    assert.deepEqual(detectExifGps(exif(0x8825, little)), { hasExif: true, hasGps: true });
    assert.deepEqual(detectExifGps(exif(0x0110, little)), { hasExif: true, hasGps: false });
  }
  assert.deepEqual(detectExifGps(exif(0x8825).slice(0, 14)), { hasExif: false, hasGps: false });
  assert.deepEqual(detectExifGps(buf(PNG, IHDR)), { hasExif: false, hasGps: false });
});

test('metadata: every kind of block counts, clean files pass, unknown files count as unsafe', () => {
  const webp = (type) => buf(text('RIFF'), 0, 0, 0, 0, text('WEBP'), text(type), 2, 0, 0, 0, 1, 1);
  const yes = { exif: exif(0x0110), iptc: buf(0xFF, 0xD8, 0xFF, 0xED, 0, 4, 0, 0), pngText: buf(PNG, IHDR, chunk('tEXt', text('a'))), pngExif: buf(PNG, IHDR, chunk('eXIf')), webp: webp('EXIF'), xmp: webp('XMP '), other: buf(text('GIF89a')) };
  const no = { jpeg: buf(0xFF, 0xD8, 0xFF, 0xE0, 0, 4, 0, 0, 0xFF, 0xDA, 0, 2), png: buf(PNG, IHDR, chunk('IDAT', [1]), chunk('IEND')), webp: webp('VP8 ') };
  for (const [k, b] of Object.entries(yes)) assert.equal(detectMetadata(b), true, k);
  for (const [k, b] of Object.entries(no)) assert.equal(detectMetadata(b), false, k);
});

test('file names: template, name list and no two alike', () => {
  assert.equal(formatBatchName('{ten}-{rong}x{cao}-{stt}', 'Hồ Sơ Quý 4.png', 0, 1, 2, 1200, 800, 'image/webp'), 'ho-so-quy-4-1200x800-01.webp');
  assert.equal(formatBatchName('{ds}', 'IMG_02.jpg', 1, 1, 2, 10, 10, 'image/jpeg', ''), 'img_02.jpg'); // no name on that line: the file's own
  assert.equal(formatBatchName('***', 'Đ.png', 0, 1, 2, 1, 1, 'image/png'), 'anh.png');
  assert.deepEqual(parseNameList('Nguyễn Văn An\t001\r\n\nTrần Thị Bình\n\n'), ['Nguyễn Văn An 001', '', 'Trần Thị Bình']);
  const used = new Set();
  assert.deepEqual(['a.png', 'a.png', 'a.png', 'b'].map((n) => uniqueName(n, used)), ['a.png', 'a-2.png', 'a-3.png', 'b']);
});

test('print size: one pHYs in a PNG, 300 DPI in a JPEG, other files untouched', async () => {
  const bytes = async (b) => new Uint8Array(await b.arrayBuffer());
  const png = new Blob([buf(PNG, IHDR, chunk('IDAT', [1]), chunk('IEND'))]);
  const once = await injectPngPhys(png, 1000, 10), twice = await bytes(await injectPngPhys(once, 2000, 10)), dv = new DataView(twice.buffer);
  assert.equal(String.fromCharCode(...twice).split('pHYs').length, 2);
  assert.deepEqual([dv.getUint32(41), dv.getUint32(45), twice[49]], [20000, 20000, 1]); // 2000 px over 10 cm = 20000 px a metre
  assert.equal(twice.length, png.size + 21);
  const jpg = await bytes(await jpegWithDpi(new Blob([buf(0xFF, 0xD8, 0xFF, 0xE0, 0, 16, text('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0)]), 300));
  assert.deepEqual([...jpg.slice(13, 18)], [1, 1, 44, 1, 44]);
  assert.equal(await jpegWithDpi(png, 300), png);
});

test('a kept effect does not run twice, and the file is still named after it', () => {
  const st = { fx: 'docscan', kept: '', stack: 0 };
  keepEffect(st);
  assert.deepEqual(st, { fx: 'none', kept: 'docscan', stack: 1 });
  assert.equal(effectFileName(st, 'jpg'), 'hieu-ung-docscan.jpg');
  keepEffect(st); // nothing new chosen: still the last real effect
  assert.equal(effectFileName(st, 'png'), 'hieu-ung-docscan.png');
  assert.equal(effectFileName({ ...st, fx: 'sepia' }, 'png'), 'hieu-ung-sepia.png');
  assert.equal(effectFileName({ fx: 'none', kept: '' }, 'png'), 'hieu-ung-none.png');
});
