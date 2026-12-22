// Who may use /admin and /api/admin/*: Cloudflare Access lets only the owner through and adds a signed token (JWT) to each
// request; the Worker checks that token again, so a request that reaches the Worker another way is still refused.
// Settings (npx wrangler secret put …): ACCESS_TEAM_DOMAIN (e.g. manh.cloudflareaccess.com), ACCESS_AUD (the application's
// AUD tag), ADMIN_EMAIL. Local test only: wrangler dev --var ADMIN_DEV_EMAIL:dev@local, honoured on 127.0.0.1/localhost.
const ALG = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const KEEP_MS = 10 * 60 * 1000;
const MISS_MS = 60 * 1000;
let keys = null; // { team, at, byKid: Map(kid → CryptoKey), miss? }, kept for this Worker instance; miss: when an unknown key last made us fetch the list

export const _resetKeys = () => { keys = null; }; // tests only

async function loadKeys(team) {
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`certs ${res.status}`);
  const byKid = new Map();
  for (const jwk of (await res.json()).keys || []) {
    if (jwk.kty === 'RSA' && jwk.kid) byKid.set(jwk.kid, await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, ALG, false, ['verify']));
  }
  keys = { team, at: Date.now(), byKid };
}

async function keyFor(team, kid) {
  if (!keys || keys.team !== team || Date.now() - keys.at > KEEP_MS) await loadKeys(team);
  // keys are rotated: fetch the list once more before refusing, at most once a minute (anyone can send made-up tokens)
  if (!keys.byKid.has(kid) && !(Date.now() - keys.miss < MISS_MS)) { await loadKeys(team); keys.miss = Date.now(); }
  return keys.byKid.get(kid) || null;
}

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); // base64url
const part = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));

// the team domain as Access writes it in tokens (manh.cloudflareaccess.com), however it was pasted:
// "https://manh.cloudflareaccess.com/", "MANH.cloudflareaccess.com", or just the team name "manh"
function teamHost(v) {
  const h = String(v || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
  return !h ? '' : h.includes('.') ? h : `${h}.cloudflareaccess.com`;
}
// why a token was refused, for wrangler tail / Workers logs: names the setting to check, never its value
const refuse = (why) => { console.warn('admin: không cho vào:', why); return null; };
const hostOf = (iss) => { try { return new URL(iss).host; } catch { return String(iss); } };

export async function adminEmail(request, env) {
  const host = new URL(request.url).hostname;
  if (env.ADMIN_DEV_EMAIL && (host === '127.0.0.1' || host === 'localhost')) return { email: String(env.ADMIN_DEV_EMAIL), dev: true };
  const team = teamHost(env.ACCESS_TEAM_DOMAIN), aud = String(env.ACCESS_AUD || '').trim();
  const owner = String(env.ADMIN_EMAIL || '').trim().toLowerCase();
  const token = request.headers.get('Cf-Access-Jwt-Assertion') || '';
  if (!team || !aud || !owner) return refuse('thiếu ACCESS_TEAM_DOMAIN, ACCESS_AUD hoặc ADMIN_EMAIL');
  if (!token) return refuse('yêu cầu không có Cf-Access-Jwt-Assertion (đường dẫn chưa nằm trong ứng dụng Access?)');
  try {
    const [h, p, sig] = token.split('.');
    const header = part(h), claims = part(p);
    if (header.alg !== 'RS256' || !sig) return refuse('vé không phải RS256');
    // the issuer first: with a wrong team domain the keys below would be fetched from the wrong team
    if (claims.iss !== `https://${team}`) return refuse(`vé do team ${hostOf(claims.iss)} cấp, khác ACCESS_TEAM_DOMAIN`);
    const key = await keyFor(team, header.kid);
    if (!key || !(await crypto.subtle.verify(ALG, key, bytes(sig), new TextEncoder().encode(`${h}.${p}`)))) return refuse('chữ ký vé không đúng');
    const now = Date.now() / 1000;
    const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!auds.includes(aud)) return refuse('vé của ứng dụng Access khác: ACCESS_AUD không khớp AUD tag');
    if (!(claims.exp > now) || (claims.nbf && claims.nbf > now + 60)) return refuse('vé hết hạn hoặc chưa tới giờ dùng');
    const email = String(claims.email || '').toLowerCase();
    return email === owner ? { email, dev: false } : refuse('email đăng nhập khác ADMIN_EMAIL');
  } catch (err) {
    console.error('admin: Access token not checked', String(err));
    return null;
  }
}
