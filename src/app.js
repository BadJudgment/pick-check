import * as M from './math.js';
import * as O from './odds.js';
import * as S from './store.js';
const $ = s => document.querySelector(s), view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pct = (p, d = 0) => p == null ? '–' : (p * 100).toFixed(d) + '%';
const usd = n => (n < 0 ? '−$' : '$') + Math.abs(n).toFixed(2);
const when = t => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const mins = t => Math.max(0, Math.round((Date.now() - t) / 6e4));
const age = t => mins(t) < 1 ? 'just now' : mins(t) < 60 ? `${mins(t)} min ago` : `${Math.floor(mins(t) / 60)} hr ${mins(t) % 60} min ago`;
const num = v => v === '' || v == null ? null : Number.isFinite(Number(v)) ? Number(v) : null;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const sideWord = p => p.side === 'Over' ? 'over' : 'under';

let data = S.load(), tab = 'picks', busy = '', q = '', allPast = false;
const TMP = 'pickcheck.session';
const freshSlip = () => ({ items: [], mode: 'power', stake: '', payout: '', flex: {}, boost: '', max: '' });
let ses = { sport: 'nfl', games: [], chosen: [], picks: [], unpriced: 0, checked: null, checkedIds: [], errors: [], left: null, app: '', sort: 'win', thin: false, more: false, slip: freshSlip() };
try { ses = { ...ses, ...JSON.parse(localStorage.getItem(TMP)) }; } catch { /* start clean */ }
const keep = () => { try { localStorage.setItem(TMP, JSON.stringify(ses)); } catch { toast('Your phone is out of storage for this app.'); } };
function store(d) { try { S.save(d); data = d; return true; } catch { toast('Couldn’t save. Your phone is out of storage for this app.'); return false; } }
let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 4000); }

// ---------- Picks ----------
function value(p) { // break-even for the entry you usually play in that app
  const u = data.usual[p.app], n = u?.n || 3, known = p.type === 'Standard' || p.multiplier;
  const be = u && known ? M.breakEven(u.x, u.n) / (p.multiplier || 1) : null;
  return { be, edge: be == null ? null : p.win - be, n, min: Math.ceil(p.win ** -n * 100) / 100 };
}
function reason(p) {
  const main = Object.entries(p.ladder).sort((a, b) => Math.abs(a[1].win - .5) - Math.abs(b[1].win - .5))[0];
  const room = main ? (Number(main[0]) - p.line) * (p.side === 'Over' ? 1 : -1) : 0, unit = p.stat.includes('yds') ? 'yards' : 'catches';
  return `${plural(p.books, 'sportsbook')} price${p.books === 1 ? 's' : ''} this exact line.` + (room > 0 ? ` The coin-flip line is about ${main[0]}, so you get ${room} ${unit} of room.` : '');
}
const bar = (win, be) => `<svg class="bar" viewBox="0 0 100 14" preserveAspectRatio="none" aria-hidden="true"><rect class="t" y="4" width="100" height="6"/><rect class="w" y="4" width="${win * 100}" height="6"/>${be ? `<rect class="b" x="${Math.min(99, be * 100)}" width="1" height="14"/>` : ''}</svg>`;
const lineText = p => p.stat ? `${sideWord(p)} ${p.line} ${O.STATS[p.stat]}` : p.desc;
function pickCard(p) {
  const v = value(p), c = O.cutoff(p), dir = p.side === 'Over' ? 'lower' : 'higher', inSlip = ses.slip.items.some(i => i.id === p.id);
  const locked = O.started(p);
  return `<article class="card pick"><div><div class="big num">${Math.round(p.win * 100)}<small>%</small></div><div class="tag">${p.rough ? 'rough win est.' : 'est. win'}</div></div>
  <div><h3>${esc(p.player)}</h3><div>${esc(lineText(p))}</div><div class="tag">${O.APPS[p.app]} · ${p.type}${p.multiplier ? ` ${p.multiplier}x` : ''}</div></div>
  <div class="rest">${bar(p.win, v.be)}
  <p class="small">${v.be != null ? `<b>Break-even ${pct(v.be, 1)}</b> on your usual ${v.n}-pick. ${v.edge >= 0 ? `<span class="good">${(v.edge * 100).toFixed(1)} points above.</span>` : `<span class="bad">${(-v.edge * 100).toFixed(1)} points short.</span>`}`
    : `<b>Break-even depends on the payout.</b> ${v.n} picks like this need at least ${v.min.toFixed(2)}x.`}</p>
  <p class="small">${reason(p)}</p>
  <p class="small"><b>Good at ${c} or ${dir}.</b> Skip it past ${c}.</p>
  <p class="small dim">${esc(p.game)}, ${when(p.start)}</p>
  ${p.books < O.MIN_BOOKS ? `<div class="note">Only ${plural(p.books, 'sportsbook')} to go on. Don’t lean on this number.</div>` : ''}
  ${p.others?.length ? `<details><summary>${plural(p.others.length, 'other option')} for this player</summary>${p.others.map(o => `<div class="row split small"><span>${pct(o.win)} · ${esc(lineText(o))}<br><span class="dim">${O.APPS[o.app]} · ${o.type}</span></span><button data-act="add" data-id="${esc(o.id)}">Add</button></div>`).join('')}</details>` : ''}
  <button class="wide" data-act="add" data-id="${esc(p.id)}" ${inSlip || locked ? 'disabled' : ''}>${locked ? 'Game started' : inSlip ? 'In your entry' : 'Add to entry'}</button></div></article>`;
}
function ranked() {
  let l = O.topPicks(ses.picks.filter(p => !ses.app || p.app === ses.app), ses.thin ? { minBooks: 1 } : {});
  if (ses.sort === 'edge') l = l.filter(p => value(p).edge != null).sort((a, b) => value(b).edge - value(a).edge);
  return l;
}
function picksView() {
  if (!data.key) return `<h1>Safest picks, checked when you want</h1><p>Pick Check compares PrizePicks and Underdog lines with sportsbook odds, then shows what’s most likely to hit and whether the payout is worth it.</p>
    <p>You need a free Odds API key first. It takes about two minutes and no card.</p><button class="go wide" data-act="tab" data-tab="settings">Set up</button>`;
  const up = ses.games.filter(g => Date.parse(g.commence_time) > Date.now()), n = ses.chosen.filter(id => up.some(g => g.id === id)).length;
  const list = ses.checked ? ranked() : [], shown = ses.more ? list : list.slice(0, 5);
  const thinN = ses.picks.filter(p => p.books < O.MIN_BOOKS && p.win >= O.MIN_WIN).length, apps = [...new Set(ses.picks.map(p => p.app))];
  return `<h1>Picks</h1><div class="row">${Object.entries({ nfl: 'NFL', ncaaf: 'College' }).map(([k, v]) => `<button data-act="sport" data-v="${k}" class="${ses.sport === k ? 'on' : ''}" aria-pressed="${ses.sport === k}">${v}</button>`).join('')}</div>
  <details class="card" ${ses.checked ? '' : 'open'}><summary>${n ? `${plural(n, 'game')} chosen` : 'Choose games'}</summary>
  ${up.length ? up.slice(0, 60).map(g => `<label class="game"><input type="checkbox" data-act="game" data-id="${esc(g.id)}" ${ses.chosen.includes(g.id) ? 'checked' : ''}><span>${esc(g.away_team)} at ${esc(g.home_team)}<br><span class="dim small">${when(g.commence_time)}</span></span></label>`).join('')
    : `<p class="dim">${busy === 'games' ? 'Loading games…' : 'No upcoming games listed.'}</p>`}
  <button class="wide" data-act="games" ${busy ? 'disabled' : ''}>Refresh games (free)</button></details>
  <button class="go wide" data-act="check" ${!n || busy ? 'disabled' : ''}>${busy === 'check' ? 'Checking…' : n ? `Check picks · up to ${n * 6} credits` : 'Check picks'}</button>
  <p class="small dim num">${ses.left == null ? 'Free plan: 500 credits a month.' : `${ses.left} free credits left this month.`}</p>
  ${ses.errors.map(e => `<div class="note">${esc(e)}</div>`).join('')}
  ${ses.checked ? `<h2>Safest right now</h2><p class="small ${mins(ses.checked) >= 60 ? 'bad' : 'dim'}">Odds checked ${age(ses.checked)}.${mins(ses.checked) >= 60 ? ' Check again before you play.' : ''} Lines keep moving, so match the app before you bet.</p>
  <div class="note">These numbers don’t include injury news. Teams name inactive players about 90 minutes before kickoff.</div>
  <div class="row"><select data-act="app" aria-label="App"><option value="">All apps</option>${apps.map(a => `<option value="${a}" ${ses.app === a ? 'selected' : ''}>${O.APPS[a]}</option>`).join('')}</select></div>
  <div class="row" role="group" aria-label="Sort"><button data-act="sort" data-v="win" class="${ses.sort === 'win' ? 'on' : ''}">Safest</button><button data-act="sort" data-v="edge" class="${ses.sort === 'edge' ? 'on' : ''}">Best value</button></div><p></p>
  ${shown.map(pickCard).join('') || `<div class="card"><h3>Nothing qualifies</h3><p class="small">${ses.sort === 'edge' ? 'Best value needs a known payout, so goblins only show under Safest. ' : ''}A pick needs 3 sportsbooks on the exact line and a 60% win chance. Props often fill in closer to kickoff.</p></div>`}
  ${list.length > 5 ? `<button class="wide" data-act="more">${ses.more ? 'Show top 5' : `Show all ${list.length}`}</button>` : ''}
  ${thinN || ses.thin ? `<button class="wide" data-act="thin">${ses.thin ? 'Hide' : 'Include'} picks with only 1 or 2 sportsbooks</button>` : ''}
  ${ses.unpriced ? `<p class="small dim">${plural(ses.unpriced, 'app line')} had no sportsbook at the same number, so ${ses.unpriced === 1 ? 'it was' : 'they were'} left out.</p>` : ''}
  ${shown.length ? takeButton() : ''}` : ''}`;
}
function prompt() {
  const items = ses.slip.items.filter(p => p.win != null), src = items.length ? items : ranked().slice(0, 8), sl = ses.slip, t = table();
  return `Today is ${new Date().toDateString()}. I'm deciding whether to play a football pick'em entry. I like safer picks, even when they pay less.

${items.length ? 'My entry so far' : 'The safest picks I found'} (win % is from sportsbook odds with their cut removed, checked ${ses.checked ? new Date(ses.checked).toLocaleString() : 'earlier'}):
${src.map((p, i) => `${i + 1}. ${p.player || ''} ${lineText(p)} | ${p.appName || O.APPS[p.app]} ${p.type} | ${pct(p.win)}${p.rough ? ' rough' : ''} | ${p.books ? plural(p.books, 'book') : 'entered by hand'}${p.game ? ` | ${p.game}, ${when(p.start)}` : ''}`).join('\n')}
${items.length && t ? `\nPayout: ${num(sl.boost) ? `promo ${sl.boost}x (normally ${sl.payout || '?'}x)` : `${sl.payout}x`}${sl.mode === 'flex' ? ', flex' : ', all must hit'}.` : ''}
Search for the latest injuries, inactives, roles, matchups and weather. Then tell me what you think is best and why: rank up to 5, give one reason and one thing that could go wrong for each, say which to leave off, and suggest one entry of 2 or 3 picks from different games. Keep the win percentages as given; if news makes one out of date, tell me to recheck it. Say so if none are worth playing. Keep it short enough to read on a phone.`;
}
const takeButton = () => `<a class="btn go wide" data-act="take" target="_blank" rel="noopener" href="https://claude.ai/new?q=${esc(encodeURIComponent(prompt()))}">Get Claude’s take</a><p class="small dim">Opens Claude with these picks filled in and copies them too. This is the only part that uses your Claude tokens.</p>`;

async function loadGames() {
  busy = 'games'; draw();
  try { const r = await O.getEvents(ses.sport, data.key); ses.games = r.body; ses.left = r.left ?? ses.left; ses.errors = []; }
  catch (e) { ses.errors = [e.message]; }
  busy = ''; keep(); draw();
}
async function fetchGames(jobs) { // jobs: [{id, sport}]; keeps whatever finishes
  const picks = [], ok = [], errors = new Set(); let unpriced = 0, stop = false; const queue = [...jobs];
  await Promise.all([1, 2, 3].map(async () => {
    while (queue.length && !stop) {
      const j = queue.shift();
      try {
        const r = await O.getGame(j.sport, j.id, data.key), g = O.parseGame(r.body);
        picks.push(...g.picks.map(p => ({ ...p, sport: j.sport }))); unpriced += g.unpriced; ok.push(j.id);
        if (r.left != null) ses.left = Math.min(r.left, ses.left ?? Infinity);
      } catch (e) { errors.add(e.message); if (/KEY|CREDITS/.test(e.code || '')) stop = true; }
    }
  }));
  const err = [...errors]; if (err.length && ok.length) err.push(`${ok.length} of ${plural(jobs.length, 'game')} finished. Those are shown below.`);
  return { picks, ok, unpriced, errors: err };
}
function recheckSlip(picks, ok) {
  ses.slip.items = ses.slip.items.map(p => {
    if (!p.stat || !ok.includes(p.gameId)) return p;
    const r = O.recheck(p, picks), at = Date.now();
    if (r.status === 'good' || (r.pick && r.line === p.line)) return { ...p, ...r.pick, status: r.status, now: null, checkedAt: at };
    return { ...p, status: r.status, now: r.pick ? { line: r.line, win: r.win } : null, ladder: r.pick?.ladder || p.ladder, checkedAt: at };
  });
}
async function check() {
  const up = ses.games.filter(g => ses.chosen.includes(g.id) && Date.parse(g.commence_time) > Date.now());
  busy = 'check'; ses.errors = []; draw();
  const r = await fetchGames(up.map(g => ({ id: g.id, sport: ses.sport })));
  ses.errors = r.errors;
  if (r.ok.length) { Object.assign(ses, { picks: r.picks, unpriced: r.unpriced, checked: Date.now(), checkedIds: r.ok, app: '', more: false }); recheckSlip(r.picks, r.ok); }
  busy = ''; keep(); draw();
}
async function recheckEntry() {
  const jobs = [...new Map(ses.slip.items.filter(p => p.stat && !O.started(p)).map(p => [p.gameId, { id: p.gameId, sport: p.sport }])).values()];
  busy = 'check'; draw();
  const r = await fetchGames(jobs); recheckSlip(r.picks, r.ok);
  busy = ''; keep(); draw(); toast(r.errors[0] || 'Odds updated.');
}

// ---------- Entry ----------
function table(boosted = true) { // payout by number of hits, or null until filled in
  const s = ses.slip, n = s.items.length, top = (boosted && num(s.boost)) || num(s.payout);
  if (!n || !(top > 0)) return null;
  const t = M.powerTable(n, top);
  if (s.mode === 'flex') for (const k of [n - 1, n - 2]) if (k > 0) t[k] = num(s.flex[n - k]) || 0;
  return t;
}
function setLine(p, line) {
  const at = p.ladder?.[line];
  return { ...p, line, status: null, now: null, ...(at ? { win: at.win, books: at.books, rough: at.rough } : { win: null, books: 0 }) };
}
function entryMath() {
  const s = ses.slip, items = s.items, stake = num(s.stake), t = table(), base = table(false);
  if (!items.length) return '';
  if (items.some(p => p.win == null)) return `<div class="note">No sportsbook has a price at one of your lines, so I can’t rate this entry. Check the odds again or remove that pick.</div>`;
  const ps = items.map(p => p.win), avg = ps.reduce((a, b) => a + b, 0) / ps.length;
  const all = ps.reduce((a, b) => a * b, 1);
  if (!t) return `<p>All ${ps.length} hit ${pct(all)} of the time. Worth playing at <b>${(Math.ceil(100 / all) / 100).toFixed(2)}x or better</b>. Enter the payout the app shows.</p>`;
  const r = M.evaluate(ps, t), be = M.breakEvenTable(t), promo = num(s.boost) > 0 && base, b = promo && M.evaluate(ps, base), bbe = promo && M.breakEvenTable(base);
  const ok = r.ev > 0;
  return `<h3 class="${ok ? 'good' : 'bad'}">${ok ? 'Worth it at this payout' : 'Skip it at this payout'}</h3>
  <p class="small">${ok ? `It should still lose about ${pct(1 - r.cash)} of the time.` : 'The payout is too low for the risk, even if these picks usually hit.'}</p>
  <dl class="num"><dt>Chance it pays anything</dt><dd>${pct(r.cash)}</dd><dt>Break-even per pick</dt><dd>${pct(be, 1)}</dd><dt>Your picks average</dt><dd>${pct(avg, 1)}</dd>
  <dt>Expected ${r.ev >= 0 ? 'profit' : 'loss'}${stake ? ` on ${usd(stake)}` : ' per $10'}</dt><dd class="${ok ? 'good' : 'bad'}">${usd(Math.abs(r.ev) * (stake || 10))}</dd>
  ${promo ? `<dt>Without the promo (needs ${pct(bbe, 1)})</dt><dd>${b.ev > 0 ? "Worth it" : "Skip"}</dd>` : ''}</dl>`;
}
function warnings() {
  const l = ses.slip.items, w = [], dup = f => { const v = l.map(f).filter(Boolean); return new Set(v).size < v.length; };
  if (dup(p => p.player && p.stat && O.nameKey(p.player))) w.push('The same player is in here twice. Most apps won’t allow that.');
  if (dup(p => p.gameId)) w.push('Some picks are from the same game. Their results are linked, so the real chance could be higher or lower than shown.');
  if (new Set(l.map(p => p.appName || O.APPS[p.app])).size > 1) w.push('These picks are from different apps, so they can’t go in one entry.');
  if (l.some(p => p.stat && O.started(p))) w.push('A game has started, so its pregame win % no longer applies. Only save this if you placed it before kickoff.');
  else if (l.some(p => p.stat && mins(p.checkedAt || 0) >= 60)) w.push('Some of these odds are over an hour old. Check again before you play.');
  if (l.some(p => p.rough)) w.push('Rough numbers are included. Sportsbooks posted only one side, so their cut is estimated.');
  return w.map(x => `<div class="note">${x}</div>`).join('');
}
const limitLine = () => { const lim = S.activeLimit(data), sp = S.spentThisWeek(data); return lim == null ? `${usd(sp)} staked this week. No weekly limit set.` : `${usd(Math.max(0, lim - sp))} left of your ${usd(lim)} weekly limit.`; };
function entryView() {
  const s = ses.slip, n = s.items.length, f = (k, l, ph = '') => `<div><label for="f-${k}">${l}</label><input id="f-${k}" data-in="${k}" inputmode="decimal" placeholder="${ph}" value="${esc(s[k])}"></div>`;
  return `<h1>Entry</h1>${!n ? '<p>Add picks from the Picks tab, or enter a promo from any app by hand.</p>' : ''}
  ${s.items.map((p, i) => `<article class="card"><div class="row split"><h3>${esc(p.player || p.desc)}</h3><b class="num">${p.win == null ? 'No price' : pct(p.win)}</b></div>
    <p class="small">${p.stat ? esc(lineText(p)) : ''} <span class="dim">${esc(p.appName || O.APPS[p.app])} · ${p.type}</span></p>
    ${p.status === 'good' ? '<p class="good">Still good</p>' : p.status === 'moved' ? `<p class="bad">${p.now ? `Moved. The line is now ${p.now.line} (${pct(p.now.win)}).` : 'Moved. It no longer meets the 60% and 3-sportsbook bar.'}</p>` : p.status === 'gone' ? '<p class="bad">Gone. The app may have pulled it, often because of injury news.</p>' : ''}
    <div class="row">${p.stat ? `<label for="l${i}">Line you’re getting</label><input id="l${i}" data-line="${i}" inputmode="decimal" value="${p.line}">` : ''}<button data-act="remove" data-i="${i}">Remove</button></div></article>`).join('')}
  ${s.items.some(p => p.stat && !O.started(p)) ? `<button class="wide" data-act="recheck" ${busy ? 'disabled' : ''}>${busy ? 'Checking…' : `Check these again · up to ${new Set(s.items.filter(p => p.stat && !O.started(p)).map(p => p.gameId)).size * 6} credits`}</button>` : ''}
  <details ${n ? '' : 'open'}><summary>Add a pick by hand</summary><div class="card"><p class="small dim">For any app or promo that isn’t listed. Find the same bet at a sportsbook and enter its odds.</p>
    <label for="m-app">App</label><input id="m-app" placeholder="FanDuel"><label for="m-desc">Pick</label><input id="m-desc" placeholder="Player over 49.5 rushing yards">
    <div class="two"><div><label for="m-a">Odds for your side</label><input id="m-a" placeholder="-150"></div><div><label for="m-b">Odds for the other side</label><input id="m-b" placeholder="+125"></div></div>
    <button class="wide" data-act="manual">Add pick</button></div></details>
  ${n ? `<h2>Payout</h2><div class="row"><button data-act="mode" data-v="power" class="${s.mode === 'power' ? 'on' : ''}">All must hit</button><button data-act="mode" data-v="flex" class="${s.mode === 'flex' ? 'on' : ''}" ${n < 2 ? 'disabled' : ''}>Flex</button></div>
  <div class="two">${f('stake', 'Stake ($)', '10')}${f('payout', n === 1 ? "Pays if it hits (x)" : n === 2 ? "Pays if both hit (x)" : `Pays if all ${n} hit (x)`, 'e.g. 3')}</div>
  ${s.mode === 'flex' ? `<div class="two">${[1, 2].filter(k => n - k > 0).map(k => `<div><label for="fx${k}">Pays if ${n - k} hit (x)</label><input id="fx${k}" data-flex="${k}" inputmode="decimal" value="${esc(s.flex[k])}"></div>`).join('')}</div>` : ''}
  <details ${s.boost ? 'open' : ''}><summary>Playing a promo?</summary><div class="two">${f('boost', 'Boosted payout (x)')}${f('max', 'Most you can stake ($)')}</div></details>
  <div class="card" id="math">${entryMath()}</div><div id="warn">${warnings()}</div>
  <p class="small dim num">${limitLine()}</p><button class="go wide" data-act="save">Save entry</button><p class="small dim">Saving only logs it here. Place the entry in the app yourself.</p>${takeButton()}` : ''}`;
}
function saveEntry() {
  const s = ses.slip, stake = num(s.stake), t = table(), max = num(s.max);
  if (!(stake > 0)) return toast('Enter your stake.');
  if (!t) return toast('Enter the payout the app shows.');
  if (num(s.boost) && max && stake > max) return toast(`This promo tops out at ${usd(max)}.`);
  if (!S.canStake(data, stake)) return toast(`That goes over your weekly limit. ${limitLine()}`);
  const e = { id: crypto.randomUUID(), placed: new Date().toISOString(), stake, table: t, mode: s.mode, promo: num(s.boost) > 0, returned: null, result: null,
    picks: s.items.map(p => ({ text: p.stat ? `${p.player} ${lineText(p)}` : p.desc, app: p.appName || O.APPS[p.app], type: p.type, game: p.game, line: p.line, win: p.win, start: p.start, result: null })) };
  if (!store({ ...data, entries: [e, ...data.entries] })) return;
  ses.slip = freshSlip(); keep(); tab = 'record'; draw(true); toast('Saved. Good luck.');
}

// ---------- Record ----------
function guess(e) { // what the app should have paid; blank when a void changes the payout
  if (e.picks.some(p => !p.result)) return '';
  if (e.picks.every(p => p.result === 'void')) return e.stake;
  const misses = e.picks.filter(p => p.result === 'miss').length;
  if (e.picks.some(p => p.result === 'void')) return e.mode === 'power' && misses ? 0 : '';
  return Math.round((e.table[e.picks.length - misses] || 0) * e.stake * 100) / 100;
}
function recordView() {
  const open = data.entries.filter(e => !e.result), done = data.entries.some(e => e.result);
  return `<h1>History</h1><p class="small dim num">${limitLine()}</p>
  ${open.length ? '<h2>Waiting on results</h2>' : ''}${open.map(e => `<article class="card"><div class="row split"><h3>${usd(e.stake)} to win ${usd(e.table.at(-1) * e.stake)}</h3>${e.promo ? '<span class="tag">Promo</span>' : ''}</div>
    ${e.picks.map((p, i) => `<p class="small">${esc(p.text)} <span class="dim">${pct(p.win)}</span></p><div class="row" role="group" aria-label="Result">${['hit', 'miss', 'void'].map(x => `<button data-act="mark" data-id="${e.id}" data-i="${i}" data-v="${x}" class="${p.result === x ? 'on' : ''}" aria-pressed="${p.result === x}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div>`).join('')}
    ${e.picks.every(p => p.result) ? `<label for="r${e.id}">Total paid back, including your stake ($)</label><input id="r${e.id}" inputmode="decimal" value="${guess(e)}">${e.picks.some(p => p.result === 'void') ? '<p class="small dim">A void usually changes the payout, so copy it from the app.</p>' : ''}<button class="go wide" data-act="settle" data-id="${e.id}">Finish entry</button>` : ''}
    ${Date.now() - Date.parse(e.placed) < 6e5 ? `<button class="wide" data-act="undo" data-id="${e.id}">Delete, I saved this by mistake</button>` : ''}</article>`).join('')}
  <h2>Results</h2>${done ? `<label for="q">Search by player or team</label><input id="q" type="search" autocomplete="off" autocorrect="off" enterkeyhint="search" placeholder="Player or team name" value="${esc(q)}"><div id="hist" aria-live="polite">${historyResults()}</div>`
    : '<p>Finished entries show up here with what they paid, and how often picks hit compared with what the app predicted.</p>'}`;
}
function historyResults() {
  const r = S.record(data, q), found = q.trim();
  const row = g => `<tr><td>${esc(g.name)}</td><td>${g.n}</td><td>${pct(g.predicted)}</td><td>${pct(g.actual)}</td></tr>`;
  // Fully voided entries count for nothing, but still belong in the unsearched list.
  const list = found ? r.entries : data.entries.filter(e => e.result), shown = allPast ? list : list.slice(0, 20);
  if (!list.length) return `<p>Nothing matches “${esc(found)}”. Try a last name, or a full team name like Cowboys.</p>`;
  return `${r.count ? `<div class="card"><dl class="num"><dt>Picks that hit</dt><dd>${r.all.n ? pct(r.all.actual) : '–'}</dd><dt>App predicted</dt><dd>${r.all.n ? pct(r.all.predicted) : '–'}</dd>
    <dt>Staked</dt><dd>${usd(r.staked)}</dd><dt>Paid back</dt><dd>${usd(r.returned)}</dd><dt>${r.profit >= 0 ? 'Profit' : 'Loss'}</dt><dd class="${r.profit >= 0 ? 'good' : 'bad'}">${usd(Math.abs(r.profit))}</dd></dl>
    ${found ? '<p class="small dim">Hit rate covers only the matching picks. Money covers the whole entries they were in. A team search finds picks from that team’s games, on either side.</p>' : ''}</div>` : ''}
  ${r.all.n ? `<div class="card"><table class="num"><thead><tr><th>Picks</th><th>Count</th><th>Predicted</th><th>Hit</th></tr></thead><tbody>${[r.all, ...r.groups].map(row).join('')}</tbody></table>${r.all.n < 50 ? `<p class="small dim">Only ${plural(r.all.n, 'pick')} so far. Luck can explain almost anything until you have 50 or more.</p>` : ''}</div>` : ''}
  <h2>Past entries</h2>${shown.map(e => `<article class="card small"><div class="row split"><b>${when(e.placed)}</b><b class="${e.returned >= e.stake ? 'good' : 'bad'}">${e.result === 'void' ? 'Void' : `${e.returned >= e.stake ? '+' : ''}${usd(e.returned - e.stake)}`}</b></div>
    <p>${usd(e.stake)} staked, ${usd(e.returned)} paid back${e.returned > 0 && e.result !== 'void' ? ` (${+(e.returned / e.stake).toFixed(2)}x)` : ''}${e.promo ? ' · Promo' : ''}</p>
    ${e.picks.map(p => `<p><b class="${p.result === 'hit' ? 'good' : p.result === 'miss' ? 'bad' : 'dim'}">${p.result[0].toUpperCase() + p.result.slice(1)}</b> ${esc(p.text)} <span class="dim">· predicted ${pct(p.win)}${p.game ? ` · ${esc(p.game)}` : ''}</span></p>`).join('')}<button data-act="reopen" data-id="${e.id}">Fix a result</button></article>`).join('')}
  ${list.length > shown.length ? `<button class="wide" data-act="past">Show all ${list.length}</button>` : ''}`;
}

// ---------- Settings ----------
function settingsView() {
  const lim = S.activeLimit(data), nx = data.nextLimit && new Date(data.nextLimit.from) > new Date() ? data.nextLimit : null;
  return `<h1>Settings</h1>${navigator.standalone === false ? '<div class="note">Add this to your Home Screen first: tap Share, then Add to Home Screen. Open it from there before you enter anything, because Safari keeps its own separate copy.</div>' : ''}
  <h2>Odds key</h2><div class="card"><p class="small">Get a free key at <a href="https://the-odds-api.com/#get-access" target="_blank" rel="noopener">the-odds-api.com</a>. Choose the free Starter plan. The key arrives by email and stays on this phone.</p>
  <label for="key">Key</label><input id="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(data.key)}"><button class="go wide" data-act="key" ${busy ? 'disabled' : ''}>${busy ? 'Testing…' : 'Save and test (free)'}</button></div>
  <h2>Weekly limit</h2><div class="card"><p class="small">Resets Monday. Entries that go over it can’t be saved. Lowering it works right away; raising or removing it waits until next Monday. It can’t stop bets you place in the apps.</p>
  <label for="lim">Limit ($)</label><input id="lim" inputmode="decimal" value="${lim ?? ''}" placeholder="No limit"><button class="wide" data-act="limit">Save limit</button>
  ${nx ? `<p class="small">Changes to ${nx.amount == null ? 'no limit' : usd(nx.amount)} on ${new Date(nx.from).toLocaleDateString()}.</p>` : ''}<p class="small dim">If betting stops being fun, call or text <a href="tel:18004262537">1-800-GAMBLER</a>.</p></div>
  <h2>Your usual entry</h2><div class="card"><p class="small">Used for the break-even on each standard pick. Payouts change, so match these to what your app shows.</p>
  ${Object.entries(O.APPS).map(([k, v]) => `<div class="two"><div><label for="un-${k}">${v}: picks</label><input id="un-${k}" inputmode="numeric" value="${data.usual[k]?.n ?? ''}"></div><div><label for="ux-${k}">${v}: pays (x)</label><input id="ux-${k}" inputmode="decimal" value="${data.usual[k]?.x ?? ''}"></div></div>`).join('')}<button class="wide" data-act="usual">Save payouts</button></div>
  <h2>Backup</h2><div class="card"><p class="small">Your entries are only on this phone. The backup leaves out your odds key.</p><button class="wide" data-act="export">Save a backup</button><label class="btn wide" for="imp">Restore a backup</label><input id="imp" type="file" accept=".json,application/json" hidden></div>
  <p class="small dim">Win percentages are estimates from sportsbook odds, not promises.</p>`;
}

// ---------- Actions ----------
function draw(top) {
  view.innerHTML = { picks: picksView, entry: entryView, record: recordView, settings: settingsView }[tab]();
  $('#tabs').innerHTML = [['picks', 'Picks'], ['entry', `Entry${ses.slip.items.length ? ` (${ses.slip.items.length})` : ''}`], ['record', 'History'], ['settings', 'Settings']].map(([k, v]) => `<button data-act="tab" data-tab="${k}" ${tab === k ? 'aria-current="page"' : ''}>${v}</button>`).join('');
  if (top) scrollTo(0, 0);
}
const editEntry = (id, f) => store({ ...data, entries: data.entries.map(e => e.id === id ? f(e) : e) });
const acts = {
  tab: el => { tab = el.dataset.tab; draw(true); if (tab === 'picks' && data.key && !ses.games.length) loadGames(); },
  sport: el => { if (busy) return; Object.assign(ses, { sport: el.dataset.v, games: [], chosen: [], picks: [], checked: null, errors: [] }); loadGames(); },
  games: loadGames, check, recheck: recheckEntry,
  sort: el => { ses.sort = el.dataset.v; keep(); draw(); }, more: () => { ses.more = !ses.more; draw(); }, thin: () => { ses.thin = !ses.thin; keep(); draw(); },
  add: el => { const p = ses.picks.find(x => x.id === el.dataset.id); if (!p || O.started(p)) return toast('That game has started.'); if (ses.slip.items.some(i => i.id === p.id)) return toast('Already in your entry.'); ses.slip.items.push({ ...p, checkedAt: ses.checked }); keep(); draw(); toast('Added to your entry.'); },
  remove: el => { ses.slip.items.splice(+el.dataset.i, 1); if (ses.slip.items.length < 2) ses.slip.mode = 'power'; keep(); draw(); },
  mode: el => { ses.slip.mode = el.dataset.v; keep(); draw(); },
  manual: () => {
    const a = M.toDecimal($('#m-a').value), b = M.toDecimal($('#m-b').value), desc = $('#m-desc').value.trim();
    if (!desc) return toast('Describe the pick.'); if (!a || !b) return toast('Enter both sides, like -150 and +125.');
    ses.slip.items.push({ id: crypto.randomUUID(), appName: $('#m-app').value.trim() || 'Other', type: 'By hand', desc, win: M.fairTwoWay(a, b), books: 1 }); keep(); draw();
  },
  save: saveEntry,
  take: () => { navigator.clipboard?.writeText(prompt()).then(() => toast('Copied. If Claude opens empty, paste it in.'), () => {}); },
  mark: el => { editEntry(el.dataset.id, e => ({ ...e, picks: e.picks.map((p, i) => i === +el.dataset.i ? { ...p, result: el.dataset.v } : p) })); draw(); },
  settle: el => {
    const back = num($(`[id="r${el.dataset.id}"]`).value); if (back == null || back < 0) return toast('Enter what it paid back. Use 0 if it lost.');
    editEntry(el.dataset.id, e => ({ ...e, returned: back, result: e.picks.every(p => p.result === 'void') ? 'void' : 'done' })); draw();
  },
  reopen: el => { editEntry(el.dataset.id, e => ({ ...e, result: null, returned: null })); draw(true); toast('Moved back to Waiting on results.'); },
  past: () => { allPast = true; draw(); },
  undo: el => { store({ ...data, entries: data.entries.filter(e => e.id !== el.dataset.id) }); draw(); },
  key: async () => {
    const key = $('#key').value.trim(); if (!key) return toast('Paste your key first.');
    busy = 'key'; store({ ...data, key }); draw();
    try { const r = await O.getEvents(ses.sport, key); ses.games = r.body; ses.left = r.left; ses.errors = []; busy = ''; keep(); tab = 'picks'; draw(true); toast('Key works.'); }
    catch (e) { busy = ''; draw(); toast(e.message); }
  },
  limit: () => {
    const raw = $('#lim').value.trim(), v = num(raw); if (raw && !(v > 0)) return toast('Enter a dollar amount.');
    if (store(S.setLimit(data, raw ? v : null))) { draw(); toast(data.nextLimit ? 'Saved. That starts next Monday.' : 'Limit saved.'); }
  },
  usual: () => {
    const usual = {};
    for (const k of Object.keys(O.APPS)) { const n = num($(`#un-${k}`).value), x = num($(`#ux-${k}`).value); if (n == null && x == null) usual[k] = null; else if (Number.isInteger(n) && n > 0 && x > 1) usual[k] = { n, x }; else return toast(`Check the ${O.APPS[k]} numbers.`); }
    if (store({ ...data, usual })) toast('Payouts saved.');
  },
  export: async () => {
    const file = new File([S.exportData(data)], `pick-check-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { /* cancelled */ } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  },
};
document.addEventListener('click', e => { const el = e.target.closest('button[data-act],a[data-act]'); if (el && !el.disabled) acts[el.dataset.act]?.(el); });
document.addEventListener('input', e => {
  const t = e.target, s = ses.slip;
  if (t.id === 'q') { q = t.value; allPast = false; $('#hist').innerHTML = historyResults(); return; }
  if (t.dataset.in) s[t.dataset.in] = t.value; else if (t.dataset.flex) s.flex[t.dataset.flex] = t.value; else return;
  keep(); $('#math').innerHTML = entryMath();
  const a = $('[data-act=take]'); if (a) a.href = 'https://claude.ai/new?q=' + encodeURIComponent(prompt());
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.act === 'game') { ses.chosen = t.checked ? [...ses.chosen, t.dataset.id] : ses.chosen.filter(x => x !== t.dataset.id); keep(); const y = scrollY; draw(); view.querySelector('details').open = true; scrollTo(0, y); }
  if (t.dataset.act === 'app') { ses.app = t.value; keep(); draw(); }
  if (t.dataset.line) { const v = num(t.value); if (v != null) ses.slip.items[+t.dataset.line] = setLine(ses.slip.items[+t.dataset.line], v); keep(); draw(); }
  if (t.id === 'imp' && t.files[0]) {
    try { const d = S.importData(data, await t.files[0].text()); if (!data.entries.length || confirm(`Replace the ${plural(data.entries.length, 'entry').replace('entrys', 'entries')} on this phone?`)) { store(d); draw(); toast('Backup restored.'); } } catch (x) { toast(x.message); }
    t.value = '';
  }
});
// Coming back to the app: refresh ages and lock games that have started.
document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy && tab !== 'settings' && !/INPUT|SELECT/.test(document.activeElement?.tagName)) draw(); });
draw(); if (data.key) loadGames();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
