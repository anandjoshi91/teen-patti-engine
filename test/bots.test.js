import test from 'node:test'; import assert from 'node:assert/strict';
import { createBot, createMemory, STYLES, LEVELS, deal, play, viewOf, legalMoves, seeded, modelBot, moveOdds, TUNED } from '../src/index.js';
import { playSession } from '../eval/session.js'; import { playHand, duel } from '../eval/arena.js'; import { OPPONENTS } from '../eval/opponents.js'; import { shuffled } from '../src/random.js';
const quick = { deals: 25 };

test('every level plays legal moves at tables of 2 to 6, with any stack', () => {
  const r = seeded(5); for (const level of Object.keys(LEVELS)) for (let k = 0; k < (level === 'expert' ? 40 : 400); k++) { const n = 2 + k % 5, bots = Array.from({ length: n }, () => createBot(level, level === 'expert' ? quick : {})), g = deal({ chips: Array.from({ length: n }, () => 11 + Math.floor(r() * 2000)), dealer: k % n, random: r });
    while (g.phase !== 'done') { const m = bots[g.turn](viewOf(g, g.turn), r); assert.ok(legalMoves(g).some(x => x.type === m.type && (m.type !== 'bet' || x.amount === m.amount)), `${level}: ${JSON.stringify(m)}`); play(g, m); } }
});
test('hidden cards change nothing: a bot decides the same whatever the others hold', () => {
  for (const level of Object.keys(LEVELS)) for (let k = 0; k < 40; k++) { const deck = shuffled(seeded(k)), other = [...deck.slice(0, 3), ...deck.slice(3).reverse()], moves = [deck, other].map(d => { const g = deal({ chips: [1000, 1000, 1000], dealer: 2, deck: d }), b = createBot(level, level === 'expert' ? quick : {}), r = seeded(k + 100), out = []; for (let i = 0; i < 3 && g.phase === 'bet' && g.turn === 0; i++) { const m = b(viewOf(g, 0), r); out.push(m); play(g, m); } return out; }); assert.deepEqual(moves[0], moves[1], level); }
});
test('a blind bot does not know its own cards either', () => { const g = deal({ chips: [1000, 1000], dealer: 1, random: seeded(2) }), v = viewOf(g, 0); assert.equal(v.cards, null); assert.ok(!('cards' in v.seats[0])); });
test('the chances of the moves add up to 1', () => {
  const r = seeded(9); for (let k = 0; k < 4000; k++) { const P = Object.values(STYLES)[k % 7], n = 1 + k % 5, blind = k % 4 === 0, o = moveOdds({ q: blind ? null : r(), pot: 30 + r() * 900, stake: 10, unit: 20, blind: k % 5, can: { see: blind, bet: true, raise: r() < 0.7, show: n === 1 && r() < 0.8, sideshow: n > 1 && r() < 0.5 }, others: Array.from({ length: n }, () => ({ seen: r() < 0.6, bets: Math.floor(r() * 5), raises: Math.floor(r() * 3) })) }, P); assert.ok(o.every(x => x >= -1e-12 && x <= 1 + 1e-9), JSON.stringify(o)); assert.ok(Math.abs(o.reduce((a, b) => a + b) - 1) < 1e-9, JSON.stringify(o)); }
});
test('the same seed gives the same game', () => { const run = () => playSession([createBot('expert', quick), createBot('hard'), createBot('medium')], { hands: 6, seed: 4 }); assert.deepEqual(run(), run()); });
test('the memory recognises players by how they play', () => {
  for (const [who, bot, expected] of [['caller', OPPONENTS.caller, ['caller', 'maniac']], ['maniac', OPPONENTS.maniac, ['maniac', 'caller']], ['careful', OPPONENTS.careful, ['careful', 'honest']], ['bluffer', modelBot(STYLES.bluffer), ['bluffer']], ['blind lover', modelBot(STYLES.blind), ['blind']]]) {
    const memory = createMemory(), watcher = modelBot(TUNED); watcher.learn = v => memory.learn(v); playSession([watcher, bot, modelBot(TUNED), modelBot(TUNED)], { hands: 60, seed: 8 });
    const read = memory.read(1), top = Object.entries(read).sort((a, b) => b[1] - a[1])[0][0]; assert.ok(expected.includes(top), `${who} was read as ${JSON.stringify(read)}`); }
});
test('the memory can be saved and taken up again', () => { const m = createMemory(), w = modelBot(TUNED); w.learn = v => m.learn(v); playSession([w, OPPONENTS.maniac], { hands: 10 }); const back = createMemory({ saved: JSON.parse(JSON.stringify(m)) }); assert.deepEqual(back.read(1), m.read(1)); m.forget(); assert.notDeepEqual(back.read(1), m.read(1)); });
test('the arena is fair: the same bot against itself comes out even', () => { const x = duel(modelBot(TUNED), modelBot(TUNED), { deals: 1500, seed: 3 }); assert.ok(Math.abs(x.per100) < x.margin * 1.6, `${x.per100} ± ${x.margin}`); });
