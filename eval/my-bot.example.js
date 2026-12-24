// An example to start from: npx teen-patti-engine eval ./my-bot.example.js
// It looks at its cards, stays in with a pair or better and raises with a sequence.
import { strength } from '../src/index.js'; // in your own project: from 'teen-patti-engine'

export default function bot(view, random) {
  const can = (type, raise = false) => view.moves.find(m => m.type === type && !!m.raise === raise);
  if (view.phase === 'ask') return { type: 'accept' };            // somebody asks for a side show
  if (!view.cards) return can('see');
  const s = strength(view.cards);                                  // 0 to 1: the share of hands it beats
  if (s > 0.95 && can('bet', true)) return can('bet', true);
  if (s > 0.74 || random() < 0.05) return can('show') || can('bet') || can('allin');
  return can('pack');
}
