// What is learning worth? An expert that learns and one that doesn't sit at the same table, on the same cards, for many
// sessions. node eval/learning.js [seconds] [hands per session] [tables, for example hard,careful]
import { runAll } from './pool.js';
const [secs = 50, hands = 60] = process.argv.slice(2).map(Number), end = Date.now() + secs * 1000, think = { deals: 50 };
const TABLES = { bluffers: [{ style: 'bluffer' }], callers: ['caller'], maniacs: ['maniac'], careful: ['careful'], 'blind lovers': [{ style: 'blind' }], mixed: [{ style: 'bluffer' }, 'careful', 'caller'], hard: ['hard'] };
const names = process.argv[4] ? process.argv[4].split(',') : Object.keys(TABLES), jobs = [], tag = [];
for (let seed = 1; seed <= 400; seed++) for (const n of names) for (const hero of [{ learner: think }, { forgetful: think }]) { const t = TABLES[n]; jobs.push({ session: [hero, ...[0, 1, 2].map(i => t[i % t.length])], options: { hands, seed } }); tag.push([n, seed, hero.learner ? 0 : 1]); }
const rs = await runAll(jobs, { until: end }), by = {}; rs.forEach((r, i) => { if (r) { const [n, s, k] = tag[i]; ((by[n] = by[n] || {})[s] = by[n][s] || [])[k] = r.won; } });
console.log('table'.padEnd(14), 'sessions', 'learning  not learning   difference ± margin (boots per 100 hands)');
for (const n of names) { const p = Object.values(by[n] || {}).filter(x => x[0] && x[1]); if (p.length < 2) continue; const sum = a => a.reduce((x, y) => x + y, 0), d = p.map(([a, b]) => (sum(a) - sum(b)) / hands * 100), m = sum(d) / d.length, sd = Math.sqrt(sum(d.map(x => (x - m) ** 2)) / (d.length - 1)), avg = k => sum(p.map(x => sum(x[k]) / hands * 100)) / p.length;
  console.log(n.padEnd(14), String(p.length).padStart(8), avg(0).toFixed(0).padStart(8), avg(1).toFixed(0).padStart(13), `${m > 0 ? '+' : ''}${m.toFixed(0)}`.padStart(12), '±', (1.96 * sd / Math.sqrt(d.length)).toFixed(0)); }
