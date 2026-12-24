// How a player thinks, as probabilities: given a situation, how likely is each move? The same model plays (by rolling
// the dice on it) and reads others (by asking which hands would have made it play like that).
import { strengthOfScore, scoreOf } from './hands.js';

/** The numbers behind the model. They were found by self-play (eval/tune.js), not by hand. */
export const TUNED = {
  look: 1.888,      // about how many turns to stay blind
  lookSeen: 0.977, // that many fewer for every other player who has looked
  blindRaise: 0.033, // how often to raise blind
  stay: 0.653,     // a seen player who stays in has roughly a hand above this, counting from 0 to 1
  stayMore: 0.268, // and more so with every further bet (a share of what is left)
  raiseMeans: 0.667, // the same for a raise
  play: 0.843,     // stay in when the chance to win is this many times what the pot asks for
  soft: 0.069,     // how sharp that line is
  raise: 1.92,     // raise when the chance to win is this many times a fair share
  bluff: 0.039,    // how often to stay in with nothing
  bluffRaise: 0.372, // and how often that is a raise
  side: 0.373,      // how often to ask for a side show with a middling hand
  show: 1.044,      // how eager to end it with a show
  respect: 1,     // how much the others' bets impress this player: 0 looks only at their own cards
};
const sig = x => 1 / (1 + Math.exp(-x)), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** The chance to beat everybody still in, seen through this model: a player who looked and stayed has a better hand than most */
export function chance(q, others, P) {
  let c = 1;
  for (const o of others) { let t = 0; if (o.seen) { t = 0; if (o.bets > 0) t = P.stay + (1 - P.stay) * (1 - (1 - P.stayMore) ** (o.bets - 1)) * 0.7; t += (1 - t) * (1 - (1 - P.raiseMeans) ** Math.min(o.raises, 4)) * 0.6; t *= P.respect; } c *= clamp((q - t) / (1 - t), 0, 1) + 0.25 * q * t * (q < t ? q / t : 1); }
  return clamp(c, 0, 1);
}

/**
 * The probability of each move. s: { q (strength of the hand, null when blind), others, pot, stake, unit, blind (turns
 * played blind), can: { see, bet, raise, show, sideshow, allin } }
 * Returns [pack, bet, raise, show, sideshow, see, allin], adding up to 1.
 */
export function moveOdds(s, P, out = [0, 0, 0, 0, 0, 0, 0]) {
  out.fill(0); const { can } = s, n = s.others.length;
  if (s.q === null) { // blind: look now, or bet on?
    let seen = 0; for (const o of s.others) if (o.seen) seen++;
    const look = !can.bet ? 1 : clamp(s.blind + 1 - (P.look - P.lookSeen * seen), 0, 1); // the turn in which patience runs out is itself a little random
    out[5] = look; const rest = 1 - look, r = can.raise ? P.blindRaise : 0; out[2] = rest * r; out[1] = rest * (1 - r); return out;
  }
  const w = chance(s.q, s.others, P), cost = s.unit / (s.pot + s.unit), go = sig((w - cost * P.play) / (P.soft * (0.3 + cost))), fair = 1 / (n + 1);
  if (can.allin) { out[6] = go; out[0] = 1 - go; return out; }
  if (!can.bet) { out[0] = 1; return out; }
  const strong = can.raise ? sig((w - fair * P.raise) / 0.06) : 0, bluff = P.bluff * (1 - go); let stay = go;
  out[2] = stay * strong; stay -= out[2];
  if (can.show) { const s2 = stay * clamp(P.show * (1.25 - w), 0, 1); out[3] = s2; stay -= s2; }
  if (can.sideshow) { const s2 = stay * clamp(P.side * (1.6 - w * (n + 1)), 0, 1); out[4] = s2; stay -= s2; }
  out[1] = stay + bluff * (can.raise ? 1 - P.bluffRaise : 1); if (can.raise) out[2] += bluff * P.bluffRaise;
  out[0] = Math.max(0, 1 - go - bluff); return out;
}
export const KINDS = ['pack', 'bet', 'raise', 'show', 'sideshow', 'see', 'allin'];
export const kindOf = m => (m.type === 'bet' && m.raise ? 'raise' : m.type);

/** The model's situation from a list of legal moves */
export function situation(moves, me, others, pot, stake, q) {
  const can = {}; let unit = 0; for (const m of moves) { can[kindOf(m)] = true; if (m.type === 'bet' && !m.raise) unit = m.amount; if (m.type === 'allin') unit = m.amount; }
  return { q, others, pot, stake, unit, blind: me.blind, can };
}
export const strengthOfHand = hand => strengthOfScore(scoreOf(hand));
export function pick(odds, r) { let i = 0; for (; i < odds.length - 1; i++) { r -= odds[i]; if (r < 0) break; } while (i && !odds[i]) i--; return i; }

const SCRATCH = [0, 0, 0, 0, 0, 0, 0];
/**
 * How well a hand of strength q explains everything a player did in this hand of cards, if they play like P. Never zero,
 * since people do odd things. withBlind: count the blind turns too, which say nothing about the cards but a lot about the player
 */
export function fit(log, q, P, rules, withBlind = false) {
  let w = 1;
  for (const e of log) {
    if (e.sideshow || e.type === 'accept' || e.type === 'refuse') continue;
    const look = e.type === 'see'; if ((!e.seen || look) && !withBlind) continue;
    if (look && e.blind >= rules.blindTurns) continue; // had to look
    const unit = e.seen && !look ? 2 * e.stake : e.stake, can = { see: look || !e.seen, bet: e.type !== 'allin', allin: e.type === 'allin', raise: e.stake * 2 <= rules.maxStake * rules.boot && e.chips >= unit * 2, show: e.others.length === 1 && (!e.seen || e.others[0].seen), sideshow: e.seen && e.others.length > 1 };
    const o = moveOdds({ q: e.seen && !look ? q : null, others: e.others, pot: e.pot, stake: e.stake, unit, blind: e.blind, can }, P, SCRATCH);
    w *= 0.04 + 0.96 * o[KINDS.indexOf(e.raise ? 'raise' : e.type)];
  }
  return w;
}
