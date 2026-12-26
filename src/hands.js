// Hands and exact odds. A card is a number from 0 to 51: suit * 13 + rank, rank 0 is the ace, 12 the king;
// suits 0 spades, 1 hearts, 2 diamonds, 3 clubs. Suits never decide a hand.

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = ['♠', '♥', '♦', '♣'];
export const CATEGORIES = ['high card', 'pair', 'color', 'sequence', 'pure sequence', 'trail'];

export const cardName = c => RANKS[c % 13] + SUITS[Math.floor(c / 13)];
/** 'A♠', 'As', 'as', '10h', 'Th' → the card's number */
export function parseCard(text) {
  const m = /^(10|[2-9TJQKA])([♠♥♦♣shdc])$/i.exec(String(text).trim());
  if (!m) throw new Error(`Not a card: ${text}`);
  const r = m[1].toUpperCase() === 'T' ? '10' : m[1].toUpperCase(), s = '♠♥♦♣'.includes(m[2]) ? '♠♥♦♣'.indexOf(m[2]) : 'shdc'.indexOf(m[2].toLowerCase());
  return s * 13 + RANKS.indexOf(r);
}

/**
 * The value of a hand: the higher one wins, equal ones tie. Trail > pure sequence > sequence > color > pair > high card.
 * Among sequences A-K-Q is the highest and A-2-3 the second highest, then K-Q-J down to 4-3-2.
 * With brag (British Three Card Brag) three 3s are the best trail, and A-2-3 is the highest sequence, above A-K-Q.
 */
export function score(x, y, z, brag = false) {
  let a = x % 13, b = y % 13, c = z % 13, t;
  a = a || 13; b = b || 13; c = c || 13; // the ace counts above the king
  if (a < b) { t = a; a = b; b = t; } if (b < c) { t = b; b = c; c = t; } if (a < b) { t = a; a = b; b = t; }
  if (a === b && b === c) return 5 * 2744 + (brag && a === 2 ? 14 : a);
  const flush = Math.floor(x / 13) === Math.floor(y / 13) && Math.floor(y / 13) === Math.floor(z / 13);
  const low = a === 13 && b === 2 && c === 1, run = low || (a - b === 1 && b - c === 1); // ranks: 1 is the two, 13 the ace
  if (run) return (flush ? 4 : 3) * 2744 + (low ? (brag ? 14 : 12.5) : a === 13 ? 13 : a) * 2;
  if (flush) return 2 * 2744 + a * 196 + b * 14 + c;
  if (a === b) return 2744 + a * 196 + c;
  if (b === c) return 2744 + b * 196 + a;
  return a * 196 + b * 14 + c;
}
export const scoreOf = (hand, brag = false) => score(hand[0], hand[1], hand[2], brag);
export const compare = (a, b, brag = false) => scoreOf(a, brag) - scoreOf(b, brag);
export const category = hand => Math.floor(scoreOf(hand) / 2744);

// STRENGTH[score]: the chance that this hand beats one random hand, a tie counting half
function table(brag) { const share = new Float64Array(6 * 2744), n = new Uint16Array(6 * 2744); for (let i = 0; i < 52; i++) for (let j = i + 1; j < 52; j++) for (let k = j + 1; k < 52; k++) n[score(i, j, k, brag)]++; for (let i = 0, below = 0; i < n.length; i++) { share[i] = (below + n[i] / 2) / 22100; below += n[i]; } return [share, n]; }
const [STRENGTH, COUNT] = table(false), [BRAG_STRENGTH] = table(true);
/** 0 to 1: the share of all 22,100 hands that this one beats. Instant; ignores which cards you hold yourself. */
export const strength = (hand, brag = false) => (brag ? BRAG_STRENGTH : STRENGTH)[scoreOf(hand, brag)];

/**
 * Exact chances against one unknown hand: every hand that can still be out there is counted.
 * @param {number[]} hand  your three cards
 * @param {number[]} [gone]  other cards you have seen, which nobody can hold any more
 * @returns {{ win: number, tie: number, lose: number, hands: number }}
 */
export function odds(hand, gone = [], brag = false) {
  const out = new Set([...hand, ...gone]), left = [], me = scoreOf(hand, brag); let win = 0, tie = 0, all = 0;
  for (let c = 0; c < 52; c++) if (!out.has(c)) left.push(c);
  const n = left.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) { const s = score(left[i], left[j], left[k], brag); all++; if (s < me) win++; else if (s === me) tie++; }
  return { win: win / all, tie: tie / all, lose: (all - win - tie) / all, hands: all };
}
/**
 * The chance to beat several unknown hands at once. With one opponent it is exact; with more it treats their hands as
 * independent, which is off by less than half a percentage point (see the tests).
 */
export function winChance(hand, opponents = 1, gone = [], brag = false) { const o = odds(hand, gone, brag); return (o.win + o.tie / 2) ** opponents; }

/** How the 22,100 hands spread over the categories, weakest first */
export function countHands() { const n = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < COUNT.length; i++) n[Math.floor(i / 2744)] += COUNT[i]; return n; }
