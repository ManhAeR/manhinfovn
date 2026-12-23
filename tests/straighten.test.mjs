// The 4-corner straightening shared by Studio and PDF Pro (public/js/straighten.js). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const S = createRequire(import.meta.url)('../public/js/straighten.js');
const P = (x, y) => ({ x, y });

test('the corners of the flat picture come from the four chosen corners', () => {
  const q = [P(10, 20), P(200, 5), P(230, 180), P(0, 150)], at = S.quadMap(q);
  [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], i) => {
    const p = at(u, v);
    assert.ok(Math.abs(p.x - q[i].x) < 1e-6 && Math.abs(p.y - q[i].y) < 1e-6, `corner ${i}`);
  });
  // a sheet seen at an angle: its middle is where the diagonals cross, not the average of the corners
  const t = S.quadMap([P(100, 0), P(200, 0), P(300, 100), P(0, 100)])(0.5, 0.5);
  assert.ok(Math.abs(t.x - 150) < 1e-6 && Math.abs(t.y - 25) < 1e-6);
});

test('size: the long sides win, a fixed shape is kept, a huge picture is capped', () => {
  assert.deepEqual(S.quadSize([P(0, 0), P(100, 0), P(120, 50), P(0, 50)]), [120, 53]);
  const [w, h] = S.quadSize([P(0, 0), P(800, 0), P(800, 600), P(0, 600)], 85.6 / 53.98);
  assert.ok(Math.abs(w / h - 85.6 / 53.98) < 0.01 && w >= 800);
  const [W, H] = S.quadSize([P(0, 0), P(9000, 0), P(9000, 6000), P(0, 6000)]);
  assert.ok(W * H <= S.MAX_PX && Math.abs(W / H - 1.5) < 0.01);
});

test('corners that cross over or fold in are refused', () => {
  assert.equal(S.isConvex([P(0, 0), P(10, 0), P(10, 10), P(0, 10)]), true);
  assert.equal(S.isConvex([P(10, 0), P(0, 0), P(10, 10), P(0, 10)]), false); // two corners swapped
  assert.equal(S.isConvex([P(0, 0), P(10, 0), P(3, 3), P(0, 10)]), false);
  assert.equal(S.isConvex([P(0, 0), P(0, 0), P(10, 10), P(0, 10)]), false);
});

test('warp: a straight box is a plain crop, an outside corner repeats the edge', () => {
  const w = 4, h = 4, src = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) src.set([i * 10, 0, 0, 255], i * 4);
  const out = S.warp(src, w, h, [P(1, 1), P(3, 1), P(3, 3), P(1, 3)], 2, 2);
  assert.deepEqual([0, 1, 2, 3].map(i => out[i * 4]), [50, 60, 90, 100]);
  const edge = S.warp(src, w, h, [P(-4, 0), P(0, 0), P(0, 4), P(-4, 4)], 2, 4);
  assert.deepEqual([edge[0], edge[4], edge[3]], [0, 0, 255]);
});
