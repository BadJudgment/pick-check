// Everything that talks to Supabase: signing in, shared history and shared odds checks.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { plainError } from './odds.js';
const BASE = SUPABASE_URL.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, ''), STORE = 'pickcheck.auth';
export const available = !!(BASE && SUPABASE_KEY);
let auth = null; try { auth = JSON.parse(localStorage.getItem(STORE)); } catch { /* signed out */ }
export const user = () => available ? auth?.user ?? null : null;
const setAuth = a => { auth = a; a ? localStorage.setItem(STORE, JSON.stringify(a)) : localStorage.removeItem(STORE); };
const keepSession = b => setAuth({ access: b.access_token, refresh: b.refresh_token, until: Date.now() + (b.expires_in || 3600) * 1000, user: { id: b.user.id, email: b.user.email } });

const SAY = {
  invalid_credentials: 'That email and password don’t match.', user_already_exists: 'That email already has an account. Sign in instead.',
  weak_password: 'Use a longer password.', email_not_confirmed: 'Confirm your email first, then sign in.', validation_failed: 'Check the email address.', email_address_invalid: 'Check the email address.',
  over_email_send_rate_limit: 'Too many emails sent. Try again in an hour.', same_password: 'That’s already your password.',
  BAD_CODE: 'That code didn’t work. It may be used up or expired.', OWNER_ONLY: 'Only the owner can do that.', OWNER_HAS_MEMBERS: 'Remove the other members first.',
};
async function http(path, { method = 'GET', body, token, headers = {} } = {}) {
  let r;
  try { r = await fetch(BASE + path, { method, headers: { apikey: SUPABASE_KEY, ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body) }); }
  catch { throw Object.assign(new Error('You’re offline, or the shared account is paused.'), { offline: true }); }
  const out = await r.json().catch(() => null);
  if (!r.ok) {
    const code = out?.error_code || (/^[A-Z_]+$/.test(out?.message || '') ? out.message : '');
    throw Object.assign(new Error(SAY[code] || `The shared account had a problem (${r.status}). Try again soon.`), { code, status: r.status });
  }
  return out;
}
let refreshing;
async function token() {
  if (!auth) throw Object.assign(new Error('Sign in first.'), { signedOut: true });
  if (auth.until - Date.now() > 6e4) return auth.access;
  refreshing ??= http('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: auth.refresh } })
    .then(keepSession, e => { if (e.status === 400 || e.status === 401 || e.status === 403) { setAuth(null); throw Object.assign(new Error('You’ve been signed out. Sign in again.'), { signedOut: true }); } throw e; })
    .finally(() => { refreshing = null; });
  await refreshing; return auth.access;
}
const db = async (path, o = {}) => http('/rest/v1/' + path, { ...o, token: await token() });
const rpc = (name, body = {}) => db('rpc/' + name, { method: 'POST', body });

export async function signIn(email, password) { keepSession(await http('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })); }
export async function signUp(email, password) {
  const b = await http('/auth/v1/signup', { method: 'POST', body: { email, password } });
  if (!b.access_token) return false; // Supabase wants the email confirmed first
  keepSession(b); return true;
}
export const signOut = () => setAuth(null);
export const forgot = email => http('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { method: 'POST', body: { email } });
// A password-reset email link comes back with a session in the address.
export async function fromLink() {
  const h = new URLSearchParams(location.hash.slice(1)); if (!available || !h.get('access_token')) return null;
  history.replaceState(null, '', location.pathname);
  const u = await http('/auth/v1/user', { token: h.get('access_token') });
  keepSession({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: Number(h.get('expires_in')), user: u });
  return h.get('type');
}
export const setPassword = async password => http('/auth/v1/user', { method: 'PUT', body: { password }, token: await token() });
export const join = (p_code, p_name) => rpc('join_group', { p_code, p_name });
export const invite = () => rpc('make_invite');
export const removeMember = p_user => rpc('remove_member', { p_user });
export async function deleteAccount() { await rpc('delete_me'); setAuth(null); }

const upsert = { method: 'POST', headers: { prefer: 'resolution=merge-duplicates,return=minimal' } };
export const saveEntries = list => db('entries?on_conflict=id', { ...upsert, body: list.map(e => ({ id: e.id, user_id: auth.user.id, placed: e.placed, data: e })) });
export const deleteEntry = id => db(`entries?id=eq.${id}`, { method: 'DELETE' });
export const saveSettings = data => db('settings?on_conflict=user_id', { ...upsert, body: { user_id: auth.user.id, data } });
export const addTake = body => db('takes', { method: 'POST', headers: { prefer: 'return=minimal' }, body: { body } });
export const deleteTake = id => db(`takes?id=eq.${id}`, { method: 'DELETE' });
async function allEntries() {
  const out = [];
  for (let i = 0; ; i += 500) { const p = await db(`entries?select=user_id,data&order=placed.desc,id&limit=500&offset=${i}`); out.push(...p); if (p.length < 500) return out; }
}
export async function pull() {
  const month = new Date(); month.setUTCDate(1); month.setUTCHours(0, 0, 0, 0);
  const [members, entries, settings, takes, credits, checks] = await Promise.all([
    db('members?select=user_id,name,role,active&order=joined_at'), allEntries(), db('settings?select=data'),
    db('takes?select=id,user_id,body,created_at&order=created_at.desc&limit=10'),
    db(`credit_use?select=user_id,credits,credits_left&used_at=gte.${month.toISOString()}&order=id.desc&limit=1000`),
    db(`checks?select=game_id,sport,checked_at,checked_by&starts_at=gt.${new Date().toISOString()}`)]);
  return { members, entries, settings: settings[0]?.data ?? null, takes, credits, checks };
}
export const checkBodies = ids => db(`checks?select=game_id,sport,body,checked_at,checked_by&game_id=in.(${ids.join(',')})`);
async function odds(body) {
  try { return await http('/functions/v1/odds', { method: 'POST', body, token: await token() }); }
  catch (e) { throw e.offline || e.signedOut ? e : Object.assign(new Error(plainError(e.code, e.status, true)), { code: e.code }); }
}
export const getEvents = sport => odds({ action: 'events', sport });
export const getGame = (sport, id, maxAge) => odds({ action: 'odds', sport, id, maxAge });
