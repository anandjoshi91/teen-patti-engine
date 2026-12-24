// Plays bots against each other and measures who is better, fairly: every deal is played once from every seat, so each
// bot gets the same cards in the same place as every other, and luck largely cancels out.
import { deal, play, viewOf } from '../src/game.js'; import { seeded, shuffled } from '../src/random.js';

/** One hand. bots[i] sits in seat i. Returns the chips won or lost per seat, in boots. */
export function playHand(bots, { deck, dealer, chips = 1000, rules, random, count }) {
  const g = deal({ chips: bots.map(() => chips), dealer, rules, deck }); let guard = 0;
  while (g.phase !== 'done') {
    const i = g.turn, m = bots[i](viewOf(g, i), random); if (count) { const k = m.raise ? 'raise' : m.type; count[i][k] = (count[i][k] || 0) + 1; }
    play(g, m); if (++guard > 5000) throw new Error('A hand that never ends');
  }
  if (count) count.why[g.result.why] = (count.why[g.result.why] || 0) + 1;
  return g.result.net.map(x => x / g.rules.boot);
}
/**
 * hero against a table of others. Each deal is played seats times, the hero in every seat in turn, against copies of
 * `field` (one bot, or a list that is dealt round). Result in boots per 100 hands, with a 95% margin.
 */
export function duel(hero, field, { deals = 500, seats = 4, seed = 1, chips = 1000, rules } = {}) {
  const r = seeded(seed), list = Array.isArray(field) ? field : [field], xs = [], count = Array.from({ length: seats }, () => ({})); count.why = {}; const heroMoves = {}; let ms = 0, moves = 0;
  const timed = (v, x) => { const t = performance.now(), m = hero(v, x); ms += performance.now() - t; moves++; const k = m.raise ? 'raise' : m.type; heroMoves[k] = (heroMoves[k] || 0) + 1; return m; };
  for (let d = 0; d < deals; d++) { const deck = shuffled(r), dealer = d % seats; let sum = 0;
    for (let s = 0; s < seats; s++) sum += playHand(Array.from({ length: seats }, (_, i) => (i === s ? timed : list[(i - s - 1 + seats) % seats % list.length])), { deck, dealer, chips, rules, random: r, count })[s];
    xs.push(sum / seats); }
  const mean = xs.reduce((a, b) => a + b) / deals, sd = Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (deals - 1));
  return { per100: mean * 100, margin: 1.96 * sd / Math.sqrt(deals) * 100, hands: deals * seats, msPerMove: ms / moves, moves: heroMoves, why: count.why };
}
