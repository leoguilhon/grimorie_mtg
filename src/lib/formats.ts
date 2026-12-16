/**
 * Formatos aceitos. A posição em LEGALITY_KEYS define o bit gravado no banco de
 * cartas: só acrescente itens no fim, e rode `npm run cards` depois.
 */
export const LEGALITY_KEYS = [
  'standard',
  'pioneer',
  'modern',
  'legacy',
  'vintage',
  'pauper',
  'commander',
  'brawl',
  'standardbrawl',
  'premodern',
  'historic',
  'timeless',
  'alchemy',
] as const;

export type LegalityKey = (typeof LEGALITY_KEYS)[number];
export type FormatId = LegalityKey | 'casual';

export interface Format {
  id: FormatId;
  label: string;
  /** Deck com comandante: tamanho exato, uma cópia de cada, identidade de cor. */
  commander: boolean;
  size: number;
}

const constructed = (id: FormatId, label: string): Format => ({ id, label, commander: false, size: 60 });

export const FORMATS: Format[] = [
  { id: 'commander', label: 'Commander', commander: true, size: 100 },
  constructed('standard', 'Standard'),
  constructed('pioneer', 'Pioneer'),
  constructed('modern', 'Modern'),
  constructed('legacy', 'Legacy'),
  constructed('vintage', 'Vintage'),
  constructed('pauper', 'Pauper'),
  constructed('premodern', 'Premodern'),
  { id: 'brawl', label: 'Brawl', commander: true, size: 100 },
  { id: 'standardbrawl', label: 'Standard Brawl', commander: true, size: 60 },
  constructed('historic', 'Historic'),
  constructed('timeless', 'Timeless'),
  constructed('alchemy', 'Alchemy'),
  { id: 'casual', label: 'Livre', commander: false, size: 0 },
];

export function getFormat(id: string): Format {
  return FORMATS.find((f) => f.id === id) ?? FORMATS[FORMATS.length - 1];
}

/** Bit do formato nas máscaras de legalidade; 0 para "Livre". */
export function legalityBit(id: FormatId): number {
  const i = (LEGALITY_KEYS as readonly string[]).indexOf(id);
  return i < 0 ? 0 : 1 << i;
}
