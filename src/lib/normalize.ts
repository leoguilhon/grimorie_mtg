/** Nome/texto em forma pesquisável: minúsculo, sem acento nem pontuação. */
export function normalize(s: string): string {
  const out = s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/ø/g, 'o')
    .replace(/['’‘`,.!?"“”:&®]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return out || s.trim().toLowerCase();
}
