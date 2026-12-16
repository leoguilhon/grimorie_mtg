import type { Board, Deck } from './types.ts';

export interface ParsedLine {
  qty: number;
  name: string;
  /** Linha sem limpeza: há carta com parênteses no nome ("Hazmat Suit (Used)"). */
  raw: string;
  /** Coleção e número da impressão, quando a linha traz: "(C21) 263". */
  set?: string;
  number?: string;
  board: Board;
  /** Posição da linha no texto colado. */
  line: number;
}

export interface ParsedList {
  lines: ParsedLine[];
  /** Nome do deck, quando a lista traz (formato do Arena). */
  name?: string;
}

const HEADERS: [RegExp, Board | 'skip'][] = [
  [/^(commanders?|comandantes?)$/i, 'commander'],
  [/^(deck|main\s?(board|deck)?|principal)$/i, 'main'],
  [/^(side\s?board|side|reserva|companion)$/i, 'side'],
  [/^(maybe\s?board|considering|tokens?)$/i, 'skip'],
];
/** Títulos de seção que só organizam a lista ("Creatures (24)"). */
const GROUP_HEADER =
  /^(creatures?|planeswalkers?|battles?|instants?|sorcer(y|ies)|artifacts?|enchantments?|lands?|spells?|other)$/i;

/** "(C21) 263" ou "[C21]". O Arena chama Dominaria de DAR. */
function printIn(raw: string): Pick<ParsedLine, 'set' | 'number'> {
  const m = raw.match(/\s\(([A-Za-z0-9]{2,6})\)(?:\s+([^\s*[#^]+))?/) ?? raw.match(/\s\[([A-Za-z0-9]{3,6})\]/);
  if (!m) return {};
  const set = m[1].toLowerCase();
  return { set: set === 'dar' ? 'dom' : set, ...(m[2] ? { number: m[2] } : {}) };
}

/** Remove edição, número, marca de foil e etiquetas do fim da linha. */
function cleanName(raw: string): string {
  return raw
    .replace(/\s+\*[A-Z]+\*/g, '')
    .replace(/\s+\^.*\^\s*$/, '')
    .replace(/\s+#.*$/, '')
    .replace(/(\s+\[[^\]]*\])+\s*$/, '')
    .replace(/\s+\([A-Za-z0-9]{2,6}\)(\s+\S+)?\s*$/, '')
    .trim();
}

export function parseDecklist(text: string, commanderFormat: boolean): ParsedList {
  let board: Board | 'skip' = 'main';
  let sawHeader = false;
  let name: string | undefined;
  let block = 0;
  let pendingBreak = false;
  const rows: (ParsedLine & { block: number })[] = [];

  for (const [index, source] of text.split('\n').entries()) {
    const line = source.replace(/\uFEFF/g, '').trim();
    if (!line) {
      pendingBreak = rows.length > 0;
      continue;
    }
    if (/^about$/i.test(line)) continue;
    const named = line.match(/^Name\s+(.+)$/);
    if (named && rows.length === 0) {
      name = named[1].trim();
      continue;
    }
    const title = line.replace(/^(\/\/|#)\s*/, '').replace(/\s*[(:[]?\s*\d*\s*[)\]]?:?\s*$/, '').trim();
    const header = HEADERS.find(([re]) => re.test(title));
    if (header) {
      board = header[1];
      sawHeader = true;
      continue;
    }
    if (/^(\/\/|#)/.test(line) || GROUP_HEADER.test(title)) continue;

    const m = line.match(/^(SB:\s*)?(?:(\d+)\s*[xX]?\s+)?(.+)$/);
    if (!m) continue;
    // "Lightning Bolt x4", quando não há quantidade na frente.
    const after = m[2] ? null : m[3].match(/^(.+?)\s+[xX](\d+)$/);
    const raw = after ? after[1] : m[3];
    const target = m[1] ? 'side' : board;
    if (target === 'skip') continue;
    const cardName = cleanName(raw);
    if (!cardName) continue;
    if (pendingBreak) block++;
    pendingBreak = false;
    const qty = Number(m[2] ?? after?.[2] ?? 1);
    rows.push({ qty: Math.min(999, Math.max(1, qty)), name: cardName, raw: raw.trim(), ...printIn(raw), board: target, line: index, block });
  }

  // Sem títulos, a lista separa por linha em branco: o último bloco é o
  // sideboard (ou o comandante, em formatos com comandante).
  if (!sawHeader && block > 0 && rows.every((r) => r.board === 'main')) {
    const size = (b: number) => rows.filter((r) => r.block === b).reduce((n, r) => n + r.qty, 0);
    if (commanderFormat) {
      const target = [block, 0].find((b) => size(b) <= 2);
      if (target !== undefined) rows.forEach((r) => r.block === target && (r.board = 'commander'));
    } else if (block === 1 && size(1) <= 15) {
      rows.forEach((r) => r.block === 1 && (r.board = 'side'));
    }
  }
  return { name, lines: rows.map(({ block: _, ...r }) => r) };
}

/** Com `prints`, as cartas de arte escolhida levam a impressão: "1 Sol Ring (C21) 263". */
export function formatDecklist(deck: Deck, prints = false): string {
  const section = (title: string, board: Board) => {
    const lines = new Map<string, number>();
    const add = (line: string, qty: number) => lines.set(line, (lines.get(line) ?? 0) + qty);
    for (const { card, qty, ...e } of deck.entries)
      if (e.board === board)
        add(prints && card.chosen ? `${card.name} (${card.set_code.toUpperCase()}) ${card.collector_number}` : card.name, qty);
    for (const e of deck.missing) if (e.board === board) add(e.name, e.qty);
    return lines.size ? [title, ...[...lines].map(([line, qty]) => `${qty} ${line}`)].join('\n') : '';
  };
  return [section('Commander', 'commander'), section('Deck', 'main'), section('Sideboard', 'side')]
    .filter(Boolean)
    .join('\n\n');
}
