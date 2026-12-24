// Finds better numbers for the model (TUNED in src/model.js) by self-play: small random changes, each tried against the
// best version so far and against the simple characters, on the same cards. A change stays only if it wins more overall.
//   node eval/tune.js [seconds] [deals]      prints the best numbers as it goes
import { runAll } from './pool.js'; import { TUNED } from '../src/model.js'; import { seeded } from '../src/random.js';
const [secs = 50, deals = 400] = process.argv.slice(2).map(Number), end = Date.now() + secs * 1000, r = seeded(Date.now() & 0xffff);
const LIMITS = { look: [0, 5], lookSeen: [0, 2], blindRaise: [0, 0.8], stay: [0.1, 0.85], stayMore: [0, 0.6], raiseMeans: [0, 0.8], play: [0.4, 3], soft: [0.02, 0.4], raise: [0.7, 3], bluff: [0, 0.3], bluffRaise: [0, 1], side: [0, 1], show: [0, 1.5], respect: [0.2, 1.2] };
const FIELD = ['careful', 'counter', 'blind', 'caller', 'random'], CAP = 400; // winning even more from a weak player shouldn't outweigh a leak elsewhere
let best = { ...TUNED }, round = 0;
const jobsFor = (P, champ, seed) => [...[[2, champ], [4, champ], [5, champ]].map(([seats, c]) => ({ hero: { model: P }, field: { model: c }, options: { deals: Math.round(deals * 4 / seats), seats, seed } })), ...FIELD.map((f, i) => ({ hero: { model: P }, field: f, options: { deals: Math.round(deals / 2), seats: 3 + i % 3, seed } }))];
const worth = rs => rs.slice(0, 3).reduce((a, x) => a + 1.5 * x.per100, 0) + rs.slice(3).reduce((a, x) => a + Math.min(CAP, x.per100) * (x.per100 < 0 ? 3 : 0.5), 0);
while (Date.now() < end - 4000) {
  const seed = 1 + Math.floor(r() * 1e6), size = 0.25 * 0.985 ** round + 0.05, tries = [best, ...Array.from({ length: 13 }, () => { const P = { ...best }; for (const k in P) if (r() < 0.35) { const [a, b] = LIMITS[k]; P[k] = Math.min(b, Math.max(a, P[k] + (r() + r() + r() - 1.5) / 1.5 * (b - a) * size)); } return P; })];
  const rs = await runAll(tries.flatMap(P => jobsFor(P, best, seed)), { until: end }); const k = 3 + FIELD.length, scores = tries.map((_, i) => { const part = rs.slice(i * k, i * k + k); return part.every(Boolean) ? worth(part) : -Infinity; });
  if (scores.some(s => s === -Infinity)) break;
  const top = scores.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]).slice(0, 4).filter(([s]) => s > scores[0]); round++;
  if (top.length) { const sum = {}; for (const k2 in best) sum[k2] = top.reduce((a, [, i]) => a + tries[i][k2], 0) / top.length; for (const k2 in best) best[k2] = +(best[k2] * 0.4 + sum[k2] * 0.6).toFixed(4); } // move towards the average of the good ones: one lucky run counts for less
  if (round % 5 === 0) console.log(round, scores[0].toFixed(0), top[0] ? top[0][0].toFixed(0) : '-', JSON.stringify(best));
}
console.log('rounds', round, '\n' + JSON.stringify(best));
