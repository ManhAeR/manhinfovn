// adminEmail(): who may use /admin and /api/admin/* (src/admin/access.js). Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { adminEmail, _resetKeys } from '../src/admin/access.js';

import { TEAM, EMAIL, ACCESS_ENV as ENV, b64u, pair, now, jwt as sign } from './fixtures/access-token.mjs';

const A = await pair('key-a'), B = await pair('key-b');
const jwt = (claims = {}, key = A, header = {}) => sign(key, claims, header);
let published, certCalls;
beforeEach(() => {
  _resetKeys(); published = [A.jwk]; certCalls = 0;
  globalThis.fetch = async (url) => {
    assert.equal(String(url), `https://${TEAM}/cdn-cgi/access/certs`);
    certCalls++;
    return new Response(JSON.stringify({ keys: published }));
  };
});
const req = (token, url = 'https://manh.info.vn/api/admin/content') => new Request(url, { headers: token ? { 'Cf-Access-Jwt-Assertion': token } : {} });

test('a valid Access token of the owner passes', async () => {
  assert.deepEqual(await adminEmail(req(await jwt()), ENV), { email: EMAIL, dev: false });
  assert.deepEqual(await adminEmail(req(await jwt({ email: 'Owner@Example.com', aud: 'aud-123' })), ENV), { email: 'owner@example.com', dev: false });
});

test('wrong audience, issuer, email, expired or not yet valid: refused', async () => {
  for (const claims of [{ aud: ['other'] }, { iss: 'https://evil.cloudflareaccess.com' }, { email: 'someone@example.com' }, { exp: now() - 1 }, { nbf: now() + 3600 }]) {
    assert.equal(await adminEmail(req(await jwt(claims)), ENV), null, JSON.stringify(claims));
  }
});

test('a changed signature, alg none, or no token: refused', async () => {
  const t = await jwt();
  const flipped = t.slice(0, -2) + (t.at(-2) === 'A' ? 'B' : 'A') + t.at(-1);
  assert.equal(await adminEmail(req(flipped), ENV), null);
  const [, p] = t.split('.');
  assert.equal(await adminEmail(req(`${b64u(JSON.stringify({ alg: 'none', kid: 'key-a' }))}.${p}.`), ENV), null);
  assert.equal(await adminEmail(req('not-a-jwt'), ENV), null);
  assert.equal(await adminEmail(req(null), ENV), null);
});

test('missing settings: refused', async () => {
  for (const k of Object.keys(ENV)) assert.equal(await adminEmail(req(await jwt()), { ...ENV, [k]: '' }), null, k);
});

test('a new signing key is fetched once, then accepted', async () => {
  assert.ok(await adminEmail(req(await jwt()), ENV));
  assert.equal(certCalls, 1);
  assert.ok(await adminEmail(req(await jwt()), ENV));
  assert.equal(certCalls, 1, 'keys kept between requests');
  published = [A.jwk, B.jwk];
  assert.ok(await adminEmail(req(await jwt({}, B)), ENV));
  assert.equal(certCalls, 2);
});

test('the certs request failing: refused, no throw', async () => {
  globalThis.fetch = async () => { throw new Error('offline'); };
  assert.equal(await adminEmail(req(await jwt()), ENV), null);
});

test('the local test login works only on 127.0.0.1 or localhost', async () => {
  const env = { ADMIN_DEV_EMAIL: 'dev@local' };
  assert.deepEqual(await adminEmail(req(null, 'http://127.0.0.1:8787/admin'), env), { email: 'dev@local', dev: true });
  assert.deepEqual(await adminEmail(req(null, 'http://localhost:8787/admin'), env), { email: 'dev@local', dev: true });
  assert.equal(await adminEmail(req(null, 'https://manh.info.vn/admin'), env), null);
});

test('the team domain may be pasted as a URL, with a slash, or as the bare team name', async () => {
  for (const team of ['https://manh.cloudflareaccess.com/', ' MANH.cloudflareaccess.com\n', 'manh', 'https://manh.cloudflareaccess.com/cdn-cgi/access/certs']) {
    _resetKeys();
    assert.ok(await adminEmail(req(await jwt()), { ...ENV, ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: ' aud-123\n', ADMIN_EMAIL: ' Owner@Example.com ' }), JSON.stringify(team));
  }
});

test('a refusal logs which check failed, never the settings', async () => {
  const logs = [];
  const warn = console.warn; console.warn = (...a) => logs.push(a.join(' '));
  try {
    await adminEmail(req(await jwt({ aud: ['other'] })), ENV);
    await adminEmail(req(await jwt({ email: 'someone@example.com' })), ENV);
    await adminEmail(req(await jwt({ iss: 'https://khac.cloudflareaccess.com' })), ENV);
    await adminEmail(req(null), ENV);
  } finally { console.warn = warn; }
  assert.equal(logs.length, 4);
  assert.match(logs[0], /ACCESS_AUD/);
  assert.match(logs[1], /ADMIN_EMAIL/);
  assert.match(logs[2], /ACCESS_TEAM_DOMAIN/);
  assert.match(logs[2], /khac\.cloudflareaccess\.com/, 'the team the token came from, to compare');
  assert.match(logs[3], /Cf-Access-Jwt-Assertion/);
  for (const l of logs) assert.ok(!l.includes('aud-123') && !l.includes('owner@example.com'), l);
});
