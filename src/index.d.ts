export type Card = number;
export interface Rules { boot: number; maxStake: number; potLimit: number; blindTurns: number; sideShow: boolean; seenMayShowBlind: boolean; showPrice: number; brag: boolean }
export type Move = { type: 'see' | 'pack' | 'accept' | 'refuse' } | { type: 'bet'; amount: number; raise?: true } | { type: 'show' | 'sideshow' | 'allin'; amount?: number };
export interface Seat { chips: number; cards: Card[]; seen: boolean; packed: boolean; allIn: boolean; paid: number; blind: number; bets: number; raises: number }
export interface Result { why: 'everyone else packed' | 'show' | 'pot limit' | 'all in'; pot: number; won: number[]; net: number[]; winners: number[]; shown: number[] }
export interface Game { rules: Rules; seats: Seat[]; dealer: number; turn: number; stake: number; phase: 'bet' | 'ask' | 'done'; ask: { from: number; to: number } | null; log: object[]; result: Result | null; known: { seat: number; cards: Card[] }[][] }
export interface View { rules: Rules; me: number; cards: Card[] | null; stake: number; pot: number; turn: number; dealer: number; phase: Game['phase']; ask: Game['ask']; seats: Omit<Seat, 'cards'>[]; known: { seat: number; cards: Card[] }[]; log: object[]; moves: Move[]; result?: Result; shown?: Record<number, Card[]> }
export type Random = () => number;
export interface Bot { (view: View, random: Random): Move; learn?(view: View): void; memory?: Memory }
export type Style = 'solid' | 'honest' | 'careful' | 'caller' | 'bluffer' | 'maniac' | 'blind';
export type Level = 'easy' | 'medium' | 'hard' | 'expert';
export interface Memory { learn(view: View): void; read(seat: number): Record<Style, number>; forget(seat?: number): void; toJSON(): object }
export const RULES: Rules;
/** The house rules of British Three Card Brag */
export const BRAG: Partial<Rules>;
export function deal(options: { chips: number[]; dealer?: number; rules?: Partial<Rules>; random?: Random; deck?: Card[] }): Game;
export function legalMoves(game: Game): Move[];
export function play(game: Game, move: Move): Game;
export function viewOf(game: Game, seat: number): View;
export function potOf(game: Game): number;
export function score(a: Card, b: Card, c: Card, brag?: boolean): number;
export function scoreOf(hand: Card[], brag?: boolean): number;
export function compare(a: Card[], b: Card[], brag?: boolean): number;
export function category(hand: Card[]): number;
export function strength(hand: Card[], brag?: boolean): number;
export function odds(hand: Card[], gone?: Card[], brag?: boolean): { win: number; tie: number; lose: number; hands: number };
export function winChance(hand: Card[], opponents?: number, gone?: Card[], brag?: boolean): number;
export function countHands(): number[];
export function cardName(card: Card): string;
export function parseCard(text: string): Card;
export const CATEGORIES: string[]; export const RANKS: string[]; export const SUITS: string[];
export function createBot(level?: Level, options?: { style?: Style; deals?: number; memory?: Memory | null }): Bot;
export const LEVELS: Record<Level, (options?: object) => Bot>;
export function modelBot(numbers?: Record<string, number>): Bot;
export function thinkingBot(options?: { P?: Record<string, number>; deals?: number; calm?: number; memory?: Memory | null }): Bot;
export function createMemory(options?: { keep?: number; trust?: number; saved?: object }): Memory;
export const STYLES: Record<Style, Record<string, number>>; export const TUNED: Record<string, number>;
export function moveOdds(situation: object, numbers: Record<string, number>, out?: number[]): number[];
export function chance(q: number, others: object[], numbers: Record<string, number>): number;
export function seeded(seed: number): Random;
export function shuffled(random: Random): Card[];
