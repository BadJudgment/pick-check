// All the betting math. Probabilities are 0–1; odds are decimal; payouts are "x" multipliers.
export const median = a => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};
export function toDecimal(american) {
  const n = Number(String(american).replace('+', '').trim());
  if (!Number.isFinite(n) || Math.abs(n) < 100) return null;
  return n > 0 ? 1 + n / 100 : 1 + 100 / -n;
}
// Scale both sides so they total 100%. That removes the sportsbook's cut.
export const fairTwoWay = (mine, other) => (1 / mine) / (1 / mine + 1 / other);
// The win % each pick needs for an all-must-hit entry to break even.
export const breakEven = (payout, n) => payout > 1 && n > 0 ? payout ** (-1 / n) : null;
// d[k] = chance exactly k picks hit, assuming the picks are independent.
export function hitDistribution(ps) {
  let d = [1];
  for (const p of ps) {
    const next = Array(d.length + 1).fill(0);
    d.forEach((v, k) => { next[k] += v * (1 - p); next[k + 1] += v * p; });
    d = next;
  }
  return d;
}
// table[k] = payout when k picks hit.
export const powerTable = (n, payout) => [...Array(n).fill(0), payout];
export function evaluate(ps, table) {
  const d = hitDistribution(ps);
  let cash = 0, back = 0;
  d.forEach((v, k) => { const x = table[k] || 0; if (x > 0) cash += v; back += v * x; });
  return { cash, ev: back - 1 }; // ev is profit per $1 staked
}
// Equal win % per pick at which any payout table breaks even.
export function breakEvenTable(table) {
  const n = table.length - 1, f = p => evaluate(Array(n).fill(p), table).ev;
  if (n < 1 || f(1) <= 0) return null;
  let lo = 0, hi = 1;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; f(mid) < 0 ? lo = mid : hi = mid; }
  return hi;
}
