// Signed Cloudflare Access tokens for tests: a team, its public keys (published) and jwt() to sign claims.
export const TEAM = 'manh.cloudflareaccess.com', AUD = 'aud-123', EMAIL = 'owner@example.com';
export const ACCESS_ENV = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAIL: EMAIL };
export const CERTS_URL = `https://${TEAM}/cdn-cgi/access/certs`;
const ALG = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
export const b64u = (bytes) => Buffer.from(bytes).toString('base64url');
export async function pair(kid) {
  const k = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
  return { kid, priv: k.privateKey, jwk: { ...(await crypto.subtle.exportKey('jwk', k.publicKey)), kid } };
}
export const now = () => Math.floor(Date.now() / 1000);
export async function jwt(key, claims = {}, header = {}) {
  const h = b64u(JSON.stringify({ alg: 'RS256', kid: key.kid, ...header }));
  const p = b64u(JSON.stringify({ aud: [AUD], iss: `https://${TEAM}`, email: EMAIL, exp: now() + 600, nbf: now() - 5, ...claims }));
  const sig = await crypto.subtle.sign(ALG.name, key.priv, new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${b64u(new Uint8Array(sig))}`;
}
