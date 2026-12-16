/**
 * Geometria do leque. Cada carta fica sobre um arco cujo centro está bem abaixo
 * da tela, como cartas seguras na mão. Roda na thread de animação ("worklet").
 */

export const CARD_RATIO = 680 / 488;

const STEP = (10 * Math.PI) / 180;

export interface Fan {
  width: number;
  height: number;
  /** Largura da carta na mão e ampliada. */
  handW: number;
  zoomW: number;
  /** Centro da carta da frente e da carta ampliada. */
  handY: number;
  zoomY: number;
  radius: number;
  /** Quanto o dedo arrasta para passar uma carta. */
  spacing: number;
  /** Quantas cartas cabem na tela de cada lado. */
  reach: number;
}

export function measureFan(width: number, height: number): Fan {
  const handW = Math.min(width * 0.57, (height * 0.52) / CARD_RATIO, 320);
  const zoomW = Math.min(width * 0.9, (height - 16) / CARD_RATIO, 460);
  const handH = handW * CARD_RATIO;
  const radius = handH * 1.02;
  const gap = radius * Math.sin(STEP);
  return {
    width,
    height,
    handW,
    zoomW,
    handY: height - handH / 2 - Math.max(30, (height - handH - 100) * 0.4),
    zoomY: (zoomW * CARD_RATIO) / 2 + 8,
    radius,
    spacing: gap * 1.4,
    reach: Math.min(9, Math.ceil((width / 2 + handW / 2) / gap) + 1),
  };
}

/**
 * Posições válidas da mão. Com cartas suficientes ela é circular: as posições não
 * têm fim e `cardIndex` diz qual carta está em cada uma.
 */
export interface Track {
  loop: boolean;
  min: number;
  max: number;
}

export const trackFor = (count: number, fan: Fan): Track =>
  count >= 2 * fan.reach + 2
    ? { loop: true, min: -Infinity, max: Infinity }
    : { loop: false, min: 0, max: Math.max(0, count - 1) };

export const cardIndex = (position: number, count: number) => ((position % count) + count) % count;

/** Posição mais próxima de `from` em que está a carta `index`. */
export const nearest = (index: number, from: number, count: number, track: Track) =>
  track.loop ? index + Math.round((from - index) / count) * count : index;

/** Lugar de uma carta a `d` posições da carta da frente (negativo = à esquerda). */
export function placeCard(d: number, fan: Fan) {
  'worklet';
  const angle = d * STEP;
  const near = Math.min(1, Math.abs(d));
  // As vizinhas abrem espaço para a carta da frente, que sobe um pouco.
  const push = Math.sign(d) * near * fan.handW * 0.1;
  return {
    x: fan.width / 2 + fan.radius * Math.sin(angle) + push,
    y: fan.handY + fan.radius * (1 - Math.cos(angle)) - (1 - near) * 26,
    angle,
    scale: 1 - near * 0.17,
    /** As da ponta surgem e somem aos poucos. */
    opacity: Math.max(0, Math.min(1, fan.reach - 0.5 - Math.abs(d))),
  };
}

/** Ordem de empilhamento: a carta da frente por cima, as outras recuando para os lados. */
export function stackOrder(index: number, front: number) {
  'worklet';
  return 500 - 2 * Math.abs(index - front) - (index > front ? 1 : 0);
}

/** Posição da carta sob o dedo; null se nenhuma. */
export function cardAt(x: number, y: number, position: number, track: Track, fan: Fan): number | null {
  'worklet';
  const front = Math.round(position);
  for (let i = 0; i <= 2 * fan.reach; i++) {
    // Da frente para trás: 0, -1, +1, -2, +2...
    const index = front + (i % 2 ? -(i + 1) / 2 : i / 2);
    if (index < track.min || index > track.max) continue;
    const p = placeCard(index - position, fan);
    const dx = x - p.x;
    const dy = y - p.y;
    const localX = dx * Math.cos(p.angle) + dy * Math.sin(p.angle);
    const localY = dy * Math.cos(p.angle) - dx * Math.sin(p.angle);
    const halfW = (fan.handW * p.scale) / 2;
    if (Math.abs(localX) <= halfW && Math.abs(localY) <= halfW * CARD_RATIO) return index;
  }
  return null;
}

/** Carta em que o carrossel para ao soltar, levando em conta a velocidade do dedo. */
export function landing(position: number, velocityX: number, track: Track, fan: Fan): number {
  'worklet';
  const target = Math.round(position - (velocityX * 0.22) / fan.spacing);
  return Math.max(track.min, Math.min(track.max, target));
}
