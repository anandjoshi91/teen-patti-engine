// Remembers how each player has played in this session and works out what kind of player they are. Every hand they play
// makes some kinds more likely and others less: the bets count, and hands that were shown count most, because then it
// is clear what they were betting on. Recent hands weigh more, so somebody who changes their style is noticed.
import { TUNED, fit, strengthOfHand } from './model.js';

const like = changes => ({ ...TUNED, ...changes });
/** Kinds of players, as numbers for the model. They also serve as characters for the computer players. */
export const STYLES = {
  solid: like({}),
  honest: like({ respect: 0.1, play: 1.6, bluff: 0.01, raise: 2, look: 0.3, lookSeen: 0 }), // plays the cards, never lets go of a good hand
  careful: like({ respect: 0.5, play: 2.4, bluff: 0.005, raise: 2.2, look: 0.1, lookSeen: 0, blindRaise: 0.02 }),
  caller: like({ look: 0.5, lookSeen: 0.2, respect: 0.1, play: 0.25, soft: 0.35, raise: 2.8, bluff: 0.2, bluffRaise: 0.05, side: 0.2, show: 0.6, blindRaise: 0.05 }),
  bluffer: like({ look: 0.5, lookSeen: 0.2, bluff: 0.35, bluffRaise: 0.65, play: 1.1 }),
  maniac: like({ look: 0.5, lookSeen: 0.2, respect: 0.1, play: 0.4, soft: 0.3, raise: 0.15, bluff: 0.6, bluffRaise: 0.85, blindRaise: 0.55, side: 0.1, show: 0.3 }),
  blind: like({ look: 6, lookSeen: 0, blindRaise: 0.3 }),
};
const KINDS = Object.keys(STYLES), PRIOR = { solid: 0.35, honest: 0.4 }, REST = 0.05; // before it has seen anything: most people play sensibly, or simply play their cards
const GRID = Array.from({ length: 20 }, (_, i) => (i + 0.5) / 20);

/**
 * One memory per computer player and table. Call learn() with that player's view when a hand is over.
 * @param {{ keep?: number, trust?: number }} [options]  keep: how much of the past still counts after each hand (0 to 1);
 *   trust: how fast it believes what it sees (0: never adapts, 1: takes every sign at full weight); doubt: the share it
 *   always keeps for "I may be wrong" (0 to 1). Without it, a bot that thinks it has seen through somebody is easy to beat
 */
export function createMemory({ keep = 0.96, trust = 0.6, doubt = 0.25, prior = PRIOR, saved } = {}) {
  const sum = saved ? JSON.parse(JSON.stringify(saved)) : {}; // per player, how well each kind explains what they did (logarithms)
  return {
    learn(view) {
      const shown = { ...(view.shown || {}) }; view.known.forEach(k => { shown[k.seat] = k.cards; });
      view.seats.forEach((p, seat) => {
        if (seat === view.me) return; const log = view.log.filter(e => e.seat === seat); if (!log.length) return;
        const row = sum[seat] = sum[seat] || KINDS.map(() => 0), q = shown[seat] ? strengthOfHand(shown[seat], view.rules.brag) : null;
        KINDS.forEach((k, i) => { const P = STYLES[k], f = q !== null ? fit(log, q, P, view.rules, true) : GRID.reduce((a, x) => a + fit(log, x, P, view.rules, true), 0) / GRID.length; row[i] = row[i] * keep + trust * Math.log(f + 1e-9); });
        const top = Math.max(...row); for (let i = 0; i < row.length; i++) row[i] = Math.max(row[i] - top, -12); // nobody is ever ruled out for good
      });
    },
    /** What this player seems to be: { solid: 0.1, bluffer: 0.8, … }, adding up to 1 */
    read(seat) {
      const row = sum[seat] || KINDS.map(() => 0), w = KINDS.map((k, i) => (prior[k] || REST) * Math.exp(row[i])), all = w.reduce((a, b) => a + b); const out = {}; KINDS.forEach((k, i) => { out[k] = (1 - doubt) * w[i] / all + doubt * (prior[k] || REST); }); return out;
    },
    forget(seat) { if (seat === undefined) Object.keys(sum).forEach(k => delete sum[k]); else delete sum[seat]; },
    toJSON: () => sum,
  };
}
