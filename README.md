# teen-patti-engine

The rules of Teen Patti (three card brag), exact odds, and computer players that calculate, bluff, read your bets and learn how you play. Plain JavaScript, no dependencies, runs in the browser and in Node.

For games with **play chips only**. It has nothing to do with real money and isn't meant for it.

```js
import { deal, play, viewOf, createBot } from 'teen-patti-engine';

// you in seat 0 against three computer players
const bots = [null, createBot('medium'), createBot('hard', { style: 'bluffer' }), createBot('expert')];
const game = deal({ chips: [1000, 1000, 1000, 1000], dealer: 3 });

while (game.phase !== 'done') {
  const seat = game.turn, view = viewOf(game, seat);          // only what this player may know
  const move = bots[seat] ? bots[seat](view, Math.random) : await askThePlayer(view.moves);
  play(game, move);
}
bots.forEach((bot, seat) => bot?.learn?.(viewOf(game, seat))); // an expert learns from every hand
console.log(game.result);                                      // { why, pot, won, net, winners, shown }
```

A game is plain data: `JSON.stringify(game)` saves it, `JSON.parse` brings it back.


**Three Card Brag,** the British relative, has house rules of its own: `deal({ chips, rules: BRAG })`. Three 3s are the best hand, ace-2-3 is the highest run, there is no side show, and to see the last opponent costs double. Pass `true` as the last argument of `odds`, `winChance`, `strength` and `compare` to count hands that way.

## The odds

There are only 22,100 hands of three cards, so nothing has to be guessed.

```js
import { odds, winChance, parseCard } from 'teen-patti-engine';
const hand = ['As', 'Kh', '9d'].map(parseCard);
odds(hand);          // against one player, every possible hand counted: { win: 0.7386, tie: 0.0014, lose: 0.26, hands: 18424 }
winChance(hand, 3);  // against three players: about 0.40
odds(hand, seen);    // with cards you have seen in a side show left out
```

Or on the command line: `npx teen-patti-engine odds As Kh 9d`

## The computer players

| Level | What it can do |
|---|---|
| `easy` | Looks at its cards at once, stays in too often, hardly raises, never wonders what the others have |
| `medium` | Knows the odds and the pot and bluffs a little, but doesn't read anybody |
| `hard` | Also reads the others' bets, and knows when it pays to stay blind |
| `expert` | Plays every option out in its head before it chooses, and learns during the session how each opponent plays |

The levels take skills away instead of adding silly mistakes, so an easy player feels like a beginner and not like a broken expert.

Each player can have a character: `solid`, `honest` (plays the cards and never lets go of a good hand), `careful`, `caller` (never lets go), `bluffer`, `maniac` (raises all the time) or `blind` (hates looking): `createBot('hard', { style: 'careful' })`.

**No cheating.** A bot is a function `(view, random) => move`. The view has no hidden cards in it, not even the bot's own while it is blind, and a test proves that a bot decides the same whatever the others hold.

### How it thinks

1. **The odds.** How many of all hands does mine beat?
2. **Reading bets.** One model gives the chance of every move for every hand. Turned around with Bayes' rule, it says which hands would bet like this player just did.
3. **Reading the player.** Every finished hand makes some characters more likely and others less, most of all when cards were shown. Recent hands count more. `memory.read(seat)` tells you what it thinks, for example `{ bluffer: 0.81, solid: 0.1, … }`.
4. **Thinking ahead.** The expert deals the unseen cards many times over, favouring hands that fit the bets, plays each option to the end and takes the one that wins most. Near ties go either way, so it can't be read like a book.

The numbers in the model weren't chosen by hand. `node eval/tune.js` found them by letting the engine play millions of hands against itself.

## How good is it?

Boots won per 100 hands, four players at the table, the bot on the left against three of the kind on top:

| | easy | medium | hard | expert | careful | blind lover | knows only the odds |
|---|---|---|---|---|---|---|---|
| **easy** | | -216 ± 54 | -161 ± 30 | -435 ± 147 | -255 ± 41 | +1220 ± 90 | +5 ± 65 |
| **medium** | +173 ± 56 | | -138 ± 25 | -230 ± 128 | -107 ± 36 | +957 ± 72 | +359 ± 64 |
| **hard** | +347 ± 53 | +226 ± 42 | | -148 ± 87 | +237 ± 49 | +749 ± 94 | +426 ± 71 |
| **expert** | +672 ± 167 | +381 ± 135 | +81 ± 45 | | +86 ± 120 | +1163 ± 172 | +621 ± 170 |

That is the expert without its memory. In sessions of 60 hands, on exactly the same cards, learning adds:

| Three opponents | learning | not learning | difference |
|---|---|---|---|
| maniacs | +2880 | +1618 | +1263 ± 212 |
| hard | +264 | +96 | +168 ± 65 |
| mixed | +1226 | +1147 | +79 ± 77 |
| careful | +105 | +66 | +39 ± 34 |
| bluffers | +246 | +213 | +33 ± 84 |

Against bluffers the gain is within the margin, so it may be luck.

What we know to be weak: in a duel the expert only draws level with players who simply play their cards until it has seen about 20 hands. A move takes the expert about 7 ms on a laptop (Apple, 2026); phones haven't been measured yet. Nobody has worked out perfect play for Teen Patti, so these numbers compare players with each other and don't say how far any of them is from perfect.

Every deal is played once from every seat, so luck with the cards largely cancels out, and every result comes with a 95% margin.

### Test your own bot

Write a file that exports a function, and let it play against every level and six simple characters:

```sh
npx teen-patti-engine eval ./my-bot.js --seats 2,4,6 --seconds 60
npx teen-patti-engine eval ./my-bot.js --against expert,hard
```

[`eval/my-bot.example.js`](eval/my-bot.example.js) is a small one to start from. If yours beats the expert, please open an issue: that's exactly what we want to hear about.

What a bot gets to see: `view.cards` (its own, or `null` while blind), `view.moves` (choose one of these), `view.pot`, `view.stake`, `view.seats` (chips, seen, packed, blind turns, bets and raises of everybody), `view.known` (cards from side shows), `view.log` (everything that was done), `view.rules`, and `view.phase`, which is `'ask'` when it has to accept or refuse a side show.

## The rules it plays

Trail, pure sequence, sequence, color, pair, high card. A-K-Q is the highest sequence, A-2-3 the second highest.

- A blind player bets the stake or twice the stake, a player who has looked twice or four times.
- **Show** when two are left. A player who has looked can't ask a blind one. On a tie the one who asked loses.
- **Side show**: ask the player before you, if both have looked and at least three are in. They may refuse. On a tie the one who asked packs.
- After four blind turns you have to look, the stake stops at 64 boots, and at 1,024 boots in the pot everybody shows.
- Whoever runs out of chips is all in and plays for their share of the pot.

All of that can be changed: `deal({ chips, rules: { boot: 5, blindTurns: 6, potLimit: 500, sideShow: false } })`. See `RULES`.

House rules differ. Sources don't agree on whether A-2-3 or A-K-Q is highest, and none of them says what happens when the chips run out. If yours are different, open an issue.

## Contributing

`npm test` runs the tests. If you change how the bots play, show it with `eval`: a change counts when the result is outside the margin.

MIT licence.
