import type { FormatId } from './formats';

export interface CardFace {
  name: string;
  mana_cost: string;
  type_line: string;
  oracle_text: string;
  power?: string;
  toughness?: string;
  loyalty?: string;
  defense?: string;
}

/** Linha da tabela `cards` (gerada por scripts/build-cards.mts). */
export interface Card {
  oracle_id: string;
  image_id: string;
  image_version: string;
  double_sided: number;
  name: string;
  name_norm: string;
  front_norm: string;
  mana_cost: string;
  cmc: number;
  type_line: string;
  oracle_text: string;
  power: string | null;
  toughness: string | null;
  loyalty: string | null;
  defense: string | null;
  colors: number;
  color_identity: number;
  rarity: string;
  set_code: string;
  set_name: string;
  artist: string | null;
  faces: string | null;
  legal: number;
  banned: number;
  restricted: number;
  game_changer: number;
  rank: number;
  num: number;
  collector_number: string;
  year: number;
  /** A imagem é de uma impressão escolhida, e não a padrão da carta. */
  chosen?: boolean;
}

/** Uma das impressões de uma carta. */
export interface Print {
  id: string;
  version: string;
  set_code: string;
  set_name: string;
  number: string;
  year: number;
  artist: string | null;
  /** Impressões da mesma carta com o mesmo número têm a mesma arte. */
  art: number;
  rarity: string;
  flags: number;
}

export type Board = 'commander' | 'main' | 'side';

export const BOARD_LABEL: Record<Board, string> = {
  commander: 'Comandante',
  main: 'Principal',
  side: 'Sideboard',
};

export interface DeckEntry {
  /** Já com a imagem da impressão escolhida. */
  card: Card;
  /** Impressão como está gravada no deck. */
  print: string;
  board: Board;
  qty: number;
}

export interface DeckInfo {
  id: number;
  name: string;
  format: FormatId;
  updated_at: number;
  /** 1 nos favoritos, que aparecem primeiro. */
  favorite: number;
  /** Carta escolhida como capa (coverKey, em rules.ts); vazio quando é automática. */
  cover: string;
}

export interface Deck extends DeckInfo {
  entries: DeckEntry[];
  /** Cartas salvas que não existem mais no banco atual. */
  missing: { name: string; board: Board; qty: number; oracle_id: string; print: string }[];
}
