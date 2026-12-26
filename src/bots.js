// The computer players. A bot is a function (view, random) => move; it is given only what a player at the table knows.
import { deal, play, legalMoves, potOf } from './game.js';
import { strengthOfHand, moveOdds, situation, pick, fit, KINDS, kindOf, TUNED } from './model.js';
import { createMemory, STYLES } from './memory.js';

const moveOf = (moves, kind) => moves.find(m => kindOf(m) === kind);
const othersOf = view => view.seats.map((p, seat) => ({ seat, seen: p.seen, bets: p.bets, raises: p.raises, allIn: p.allIn, packed: p.packed })).filter(p => !p.packed && p.seat !== view.me);

/** A player who follows the model with the given numbers */
export const modelBot = (P = TUNED) => (view, random) => {
  const { moves } = view, me = view.seats[view.me], q = view.cards ? strengthOfHand(view.cards, view.rules.brag) : null;
  if (view.phase === 'ask') return { type: q > 0.35 + 0.3 * random() ? 'accept' : 'refuse' };
  const kind = KINDS[pick(moveOdds(situation(moves, me, othersOf(view), view.pot, view.stake, q), P), random())];
  return moveOf(moves, kind) || moveOf(moves, 'bet') || moveOf(moves, 'pack');
};

/**
 * Thinks ahead: deals the unseen cards many times over, favouring hands that fit how the others have played, plays every
 * option out to the end and takes the one that wins most. With a memory it also knows what kind of player it has met.
 */
export function thinkingBot({ P = TUNED, deals = 160, calm = 0.02, memory = null } = {}) {
  const bot = (view, random) => think(view, random, { P, deals, calm, memory }); if (memory) { bot.memory = memory; bot.learn = view => memory.learn(view); } return bot;
}
function think(view, random, { P, deals, calm, memory }) {
  const { moves, me } = view, n = view.seats.length, mine = view.cards, others = othersOf(view), knownOf = {}; view.known.forEach(k => { knownOf[k.seat] = k.cards; });
  if (moves.length === 1) return moves[0];
  const gone = new Set(mine || []); view.known.forEach(k => k.cards.forEach(c => gone.add(c)));
  const deck = []; for (let c = 0; c < 52; c++) if (!gone.has(c)) deck.push(c);
  const options = moves.filter(m => !(m.type === 'pack' && !mine)), sum = options.map(() => 0); let weight = 0;
  // for every opponent: which kinds of player they may be, how likely each is by now, and which hands fit their bets
  const models = others.map(o => {
    const read = memory ? memory.read(o.seat) : { solid: 1 }, log = view.log.filter(e => e.seat === o.seat), blank = !o.seen || !!knownOf[o.seat];
    const kinds = Object.keys(read).filter(k => read[k] > 0.02).map(k => { const S = k === 'solid' ? P : STYLES[k], b = new Float64Array(41); let top = 0, all = 0; for (let i = 0; i <= 40; i++) { b[i] = blank ? 1 : fit(log, i / 40, S, view.rules); all += b[i]; if (b[i] > top) top = b[i]; } for (let i = 0; i <= 40; i++) b[i] /= top; return { S, b, w: read[k] * all, blank }; });
    const all = kinds.reduce((x, k) => x + k.w, 0); kinds.forEach(k => { k.w /= all; }); return kinds;
  });
  const base = { rules: view.rules, dealer: view.dealer, turn: view.turn, stake: view.stake, phase: view.phase, ask: view.ask };
  for (let k = 0; k < deals; k++) {
    // a hand for everybody: draw until it fits, at most a few times, and let the rest count less
    let at = 0; const hands = Array.from({ length: n }, () => null); let w = 1;
    const draw = () => { for (let i = at; i < at + 3; i++) { const j = i + Math.floor(random() * (deck.length - i)), t = deck[i]; deck[i] = deck[j]; deck[j] = t; } return [deck[at], deck[at + 1], deck[at + 2]]; };
    if (mine) hands[me] = mine; else { hands[me] = draw(); at += 3; }
    const Ps = Array.from({ length: n }, () => P);
    others.forEach((o, x) => { let u = random(), kind = models[x][0]; for (const y of models[x]) { kind = y; u -= y.w; if (u < 0) break; } Ps[o.seat] = kind.S; if (knownOf[o.seat]) { hands[o.seat] = knownOf[o.seat]; return; } let h = draw(); if (!kind.blank) { let f = 0; for (let tries = 0; tries < 12; tries++) { f = kind.b[Math.round(strengthOfHand(h, view.rules.brag) * 40)]; if (random() < f) { f = 1; break; } if (tries < 11) h = draw(); } w *= f; } hands[o.seat] = h; at += 3; });
    if (w < 0.01) continue; weight += w;
    const q = hands.map(h => (h ? strengthOfHand(h, view.rules.brag) : 0));
    options.forEach((m, i) => { sum[i] += w * playOut({ ...base, seats: view.seats.map((p, j) => ({ ...p, cards: hands[j] || [0, 1, 2] })), ask: view.ask && { ...view.ask }, log: null, result: null, known: view.seats.map(() => []) }, m, me, q, Ps, random); });
  }
  if (!weight) return modelBot(P)(view, random);
  const ev = sum.map(x => x / weight), slack = calm * view.pot; let best = 0; ev.forEach((x, i) => { const y = x + slack * (random() - 0.5); ev[i] = y; if (y > ev[best]) best = i; }); // near ties go either way, so nobody can read it like a book
  return options[best];
};
function playOut(g, first, me, q, Ps, random) {
  const start = g.seats[me].chips; play(g, first); let left = 60;
  while (g.phase !== 'done') {
    const i = g.turn, p = g.seats[i], moves = legalMoves(g);
    if (g.phase === 'ask') { play(g, { type: q[i] > 0.5 ? 'accept' : 'refuse' }); continue; }
    if (!--left) return g.seats[me].chips - start + (g.seats[me].packed ? 0 : potOf(g) / 3);
    if (g.seats[me].packed) return g.seats[me].chips - start;
    const others = []; g.seats.forEach((o, j) => { if (!o.packed && j !== i) others.push(o); });
    const kind = KINDS[pick(moveOdds(situation(moves, p, others, potOf(g), g.stake, p.seen ? q[i] : null), Ps[i]), random())]; play(g, moveOf(moves, kind) || moves[moves.length > 1 ? 1 : 0]);
  }
  return g.seats[me].chips - start;
}

const BEGINNER = { ...TUNED, look: 0.2, lookSeen: 0, blindRaise: 0.05, play: 0.6, soft: 0.3, raise: 2.4, bluff: 0.06, bluffRaise: 0.1, side: 0.2, show: 0.8 };
const STUDENT = { ...TUNED, look: 1.4, lookSeen: 0.6, play: 1.75, raise: 2.1, bluff: 0.03 }; // has to be choosier, since it doesn't notice who else has a good hand
const noReading = bot => (view, random) => bot({ ...view, seats: view.seats.map(p => ({ ...p, bets: 0, raises: 0 })) }, random);
/**
 * The levels take skills away instead of adding silly mistakes:
 *   easy     looks at once, stays in too often, hardly raises, and never wonders what the others have
 *   medium   knows the odds and the pot, bluffs a little, but doesn't read anybody
 *   hard     also reads the others' bets and knows when to stay blind
 *   expert   plays every option out in its head and learns during the session how each opponent plays
 * These are makers: call one for each computer player, since an expert has a memory of its own.
 */
export const LEVELS = {
  easy: () => noReading(modelBot(BEGINNER)),
  medium: () => noReading(modelBot(STUDENT)),
  hard: () => modelBot(TUNED),
  expert: options => thinkingBot({ memory: createMemory(), ...options }),
};
/** A computer player: createBot('medium'), or one with a character: createBot('hard', { style: 'bluffer' }) */
export function createBot(level = 'medium', { style, ...options } = {}) {
  if (!LEVELS[level]) throw new Error(`No level called ${level}`);
  if (style && !STYLES[style]) throw new Error(`No style called ${style}`);
  if (!style || style === 'solid') return LEVELS[level](options);
  return level === 'expert' ? thinkingBot({ memory: createMemory(), ...options, P: STYLES[style] }) : level === 'hard' ? modelBot(STYLES[style]) : noReading(modelBot(level === 'easy' ? { ...BEGINNER, ...diff(STYLES[style]) } : STYLES[style]));
}
const diff = S => Object.fromEntries(Object.entries(S).filter(([k, v]) => v !== TUNED[k]));
