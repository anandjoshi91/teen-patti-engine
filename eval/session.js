// Many hands in a row at one table, so that bots which learn have something to learn from. Two versions of a bot can be
// compared on exactly the same cards: the difference shows what the learning is worth.
import { deal, play, viewOf } from '../src/game.js'; import { seeded, shuffled } from '../src/random.js';

/** Plays `hands` hands with fixed seats, everybody starting each hand with the same chips. Returns boots won per seat for each hand. */
export function playSession(bots, { hands = 100, seed = 1, chips = 1000, rules } = {}) {
  const cards = seeded(seed), random = seeded(seed + 5e6), out = [];
  for (let h = 0; h < hands; h++) {
    const g = deal({ chips: bots.map(() => chips), dealer: h % bots.length, rules, deck: shuffled(cards) });
    while (g.phase !== 'done') { const i = g.turn; play(g, bots[i](viewOf(g, i), random)); }
    bots.forEach((b, i) => b.learn && b.learn(viewOf(g, i))); out.push(g.result.net.map(x => x / g.rules.boot));
  }
  return out;
}
