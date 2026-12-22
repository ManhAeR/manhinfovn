// Tests for the light/dark clock of public/js/main.js (region "theme-helpers"). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const region = src.match(/\/\/ #region theme-helpers[\s\S]*?\/\/ #endregion theme-helpers/);
assert.ok(region, 'theme-helpers region not found in main.js');
const { clockTheme, nextThemeSwitch, pickTheme } = new Function(region[0] + '\nreturn { clockTheme, nextThemeSwitch, pickTheme };')();

const at = (y, mo, d, h, mi = 0, s = 0) => new Date(y, mo - 1, d, h, mi, s); // local time, like the device clock
const H = 3600e3;

test('light from 06:00 up to 18:00, dark from 18:00 up to 06:00 the next day', () => {
  assert.equal(clockTheme(at(2026, 12, 22, 5, 59, 59)), 'dark');
  assert.equal(clockTheme(at(2026, 12, 22, 6, 0, 0)), 'light');
  assert.equal(clockTheme(at(2026, 12, 22, 12, 0)), 'light');
  assert.equal(clockTheme(at(2026, 12, 22, 17, 59, 59)), 'light');
  assert.equal(clockTheme(at(2026, 12, 22, 18, 0, 0)), 'dark');
  assert.equal(clockTheme(at(2026, 12, 22, 23, 59)), 'dark');
  assert.equal(clockTheme(at(2026, 12, 23, 0, 0)), 'dark');
});

test('next switch: 06:00 or 18:00 today, or 06:00 tomorrow, across month and year ends', () => {
  assert.equal(nextThemeSwitch(at(2026, 12, 22, 3, 15)), at(2026, 12, 22, 6).getTime());
  assert.equal(nextThemeSwitch(at(2026, 12, 22, 6, 0)), at(2026, 12, 22, 18).getTime());
  assert.equal(nextThemeSwitch(at(2026, 12, 22, 17, 59, 59)), at(2026, 12, 22, 18).getTime());
  assert.equal(nextThemeSwitch(at(2026, 12, 22, 18, 0)), at(2026, 12, 23, 6).getTime());
  assert.equal(nextThemeSwitch(at(2026, 12, 31, 22, 0)), at(2027, 1, 1, 6).getTime());
  assert.equal(nextThemeSwitch(at(2027, 2, 28, 19, 0)), at(2027, 3, 1, 6).getTime());
  // the switch is always ahead and never more than 12 h away
  for (let h = 0; h < 24; h++) for (const mi of [0, 30, 59]) {
    const d = at(2026, 6, 15, h, mi), left = nextThemeSwitch(d) - d.getTime();
    assert.ok(left > 0 && left <= 12 * H, `${h}:${mi} → ${left / H} h`);
    assert.notEqual(clockTheme(new Date(nextThemeSwitch(d))), clockTheme(d), `${h}:${mi}: the theme changes at the switch`);
  }
});

test('a hand-picked theme holds until the next switch, then the clock takes over', () => {
  const evening = at(2026, 12, 22, 19, 0), until = nextThemeSwitch(evening); // picked "light" at 19:00
  assert.equal(pickTheme('light', String(until), evening), 'light');
  assert.equal(pickTheme('light', until, at(2026, 12, 23, 5, 59)), 'light');
  assert.equal(pickTheme('light', until, at(2026, 12, 23, 6, 0)), 'light'); // 06:00: the clock says light too
  assert.equal(pickTheme('dark', nextThemeSwitch(at(2026, 12, 23, 9, 0)), at(2026, 12, 23, 18, 0)), 'dark'); // dark picked at 9:00 expires at 18:00, dark anyway
  assert.equal(pickTheme('dark', nextThemeSwitch(at(2026, 12, 23, 9, 0)), at(2026, 12, 24, 9, 0)), 'light'); // next morning: clock again
});

test('no choice, an old choice without a time, junk, or a clock set back: follow the clock', () => {
  const noon = at(2026, 12, 22, 12, 0), night = at(2026, 12, 22, 22, 0);
  assert.equal(pickTheme(null, null, noon), 'light');
  assert.equal(pickTheme(null, null, night), 'dark');
  assert.equal(pickTheme('dark', null, noon), 'light'); // saved before this feature: no expiry, so the clock wins
  assert.equal(pickTheme('dark', 'abc', noon), 'light');
  assert.equal(pickTheme('blue', noon.getTime() + H, noon), 'light');
  assert.equal(pickTheme('dark', noon.getTime() + 13 * H + 1, noon), 'light'); // clock moved back a day after picking
  assert.equal(pickTheme('dark', noon.getTime() + 13 * H, noon), 'dark'); // 13 h: the night clocks go back an hour (summer time)
});

test('summer time: a pick made at 18:30 on the night the clocks go back still holds (New York, 31/10/2026)', () => {
  const zone = process.env.TZ;
  process.env.TZ = 'America/New_York';
  try {
    const d = new Date(2026, 9, 31, 18, 30), until = nextThemeSwitch(d);
    assert.equal((until - d.getTime()) / H, 12.5); // 06:00 is 12.5 real hours away that night
    assert.equal(pickTheme('light', until, new Date(d.getTime() + 30e3)), 'light');
  } finally { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; }
});
