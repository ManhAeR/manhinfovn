// The code redirects of public/js/main.js (region "home-redirect"): an old #code of the home page goes to the new one. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const region = src.match(/\/\/ #region home-redirect[\s\S]*?\/\/ #endregion home-redirect/);
assert.ok(region, 'home-redirect region not found in main.js');
const { redirectedHash } = new Function(region[0] + '\nreturn { redirectedHash };')();

test('a project code on its page, then a whole code with what follows it', () => {
  assert.equal(redirectedHash('du-an/cu', { 'du-an/cu': 'du-an/moi' }), 'du-an/moi');
  assert.equal(redirectedHash('pdf-cu/x', { 'pdf-cu': 'pdf-pro' }), 'pdf-pro/x');
  assert.equal(redirectedHash('pdf-cu', { 'pdf-cu': 'pdf-pro' }), 'pdf-pro');
});

test('no match, no map, or an inherited name: nothing', () => {
  assert.equal(redirectedHash('du-an/studio', { 'du-an/cu': 'du-an/moi' }), null);
  assert.equal(redirectedHash('du-an', undefined), null);
  assert.equal(redirectedHash('constructor', {}), null);
  assert.equal(redirectedHash('', { '': 'x' }), null);
});

test('links inside the home frame: the outer address keeps the window part, old codes included', () => {
  const links = src.match(/\/\/ #region home-links [\s\S]*?\/\/ #endregion home-links/);
  const { homeTarget } = new Function(links[0] + '\nreturn { homeTarget };')();
  const HOME = 'https://manh.info.vn/', pages = { 'gioi-thieu': 'src/trang-chu.html', 'du-an': 'src/du-an.html', 'pdf-pro': 'tools/pdf-pro/' };
  const to = (href, from = 'https://manh.info.vn/src/dich-vu') => homeTarget(href, new URL(href, from).href, HOME, pages);
  assert.equal(to('/#du-an/studio'), 'du-an/studio');
  assert.equal(to('/#du-an'), 'du-an');
  assert.equal(to('../'), 'gioi-thieu');
  assert.equal(to('../index.html'), 'gioi-thieu');
  for (const [old, now] of [['/home', 'gioi-thieu'], ['../home.html', 'gioi-thieu'], ['/home#du-an/studio', 'du-an/studio']]) assert.equal(to(old), now, 'the address before the home page moved to /');
  assert.equal(to('/home#ma-cu/x'), 'ma-cu/x', 'an old code: the outer page follows its redirect');
  assert.equal(to('/src/du-an#studio'), 'du-an/studio');
  assert.equal(to('/tools/pdf-pro/index.html'), 'pdf-pro');
  assert.equal(to('#top'), 'top');
  assert.equal(to('#phan-3'), null, 'an anchor of the page itself');
  assert.equal(to('https://github.com/x'), null);
  // with news on the home page its plain address is the news, and Giới thiệu has an address like the other sections
  const news = (href) => homeTarget(href, new URL(href, 'https://manh.info.vn/src/dich-vu').href, HOME, pages, '/');
  assert.equal(news('../'), '/');
  assert.equal(news('/home'), '/');
  assert.equal(news('../#gioi-thieu'), 'gioi-thieu');
  assert.equal(news('../tin/bai-nao-do'), null, 'an article is a page of its own');
});
