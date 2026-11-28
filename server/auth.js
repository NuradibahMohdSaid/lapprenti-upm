/**
 * auth.js — sign-in through Supabase Auth (its REST API, no extra library).
 *
 *   Customers: email one-time code — Supabase emails a 6-digit code, the customer types it back.
 *   Staff:     email + password — the password is stored hashed by Supabase, never in our tables.
 *   Both get a Supabase session: an access token (valid ~1 hour) + a refresh token.
 *
 * The website never talks to Supabase directly; it calls our /api/auth/* routes and sends
 * the access token back as "Authorization: Bearer <token>". The server asks Supabase who
 * the token belongs to (getUser) before showing private data.
 *
 * Needs SUPABASE_URL and SUPABASE_ANON_KEY (the publishable key). SUPABASE_SERVICE_ROLE_KEY
 * is only used by `npm run db:setup` to create the staff accounts.
 */
const base = () => String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const publicKey = () => process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '';
const authEnabled = () => !!(process.env.SUPABASE_URL && publicKey());

/* an error with the HTTP status to send back to the website */
class AuthError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function call(path, { method = 'POST', body, token, key = publicKey() } = {}) {
  if (!authEnabled()) throw new AuthError(503, 'Sign-in is not set up yet (SUPABASE_URL / SUPABASE_ANON_KEY missing).');
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (!key.startsWith('sb_')) headers.Authorization = `Bearer ${key}`;   // legacy JWT-style keys
  const res = await fetch(base() + '/auth/v1' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.msg || data.message || data.error_description || data.error || `Supabase Auth error ${res.status}`;
    throw new AuthError(res.status, msg);
  }
  return data;
}

/* only what the website needs from a Supabase session */
const sessionOf = d => ({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600) });

/* ---------- customers: email code ---------- */
async function sendOtp(email) {
  try {
    await call('/otp', { body: { email, create_user: true } });
  } catch (e) {
    if (e.status === 429) throw new AuthError(429, 'Please wait a minute before asking for another code.');
    throw e;
  }
}
async function verifyOtp(email, code) {
  try {
    const d = await call('/verify', { body: { type: 'email', email, token: String(code) } });
    return { user: d.user, session: sessionOf(d) };
  } catch (e) {
    if (e.status === 400 || e.status === 401 || e.status === 403) throw new AuthError(400, 'Invalid or expired code.');
    throw e;
  }
}

/* ---------- staff: password ---------- */
async function passwordLogin(email, password) {
  try {
    const d = await call('/token?grant_type=password', { body: { email, password } });
    return { user: d.user, session: sessionOf(d) };
  } catch (e) {
    if (e.status === 400 || e.status === 401) throw new AuthError(401, 'Invalid admin credentials.');
    throw e;
  }
}

/* ---------- sessions ---------- */
async function refresh(refreshToken) {
  try {
    return sessionOf(await call('/token?grant_type=refresh_token', { body: { refresh_token: refreshToken } }));
  } catch (e) {
    if (e.status >= 400 && e.status < 500) throw new AuthError(401, 'Session expired. Please sign in again.');
    throw e;
  }
}
async function logout(token) {
  try { await call('/logout', { token }); } catch { /* already signed out */ }
  cache.delete(token);
}

/* who owns this access token? (cached for a minute so pages stay fast) */
const cache = new Map();
async function getUser(token) {
  if (!token || !authEnabled()) return null;
  const hit = cache.get(token);
  if (hit && hit.until > Date.now()) return hit.user;
  try {
    const user = await call('/user', { method: 'GET', token });
    cache.set(token, { user, until: Date.now() + 60 * 1000 });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return user;
  } catch (e) {
    if (e.status === 401 || e.status === 403) return null;   // expired or fake token
    throw e;
  }
}
const tokenOf = req => (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();

/* ---------- setup only: create a staff account (needs the service role key) ---------- */
async function createStaffUser(email, password) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new AuthError(503, 'SUPABASE_SERVICE_ROLE_KEY is missing.');
  try {
    await call('/admin/users', { key, body: { email, password, email_confirm: true } });
    return 'created';
  } catch (e) {
    if (e.status === 422 || /already|exists|registered/i.test(e.message)) return 'exists';
    throw e;
  }
}

module.exports = { authEnabled, AuthError, sendOtp, verifyOtp, passwordLogin, refresh, logout, getUser, tokenOf, createStaffUser };
