// Runs many duels at once, spread over the processor cores. A job names its bots, so that it can be sent to a worker:
//   'easy' | 'medium' | 'hard' | 'expert' | a name from opponents.js | { model: {…numbers} } | { think: {…options} } | { file: '/path/bot.js' }
import { Worker, isMainThread, parentPort } from 'node:worker_threads'; import os from 'node:os'; import { pathToFileURL } from 'node:url';
import { duel } from './arena.js'; import { playSession } from './session.js'; import { OPPONENTS } from './opponents.js'; import * as bots from '../src/bots.js'; import { STYLES, createMemory } from '../src/memory.js';

export async function botFrom(x) {
  if (typeof x === 'function') return x;
  if (typeof x === 'string') { const b = bots.LEVELS[x] ? bots.LEVELS[x]() : OPPONENTS[x]; if (!b) throw new Error(`No bot called ${x}`); return b; }
  if (x.model) return bots.modelBot(x.model); if (x.think) return bots.thinkingBot(x.think); if (x.learner) return bots.thinkingBot({ ...x.learner, memory: createMemory(x.learner.memory) }); if (x.forgetful) { const b = bots.thinkingBot({ ...x.forgetful, memory: createMemory() }); b.learn = null; return b; } if (x.style) return bots.modelBot(STYLES[x.style]);
  const m = await import(pathToFileURL(x.file).href); const b = m.default || m.bot; if (typeof b !== 'function') throw new Error(`${x.file} must export a function (view, random) => move as its default`); return b;
}
async function run(job) {
  if (job.session) { const bots = await Promise.all(job.session.map(botFrom)); return { won: playSession(bots, job.options).map(x => x[0]) }; } // the first seat's result, hand by hand
  const field = await Promise.all([].concat(job.field).map(botFrom)); return duel(await botFrom(job.hero), field, job.options); }
if (!isMainThread) parentPort.on('message', async ([id, job]) => { try { parentPort.postMessage([id, await run(job)]); } catch (e) { parentPort.postMessage([id, { error: e.message }]); } });

/** Runs the jobs and gives their results in the same order. until: a time (ms) after which no new job starts (its result is null) */
export function runAll(jobs, { workers = Math.max(1, os.cpus().length - 2), until = Infinity } = {}) {
  return new Promise((ok, no) => { const out = jobs.map(() => null); let next = 0, live = 0; if (!jobs.length) ok(out);
    for (let k = 0; k < Math.min(workers, jobs.length); k++) { const w = new Worker(new URL(import.meta.url)); live++;
      const feed = () => { if (next < jobs.length && Date.now() < until) { w.postMessage([next, jobs[next]]); next++; } else { w.terminate(); if (!--live) ok(out); } };
      w.on('message', ([id, r]) => { if (r.error) { no(new Error(r.error)); return; } out[id] = r; feed(); }); w.on('error', no); feed(); } });
}
/** Splits one big duel into parts with their own seeds and puts the results together again */
export async function bigDuel(hero, field, options, parts = 14, pool = {}) { return (await bigDuels([{ hero, field, options }], parts, pool))[0]; }
export async function bigDuels(list, parts = 14, pool = {}) {
  const jobs = []; for (let p = 0; p < parts; p++) for (const x of list) jobs.push({ ...x, options: { ...x.options, deals: Math.max(4, Math.round(x.options.deals / parts)), seed: (x.options.seed || 1) * 1000 + p } });
  const rs = await runAll(jobs, pool);
  return list.map((x, i) => { const mine = rs.filter((r, j) => r && j % list.length === i); if (!mine.length) return null; const n = mine.length, add = k => mine.reduce((a, r) => { for (const [m, c] of Object.entries(r[k])) a[m] = (a[m] || 0) + c; return a; }, {});
    return { per100: mine.reduce((a, r) => a + r.per100, 0) / n, margin: Math.sqrt(mine.reduce((a, r) => a + r.margin ** 2, 0)) / n, hands: mine.reduce((a, r) => a + r.hands, 0), msPerMove: mine.reduce((a, r) => a + r.msPerMove, 0) / n, moves: add('moves'), why: add('why') }; });
}
