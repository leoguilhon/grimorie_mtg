import { cardsDb } from './db';
import { legalityBit, type FormatId } from './formats';
import { normalize } from './normalize';
import { blobOf, uuidOf } from './prints';
import { closest } from './suggest';
import type { Card, CardFace, Print } from './types';

export type ColorMode = 'within' | 'contains';
export type SortKey = 'popular' | 'name' | 'cmc';

export interface Filters {
  text: string;
  /** Procurar também no texto de regras e no tipo. */
  inRules: boolean;
  colors: number;
  colorless: boolean;
  colorMode: ColorMode;
  types: string[];
  cmc: number[];
  rarities: string[];
  format: FormatId | null;
  sort: SortKey;
}

export const NO_FILTERS: Filters = {
  text: '',
  inRules: false,
  colors: 0,
  colorless: false,
  colorMode: 'within',
  types: [],
  cmc: [],
  rarities: [],
  format: null,
  sort: 'popular',
};

export const PAGE_SIZE = 60;

const like = (s: string) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;
const marks = (list: unknown[]) => list.map(() => '?').join(',');

export async function searchCards(f: Filters, page: number): Promise<Card[]> {
  const where: string[] = [];
  const args: (string | number)[] = [];
  const order: string[] = [];
  const orderArgs: string[] = [];

  const text = f.text.trim();
  if (text) {
    const norm = normalize(text);
    const nameMatch = norm.split(' ').map((word) => {
      args.push(like(word));
      return "name_norm LIKE ? ESCAPE '\\'";
    });
    let clause = `(${nameMatch.join(' AND ')})`;
    if (f.inRules) {
      const rules = text.split(/\s+/).map((word) => {
        args.push(like(word), like(word));
        return "(oracle_text LIKE ? ESCAPE '\\' OR type_line LIKE ? ESCAPE '\\')";
      });
      clause = `(${clause} OR (${rules.join(' AND ')}))`;
    }
    where.push(clause);
    order.push('CASE WHEN name_norm = ? OR front_norm = ? THEN 0 WHEN name_norm LIKE ? THEN 1 ELSE 2 END');
    orderArgs.push(norm, norm, `${norm}%`);
  }

  if (f.colors || f.colorless) {
    if (f.colorMode === 'within') {
      where.push('(color_identity & ?) = 0');
      args.push(31 & ~f.colors);
    } else if (f.colors) {
      where.push('(colors & ?) = ?');
      args.push(f.colors, f.colors);
    } else {
      where.push('colors = 0');
    }
  }
  if (f.types.length) {
    where.push(`(${f.types.map(() => 'type_line LIKE ?').join(' OR ')})`);
    args.push(...f.types.map((t) => `%${t}%`));
  }
  if (f.cmc.length) {
    const exact = f.cmc.filter((n) => n < 7);
    const parts: string[] = [];
    if (exact.length) {
      parts.push(`CAST(cmc AS INTEGER) IN (${marks(exact)})`);
      args.push(...exact);
    }
    if (f.cmc.includes(7)) parts.push('cmc >= 7');
    where.push(`(${parts.join(' OR ')})`);
  }
  if (f.rarities.length) {
    where.push(`rarity IN (${marks(f.rarities)})`);
    args.push(...f.rarities);
  }
  const bit = f.format ? legalityBit(f.format) : 0;
  if (bit) {
    where.push('(legal & ?) != 0');
    args.push(bit);
  }

  if (f.sort === 'cmc') order.push('cmc');
  if (f.sort === 'popular') order.push('rank');
  order.push('name_norm', 'oracle_id');

  return cardsDb.getAllAsync<Card>(
    `SELECT * FROM cards ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY ${order.join(', ')} LIMIT ${PAGE_SIZE} OFFSET ${page * PAGE_SIZE}`,
    [...args, ...orderArgs],
  );
}

export const getCard = (id: string) =>
  cardsDb.getFirstAsync<Card>('SELECT * FROM cards WHERE oracle_id = ?', id);

export async function getCards(ids: string[]): Promise<Map<string, Card>> {
  const found = new Map<string, Card>();
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500);
    const rows = await cardsDb.getAllAsync<Card>(`SELECT * FROM cards WHERE oracle_id IN (${marks(part)})`, part);
    for (const c of rows) found.set(c.oracle_id, c);
  }
  return found;
}

/** Acha a carta pelo nome completo ou só pelo nome da frente. */
export function findByName(name: string): Promise<Card | null> {
  const norm = normalize(name);
  return cardsDb.getFirstAsync<Card>(
    `SELECT * FROM cards WHERE name_norm = ? OR front_norm = ?
     ORDER BY name_norm = ? DESC, legal != 0 DESC, rank LIMIT 1`,
    [norm, norm, norm],
  );
}

const PRINTS = `
  SELECT p.card, lower(hex(p.id)) AS id, p.version, s.code AS set_code, s.name AS set_name, p.number, p.year,
         a.name AS artist, p.art, p.rarity, p.flags
  FROM prints p JOIN sets s ON s.id = p.set_id LEFT JOIN artists a ON a.id = p.artist_id`;
const toPrint = (row: Print): Print => ({ ...row, id: uuidOf(row.id) });

/** Todas as impressões da carta, das mais novas para as mais antigas. */
export const printsOf = async (card: Card) =>
  (await cardsDb.getAllAsync<Print>(`${PRINTS} WHERE p.card = ? ORDER BY p.seq`, card.num)).map(toPrint);

/** Impressões pelo id. As que não existem mais no banco ficam de fora. */
export async function getPrints(wanted: { card: Card; id: string }[]): Promise<Map<string, Print>> {
  const found = new Map<string, Print>();
  for (let i = 0; i < wanted.length; i += 400) {
    const part = wanted.slice(i, i + 400);
    const blobs = part.flatMap((w) => blobOf(w.id) ?? []);
    const nums = part.map((w) => w.card.num);
    const rows = await cardsDb.getAllAsync<Print>(
      `${PRINTS} WHERE p.card IN (${marks(nums)}) AND p.id IN (${blobs.join(',')})`,
      nums,
    );
    for (const p of rows.map(toPrint)) found.set(p.id, p);
  }
  return found;
}

/** Impressão de uma coleção; sem o número (ou com um que não existe), a versão principal dela. */
export async function findPrint(card: Card, set: string, number = ''): Promise<Print | null> {
  const row = await cardsDb.getFirstAsync<Print>(
    `${PRINTS} WHERE p.card = ? AND s.code = ? ORDER BY p.number = ? COLLATE NOCASE DESC, p.seq LIMIT 1`,
    [card.num, set.toLowerCase(), number],
  );
  return row && toPrint(row);
}

let allNames: Promise<string[]> | undefined;

/** Até 4 nomes para uma linha não reconhecida: nome incompleto ou com erro de digitação. */
export async function suggestNames(name: string): Promise<string[]> {
  const norm = normalize(name);
  if (norm.length < 3) return [];
  const words = norm.split(' ');
  const partial = await cardsDb.getAllAsync<{ name: string }>(
    `SELECT name FROM cards WHERE ${words.map(() => "name_norm LIKE ? ESCAPE '\\'").join(' AND ')}
     ORDER BY legal != 0 DESC, rank LIMIT 3`,
    words.map(like),
  );
  allNames ??= cardsDb
    .getAllAsync<{ n: string }>('SELECT name_norm AS n FROM cards UNION SELECT front_norm FROM cards')
    .then((rows) => rows.map((r) => r.n));
  const similar = await Promise.all(closest(norm, await allNames, 3).map(findByName));
  return [...new Set([...similar.flatMap((c) => (c ? [c.name] : [])), ...partial.map((r) => r.name)])].slice(0, 4);
}

export type ImageSize = 'thumb' | 'grid' | 'display' | 'art';

export function imageUrl(card: Card, size: ImageSize, back = false): string {
  const id = card.image_id;
  return `https://cards.scryfall.io/${size}/${back ? 'back' : 'front'}/${id[0]}/${id[1]}/${id}.webp?${card.image_version}`;
}

export const facesOf = (card: Card): CardFace[] =>
  card.faces
    ? JSON.parse(card.faces)
    : [
        {
          name: card.name,
          mana_cost: card.mana_cost,
          type_line: card.type_line,
          oracle_text: card.oracle_text,
          power: card.power ?? undefined,
          toughness: card.toughness ?? undefined,
          loyalty: card.loyalty ?? undefined,
          defense: card.defense ?? undefined,
        },
      ];
