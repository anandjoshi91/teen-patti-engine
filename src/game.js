// The rules, as plain functions on plain data: a game can be saved with JSON.stringify and taken up again.
import { scoreOf } from './hands.js';
import { shuffled } from './random.js';

export const RULES = {
  boot: 10,           // what everybody puts in before the cards are dealt
  maxStake: 64,       // the stake stops growing at this many boots (a seen player then bets twice that)
  potLimit: 1024,     // at this many boots in the pot everybody left shows
  blindTurns: 4,      // how often a player may bet blind before having to look
  sideShow: true,     // may a seen player ask the seen player before them to compare?
  seenMayShowBlind: false, // may a seen player ask a blind one for a show?
  showPrice: 1,       // a show costs this many times a normal bet
  brag: false,        // the hands count as in British Three Card Brag
};
/** The house rules of Three Card Brag: deal({ chips, rules: BRAG }) */
export const BRAG = { brag: true, sideShow: false, showPrice: 2, blindTurns: 12 };

/**
 * Deals a new hand.
 * @param {{ chips: number[], dealer?: number, rules?: object, random?: () => number, deck?: number[] }} options
 */
export function deal({ chips, dealer = 0, rules = {}, random = Math.random, deck }) {
  const r = { ...RULES, ...rules }, n = chips.length, cards = deck || shuffled(random);
  if (n < 2 || n > 10) throw new Error('2 to 10 players');
  if (chips.some(c => !(c > 0))) throw new Error('Every player needs chips');
  const seats = chips.map((c, i) => { const boot = Math.min(r.boot, c); return { chips: c - boot, cards: cards.slice(i * 3, i * 3 + 3), seen: false, packed: false, allIn: c <= r.boot, paid: boot, blind: 0, bets: 0, raises: 0 }; });
  const g = { rules: r, seats, dealer, turn: dealer, stake: r.boot, phase: 'bet', ask: null, log: [], result: null, known: chips.map(() => []) };
  if (left(g).length < 2) { showdown(g, 'all in'); return g; }
  next(g); return g;
}

export function potOf(g) { let n = 0; for (const p of g.seats) n += p.paid; return n; }
function inGame(g) { const out = []; for (let i = 0; i < g.seats.length; i++) if (!g.seats[i].packed) out.push(i); return out; } // who can still win
function left(g) { const out = []; for (let i = 0; i < g.seats.length; i++) if (!g.seats[i].packed && !g.seats[i].allIn) out.push(i); return out; } // who still has a turn
function next(g) { const n = g.seats.length; do g.turn = (g.turn + 1) % n; while (g.seats[g.turn].packed || g.seats[g.turn].allIn); }
function before(g, i) { const n = g.seats.length; let j = i; do j = (j - 1 + n) % n; while (g.seats[j].packed || g.seats[j].allIn); return j; }

/** What the player whose turn it is may do. Bets carry their amount, so a move can be given back to play() as it is. */
export function legalMoves(g) {
  if (g.phase === 'done') return [];
  if (g.phase === 'ask') return [{ type: 'accept' }, { type: 'refuse' }];
  const p = g.seats[g.turn], r = g.rules, moves = [], unit = p.seen ? 2 * g.stake : g.stake, others = left(g).filter(i => i !== g.turn); // players who are all in just wait for the end
  if (!p.seen) moves.push({ type: 'see' });
  moves.push({ type: 'pack' });
  if (!p.seen && p.blind >= r.blindTurns) return moves;
  if (p.chips < unit) { moves.push({ type: 'allin', amount: p.chips }); return moves; }
  moves.push({ type: 'bet', amount: unit });
  if (g.stake * 2 <= r.maxStake * r.boot && p.chips >= unit * 2) moves.push({ type: 'bet', amount: unit * 2, raise: true });
  if (others.length === 1 && (!p.seen || g.seats[others[0]].seen || r.seenMayShowBlind)) moves.push({ type: 'show', amount: Math.min(p.chips, unit * (r.showPrice || 1)) });
  if (r.sideShow && p.seen && others.length > 1) { const q = g.seats[before(g, g.turn)]; if (q.seen) moves.push({ type: 'sideshow', amount: unit }); }
  return moves;
}

function pay(g, i, amount) { const p = g.seats[i], a = Math.min(amount, p.chips); p.chips -= a; p.paid += a; if (!p.chips) p.allIn = true; }
function after(g) { // the turn is over: is the hand?
  const still = inGame(g);
  if (still.length === 1) { finish(g, [still], 'everyone else packed'); return; }
  if (potOf(g) >= g.rules.potLimit * g.rules.boot) { showdown(g, 'pot limit'); return; }
  if (left(g).length < 2) { showdown(g, 'all in'); return; }
  next(g);
}

/** Plays a move for the player whose turn it is and returns the same game, changed. Throws if the move isn't allowed. */
export function play(g, move) {
  let m = null; for (const x of legalMoves(g)) if (x.type === move.type && (x.type !== 'bet' || x.amount === move.amount)) m = x; if (!m) throw new Error(`Not allowed: ${JSON.stringify(move)}`);
  const i = g.turn, p = g.seats[i], note = extra => { // what was done and what the table looked like, for reading the players later
    if (!g.log) return; const others = []; for (let j = 0; j < g.seats.length; j++) { const o = g.seats[j]; if (j !== i && !o.packed) others.push({ seat: j, seen: o.seen, bets: o.bets, raises: o.raises, allIn: o.allIn }); }
    g.log.push({ seat: i, type: m.type, seen: p.seen, stake: g.stake, pot: potOf(g), chips: p.chips, blind: p.blind, bets: p.bets, raises: p.raises, amount: m.amount || 0, ...extra, others });
  };
  if (g.phase === 'ask') { // the player before answers a side show
    const { from, to } = g.ask; note({ to: from }); g.ask = null; g.phase = 'bet';
    if (m.type === 'accept') {
      g.known[from].push({ seat: to, cards: g.seats[to].cards }); g.known[to].push({ seat: from, cards: g.seats[from].cards });
      const loser = scoreOf(g.seats[from].cards, g.rules.brag) > scoreOf(g.seats[to].cards, g.rules.brag) ? to : from; // a tie goes against the one who asked
      g.seats[loser].packed = true; if (g.log) g.log.push({ seat: loser, type: 'pack', seen: true, stake: g.stake, sideshow: true });
    }
    g.turn = from; after(g); return g;
  }
  if (m.type === 'see') { p.seen = true; note(); return g; }
  if (m.type === 'pack') { note(); p.packed = true; after(g); return g; }
  note(m.raise ? { raise: true } : {}); if (p.seen) p.bets++; else p.blind++; if (m.raise) p.raises++;
  pay(g, i, m.amount);
  if (m.type === 'bet') { if (m.raise) g.stake *= 2; after(g); }
  else if (m.type === 'allin') after(g);
  else if (m.type === 'show') showdown(g, 'show', i);
  else { g.ask = { from: i, to: before(g, i) }; g.turn = g.ask.to; g.phase = 'ask'; }
  return g;
}

function showdown(g, why, asker = -1) { // the best hands first; on a tie the one who asked for the show loses
  const groups = [], value = i => scoreOf(g.seats[i].cards, g.rules.brag) - (i === asker ? 0.5 : 0);
  inGame(g).sort((a, b) => value(b) - value(a)).forEach(i => { const top = groups[groups.length - 1]; if (top && value(top[0]) === value(i)) top.push(i); else groups.push([i]); });
  finish(g, groups, why);
}
function finish(g, groups, why) { // pays out, with side pots for players who were all in for less
  const paid = g.seats.map(p => p.paid), pot = potOf(g), won = g.seats.map(() => 0), rank = i => groups.findIndex(x => x.includes(i));
  const levels = [...new Set(groups.flat().map(i => paid[i]))].sort((a, b) => a - b); let done = 0;
  levels.forEach((level, k) => {
    const top = k === levels.length - 1 ? Infinity : level, part = paid.reduce((n, x) => n + Math.max(0, Math.min(x, top) - done), 0), able = groups.flat().filter(i => paid[i] >= level);
    const best = Math.min(...able.map(rank)), winners = able.filter(i => rank(i) === best), each = Math.floor(part / winners.length);
    winners.forEach((i, x) => { won[i] += each + (x < part - each * winners.length ? 1 : 0); }); done = level;
  });
  won.forEach((x, i) => { g.seats[i].chips += x; });
  g.phase = 'done'; g.turn = -1;
  g.result = { why, pot, won, winners: won.map((x, i) => i).filter(i => won[i] > 0 && rank(i) === 0), net: won.map((x, i) => x - paid[i]), shown: why === 'everyone else packed' ? [] : groups.flat() };
}

/** What one player may know: their own cards once they have looked, bets, and cards seen in side shows. Bots get only this.
 *  Once the hand is over it also has the result and the cards that were shown. Don't change the log: it is the game's own. */
export function viewOf(g, seat) {
  const me = g.seats[seat];
  return { rules: g.rules, me: seat, cards: me.seen ? me.cards.slice() : null, stake: g.stake, pot: potOf(g), turn: g.turn, dealer: g.dealer, phase: g.phase, ask: g.ask && { ...g.ask },
    seats: g.seats.map(({ cards, ...open }) => ({ ...open })), known: g.known[seat].map(k => ({ seat: k.seat, cards: k.cards.slice() })), log: g.log, moves: g.turn === seat ? legalMoves(g) : [],
    ...(g.phase === 'done' ? { result: g.result, shown: Object.fromEntries(g.result.shown.map(i => [i, g.seats[i].cards.slice()])) } : {}) };
}
