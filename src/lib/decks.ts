import { useEffect, useState, useSyncExternalStore } from 'react';
import { cardsOfCode, findByName, findPrint, getCards, getPrints, suggestNames } from './cards';
import { decksDb } from './db';
import { decodeDeck, findCode } from './deckcode';
import { parseDecklist } from './decklist';
import type { FormatId } from './formats';
import { withPrint } from './prints';
import { coverKey } from './rules';
import type { Board, Card, Deck, DeckEntry, DeckInfo } from './types';

let version = 0;
const listeners = new Set<() => void>();
function changed() {
  version++;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const useDecksVersion = () => useSyncExternalStore(subscribe, () => version, () => version);

// Uma escrita por vez: toques rápidos em + e - não se atropelam.
let queue: Promise<unknown> = Promise.resolve();
function write<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run.finally(changed);
}

interface Row {
  deck_id: number;
  oracle_id: string;
  board: Board;
  qty: number;
  name: string;
  print_id: string;
}

async function hydrate(infos: DeckInfo[], rows: Row[]): Promise<Deck[]> {
  const cards = await getCards([...new Set(rows.map((r) => r.oracle_id))]);
  // Se o Scryfall trocou o identificador de uma carta, ela é reencontrada pelo nome.
  for (const r of rows)
    if (!cards.has(r.oracle_id)) {
      const card = await findByName(r.name);
      if (card) cards.set(r.oracle_id, { ...card, oracle_id: r.oracle_id });
    }
  const prints = await getPrints(
    rows.flatMap((r) => {
      const card = cards.get(r.oracle_id);
      return card && r.print_id && r.print_id !== card.image_id ? [{ card, id: r.print_id }] : [];
    }),
  );
  const decks = new Map(infos.map((i) => [i.id, { ...i, entries: [], missing: [] } as Deck]));
  for (const { deck_id, oracle_id, board, qty, name, print_id } of rows) {
    const deck = decks.get(deck_id);
    const card = cards.get(oracle_id);
    const print = prints.get(print_id);
    if (card) deck?.entries.push({ card: print ? withPrint(card, print) : card, print: print_id, board, qty });
    else deck?.missing.push({ name, board, qty, oracle_id, print: print_id });
  }
  for (const d of decks.values())
    d.entries.sort((a, b) => a.card.cmc - b.card.cmc || a.card.name.localeCompare(b.card.name) || b.card.year - a.card.year);
  return infos.map((i) => decks.get(i.id)!);
}

async function loadDecks(): Promise<Deck[]> {
  const infos = await decksDb.getAllAsync<DeckInfo>('SELECT * FROM decks ORDER BY favorite DESC, updated_at DESC');
  return hydrate(infos, await decksDb.getAllAsync<Row>('SELECT * FROM deck_cards'));
}

async function loadDeck(id: number): Promise<Deck | null> {
  const info = await decksDb.getFirstAsync<DeckInfo>('SELECT * FROM decks WHERE id = ?', id);
  if (!info) return null;
  return (await hydrate([info], await decksDb.getAllAsync<Row>('SELECT * FROM deck_cards WHERE deck_id = ?', id)))[0];
}

/** undefined enquanto carrega. */
export function useDecks(): Deck[] | undefined {
  const v = useDecksVersion();
  const [decks, setDecks] = useState<Deck[]>();
  useEffect(() => {
    let live = true;
    loadDecks().then((d) => live && setDecks(d));
    return () => void (live = false);
  }, [v]);
  return decks;
}

/** undefined enquanto carrega; null se o deck não existe (ou id ausente). */
export function useDeck(id: number | null): Deck | null | undefined {
  const v = useDecksVersion();
  const [deck, setDeck] = useState<Deck | null>();
  useEffect(() => {
    let live = true;
    (id ? loadDeck(id) : Promise.resolve(null)).then((d) => live && setDeck(d));
    return () => void (live = false);
  }, [id, v]);
  return deck;
}

const touch = (id: number) => decksDb.runAsync('UPDATE decks SET updated_at = ? WHERE id = ?', [Date.now(), id]);

const insertDeck = async (name: string, format: FormatId, cover = '') =>
  (
    await decksDb.runAsync('INSERT INTO decks (name, format, updated_at, cover) VALUES (?, ?, ?, ?)', [
      name,
      format,
      Date.now(),
      cover,
    ])
  ).lastInsertRowId;

const addQty = (id: number, card: Card, board: Board, qty: number, print: string) =>
  decksDb.runAsync(
    `INSERT INTO deck_cards (deck_id, oracle_id, board, qty, name, print_id) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (deck_id, oracle_id, board, print_id) DO UPDATE SET qty = qty + excluded.qty`,
    [id, card.oracle_id, board, qty, card.name, print],
  );
const dropEmpty = (id: number) => decksDb.runAsync('DELETE FROM deck_cards WHERE deck_id = ? AND qty <= 0', id);

/**
 * Soma (ou subtrai) cópias; a carta sai do deck ao chegar a zero. Sem `print`, mexe na
 * arte que o deck já usa dessa carta (a com mais cópias) ou inclui a impressão de `card`.
 */
export const changeQty = (id: number, card: Card, board: Board, delta: number, print?: string) =>
  write(async () => {
    const used =
      print === undefined
        ? await decksDb.getFirstAsync<{ print_id: string }>(
            `SELECT print_id FROM deck_cards WHERE deck_id = ? AND oracle_id = ? AND board = ?
             ORDER BY qty DESC, print_id LIMIT 1`,
            [id, card.oracle_id, board],
          )
        : undefined;
    await addQty(id, card, board, delta, print ?? used?.print_id ?? card.image_id);
    await dropEmpty(id);
    await touch(id);
  });

/** Troca a arte de `qty` cópias de uma carta do deck. */
export const changePrint = (id: number, entry: DeckEntry, print: string, qty: number) =>
  write(() =>
    decksDb.withTransactionAsync(async () => {
      if (print === entry.print) return;
      await addQty(id, entry.card, entry.board, -qty, entry.print);
      await addQty(id, entry.card, entry.board, qty, print);
      await dropEmpty(id);
      await touch(id);
    }),
  );

export const updateDeck = (id: number, name: string, format: FormatId) =>
  write(() =>
    decksDb.runAsync('UPDATE decks SET name = ?, format = ?, updated_at = ? WHERE id = ?', [name, format, Date.now(), id]),
  );

/** Não conta como alteração do deck: a ordem por data continua a mesma. */
export const setFavorite = (id: number, on: boolean) =>
  write(() => decksDb.runAsync('UPDATE decks SET favorite = ? WHERE id = ?', [on ? 1 : 0, id]));

/** Sem carta, a capa volta a ser automática. */
export const setCover = (id: number, card?: Card) =>
  write(() => decksDb.runAsync('UPDATE decks SET cover = ? WHERE id = ?', [card ? coverKey(card) : '', id]));

export const deleteDeck = (id: number) =>
  write(() =>
    decksDb.withTransactionAsync(async () => {
      await decksDb.runAsync('DELETE FROM deck_cards WHERE deck_id = ?', id);
      await decksDb.runAsync('DELETE FROM decks WHERE id = ?', id);
    }),
  );

export const duplicateDeck = (deck: DeckInfo) =>
  write(async () => {
    let copy = 0;
    await decksDb.withTransactionAsync(async () => {
      copy = await insertDeck(`${deck.name} (cópia)`, deck.format, deck.cover);
      await decksDb.runAsync(
        `INSERT INTO deck_cards (deck_id, oracle_id, board, qty, name, print_id)
         SELECT ?, oracle_id, board, qty, name, print_id FROM deck_cards WHERE deck_id = ?`,
        [copy, deck.id],
      );
    });
    return copy;
  });

export interface ListItem {
  card: Card;
  board: Board;
  qty: number;
}

export interface CheckedList {
  name?: string;
  /** Formato e capa, quando o texto traz um código de deck. */
  format?: FormatId;
  cover?: string;
  /** Código que não dá para ler: cortado, ou feito por uma versão mais nova do app. */
  badCode?: 'broken' | 'newer';
  /** Cópias que vieram no código e não existem nesta base de cartas. */
  unknown: number;
  items: ListItem[];
  /** Linhas que não batem com nenhuma carta, com nomes parecidos. */
  problems: { line: number; raw: string; qty: number; suggestions: string[] }[];
}

/** Confere uma lista ou um código de deck colado, sem gravar nada. */
export async function checkList(text: string, commanderFormat: boolean): Promise<CheckedList> {
  const items = new Map<string, ListItem>();
  const add = (card: Card, board: Board, qty: number) => {
    const key = `${card.image_id}/${board}`;
    const same = items.get(key);
    if (same) same.qty += qty;
    else items.set(key, { card, board, qty });
  };
  const fromCode: Pick<CheckedList, 'name' | 'format' | 'cover' | 'badCode'> = {};
  let unknown = 0;
  const lines = text.split('\n');
  for (const [i, line] of lines.entries()) {
    const code = findCode(line);
    if (!code) continue;
    lines[i] = '//'; // Comentário: a numeração das outras linhas não muda.
    const deck = decodeDeck(code);
    if (typeof deck === 'string') {
      fromCode.badCode = deck;
      continue;
    }
    const cards = await cardsOfCode(deck.entries);
    deck.entries.forEach(({ board, qty }, n) => {
      const card = cards[n];
      if (card) add(card, board, qty);
      else unknown += qty;
    });
    const cover = deck.cover === undefined ? undefined : cards[deck.cover];
    fromCode.name ??= deck.name || undefined;
    fromCode.format ??= deck.format;
    fromCode.cover ??= cover && coverKey(cover);
  }

  const parsed = parseDecklist(lines.join('\n'), commanderFormat);
  const problems: CheckedList['problems'] = [];
  for (const { name, raw, set, number, board, qty, line } of parsed.lines) {
    const base = (await findByName(name)) ?? (await findByName(raw));
    if (!base) {
      problems.push({ line, raw, qty, suggestions: await suggestNames(name) });
      continue;
    }
    const print = set ? await findPrint(base, set, number) : null;
    add(print ? withPrint(base, print) : base, board, qty);
  }
  return { ...fromCode, name: parsed.name ?? fromCode.name, items: [...items.values()], problems, unknown };
}

const addItems = async (id: number, items: ListItem[]) => {
  for (const { card, board, qty } of items) await addQty(id, card, board, qty, card.image_id);
};

export const createDeck = (name: string, format: FormatId, items: ListItem[], cover?: string) =>
  write(async () => {
    let id = 0;
    await decksDb.withTransactionAsync(async () => {
      id = await insertDeck(name, format, cover);
      await addItems(id, items);
    });
    return id;
  });

export const addToDeck = (id: number, items: ListItem[]) =>
  write(() =>
    decksDb.withTransactionAsync(async () => {
      await addItems(id, items);
      await touch(id);
    }),
  );

export const replaceCards = (id: number, items: ListItem[]) =>
  write(() =>
    decksDb.withTransactionAsync(async () => {
      await decksDb.runAsync('DELETE FROM deck_cards WHERE deck_id = ?', id);
      await addItems(id, items);
      await touch(id);
    }),
  );
