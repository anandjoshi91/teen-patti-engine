// Simple characters to test against. A good player must beat every one of them.
import { strengthOfHand } from '../src/model.js';
const has = (v, t, raise) => v.moves.find(m => m.type === t && !!m.raise === !!raise), first = (v, ...want) => { for (const [t, r] of want) { const m = has(v, t, r); if (m) return m; } return v.moves[v.moves.length - 1]; };
const ask = v => v.phase === 'ask', q = v => strengthOfHand(v.cards);
export const OPPONENTS = {
  random: (v, r) => v.moves[Math.floor(r() * v.moves.length)],
  caller: v => (ask(v) ? { type: 'refuse' } : first(v, ['see'], ['bet'], ['allin'], ['pack'])), // looks at once and never gives up
  maniac: v => (ask(v) ? { type: 'refuse' } : first(v, ['see'], ['bet', true], ['show'], ['bet'], ['allin'], ['pack'])), // raises whatever it holds
  careful: v => (ask(v) ? { type: 'accept' } : !v.cards ? first(v, ['see']) : q(v) > 0.74 ? first(v, q(v) > 0.93 ? ['bet', true] : ['show'], ['bet'], ['allin']) : { type: 'pack' }), // only pairs and better
  blind: v => (ask(v) ? { type: 'refuse' } : !v.cards ? first(v, ['show'], ['bet'], ['see']) : q(v) > 0.5 ? first(v, ['show'], ['bet'], ['allin']) : { type: 'pack' }), // stays blind as long as it may
  counter: v => { if (ask(v)) return { type: 'accept' }; if (!v.cards) return first(v, ['see']); const n = v.seats.filter((p, i) => !p.packed && i !== v.me).length, w = q(v) ** n, unit = 2 * v.stake; return w > unit / (v.pot + unit) ? first(v, w > 0.6 ? ['bet', true] : ['show'], ['bet'], ['allin']) : { type: 'pack' }; }, // knows the odds, never reads anybody
};
