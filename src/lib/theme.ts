/** Verde de playmat, quase preto: as artes das cartas é que trazem a cor. */
export const C = {
  bg: '#0B1210',
  surface: '#141E1A',
  raised: '#1F2C26',
  line: '#2A3A33',
  /** Superfícies sobre arte: deixam a imagem passar. */
  glass: 'rgba(12, 20, 17, 0.62)',
  glassLine: 'rgba(234, 241, 236, 0.10)',
  text: '#EEF4F0',
  muted: '#A3B5AB',
  accent: '#F2AE42',
  onAccent: '#1D1405',
  danger: '#F58A73',
  ok: '#86CF9C',
};

/** Cores dos símbolos de mana próprios do app (letra sempre escura por cima). */
export const MANA: Record<string, string> = {
  W: '#F4EAC6',
  U: '#86BDE8',
  B: '#B2A2BC',
  R: '#EE8A6D',
  G: '#7FC795',
  C: '#C3CAC6',
  /** Multicolorida. */
  M: '#F2AE42',
};
export const ON_MANA = '#161616';

export const RADIUS = 18;

/** Nomes registrados em useAppFonts: no Android cada peso é uma família. */
export const FONT = {
  brand: 'GrenzeGotisch_600SemiBold',
  title: 'Grenze_600SemiBold',
  400: 'HankenGrotesk_400Regular',
  500: 'HankenGrotesk_500Medium',
  600: 'HankenGrotesk_600SemiBold',
  700: 'HankenGrotesk_700Bold',
} as const;
