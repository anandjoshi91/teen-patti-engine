import test from 'node:test'; import assert from 'node:assert/strict';
import { score, scoreOf, parseCard, cardName, countHands, odds, winChance, category, CATEGORIES, strength } from '../src/hands.js';
import { deal, play, legalMoves, potOf, viewOf } from '../src/game.js'; import { seeded, shuffled } from '../src/random.js';
const H = t => t.split(' ').map(parseCard), beats = (a, b) => scoreOf(H(a)) > scoreOf(H(b));

test('every category has the right number of hands', () => assert.deepEqual(countHands(), [16440, 3744, 1096, 720, 48, 52]));
test('hands rank as they should', () => {
  const order = ['As Ah Ad', '2s 2h 2d', 'As Ks Qs', 'As 2s 3s', 'Ks Qs Js', '4s 3s 2s', 'As Kh Qs', 'As 2h 3s', 'Ks Qh Js', '4s 3h 2s', 'As Ks Js', '5s 3s 2s', 'As Ah Kd', 'As Ah 2d', 'Ks Kh Ad', '2s 2h 3d', 'As Kh Jd', '5s 3h 2d'];
  for (let i = 1; i < order.length; i++) assert.ok(beats(order[i - 1], order[i]), `${order[i - 1]} beats ${order[i]}`);
  assert.equal(scoreOf(H('As Kh 9d')), scoreOf(H('Ad Ks 9c'))); assert.equal(CATEGORIES[category(H('9s 9h 2d'))], 'pair'); assert.equal(cardName(parseCard('10h')), '10♥');
});
test('the order of the cards never matters', () => { const r = seeded(1); for (let k = 0; k < 2000; k++) { const [a, b, c] = shuffled(r); const s = score(a, b, c); for (const p of [[a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]]) assert.equal(score(...p), s); } });
test('exact odds', () => {
  const o = odds(H('As Ah Ad')); assert.equal(o.hands, 18424); assert.equal(o.win, 1); assert.equal(o.tie, 0);
  const w = odds(H('5s 3h 2d')); assert.equal(w.win, 0); assert.ok(w.tie > 0 && w.tie < 0.004);
  assert.ok(Math.abs(odds(H('As Kh 2d')).win - strength(H('As Kh 2d'))) < 0.02);
});
test('the estimate for several opponents is close to simulation', () => {
  const r = seeded(7); for (const [t, n] of [['Ks Qh 9d', 2], ['8s 8h 3d', 3], ['Ah 9h 4h', 4]]) { const me = H(t), s = scoreOf(me), left = Array.from({ length: 52 }, (_, i) => i).filter(c => !me.includes(c)); let win = 0; const N = 60000;
    for (let k = 0; k < N; k++) { for (let i = 0; i < n * 3; i++) { const j = i + Math.floor(r() * (49 - i)), x = left[i]; left[i] = left[j]; left[j] = x; } let v = 1; for (let i = 0; i < n; i++) { const q = score(left[i * 3], left[i * 3 + 1], left[i * 3 + 2]); if (q > s) v = 0; else if (q === s) v /= 2; } win += v; }
    assert.ok(Math.abs(win / N - winChance(me, n)) < 0.008, `${t} against ${n}: ${win / N} and ${winChance(me, n)}`); }
});
const table = (hands, chips, rules) => deal({ chips: chips || hands.map(() => 1000), dealer: hands.length - 1, rules, deck: [...hands.map(H).flat(), ...Array.from({ length: 52 }, (_, i) => i).filter(c => !hands.map(H).flat().includes(c))] });
const has = (g, type) => legalMoves(g).some(m => m.type === type), bet = (g, raise) => play(g, legalMoves(g).filter(m => m.type === 'bet')[raise ? 1 : 0]), act = (g, type) => play(g, { type });
test('blind and seen bets', () => {
  const g = table(['As Ah Ad', '2s 3h 9d', 'Ks Kh 4d']); assert.equal(potOf(g), 30); assert.equal(g.turn, 0);
  bet(g); assert.equal(g.stake, 10); assert.equal(g.seats[0].paid, 20); act(g, 'see'); assert.equal(g.turn, 1); assert.deepEqual(legalMoves(g).filter(m => m.type === 'bet').map(m => m.amount), [20, 40]);
  bet(g, true); assert.equal(g.stake, 20); assert.equal(g.seats[1].paid, 50); assert.deepEqual(legalMoves(g).filter(m => m.type === 'bet').map(m => m.amount), [20, 40]);
});
test('show: only between two, not by a seen player against a blind one', () => {
  const g = table(['As Ah Ad', '2s 3h 9d']); act(g, 'see'); assert.ok(!has(g, 'show')); bet(g); assert.ok(has(g, 'show')); act(g, 'see'); assert.ok(has(g, 'show')); act(g, 'show'); assert.deepEqual(g.result.winners, [0]); assert.equal(g.result.net[0], -g.result.net[1]);
});
test('on a tie the one who asks for the show loses', () => { const g = table(['As Kh 9d', 'Ad Ks 9c']); act(g, 'see'); bet(g); act(g, 'see'); act(g, 'show'); assert.deepEqual(g.result.winners, [0]); });
test('side show', () => {
  const g = table(['5s 5h 2d', 'As Ah Ad', 'Ks Kh 4d']); act(g, 'see'); bet(g); act(g, 'see'); assert.ok(has(g, 'sideshow')); act(g, 'sideshow'); assert.equal(g.turn, 0); assert.equal(g.phase, 'ask');
  assert.ok(viewOf(g, 0).known.length === 0); act(g, 'accept'); assert.ok(g.seats[0].packed); assert.equal(g.turn, 2); assert.deepEqual(viewOf(g, 1).known[0].cards, H('5s 5h 2d')); assert.equal(viewOf(g, 2).known.length, 0);
  const r = table(['5s 5h 2d', 'As Ah Ad', 'Ks Kh 4d']); act(r, 'see'); bet(r); act(r, 'see'); act(r, 'sideshow'); act(r, 'refuse'); assert.ok(!r.seats[0].packed); assert.equal(r.turn, 2);
});
test('blind turns run out, and all in makes side pots', () => {
  const g = table(['As Ah Ad', '2s 3h 9d'], null, { blindTurns: 1 }); bet(g); bet(g); assert.deepEqual(legalMoves(g).map(m => m.type), ['see', 'pack']);
  const a = table(['As Ah Ad', 'Ks Kh Kd', '2s 3h 9d'], [15, 500, 500]); act(a, 'see'); act(a, 'allin'); act(a, 'see'); bet(a); act(a, 'see'); act(a, 'show'); assert.equal(a.result.won[0], 45); assert.equal(a.result.won[1], 30); assert.deepEqual(a.seats.map(p => p.chips), [45, 500, 470]);
});
test('a view hides what it must', () => { const g = table(['As Ah Ad', '2s 3h 9d']); const v = viewOf(g, 0); assert.equal(v.cards, null); assert.ok(!JSON.stringify(v).includes('cards":[')); act(g, 'see'); assert.deepEqual(viewOf(g, 0).cards, H('As Ah Ad')); assert.equal(viewOf(g, 1).cards, null); });
test('random games end, keep every chip and survive saving', () => {
  const r = seeded(3); let why = {};
  for (let k = 0; k < 6000; k++) { const n = 2 + Math.floor(r() * 5), chips = Array.from({ length: n }, () => 5 + Math.floor(r() * (k % 2 ? 300 : 30000))), total = chips.reduce((a, b) => a + b); let g = deal({ chips, dealer: k % n, random: r, rules: { potLimit: k % 3 ? 1024 : 60 } }), moves = 0;
    while (g.phase !== 'done') { const m = legalMoves(g).filter(x => x.type !== 'pack' || r() < 0.15); play(g, m[Math.floor(r() * m.length)] || { type: 'pack' }); if (++moves % 7 === 0) g = JSON.parse(JSON.stringify(g)); assert.ok(moves < 3000); assert.equal(g.seats.reduce((a, p) => a + p.chips, 0) + (g.phase === 'done' ? 0 : potOf(g)), total); }
    why[g.result.why] = (why[g.result.why] || 0) + 1; assert.equal(g.result.net.reduce((a, b) => a + b), 0); }
  assert.equal(Object.keys(why).length, 4, JSON.stringify(why));
});
