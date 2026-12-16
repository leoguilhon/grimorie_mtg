import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { CardImage } from '@/components/card-image';
import { ManaCost } from '@/components/mana';
import { Muted, T, Title } from '@/components/ui';
import { CARD_RATIO, cardAt, cardIndex, landing, measureFan, nearest, placeCard, stackOrder, trackFor, type Fan } from '@/lib/fan';
import { grab, tick } from '@/lib/haptics';
import { countCards } from '@/lib/rules';
import { C } from '@/lib/theme';
import type { Card, DeckEntry } from '@/lib/types';

export interface HandSection {
  title: string;
  entries: DeckEntry[];
}

const SPRING = { damping: 22, stiffness: 190, mass: 0.7 };
const HOLD_MS = 220;

interface HandProps {
  sections: HandSection[];
  onOpen: (e: DeckEntry) => void;
  /** A mão parou nesta carta (usado para o ambiente da tela). */
  onSettle: (card: Card) => void;
}

/**
 * O deck como cartas na mão: arrastar passa as cartas; segurar uma delas amplia,
 * e deslizar sem soltar troca a carta ampliada; tocar na da frente abre os detalhes.
 */
export const Hand = memo(function Hand(props: HandProps) {
  const [size, setSize] = useState<{ width: number; height: number }>();
  return (
    <View
      style={s.area}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width && height) setSize({ width, height });
      }}>
      {size && <Cards {...props} size={size} />}
    </View>
  );
});

function Cards({ sections, onOpen, onSettle, size }: HandProps & { size: { width: number; height: number } }) {
  const fan = useMemo(() => measureFan(size.width, size.height), [size.width, size.height]);
  // A área de toque começa um pouco acima das cartas; os gestos vêm relativos a ela.
  const tableTop = fan.handY - (fan.handW * CARD_RATIO) / 2 - 32;
  const entries = useMemo(() => sections.flatMap((x) => x.entries), [sections]);
  const count = entries.length;

  const track = useMemo(() => trackFor(count, fan), [count, fan]);
  /** Posição (fracionária) da frente da mão. Poucas cartas: começa pelo meio do leque. */
  const [start] = useState(() => (track.loop ? 0 : Math.floor((count - 1) / 2)));
  const position = useSharedValue(start);
  const grabbed = useSharedValue(0);
  /** Posição ampliada; null quando o dedo não está segurando nenhuma carta. */
  const focus = useSharedValue<number | null>(null);
  /** 0 = mão fechada, 1 = aberta: o leque se abre ao entrar no deck. */
  const spread = useSharedValue(0);
  const [front, setFront] = useState(start);

  useEffect(() => {
    spread.value = withDelay(120, withSpring(1, { damping: 17, stiffness: 85 }));
  }, [spread]);

  const pass = (to: number) => {
    setFront(to);
    tick();
  };
  useAnimatedReaction(
    () => Math.round(position.value),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(pass, now);
    },
  );

  // Cartas saíram do deck: não deixa a mão parada além da última.
  useEffect(() => {
    if (position.value > track.max) position.value = track.max;
  }, [track, position]);

  const frontCard = track.loop ? cardIndex(front, count) : Math.max(0, Math.min(front, count - 1));
  const current = entries[frontCard];

  useEffect(() => {
    const timer = setTimeout(() => onSettle(current.card), 160);
    return () => clearTimeout(timer);
  }, [current, onSettle]);

  const goTo = (to: number) => {
    // Salto longo: começa perto do destino em vez de carregar tudo no caminho.
    const distance = to - position.value;
    if (Math.abs(distance) > 10) position.value = to - Math.sign(distance) * 6;
    position.value = withSpring(to, SPRING);
  };
  const tap = (at: number) => {
    if (at === Math.round(position.value)) onOpen(entries[cardIndex(at, count)]);
    else goTo(at);
  };

  const drag = usePanGesture({
    activeOffsetX: [-8, 8],
    onActivate: () => {
      'worklet';
      grabbed.value = position.value;
    },
    onUpdate: (e) => {
      'worklet';
      const free = grabbed.value - e.translationX / fan.spacing;
      const edge = Math.max(track.min, Math.min(track.max, free));
      // Nas pontas a mão resiste, em vez de travar seco.
      position.value = edge + (free - edge) * 0.3;
    },
    onDeactivate: (e) => {
      'worklet';
      position.value = withSpring(landing(position.value, e.velocityX, track, fan), SPRING);
    },
  });

  const hold = usePanGesture({
    activateAfterLongPress: HOLD_MS,
    onActivate: (e) => {
      'worklet';
      focus.value = cardAt(e.x, e.y + tableTop, position.value, track, fan);
      if (focus.value !== null) scheduleOnRN(grab);
    },
    onUpdate: (e) => {
      'worklet';
      const under = cardAt(e.x, e.y + tableTop, position.value, track, fan);
      if (under !== null && under !== focus.value) {
        focus.value = under;
        scheduleOnRN(tick);
      }
    },
    onFinalize: () => {
      'worklet';
      if (focus.value === null) return;
      position.value = withSpring(focus.value, SPRING);
      focus.value = null;
    },
  });

  const press = useTapGesture({
    maxDuration: HOLD_MS,
    onActivate: (e) => {
      'worklet';
      const at = cardAt(e.x, e.y + tableTop, position.value, track, fan);
      if (at !== null) scheduleOnRN(tap, at);
    },
  });
  const gesture = useCompetingGestures(hold, drag, press);

  const dim = useAnimatedStyle(() => ({ opacity: withTiming(focus.value !== null ? 0.86 : 0, { duration: 160 }) }));

  const visible: number[] = [];
  for (let at = Math.max(track.min, front - fan.reach); at <= Math.min(track.max, front + fan.reach); at++) visible.push(at);

  return (
    <>
      <SectionTabs sections={sections} front={frontCard} onPick={(index) => goTo(nearest(index, position.value, count, track))} />

      <View style={[s.caption, { bottom: size.height - tableTop + 6 }]}>
        <Title style={s.name} numberOfLines={1} adjustsFontSizeToFit>
          {current.card.name.split(' // ')[0]}
        </Title>
        <Muted style={s.type} numberOfLines={1}>
          {current.card.type_line.split(' // ')[0]}
        </Muted>
        <View style={s.meta}>
          <ManaCost cost={current.card.mana_cost} size={22} />
          <Muted style={s.num}>
            {current.qty > 1 ? `${current.qty} cópias, ` : ''}
            {frontCard + 1} de {count}
          </Muted>
        </View>
      </View>

      <GestureDetector gesture={gesture}>
        <View
          style={[s.table, { top: tableTop }]}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`Cartas do deck. ${current.qty}x ${current.card.name}`}
          accessibilityHint="Deslize para cima ou para baixo para passar as cartas. Toque duas vezes para abrir."
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
          onAccessibilityAction={({ nativeEvent: { actionName } }) => {
            if (actionName === 'activate') onOpen(current);
            else goTo(Math.max(track.min, Math.min(track.max, front + (actionName === 'increment' ? 1 : -1))));
          }}
        />
      </GestureDetector>

      <View style={s.cards}>
        <Animated.View style={[s.dim, dim]} />
        {visible.map((at) => (
          <HandCard
            key={at}
            entry={entries[cardIndex(at, count)]}
            index={at}
            position={position}
            focus={focus}
            spread={spread}
            fan={fan}
          />
        ))}
      </View>
    </>
  );
}

const HandCard = memo(function HandCard({
  entry,
  index,
  position,
  focus,
  spread,
  fan,
}: {
  entry: DeckEntry;
  index: number;
  position: SharedValue<number>;
  focus: SharedValue<number | null>;
  spread: SharedValue<number>;
  fan: Fan;
}) {
  const zoom = useDerivedValue(() => withTiming(focus.value === index ? 1 : 0, { duration: 170 }));
  // A carta é montada já no tamanho ampliado e reduzida na mão: assim amplia sem borrar.
  const small = fan.handW / fan.zoomW;
  const zoomH = fan.zoomW * CARD_RATIO;
  const radius = fan.zoomW * 0.047;

  const style = useAnimatedStyle(() => {
    const p = placeCard((index - position.value) * spread.value, fan);
    const y = p.y + (1 - spread.value) * 160;
    const z = zoom.value;
    return {
      opacity: Math.max(p.opacity, z),
      zIndex: focus.value === index ? 1001 : z > 0.01 ? 1000 : stackOrder(index, Math.round(position.value)),
      transform: [
        { translateX: interpolate(z, [0, 1], [p.x, fan.width / 2]) - fan.zoomW / 2 },
        { translateY: interpolate(z, [0, 1], [y, fan.zoomY]) - zoomH / 2 },
        { rotate: `${p.angle * (1 - z)}rad` },
        { scale: interpolate(z, [0, 1], [p.scale * small, 1]) },
      ],
    };
  });

  // Quanto mais longe da frente, mais na sombra.
  const shade = useAnimatedStyle(() => ({
    opacity: Math.min(0.62, Math.abs(index - position.value) * 0.17) * (1 - zoom.value),
  }));

  // Some na carta ampliada, que vai até o alto da tela, e nas da direita, onde a vizinha o cobriria pela metade.
  const count = useAnimatedStyle(() => ({
    opacity: (1 - zoom.value) * interpolate(index - position.value, [0.2, 0.6], [1, 0], 'clamp'),
  }));

  return (
    <Animated.View style={[s.card, { width: fan.zoomW }, style]}>
      <CardImage card={entry.card} size="display" style={{ width: fan.zoomW, borderRadius: radius }} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, borderRadius: radius }, shade]} />
      {entry.qty > 1 && (
        <Animated.View style={[s.badge, count]}>
          <T style={s.badgeText}>{entry.qty}</T>
        </Animated.View>
      )}
    </Animated.View>
  );
});

/** Atalhos por tipo de carta; o destacado acompanha a carta da frente. */
function SectionTabs({ sections, front, onPick }: { sections: HandSection[]; front: number; onPick: (i: number) => void }) {
  const scroll = useRef<ScrollViewInstance>(null);
  const offsets = useRef<number[]>([]);
  let start = 0;
  const tabs = sections.map((x) => {
    const from = start;
    start += x.entries.length;
    return { title: x.title, from, on: front >= from && front < start, total: countCards(x.entries) };
  });
  const active = tabs.findIndex((t) => t.on);

  useEffect(() => {
    scroll.current?.scrollTo({ x: Math.max(0, (offsets.current[active] ?? 0) - 60), animated: true });
  }, [active]);

  return (
    <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.tabs}>
      {tabs.map((t, i) => (
        <Pressable
          key={t.title}
          accessibilityRole="button"
          accessibilityState={{ selected: t.on }}
          onLayout={(e) => {
            offsets.current[i] = e.nativeEvent.layout.x;
          }}
          onPress={() => onPick(t.from)}
          style={[s.tab, t.on && s.tabOn]}>
          <T style={{ fontSize: 14, color: t.on ? C.text : '#C6D2CB', fontWeight: t.on ? '600' : '500' }}>{t.title}</T>
          <Muted style={[s.num, t.on && { color: C.accent }]}>{t.total}</Muted>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  area: { flex: 1, overflow: 'hidden' },
  tabs: { paddingHorizontal: 12, gap: 4 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 20 },
  tabOn: { backgroundColor: C.glass },
  caption: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  name: { fontSize: 31, lineHeight: 36, textAlign: 'center' },
  type: { fontSize: 14, lineHeight: 19, color: '#C6D2CB', textAlign: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, minHeight: 24 },
  num: { fontVariant: ['tabular-nums'], color: '#C6D2CB' },
  table: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  cards: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: C.bg, zIndex: 900 },
  card: { position: 'absolute', left: 0, top: 0 },
  // Para fora do canto, na diagonal: o nome da carta fica livre.
  badge: {
    position: 'absolute',
    left: -14,
    top: -14,
    minWidth: 38,
    height: 38,
    paddingHorizontal: 6,
    borderRadius: 19,
    borderWidth: 3,
    borderColor: C.bg,
    backgroundColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: C.onAccent, fontSize: 18, lineHeight: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
