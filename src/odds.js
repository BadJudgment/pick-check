// Reads The Odds API and compares each app's line with sportsbooks on the exact same line.
import { fairTwoWay, median } from './math.js';
export const APPS = { prizepicks: 'PrizePicks', underdog: 'Underdog', pick6: 'DK Pick6', parlayplay: 'ParlayPlay' };
export const STATS = { player_pass_yds: 'passing yards', player_rush_yds: 'rushing yards', player_receptions: 'receptions' };
export const SPORTS = { nfl: 'americanfootball_nfl', ncaaf: 'americanfootball_ncaaf' };
// Up to 10 books bill as one region, so 4 apps + 6 free-plan sportsbooks.
export const BOOKS = [...Object.keys(APPS), 'draftkings', 'fanduel', 'betmgm', 'betrivers', 'bovada', 'hardrockbet'];
export const MARKETS = Object.keys(STATS).flatMap(k => [k, k + '_alternate']);
export const MIN_BOOKS = 3, MIN_WIN = 0.6;
const MIN_HOLD = 1.07; // least cut assumed when a book posts only one side

export const nameKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[.'’`]/g, '').replace(/-/g, ' ').replace(/\s+(jr|sr|ii|iii|iv|v)$/, '').replace(/\s+/g, ' ').trim();
export const started = p => Date.parse(p.start) <= Date.now();
const hedge = s => s === 'Over' ? 'Under' : 'Over';

export function parseGame(g) {
  const books = {}, holds = {}, offers = [];
  for (const b of g.bookmakers || []) {
    for (const m of b.markets || []) {
      const stat = m.key.replace(/_alternate$/, ''), alt = m.key !== stat;
      if (!STATS[stat]) continue;
      for (const x of m.outcomes || []) {
        if (!['Over', 'Under'].includes(x.name) || !x.description || !Number.isFinite(x.point)) continue;
        const k = `${nameKey(x.description)}|${stat}`;
        if (APPS[b.key]) offers.push({ app: b.key, k, stat, alt, x });
        else if (x.price > 1) {
          const line = ((books[k] ??= {})[x.point] ??= {})[b.key] ??= {};
          line[x.name] ??= x.price;
        }
      }
    }
  }
  // Each book's usual cut, taken from the lines where it posts both sides.
  for (const lines of Object.values(books)) for (const at of Object.values(lines)) for (const [b, s] of Object.entries(at))
    if (s.Over && s.Under) (holds[b] ??= []).push(1 / s.Over + 1 / s.Under);
  const ladder = (k, side) => {
    const out = {};
    for (const [line, at] of Object.entries(books[k] || {})) {
      const ps = []; let oneSided = 0;
      for (const [b, s] of Object.entries(at)) {
        if (!s[side]) continue;
        if (s[hedge(side)]) ps.push(fairTwoWay(s[side], s[hedge(side)]));
        else { oneSided++; ps.push(1 / s[side] / Math.max(MIN_HOLD, median(holds[b] || []) || 0)); }
      }
      if (ps.length) out[line] = { win: median(ps), books: ps.length, rough: oneSided * 2 >= ps.length };
    }
    return out;
  };
  const picks = new Map(); let unpriced = 0;
  for (const { app, k, stat, alt, x } of offers) {
    const id = [g.id, app, k, x.name, x.point].join('|');
    if (picks.has(id)) continue;
    const lines = ladder(k, x.name), at = lines[x.point];
    if (!at) { unpriced++; continue; }
    const mult = Number(x.multiplier);
    const multiplier = app !== 'prizepicks' && mult > 0 ? mult : null;
    const type = !alt ? 'Standard' : app === 'prizepicks' ? (x.price === 2 ? 'Demon' : 'Goblin') : 'Adjusted';
    picks.set(id, { id, gameId: g.id, app, type, player: x.description, stat, side: x.name, line: x.point, multiplier,
      ...at, ladder: lines, game: `${g.away_team} at ${g.home_team}`, start: g.commence_time });
  }
  return { picks: [...picks.values()], unpriced };
}

// The worst line for you that sportsbooks still price well enough. Stops at the first one that fails.
export function cutoff(p) {
  const dir = p.side === 'Over' ? 1 : -1;
  const lines = Object.keys(p.ladder).map(Number).filter(l => (l - p.line) * dir >= 0).sort((a, b) => (a - b) * dir);
  let best = p.line;
  for (const l of lines) { const a = p.ladder[l]; if (a.books < MIN_BOOKS || a.win < MIN_WIN) break; best = l; }
  return best;
}
export function topPicks(picks, { minBooks = MIN_BOOKS, minWin = MIN_WIN } = {}) {
  const seen = new Map();
  for (const p of picks.filter(p => p.books >= minBooks && p.win >= minWin && !started(p)).sort((a, b) => b.win - a.win || b.books - a.books)) {
    const k = [p.gameId, nameKey(p.player), p.stat].join('|');
    seen.has(k) ? seen.get(k).others.push(p) : seen.set(k, { ...p, others: [] });
  }
  return [...seen.values()];
}
export function recheck(p, fresh) {
  if (started(p)) return { status: 'locked' };
  const same = fresh.filter(q => q.app === p.app && q.stat === p.stat && q.side === p.side && nameKey(q.player) === nameKey(p.player));
  const exact = same.find(q => q.line === p.line);
  if (exact) return { status: exact.win >= MIN_WIN && exact.books >= MIN_BOOKS ? 'good' : 'moved', line: exact.line, win: exact.win, pick: exact };
  const near = same.filter(q => q.type === p.type).sort((a, b) => Math.abs(a.line - p.line) - Math.abs(b.line - p.line))[0];
  return near ? { status: 'moved', line: near.line, win: near.win, pick: near } : { status: 'gone' };
}

const ERR = {
  MISSING_KEY: 'Add your Odds API key in Settings.', INVALID_KEY: 'That Odds API key didn’t work. Check it in Settings.',
  DEACTIVATED_KEY: 'That Odds API key has been turned off. Get a new one and update Settings.',
  OUT_OF_USAGE_CREDITS: 'You’re out of free odds credits for this month.', EXCEEDED_FREQ_LIMIT: 'Too many checks at once. Wait a few seconds and try again.',
  EVENT_NOT_FOUND: 'That game is no longer listed.',
};
const SHARED = {
  NOT_MEMBER: 'You’re not in this shared account anymore. Ask the owner for a new invite.', NO_KEY: 'The shared odds key isn’t set up yet. The owner adds it in Supabase.',
  INVALID_KEY: 'The shared odds key didn’t work. The owner needs to check it in Supabase.', DEACTIVATED_KEY: 'The shared odds key was turned off. The owner needs to replace it in Supabase.',
  OUT_OF_USAGE_CREDITS: 'You’re both out of free odds credits for this month.',
};
export const plainError = (code, status, shared) => (shared && SHARED[code]) || ERR[code] || `The odds check had a problem (${status}). Try again soon.`;
async function call(path, params, key, f) {
  let r;
  try { r = await f(`https://api.the-odds-api.com/v4/sports/${path}?${new URLSearchParams({ apiKey: key, ...params })}`); }
  catch { throw new Error('Couldn’t reach The Odds API. Check your connection.'); }
  const body = await r.json().catch(() => null), left = r.headers.get('x-requests-remaining');
  if (!r.ok || !body) throw Object.assign(new Error(plainError(body?.error_code, r.status)), { code: body?.error_code });
  return { body, left: left == null ? null : Number(left) };
}
export const getEvents = (sport, key, f = fetch) => call(`${SPORTS[sport]}/events`, {}, key, f); // free
export const getGame = (sport, id, key, f = fetch) => call(`${SPORTS[sport]}/events/${id}/odds`,
  { bookmakers: BOOKS.join(','), markets: MARKETS.join(','), oddsFormat: 'decimal', includeMultipliers: 'true' }, key, f);
