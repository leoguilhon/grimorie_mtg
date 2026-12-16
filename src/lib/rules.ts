import { COLORS, colorsOf, type ColorKey } from './colors.ts';
import { getFormat, legalityBit, type Format, type FormatId } from './formats.ts';
import type { Card, Deck, DeckEntry } from './types.ts';

export interface Issue {
  text: string;
  cards?: string[];
}

const frontType = (card: Card) => card.type_line.split(' // ')[0];
export const isLand = (card: Card) => /\bLand\b/.test(frontType(card));
const isBasicLand = (card: Card) => /\bBasic\b/.test(frontType(card)) && isLand(card);

const NUMBER_WORDS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

/** Quantas cópias o deck aceita no formato (principal + sideboard + comandante). */
export function maxCopies(card: Card, format: Format): number {
  if (format.id === 'casual' || isBasicLand(card)) return Infinity;
  if (/a deck can have any number of cards named/i.test(card.oracle_text)) return Infinity;
  const upTo = card.oracle_text.match(/a deck can have up to (\w+) cards named/i);
  if (upTo) return NUMBER_WORDS[upTo[1].toLowerCase()] ?? Infinity;
  if (format.commander || card.restricted & legalityBit(format.id)) return 1;
  return 4;
}

export function canBeCommander(card: Card, formatId: FormatId): boolean {
  const type = frontType(card);
  if (/can be your commander/i.test(card.oracle_text)) return true;
  if (!/\bLegendary\b/.test(type)) return false;
  if (/\b(Creature|Background)\b/.test(type)) return true;
  if (/\b(Vehicle|Spacecraft)\b/.test(type) && card.power != null) return true;
  if (/isn't on the battlefield, it's a .*creature/i.test(card.oracle_text)) return true;
  return formatId !== 'commander' && /\bPlaneswalker\b/.test(type);
}

const firstName = (card: Card) => card.name.split(' // ')[0];

/** Duas cartas podem ser comandantes juntas? (Partner, Background, Doctor...) */
export function canPair(a: Card, b: Card): boolean {
  const oneWay = (x: Card, y: Card) => {
    const text = x.oracle_text;
    const withName = text.match(/^Partner with ([^\n(]+?)\s*(?:\(|$)/m)?.[1];
    if (withName) return withName === firstName(y);
    if (/^Choose a Background/m.test(text)) return /\bBackground\b/.test(y.type_line);
    if (/^Doctor's companion/m.test(text)) return /\bTime Lord Doctor\b/.test(y.type_line);
    // "Partner", "Friends forever" e variantes ("Partner—Survivors") pareiam entre iguais.
    const kind = text.match(/^(Partner(?:\s*—\s*[^\n(]+?)?|Friends forever)\s*(?:\(|$)/m)?.[1];
    if (!kind) return false;
    return y.oracle_text.split('\n').some((l) => l.replace(/\s*\(.*$/, '').trim() === kind.trim());
  };
  return oneWay(a, b) || oneWay(b, a);
}

export const countCards = (entries: DeckEntry[]) => entries.reduce((n, e) => n + e.qty, 0);

export const commandersOf = (entries: DeckEntry[]) =>
  entries.filter((e) => e.board === 'commander').map((e) => e.card);

/** Identidade de cor permitida, ou null quando não há comandante definido. */
export function allowedIdentity(entries: DeckEntry[], format: Format): number | null {
  const commanders = commandersOf(entries);
  if (!format.commander || commanders.length === 0) return null;
  return commanders.reduce((m, c) => m | c.color_identity, 0);
}

const plural = (n: number) => `${n} ${n === 1 ? 'carta' : 'cartas'}`;
const missing = (n: number) => `${n === 1 ? 'Falta' : 'Faltam'} ${plural(n)}`;

export function validateDeck(formatId: FormatId, entries: DeckEntry[]): Issue[] {
  const format = getFormat(formatId);
  if (format.id === 'casual') return [];
  const issues: Issue[] = [];
  const played = entries.filter((e) => e.board !== 'side');
  const side = entries.filter((e) => e.board === 'side');
  const total = countCards(played);

  if (format.commander) {
    const commanders = commandersOf(entries);
    const commanderCopies = countCards(entries.filter((e) => e.board === 'commander'));
    if (commanders.length === 0) issues.push({ text: 'Falta escolher o comandante.' });
    const invalid = commanders.filter((c) => !canBeCommander(c, format.id));
    if (invalid.length) issues.push({ text: 'Não pode ser comandante', cards: invalid.map((c) => c.name) });
    if (commanderCopies > 2) issues.push({ text: `São ${commanderCopies} comandantes; o máximo é 2.` });
    else if (commanders.length === 2 && !canPair(commanders[0], commanders[1]))
      issues.push({ text: 'Estes comandantes não podem ser usados juntos', cards: commanders.map((c) => c.name) });
    else if (commanders.length === 1 && /\bBackground\b/.test(commanders[0].type_line))
      issues.push({ text: 'Um Background precisa de outro comandante junto.' });

    if (total !== format.size)
      issues.push({
        text:
          total < format.size
            ? `${missing(format.size - total)} para ${format.size}.`
            : `${plural(total - format.size)} além de ${format.size}.`,
      });
    if (side.length) issues.push({ text: `${format.label} não usa sideboard.` });

    const identity = allowedIdentity(entries, format);
    if (identity !== null) {
      const outside = played.filter((e) => e.card.color_identity & ~identity);
      if (outside.length)
        issues.push({ text: 'Fora da identidade de cor', cards: [...new Set(outside.map((e) => e.card.name))] });
    }
  } else {
    if (total < format.size) issues.push({ text: `${missing(format.size - total)} para o mínimo de ${format.size}.` });
    const sideTotal = countCards(side);
    if (sideTotal > 15) issues.push({ text: `O sideboard tem ${sideTotal} cartas; o máximo é 15.` });
  }

  const bit = legalityBit(format.id);
  const byCard = new Map<string, { card: Card; qty: number }>();
  for (const e of entries) {
    const row = byCard.get(e.card.oracle_id) ?? { card: e.card, qty: 0 };
    row.qty += e.qty;
    byCard.set(e.card.oracle_id, row);
  }
  const all = [...byCard.values()];
  const names = (rows: typeof all) => rows.map((r) => r.card.name);
  const banned = all.filter((r) => r.card.banned & bit);
  const notLegal = all.filter((r) => !((r.card.banned | r.card.legal) & bit));
  const tooMany = all.filter((r) => r.qty > maxCopies(r.card, format));
  if (banned.length) issues.push({ text: `Banidas em ${format.label}`, cards: names(banned) });
  if (notLegal.length) issues.push({ text: `Não são válidas em ${format.label}`, cards: names(notLegal) });
  if (tooMany.length) issues.push({ text: 'Cópias demais', cards: tooMany.map((r) => `${r.qty}x ${r.card.name}`) });
  return issues;
}

/** Na ordem em que o tipo decide o grupo: artefato que é terreno conta como terreno. */
const GROUPS = [
  ['Creature', 'Criaturas'],
  ['Planeswalker', 'Planeswalkers'],
  ['Battle', 'Batalhas'],
  ['Instant', 'Instantâneas'],
  ['Sorcery', 'Feitiços'],
  ['Land', 'Terrenos'],
  ['Artifact', 'Artefatos'],
  ['Enchantment', 'Encantamentos'],
] as const;

export const GROUP_ORDER = [...GROUPS.map(([, label]) => label).filter((l) => l !== 'Terrenos'), 'Outras', 'Terrenos'];

/** Grupo exibido no deck, pelo tipo da face da frente. */
export function groupOf(card: Card): string {
  const type = frontType(card);
  return GROUPS.find(([key]) => new RegExp(`\\b${key}\\b`).test(type))?.[1] ?? 'Outras';
}

export interface DeckStats {
  /** Cartas (sem terrenos) por custo: posições 0 a 6, e 7 = "7 ou mais". */
  curve: number[];
  /** As mesmas colunas, divididas por cor: [cor, cartas]. C = incolor, M = multicolorida. */
  curveColors: [string, number][][];
  averageCmc: number;
  lands: number;
  /** Símbolos de cada cor nos custos de mana. */
  pips: Record<ColorKey, number>;
}

export function deckStats(entries: DeckEntry[]): DeckStats {
  const curve = Array(8).fill(0) as number[];
  const split = curve.map(() => new Map<string, number>());
  const pips = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  let lands = 0;
  let spells = 0;
  let cmcSum = 0;
  for (const { card, qty, board } of entries) {
    if (board === 'side') continue;
    if (isLand(card)) {
      lands += qty;
      continue;
    }
    spells += qty;
    cmcSum += card.cmc * qty;
    const column = Math.min(7, Math.floor(card.cmc));
    curve[column] += qty;
    const colors = colorsOf(card.colors);
    const key = colors.length > 1 ? 'M' : (colors[0] ?? 'C');
    split[column].set(key, (split[column].get(key) ?? 0) + qty);
    for (const symbol of card.mana_cost.match(/\{[^}]+\}/g) ?? [])
      for (const c of COLORS) if (symbol.includes(c)) pips[c] += qty;
  }
  const curveColors = split.map((m) => [...COLORS, 'M', 'C'].flatMap((c): [string, number][] => (m.has(c) ? [[c, m.get(c)!]] : [])));
  return { curve, curveColors, averageCmc: spells ? cmcSum / spells : 0, lands, pips };
}

export const deckIdentity = (entries: DeckEntry[]) =>
  entries.reduce((m, e) => (e.board === 'side' ? m : m | e.card.color_identity), 0);


/** Como a capa fica gravada: a carta e a arte dela. */
export const coverKey = (card: Card) => `${card.oracle_id}/${card.image_id}`;

/** A carta escolhida como capa, se ainda está no deck; se a arte dela mudou, vale a arte nova. */
export const chosenCover = (deck: Deck): Card | undefined =>
  deck.cover
    ? (deck.entries.find((e) => coverKey(e.card) === deck.cover) ??
        deck.entries.find((e) => deck.cover.startsWith(`${e.card.oracle_id}/`)))?.card
    : undefined;

/** Carta que ilustra o deck: a escolhida, o comandante ou a mais cara que não seja terreno. */
export const coverOf = (deck: Deck): Card | undefined => chosenCover(deck) ?? autoCover(deck);

export const autoCover = (deck: Deck): Card | undefined =>
  (
    deck.entries.find((e) => e.board === 'commander') ??
    [...deck.entries].reverse().find((e) => e.board === 'main' && !isLand(e.card)) ??
    deck.entries[0]
  )?.card;
