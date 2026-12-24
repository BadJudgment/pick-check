// Everything saved on the phone: settings, entries and the weekly limit.
import { nameKey } from './odds.js';
const KEY = 'pickcheck.v1'; // Gym Log shares this web address, so keep the prefix
export const blank = () => ({ v: 1, key: '', limit: null, nextLimit: null, usual: { prizepicks: { n: 3, x: 6 }, underdog: { n: 3, x: 6 }, pick6: null, parlayplay: null }, entries: [] });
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
  const picks = done.flatMap(e => e.picks.filter(p => matches(p, q)).map(p => ({ ...p, promo: e.promo }))).filter(p => (p.result === 'hit' || p.result === 'miss') && p.win != null);
  const sum = (name, l) => ({ name, n: l.length, predicted: l.reduce((s, p) => s + p.win, 0) / l.length, actual: l.filter(p => p.result === 'hit').length / l.length });
  const by = f => [...new Set(picks.map(f))].filter(Boolean).map(v => sum(v, picks.filter(p => f(p) === v)));
  const staked = done.reduce((s, e) => s + e.stake, 0), back = done.reduce((s, e) => s + (e.returned || 0), 0);
  return { entries: done, count: done.length, staked, returned: back, profit: back - staked, all: sum('All picks', picks),
    groups: [...by(p => p.app), ...by(p => p.type), ...by(p => p.promo ? 'Promo entries' : 'Regular entries')] };
}

export function exportData(d) { const { key, ...rest } = d; return JSON.stringify({ app: 'pick-check', ...rest }, null, 1); }
export function importData(d, text, now = new Date()) {
  let x; try { x = JSON.parse(text); } catch { throw new Error('That isn’t a Pick Check backup.'); }
  const ok = x?.app === 'pick-check' && Array.isArray(x.entries) && x.entries.every(e => e && e.stake > 0 && !isNaN(Date.parse(e.placed)) && Array.isArray(e.picks));
  if (!ok) throw new Error('That isn’t a Pick Check backup.');
  const { app, key, ...rest } = x;
  const cur = activeLimit(d, now), theirs = activeLimit({ ...blank(), ...rest }, now);
  const merged = { ...blank(), ...rest, key: d.key };
  return cur != null && (theirs == null || theirs > cur) ? { ...merged, limit: cur, nextLimit: d.nextLimit } : merged;
}
