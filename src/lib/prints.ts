import type { Card, Print } from './types.ts';

/** Bits de `prints.flags`. */
export const PRINT = {
  fullArt: 1,
  borderless: 2,
  extended: 4,
  showcase: 8,
  oldFrame: 16,
  digital: 32,
  doubleSided: 64,
} as const;

const LABELS: [number, string][] = [
  [PRINT.borderless, 'Sem borda'],
  [PRINT.showcase, 'Showcase'],
  [PRINT.extended, 'Arte estendida'],
  [PRINT.fullArt, 'Arte inteira'],
  [PRINT.oldFrame, 'Moldura antiga'],
  [PRINT.digital, 'Só digital'],
];
export const printLabel = (p: Print) => LABELS.find(([bit]) => p.flags & bit)?.[1];

/** A mesma carta, com a imagem e os créditos daquela impressão. */
export const withPrint = (card: Card, p: Print): Card => ({
  ...card,
  image_id: p.id,
  image_version: p.version,
  double_sided: p.flags & PRINT.doubleSided ? 1 : 0,
  set_code: p.set_code,
  set_name: p.set_name,
  collector_number: p.number,
  year: p.year,
  artist: p.artist,
  rarity: p.rarity,
  chosen: p.id !== card.image_id,
});

/** Uma impressão por arte: a que está em uso (`keep`) ou a mais nova que exista em papel. */
export function onePerArt(prints: Print[], keep?: string): Print[] {
  const best = new Map<number, Print>();
  for (const p of prints) {
    const old = best.get(p.art);
    if (!old || p.id === keep || (old.id !== keep && old.flags & PRINT.digital && !(p.flags & PRINT.digital))) best.set(p.art, p);
  }
  return [...best.values()];
}

export const PRINTS_SQL = `
  SELECT p.card, lower(hex(p.id)) AS id, p.version, s.code AS set_code, s.name AS set_name, p.number, p.year,
         a.name AS artist, p.art, p.rarity, p.flags
  FROM prints p JOIN sets s ON s.id = p.set_id LEFT JOIN artists a ON a.id = p.artist_id`;
/** Linha de PRINTS_SQL com o id em forma de uuid. */
export const toPrint = (row: Print): Print => ({ ...row, id: uuidOf(row.id) });

/** O banco guarda o id em 16 bytes; aqui ele vira e volta de uuid. */
export const uuidOf = (hex: string) => hex.toLowerCase().replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
export const blobOf = (uuid: string) => {
  const hex = uuid.replace(/-/g, '');
  return /^[0-9a-f]{32}$/i.test(hex) ? `x'${hex}'` : null;
};
