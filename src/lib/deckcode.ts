import { LEGALITY_KEYS, type FormatId } from './formats.ts';
import { chosenCover, coverKey } from './rules.ts';
import { PRINTS_SQL, toPrint, withPrint } from './prints.ts';
import type { Board, Card, Deck, Print } from './types.ts';

/**
 * Código de deck: o deck inteiro, com a impressão de cada carta, em um texto só de letras e
 * números (sem espaço nem símbolo, para nenhum app de mensagem quebrar ou formatar).
 *
 *   GRM1 + base62( conferência[3] formato[1] capa tamanho-do-nome nome comandante principal sideboard )
 *
 * Cada parte do deck é uma sequência de grupos "cópias, quantas cartas, cartas...", encerrada
 * por zero. Cada carta leva o começo do id da impressão (5 bytes) e o do id da carta (4 bytes):
 * se quem recebe não tem aquela impressão na base, a carta ainda entra, com a arte padrão.
 * Os ids são os do Scryfall, então o código não depende da versão da base de cartas.
 *
 * "capa" é a posição da carta escolhida como capa, contando de 1; zero quando é automática.
 *
 * Há códigos por aí: para mudar algo no formato, crie o GRM2 e continue lendo o GRM1.
 */
const PREFIX = 'GRM';
const VERSION = 1;
const BOARDS: Board[] = ['commander', 'main', 'side'];
const PRINT_BYTES = 5;
const CARD_BYTES = 4;
const MAX_NAME = 80;

export interface CodeEntry {
  /** Começo do id da impressão, em hexadecimal. */
  print: string;
  /** Começo do oracle_id, em hexadecimal. */
  card: string;
  board: Board;
  qty: number;
}

export interface DeckCode {
  name: string;
  format: FormatId;
  entries: CodeEntry[];
  /** Posição em `entries` da carta escolhida como capa. */
  cover?: number;
}

// --- base62, em blocos de 8 bytes = 11 letras ---

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BLOCK = 8;
/** Letras que um bloco de n bytes ocupa. */
const WIDTH = [0, 2, 3, 5, 6, 7, 9, 10, 11];

function toText(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += BLOCK) {
    const block = bytes.slice(i, i + BLOCK);
    let n = block.reduce((acc, b) => acc * 256n + BigInt(b), 0n);
    let text = '';
    for (let k = 0; k < WIDTH[block.length]; k++) {
      text = DIGITS[Number(n % 62n)] + text;
      n /= 62n;
    }
    out += text;
  }
  return out;
}

function toBytes(text: string): number[] | null {
  const out: number[] = [];
  for (let i = 0; i < text.length; i += WIDTH[BLOCK]) {
    const part = text.slice(i, i + WIDTH[BLOCK]);
    const size = WIDTH.indexOf(part.length);
    if (size < 0) return null;
    let n = 0n;
    for (const ch of part) n = n * 62n + BigInt(DIGITS.indexOf(ch));
    const block: number[] = [];
    for (let k = 0; k < size; k++) {
      block.unshift(Number(n % 256n));
      n /= 256n;
    }
    if (n > 0n) return null;
    out.push(...block);
  }
  return out;
}

/** Acusa código cortado ou com letra trocada (FNV-1a, 24 bits). */
function checksum(bytes: number[]): number[] {
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193);
  return [(h >>> 16) & 255, (h >>> 8) & 255, h & 255];
}

const hexBytes = (id: string, size: number) =>
  Array.from({ length: size }, (_, i) => parseInt(id.replace(/-/g, '').slice(i * 2, i * 2 + 2), 16) || 0);

/** Inteiro em 7 bits por byte; o bit alto diz que continua. */
function varint(n: number): number[] {
  const out: number[] = [];
  for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) | 128);
  return [...out, n];
}

/** Caractere pela metade (emoji cortado) não vira UTF-8. */
const utf8 = (text: string) =>
  [...encodeURIComponent(text.replace(/[\uD800-\uDFFF]/gu, '')).matchAll(/%(..)|(.)/g)].map(([, hex, ch]) =>
    hex ? parseInt(hex, 16) : ch.charCodeAt(0),
  );

// O zero é o "Livre"; os demais seguem LEGALITY_KEYS, que só cresce no fim.
const formatByte = (id: FormatId) => (LEGALITY_KEYS as readonly string[]).indexOf(id) + 1;

export function encodeDeck(deck: Deck): string {
  const name = utf8(Array.from(deck.name).slice(0, MAX_NAME).join(''));
  const body: number[] = [];
  const all = [
    ...deck.entries.map((e) => ({ board: e.board, qty: e.qty, print: e.card.image_id, card: e.card.oracle_id, key: coverKey(e.card) })),
    ...deck.missing.map((e) => ({ board: e.board, qty: e.qty, print: e.print, card: e.oracle_id, key: '' })),
  ];
  const chosen = chosenCover(deck);
  const wanted = chosen && coverKey(chosen);
  let position = 0;
  let cover = 0;
  for (const board of BOARDS) {
    const groups = new Map<number, typeof all>();
    for (const e of all) if (e.board === board && e.qty > 0) groups.set(e.qty, [...(groups.get(e.qty) ?? []), e]);
    for (const [qty, cards] of groups) {
      body.push(...varint(qty), ...varint(cards.length));
      for (const e of cards) {
        position++;
        if (e.key === wanted) cover ||= position;
        body.push(...hexBytes(e.print, PRINT_BYTES), ...hexBytes(e.card, CARD_BYTES));
      }
    }
    body.push(0);
  }
  const data = [formatByte(deck.format), ...varint(cover), ...varint(name.length), ...name, ...body];
  return `${PREFIX}${VERSION}${toText([...checksum(data), ...data])}`;
}

/** Código no meio de um texto, se houver. */
export const findCode = (text: string): string | undefined => text.match(/\bGRM\d[0-9A-Za-z]{8,}/)?.[0];

/** 'newer': feito por uma versão mais nova do app. 'broken': cortado ou alterado. */
export function decodeDeck(code: string): DeckCode | 'newer' | 'broken' {
  if (Number(code[PREFIX.length]) > VERSION) return 'newer';
  const bytes = toBytes(code.slice(PREFIX.length + 1));
  if (!bytes || bytes.length < 8) return 'broken';
  const body = bytes.slice(3);
  if (checksum(body).some((b, i) => b !== bytes[i])) return 'broken';

  let at = 0;
  const byte = () => {
    if (at >= body.length) throw new Error('fim do código');
    return body[at++];
  };
  const int = () => {
    let n = 0;
    for (let scale = 1; ; scale *= 128) {
      const b = byte();
      n += (b & 127) * scale;
      if (b < 128) return n;
    }
  };
  const hex = (size: number) => Array.from({ length: size }, () => byte().toString(16).padStart(2, '0')).join('');

  try {
    const format: FormatId = LEGALITY_KEYS[byte() - 1] ?? 'casual';
    const cover = int();
    const name = decodeURIComponent(Array.from({ length: int() }, () => `%${hex(1)}`).join(''));
    const entries: CodeEntry[] = [];
    for (const board of BOARDS)
      for (let qty = int(); qty > 0; qty = int())
        for (let left = int(); left > 0; left--)
          entries.push({ print: hex(PRINT_BYTES), card: hex(CARD_BYTES), board, qty: Math.min(999, qty) });
    return { name, format, entries, ...(cover > 0 && cover <= entries.length ? { cover: cover - 1 } : {}) };
  } catch {
    return 'broken';
  }
}

type Query = <T>(sql: string, args: (string | number)[]) => Promise<T[]>;

async function inParts<T, R>(list: T[], size: number, run: (part: T[]) => Promise<R[]>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < list.length; i += size) out.push(...(await run(list.slice(i, i + size))));
  return out;
}

/** Cartas de cada item do código, na mesma ordem; undefined nas que a base não tem. */
export async function resolveCode(entries: CodeEntry[], query: Query): Promise<(Card | undefined)[]> {
  const marks = (list: unknown[]) => list.map(() => '?').join(',');
  const start = `lower(hex(substr(p.id, 1, ${PRINT_BYTES})))`;
  type Row = Print & { card: number };

  const cards = await inParts([...new Set(entries.map((e) => e.card))], 200, (part) =>
    // Depois das 8 primeiras letras do uuid vem "-"; "." é o caractere seguinte.
    query<Card>(
      `SELECT * FROM cards WHERE ${part.map(() => 'oracle_id BETWEEN ? AND ?').join(' OR ')} ORDER BY rank`,
      part.flatMap((id) => [`${id}-`, `${id}.`]),
    ),
  );
  const prints = await inParts(entries, 200, (part) => {
    const ids = new Set(part.map((e) => e.card));
    const nums = cards.filter((c) => ids.has(c.oracle_id.slice(0, 8))).map((c) => c.num);
    if (!nums.length) return Promise.resolve([]);
    const wanted = [...new Set(part.map((e) => e.print))];
    return query<Row>(`${PRINTS_SQL} WHERE p.card IN (${marks(nums)}) AND ${start} IN (${marks(wanted)})`, [...nums, ...wanted]);
  });

  // O Scryfall pode trocar o id de uma carta; aí ela é achada só pela impressão.
  const known = new Set(cards.map((c) => c.oracle_id.slice(0, 8)));
  const lost = [...new Set(entries.filter((e) => !known.has(e.card)).map((e) => e.print))];
  const strays = await inParts(lost, 400, (part) => query<Row>(`${PRINTS_SQL} WHERE ${start} IN (${marks(part)})`, part));
  const owners = await inParts([...new Set(strays.map((p) => p.card))], 400, (part) =>
    query<Card>(`SELECT * FROM cards WHERE num IN (${marks(part)})`, part),
  );

  const all = [...prints, ...strays].map((row) => ({ num: row.card, print: toPrint(row) }));
  const key = (id: string) => id.replace(/-/g, '').slice(0, PRINT_BYTES * 2);
  return entries.map((e) => {
    const options = known.has(e.card) ? cards.filter((c) => c.oracle_id.startsWith(`${e.card}-`)) : owners;
    for (const card of options) {
      const found = all.find((p) => p.num === card.num && key(p.print.id) === e.print);
      if (found) return withPrint(card, found.print);
    }
    return known.has(e.card) ? options[0] : undefined;
  });
}
