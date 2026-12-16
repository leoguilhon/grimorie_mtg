export const COLORS = ['W', 'U', 'B', 'R', 'G'] as const;
export type ColorKey = (typeof COLORS)[number];

export const COLOR_BIT: Record<ColorKey, number> = { W: 1, U: 2, B: 4, R: 8, G: 16 };

export const COLOR_NAME: Record<ColorKey | 'C', string> = {
  W: 'Branco',
  U: 'Azul',
  B: 'Preto',
  R: 'Vermelho',
  G: 'Verde',
  C: 'Incolor',
};

export const colorsOf = (mask: number): ColorKey[] => COLORS.filter((c) => mask & COLOR_BIT[c]);
