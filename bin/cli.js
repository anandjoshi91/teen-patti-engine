#!/usr/bin/env node
import { existsSync } from 'node:fs'; import { resolve } from 'node:path';
import { odds, winChance, parseCard, category, CATEGORIES, scoreOf, strength, cardName } from '../src/hands.js';
const [cmd, ...args] = process.argv.slice(2), opt = (name, d) => { const i = args.indexOf(`--${name}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const HELP = `teen-patti-engine

  odds <card> <card> <card>      your chances against 1 to 6 unknown hands, for example: odds As Kh 9d
  eval <bot> [options]           plays a bot against every level and every simple character
      <bot>        easy, medium, hard, expert, or the path of your own file
      --against x  only these, separated by commas (names or files)
      --seats n    how many at the table, for example 2,4,6 (4)
      --seconds n  how long it may take (60)

Your own bot is a file that exports a function: export default (view, random) => move
The move must be one of view.moves. See the README for what a view holds.`;
if (cmd === 'odds') {
  const hand = args.map(parseCard); if (hand.length !== 3 || new Set(hand).size !== 3) { console.error('Give three different cards, for example: As Kh 9d'); process.exit(1); }
  const o = odds(hand); console.log(`${hand.map(cardName).join(' ')}: ${CATEGORIES[category(hand)]}, beats ${(strength(hand) * 100).toFixed(1)}% of all hands`);
  console.log(`against 1: wins ${(o.win * 100).toFixed(2)}%, ties ${(o.tie * 100).toFixed(2)}%`); for (let n = 2; n <= 6; n++) console.log(`against ${n}: about ${(winChance(hand, n) * 100).toFixed(1)}%`);
} else if (cmd === 'eval') {
  const { evaluate, printTable } = await import('../eval/report.js'), asBot = x => (existsSync(x) ? { file: resolve(x) } : x);
  const seats = opt('seats', '4').split(',').map(Number), seconds = +opt('seconds', 60), against = opt('against'), hero = asBot(args[0] || 'expert');
  try { printTable(args[0] || 'expert', await evaluate(hero, { seats, seconds, against: against && against.split(',').map(asBot) })); } catch (e) { console.error(e.message); process.exit(1); }
} else console.log(HELP);
