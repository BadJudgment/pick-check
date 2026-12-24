// Everything saved on the phone: settings, entries and the weekly limit.
import { nameKey } from './odds.js';
const KEY = 'pickcheck.v1'; // Gym Log shares this web address, so keep the prefix
export const blank = () => ({ v: 1, key: '', limit: null, nextLimit: null, usual: { prizepicks: { n: 3, x: 6 }, underdog: { n: 3, x: 6 }, pick6: null, parlayplay: null }, entries: [], dirty: [], gone: [], settingsDirty: false });
export const load = () => { try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return blank(); } };
export const save = d => localStorage.setItem(KEY, JSON.stringify(d));

export function weekStart(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return d;
}
const nextWeek = now => { const d = weekStart(now); d.setDate(d.getDate() + 7); return d; };
export const spentThisWeek = (d, now = new Date()) => d.entries
  .filter(e => e.result !== 'void' && +new Date(e.placed) >= +weekStart(now) && +new Date(e.placed) < +nextWeek(now)).reduce((s, e) => s + e.stake, 0);
export const activeLimit = (d, now = new Date()) => d.nextLimit && now >= new Date(d.nextLimit.from) ? d.nextLimit.amount : d.limit;
// Lowering is immediate. Raising or removing waits until next Monday.
export function setLimit(d, amount, now = new Date()) {
  const cur = activeLimit(d, now);
  if (cur == null || (amount != null && amount <= cur)) return { ...d, limit: amount, nextLimit: null };
  return { ...d, limit: cur, nextLimit: { amount, from: nextWeek(now).toISOString() } };
}
export function canStake(d, stake, now = new Date()) {
  if (!(stake > 0)) return false;
  const lim = activeLimit(d, now);
  return lim == null || Math.round((spentThisWeek(d, now) + stake) * 100) <= Math.round(lim * 100);
}

// Every search word must appear in the pick, its game (either team) or its app.
const matches = (p, q) => { const text = nameKey([p.text, p.game, p.app].filter(Boolean).join(' ')); return nameKey(q).split(' ').every(w => text.includes(w)); };
export function record(d, q = '') {
  const done = d.entries.filter(e => e.result === 'done' && e.picks.some(p => matches(p, q)));
  const picks = done.flatMap(e => e.picks.filter(p => matches(p, q)).map(p => ({ ...p, promo: e.promo, who: e.who }))).filter(p => (p.result === 'hit' || p.result === 'miss') && p.win != null);
  const sum = (name, l) => ({ name, n: l.length, predicted: l.reduce((s, p) => s + p.win, 0) / l.length, actual: l.filter(p => p.result === 'hit').length / l.length });
  const by = f => [...new Set(picks.map(f))].filter(Boolean).map(v => sum(v, picks.filter(p => f(p) === v)));
  const people = by(p => p.who);
  const staked = done.reduce((s, e) => s + e.stake, 0), back = done.reduce((s, e) => s + (e.returned || 0), 0);
  return { entries: done, count: done.length, staked, returned: back, profit: back - staked, all: sum('All picks', picks),
    groups: [...(people.length > 1 ? people : []), ...by(p => p.app), ...by(p => p.type), ...by(p => p.promo ? 'Promo entries' : 'Regular entries')] };
}

// Accept only the shape the app expects, whether it comes from a backup or from someone else.
const oneOf = (v, l) => l.includes(v) ? v : null, text = (v, n = 200) => typeof v === 'string' ? v.slice(0, n) : '';
const finite = v => v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function cleanEntry(e) {
  if (!e || !(finite(e.stake) > 0) || isNaN(Date.parse(e.placed)) || !Array.isArray(e.picks)) return null;
  const picks = e.picks.slice(0, 20).map(p => { const win = finite(p?.win);
    return { text: text(p?.text), game: text(p?.game), app: text(p?.app, 40), type: text(p?.type, 40), line: finite(p?.line), win: win >= 0 && win <= 1 ? win : null, start: isNaN(Date.parse(p?.start)) ? null : p.start, result: oneOf(p?.result, ['hit', 'miss', 'void']) }; });
  const result = picks.every(p => p.result) ? oneOf(e.result, ['done', 'void']) : null;
  return { id: UUID.test(e.id) ? e.id : crypto.randomUUID(), placed: new Date(e.placed).toISOString(), stake: finite(e.stake), mode: e.mode === 'flex' ? 'flex' : 'power', promo: !!e.promo,
    table: Array.isArray(e.table) && e.table.length ? e.table.slice(0, 21).map(x => finite(x) || 0) : [0], picks, result, returned: result ? finite(e.returned) || 0 : null };
}
const cleanSettings = x => {
  const amt = v => finite(v) > 0 ? finite(v) : null, u = {};
  for (const [k, d] of Object.entries(blank().usual)) { const v = x.usual ? x.usual[k] : d; u[k] = v && finite(v.n) > 0 && finite(v.x) > 1 ? { n: finite(v.n), x: finite(v.x) } : null; }
  return { limit: amt(x.limit), nextLimit: x.nextLimit && !isNaN(Date.parse(x.nextLimit.from)) ? { amount: amt(x.nextLimit.amount), from: x.nextLimit.from } : null, usual: u };
};

// ---------- sharing ----------
export const settingsOf = d => ({ limit: d.limit, nextLimit: d.nextLimit, usual: d.usual });
export const touch = (d, ...ids) => ({ ...d, dirty: [...new Set([...d.dirty, ...ids])] }); // needs uploading
export function merge(d, rows, settings, me) {
  const mine = new Map(), others = [];
  for (const r of rows) {
    const e = cleanEntry(r.data); if (!e) continue;
    if (r.user_id !== me) others.push({ ...e, uid: r.user_id });
    else if (!d.gone.includes(e.id)) mine.set(e.id, e);
  }
  for (const e of d.entries) if (d.dirty.includes(e.id)) mine.set(e.id, e); // changes not sent yet win
  const entries = [...mine.values()].sort((a, b) => Date.parse(b.placed) - Date.parse(a.placed));
  return { data: { ...d, entries, ...(settings && !d.settingsDirty ? cleanSettings(settings) : {}) }, others };
}

export function exportData(d) { const { key, dirty, gone, settingsDirty, owner, ...rest } = d; return JSON.stringify({ app: 'pick-check', ...rest }, null, 1); }
export function importData(d, json, now = new Date()) {
  let x; try { x = JSON.parse(json); } catch { throw new Error('That isn’t a Pick Check backup.'); }
  const entries = x?.app === 'pick-check' && Array.isArray(x.entries) ? x.entries.map(cleanEntry) : [null];
  if (entries.includes(null)) throw new Error('That isn’t a Pick Check backup.');
  const cur = activeLimit(d, now), merged = { ...blank(), ...cleanSettings(x), entries, key: d.key };
  const theirs = activeLimit(merged, now);
  return cur != null && (theirs == null || theirs > cur) ? { ...merged, limit: cur, nextLimit: d.nextLimit } : merged;
}
