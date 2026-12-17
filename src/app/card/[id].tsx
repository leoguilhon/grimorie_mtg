import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArtPicker } from '@/components/art-picker';
import { Backdrop } from '@/components/backdrop';
import { CardImage } from '@/components/card-image';
import { ManaCost, RulesText } from '@/components/mana';
import { Button, Empty, Label, Loading, MenuItem, Muted, Panel, Sheet, Stepper, T, Title, TopBar } from '@/components/ui';
import { facesOf, getCard, printsOf } from '@/lib/cards';
import { changePrint, changeQty, setCover, useDeck, useDecks } from '@/lib/decks';
import { FORMATS, getFormat, legalityBit } from '@/lib/formats';
import { withPrint } from '@/lib/prints';
import { canBeCommander, countCards, coverOf } from '@/lib/rules';
import { C } from '@/lib/theme';
import { BOARD_LABEL, type Board, type Card, type Deck, type Print } from '@/lib/types';

const RARITY: Record<string, string> = {
  common: 'Comum',
  uncommon: 'Incomum',
  rare: 'Rara',
  mythic: 'Mítica',
  special: 'Especial',
  bonus: 'Bônus',
};

export default function CardScreen() {
  /** `print` e `board` dizem qual das entradas do deck está aberta. */
  const params = useLocalSearchParams<{ id: string; deck?: string; board?: Board; print?: string }>();
  const [found, setFound] = useState<{ base: Card; prints: Print[] } | null>();
  const deck = useDeck(params.deck ? Number(params.deck) : null);
  const [picking, setPicking] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();

  useEffect(() => {
    let live = true;
    getCard(params.id).then(async (base) => {
      const prints = base ? await printsOf(base) : [];
      if (live) setFound(base && { base, prints });
    });
    return () => void (live = false);
  }, [params.id]);

  if (found === undefined) return <Loading />;
  if (found === null)
    return (
      <View style={{ flex: 1 }}>
        <TopBar />
        <Empty icon="card-search-outline" title="Carta não encontrada" />
      </View>
    );
  const { base, prints } = found;
  const entry = deck?.entries
    .filter(
      (e) =>
        e.card.oracle_id === base.oracle_id &&
        (params.print === undefined || e.print === params.print) &&
        (!params.board || e.board === params.board),
    )
    .sort((a, b) => b.qty - a.qty)[0];
  const chosen = prints.find((p) => p.id === params.print);
  const card = chosen ? withPrint(base, chosen) : (entry?.card ?? base);
  const faces = facesOf(card);

  return (
    <View style={{ flex: 1 }}>
      <Backdrop card={card} blur height="62%" />
      <TopBar />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 32 + bottom, gap: 12 }}>
        <FlipCard
          key={card.image_id}
          card={card}
          width={Math.min(width - 76, 380)}
          onChoose={prints.length > 1 ? () => setChoosing(true) : undefined}
        />

        {deck ? (
          <DeckControls deck={deck} card={card} print={params.print ?? entry?.print ?? base.image_id} />
        ) : (
          <Button icon="plus" label="Adicionar a um deck" onPress={() => setPicking(true)} style={{ marginVertical: 4 }} />
        )}

        {faces.map((f, i) => (
          <Panel key={i}>
            <View style={{ gap: 3 }}>
              <View style={s.nameRow}>
                <Title style={{ flex: 1, fontSize: 26, lineHeight: 30 }}>{f.name}</Title>
                <ManaCost cost={f.mana_cost} size={22} />
              </View>
              <Muted style={{ fontSize: 15, lineHeight: 20 }}>{f.type_line}</Muted>
            </View>
            <RulesText text={f.oracle_text} />
            {(f.power != null || f.loyalty || f.defense) && (
              <T style={s.stats}>
                {f.power != null ? `${f.power}/${f.toughness}` : f.loyalty ? `Lealdade ${f.loyalty}` : `Defesa ${f.defense}`}
              </T>
            )}
          </Panel>
        ))}

        <Legality card={card} />

        <Muted style={{ paddingHorizontal: 6 }}>
          {card.set_name} ({card.set_code.toUpperCase()} {card.collector_number}), {card.year}, {RARITY[card.rarity] ?? card.rarity}
          {card.artist ? `\nArte: ${card.artist}` : ''}
          {card.game_changer ? '\nNa lista Game Changers do Commander' : ''}
        </Muted>
      </ScrollView>

      <DeckPicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(id) => {
          setPicking(false);
          router.setParams({ deck: String(id) });
          changeQty(id, base, 'main', 1, params.print || undefined);
        }}
      />
      <ArtPicker
        open={choosing}
        onClose={() => setChoosing(false)}
        card={card}
        prints={prints}
        copies={entry?.qty ?? 0}
        onPick={(p, qty) => {
          setChoosing(false);
          if (deck && entry) changePrint(deck.id, entry, p.id, qty);
          router.setParams({ print: p.id, ...(entry ? { board: entry.board } : {}) });
        }}
      />
    </View>
  );
}

/** Carta grande; as de dois lados viram ao toque. */
function FlipCard({ card, width, onChoose }: { card: Card; width: number; onChoose?: () => void }) {
  const [back, setBack] = useState(false);
  const turn = useSharedValue(0);
  const two = card.double_sided === 1;
  const flip = () => {
    setBack(!back);
    turn.value = withTiming(back ? 0 : 1, { duration: 420 });
  };
  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${interpolate(turn.value, [0, 1], [0, 180])}deg` }],
    opacity: turn.value < 0.5 ? 1 : 0,
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${interpolate(turn.value, [0, 1], [-180, 0])}deg` }],
    opacity: turn.value < 0.5 ? 0 : 1,
  }));
  const shape = { width, borderRadius: width * 0.047 };

  return (
    <View style={{ alignItems: 'center', gap: 14, paddingBottom: 6 }}>
      <Pressable disabled={!two} onPress={flip} accessibilityLabel={two ? 'Virar a carta' : undefined}>
        <Animated.View style={[s.shadow, { borderRadius: shape.borderRadius }, frontStyle]}>
          <CardImage card={card} size="display" preview style={shape} />
        </Animated.View>
        {two && (
          <Animated.View style={[StyleSheet.absoluteFill, backStyle]}>
            <CardImage card={card} size="display" back style={shape} />
          </Animated.View>
        )}
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {two && <Button kind="plain" icon="rotate-3d-variant" label={back ? 'Ver a frente' : 'Ver o verso'} onPress={flip} />}
        {onChoose && <Button kind="plain" icon="palette-outline" label="Trocar arte" onPress={onChoose} />}
      </View>
    </View>
  );
}

function Legality({ card }: { card: Card }) {
  const formats = FORMATS.filter((f) => f.id !== 'casual');
  const pick = (mask: number) => formats.filter((f) => mask & legalityBit(f.id));
  const groups = [
    { title: 'Válida em', list: pick(card.legal & ~card.restricted), color: C.text },
    { title: 'Restrita a 1 cópia em', list: pick(card.restricted), color: C.accent },
    { title: 'Banida em', list: pick(card.banned), color: C.danger },
  ].filter((g) => g.list.length);
  return (
    <Panel>
      {groups.length === 0 && <Muted>Não é válida em nenhum dos formatos do app; use em decks livres.</Muted>}
      {groups.map((g) => (
        <View key={g.title} style={{ gap: 8 }}>
          <Label>{g.title}</Label>
          <View style={s.tags}>
            {g.list.map((f) => (
              <View key={f.id} style={s.tag}>
                <T style={{ fontSize: 14, color: g.color }}>{f.label}</T>
              </View>
            ))}
          </View>
        </View>
      ))}
    </Panel>
  );
}

function DeckControls({ deck, card, print }: { deck: Deck; card: Card; print: string }) {
  const format = getFormat(deck.format);
  const same = deck.entries.filter((e) => e.card.oracle_id === card.oracle_id);
  const qty = (board: Board) => countCards(same.filter((e) => e.board === board));
  const here = (board: Board) => countCards(same.filter((e) => e.board === board && e.print === print));
  const boards: Board[] = ['main'];
  if (qty('commander') || (format.commander && canBeCommander(card, format.id))) boards.unshift('commander');
  if (qty('side') || !format.commander) boards.push('side');
  const inDeck = same.some((e) => e.card.image_id === card.image_id);
  const isCover = coverOf(deck)?.image_id === card.image_id;
  return (
    <Panel style={{ gap: 6, paddingVertical: 12 }}>
      <Muted numberOfLines={1}>{deck.name}</Muted>
      {boards.map((b) => (
        <View key={b} style={s.control}>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 16, fontWeight: '500' }}>{BOARD_LABEL[b]}</T>
            {qty(b) > here(b) && <Muted>Mais {qty(b) - here(b)} com outra arte</Muted>}
          </View>
          <Stepper
            label={`${card.name}, ${BOARD_LABEL[b]}`}
            qty={here(b)}
            canAdd={b !== 'commander' || qty(b) === 0}
            onChange={(d) => changeQty(deck.id, card, b, d, print)}
          />
        </View>
      ))}
      {inDeck && (
        <Button
          kind="plain"
          icon={isCover ? 'check' : 'image-outline'}
          label={isCover ? 'É a capa do deck' : 'Usar como capa'}
          disabled={isCover}
          style={{ marginTop: 6 }}
          onPress={() => setCover(deck.id, card)}
        />
      )}
    </Panel>
  );
}

function DeckPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (id: number) => void }) {
  const decks = useDecks();
  return (
    <Sheet open={open} onClose={onClose} title="Adicionar a qual deck?">
      <View style={{ gap: 2 }}>
        {decks?.map((d) => (
          <MenuItem key={d.id} icon="cards-outline" label={d.name} detail={getFormat(d.format).label} onPress={() => onPick(d.id)} />
        ))}
        <MenuItem
          icon="plus"
          label="Novo deck"
          onPress={() => {
            onClose();
            router.push('/new');
          }}
        />
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  shadow: { boxShadow: '0 18px 44px rgba(0,0,0,0.55)' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stats: { alignSelf: 'flex-end', fontSize: 18, fontWeight: '700', color: C.accent },
  control: { flexDirection: 'row', alignItems: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { backgroundColor: C.raised, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
});
