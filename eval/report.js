// The evaluation as a table: a bot against every level and every simple character, at tables of different sizes.
import { bigDuels } from './pool.js'; import { OPPONENTS } from './opponents.js';
const LEVEL = ['easy', 'medium', 'hard', 'expert'];

export async function evaluate(hero, { seconds = 60, seats = [4], against, chips = 1000, rules } = {}) {
  const field = against || [...LEVEL, ...Object.keys(OPPONENTS)], slow = x => x === 'expert' || x === hero || typeof hero !== 'string', out = [], end = Date.now() + seconds * 1000;
  const list = seats.flatMap(n => field.map(f => ({ hero, field: f, options: { seats: n, chips, rules, seed: 11 + n, deals: 0 } })));
  for (const x of list) x.options.deals = slow(x.field) && x.field === 'expert' ? 420 : hero === 'expert' ? 840 : 7000;
  const rs = await bigDuels(list, 14, { until: end }); list.forEach((x, i) => out.push({ seats: x.options.seats, against: x.field, ...rs[i] })); return out;
}
export function printTable(name, rows) {
  const line = (...c) => console.log(c[0].padEnd(12) + c.slice(1).map(x => String(x).padStart(14)).join(''));
  console.log(`\n${name}, boots won per 100 hands\n`); line('against', 'result', '95% margin', 'hands', 'verdict');
  let at = 0; for (const r of rows) { if (r.seats !== at) { at = r.seats; console.log(`-- ${at} players`); } if (r.per100 === undefined) { line(String(r.against), 'not reached'); continue; } line(typeof r.against === 'string' ? r.against : 'custom', (r.per100 > 0 ? '+' : '') + r.per100.toFixed(0), '± ' + r.margin.toFixed(0), r.hands, Math.abs(r.per100) < r.margin ? 'too close' : r.per100 > 0 ? 'wins' : 'loses'); }
  const t = rows.filter(r => r.msPerMove !== undefined); if (t.length) console.log(`\nTime per move: ${(t.reduce((a, r) => a + r.msPerMove, 0) / t.length).toFixed(2)} ms`);
}
