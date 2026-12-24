// Checks odds for Pick Check members without ever sending them the key.
// In Supabase: Edge Functions -> Deploy a new function -> Via Editor. Name it exactly "odds" and paste this file.
// Then add a secret named ODDS_API_KEY.
const SPORTS = { nfl: 'americanfootball_nfl', ncaaf: 'americanfootball_ncaaf' };
// Ten books bill as one region. Keep both lists the same as src/odds.js.
const BOOKS = 'prizepicks,underdog,pick6,parlayplay,draftkings,fanduel,betmgm,betrivers,bovada,hardrockbet';
const MARKETS = 'player_pass_yds,player_pass_yds_alternate,player_rush_yds,player_rush_yds_alternate,player_receptions,player_receptions_alternate';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'POST, OPTIONS' };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const fail = (error_code, status = 400) => reply({ error_code }, status);

export async function handler(req) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const { action, sport, id, maxAge } = await req.json().catch(() => ({}));
    if (!SPORTS[sport] || !['events', 'odds'].includes(action) || (action === 'odds' && !(typeof id === 'string' && /^[A-Za-z0-9]{1,64}$/.test(id)))) return fail('BAD_REQUEST');
    // Runs as the person who asked, so the database decides whether they're a member.
    const rpc = async (name, args) => {
      const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(args),
        headers: { 'content-type': 'application/json', apikey: req.headers.get('apikey') || '', authorization: req.headers.get('authorization') || '' } });
      const body = await r.json().catch(() => null);
      if (!r.ok) throw Object.assign(new Error('rpc'), { code: r.status === 401 || body?.message === 'NOT_MEMBER' ? 'NOT_MEMBER' : 'DATABASE' });
      return body;
    };
    const shared = await rpc('odds_begin', { p_game: action === 'odds' ? id : '', p_max_age: Number(maxAge) || 0 });
    if (shared) return reply({ ...shared, shared: true });
    const key = Deno.env.get('ODDS_API_KEY');
    if (!key) return fail('NO_KEY', 500);
    const base = `https://api.the-odds-api.com/v4/sports/${SPORTS[sport]}/events`;
    const url = action === 'events' ? `${base}?` : `${base}/${id}/odds?bookmakers=${BOOKS}&markets=${MARKETS}&oddsFormat=decimal&includeMultipliers=true&`;
    const r = await fetch(`${url}apiKey=${encodeURIComponent(key.trim())}`), body = await r.json().catch(() => null);
    if (!r.ok || !body) return fail(body?.error_code || 'ODDS_DOWN', r.status === 200 ? 502 : r.status === 401 ? 502 : r.status);
    const left = r.headers.get('x-requests-remaining') == null ? null : Math.floor(Number(r.headers.get('x-requests-remaining')));
    if (action === 'odds') await rpc('odds_save', { p_sport: sport, p_game: id, p_body: body, p_credits: Math.round(Number(r.headers.get('x-requests-last'))) || 0, p_left: left });
    return reply({ body, left, at: new Date().toISOString() });
  } catch (e) { return fail(e.code || 'ODDS_DOWN', e.code === 'NOT_MEMBER' ? 403 : 502); }
}
Deno.serve(handler);
