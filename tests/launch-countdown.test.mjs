// The countdown to the launch on the former temporary page (public/trang-dang-hoan-thien.html, region "launch-countdown"). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const region = readFileSync(new URL('../public/trang-dang-hoan-thien.html', import.meta.url), 'utf8').match(/\/\/ #region launch-countdown[\s\S]*?\/\/ #endregion launch-countdown/);
const { launchText } = region ? new Function(region[0] + '\nreturn { launchText };')() : {};
const at = (s) => launchText(Date.parse(s));

test('counts down to 01/01/2027 00:00 Vietnam time, in hours, minutes and seconds', () => {
  assert.equal(at('2026-12-31T23:59:59+07:00'), 'Ra mắt chính thức sau: 0 giờ 0 phút 1 giây nữa');
  assert.equal(at('2026-12-30T22:58:57+07:00'), 'Ra mắt chính thức sau: 25 giờ 1 phút 3 giây nữa'); // more than a day stays in hours
  assert.equal(at('2026-12-31T16:59:59.500Z'), 'Ra mắt chính thức sau: 0 giờ 0 phút 1 giây nữa');
});

test('from that moment on: no zero or negative time', () => {
  for (const s of ['2027-01-01T00:00:00+07:00', '2027-03-01T00:00:00Z']) assert.equal(at(s), 'Đã đến ngày ra mắt chính thức!');
});
