import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { CardImage } from '@/components/card-image';
import { ImagesNotice } from '@/components/images-notice';
import { ManaCost, Pip } from '@/components/mana';
import { Button, Chip, Empty, Icon, IconButton, input, Label, Loading, Muted, Sheet, Stepper, T } from '@/components/ui';
import { NO_FILTERS, PAGE_SIZE, searchCards, type Filters, type SortKey } from '@/lib/cards';
import { COLOR_BIT, COLOR_NAME, COLORS } from '@/lib/colors';
import { getSetting, setSetting } from '@/lib/db';
import { changeQty } from '@/lib/decks';
import { FORMATS } from '@/lib/formats';
import { C } from '@/lib/theme';
import type { Card, Deck } from '@/lib/types';

const TYPES: [string, string][] = [
  ['Creature', 'Criatura'],
  ['Instant', 'Instantânea'],
  ['Sorcery', 'Feitiço'],
  ['Artifact', 'Artefato'],
  ['Enchantment', 'Encantamento'],
  ['Planeswalker', 'Planeswalker'],
  ['Land', 'Terreno'],
  ['Battle', 'Batalha'],
  ['Legendary', 'Lendária'],
];
const RARITIES: [string, string][] = [
  ['common', 'Comum'],
  ['uncommon', 'Incomum'],
  ['rare', 'Rara'],
  ['mythic', 'Mítica'],
];
const SORTS: [SortKey, string][] = [
  ['popular', 'Mais usadas'],
  ['name', 'Nome'],
  ['cmc', 'Custo'],
];
const GRID_KEY = 'search_grid';

const toggle = <X,>(list: X[], item: X) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/** Filtros da folha (as cores ficam à vista, fora dela). */
const activeFilters = (f: Filters) =>
  [f.types.length, f.cmc.length, f.rarities.length, f.format, f.inRules, f.colorMode === 'contains'].filter(Boolean).length;

/** Busca de cartas. Com `deck`, cada resultado ganha os botões de quantidade. */
export function CardSearch({ deck, initial, topInset = 0 }: { deck?: Deck; initial?: Partial<Filters>; topInset?: number }) {
  const [filters, setFilters] = useState<Filters>({ ...NO_FILTERS, ...initial });
  const [text, setText] = useState('');
  const [cards, setCards] = useState<Card[]>();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [grid, setGrid] = useState(() => getSetting(GRID_KEY) === '1');
  const paging = useRef({ page: 0, done: false, busy: false, run: 0 });
  const listRef = useRef<FlatList<Card>>(null);
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const clear = () => setFilters({ ...NO_FILTERS, text });

  useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => (f.text === text ? f : { ...f, text })), 200);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    const run = ++paging.current.run;
    searchCards(filters, 0).then((rows) => {
      if (paging.current.run !== run) return;
      paging.current = { page: 0, done: rows.length < PAGE_SIZE, busy: false, run };
      setCards(rows);
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    });
  }, [filters]);

  const more = async () => {
    const p = paging.current;
    if (p.done || p.busy || !cards) return;
    p.busy = true;
    const rows = await searchCards(filters, p.page + 1);
    if (paging.current !== p) return;
    paging.current = { ...p, page: p.page + 1, done: rows.length < PAGE_SIZE, busy: false };
    setCards((old) => [...(old ?? []), ...rows]);
  };

  const inDeck = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of deck?.entries ?? []) if (e.board === 'main') m.set(e.card.oracle_id, (m.get(e.card.oracle_id) ?? 0) + e.qty);
    return m;
  }, [deck]);

  const open = (card: Card) =>
    router.push({ pathname: '/card/[id]', params: deck ? { id: card.oracle_id, deck: deck.id } : { id: card.oracle_id } });

  const active = activeFilters(filters);
  const anyColor = !!filters.colors || filters.colorless;

  return (
    <View style={{ flex: 1, paddingTop: topInset }}>
      <View style={s.bar}>
        <View style={s.field}>
          <Icon name="magnify" size={21} color={C.muted} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={filters.inRules ? 'Nome, tipo ou texto' : 'Buscar carta'}
            placeholderTextColor={C.muted}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={[input, s.fieldInput]}
          />
          {text !== '' && <IconButton name="close-circle" label="Limpar busca" color={C.muted} onPress={() => setText('')} />}
        </View>
      </View>

      <View style={s.tools}>
        <View style={s.colors}>
          {[...COLORS, 'C' as const].map((c) => {
            const on = c === 'C' ? filters.colorless : !!(filters.colors & COLOR_BIT[c]);
            return (
              <Pressable
                key={c}
                accessibilityRole="button"
                accessibilityLabel={COLOR_NAME[c]}
                accessibilityState={{ selected: on }}
                onPress={() => (c === 'C' ? set({ colorless: !on }) : set({ colors: filters.colors ^ COLOR_BIT[c] }))}
                style={[s.color, on && { borderColor: C.text }, anyColor && !on && { opacity: 0.38 }]}>
                <Pip symbol={c} size={28} />
              </Pressable>
            );
          })}
        </View>
        <IconButton
          name={grid ? 'view-list' : 'view-grid'}
          label={grid ? 'Ver em lista' : 'Ver em grade'}
          onPress={() => {
            setGrid(!grid);
            setSetting(GRID_KEY, grid ? '0' : '1');
          }}
        />
        <View>
          <IconButton
            name="tune-variant"
            label={active ? `Filtros (${active} ativos)` : 'Filtros'}
            color={active ? C.accent : C.text}
            onPress={() => setFiltersOpen(true)}
          />
          {active > 0 && (
            <View style={s.count}>
              <T style={s.countText}>{active}</T>
            </View>
          )}
        </View>
      </View>

      <ImagesNotice />

      {!cards ? (
        <Loading />
      ) : (
        <FlatList
          ref={listRef}
          key={grid ? 'grid' : 'list'}
          data={cards}
          keyExtractor={(c) => c.oracle_id}
          numColumns={grid ? 3 : 1}
          columnWrapperStyle={grid ? { gap: 8 } : undefined}
          contentContainerStyle={[{ flexGrow: 1, paddingBottom: 24 }, grid && { paddingHorizontal: 14, paddingTop: 4, gap: 8 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onEndReached={more}
          onEndReachedThreshold={1}
          ListEmptyComponent={
            <Empty title="Nenhuma carta encontrada">
              {active > 0 || anyColor ? (
                <Button kind="plain" label="Limpar filtros" onPress={clear} />
              ) : (
                <Muted style={{ textAlign: 'center' }}>Confira a grafia do nome em inglês.</Muted>
              )}
            </Empty>
          }
          renderItem={({ item }) =>
            grid ? (
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [{ flex: 1, maxWidth: '32.2%' }, pressed && { transform: [{ scale: 0.97 }] }]}
                onPress={() => open(item)}>
                <CardImage card={item} size="grid" />
                {inDeck.has(item.oracle_id) && (
                  <View style={s.badge}>
                    <T style={{ color: C.onAccent, fontWeight: '700' }}>{inDeck.get(item.oracle_id)}</T>
                  </View>
                )}
              </Pressable>
            ) : (
              <View style={s.item}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}, ${item.type_line}`}
                  style={({ pressed }) => [s.itemCard, pressed && { opacity: 0.6 }]}
                  onPress={() => open(item)}>
                  <CardImage card={item} size="thumb" style={{ width: 52, borderRadius: 4 }} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <T numberOfLines={1} style={{ fontSize: 16, fontWeight: '600' }}>
                      {item.name}
                    </T>
                    <Muted numberOfLines={1}>
                      {item.type_line}
                      {item.power != null ? `  ${item.power}/${item.toughness}` : ''}
                    </Muted>
                    <ManaCost cost={item.mana_cost} size={18} />
                  </View>
                </Pressable>
                {deck && (
                  <Stepper
                    label={item.name}
                    qty={inDeck.get(item.oracle_id) ?? 0}
                    onChange={(d) => changeQty(deck.id, item, 'main', d)}
                  />
                )}
              </View>
            )
          }
        />
      )}

      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filtros">
        <Section title="Cores escolhidas">
          <Chip label="Cabe nestas cores" on={filters.colorMode === 'within'} onPress={() => set({ colorMode: 'within' })} />
          <Chip label="Tem todas elas" on={filters.colorMode === 'contains'} onPress={() => set({ colorMode: 'contains' })} />
        </Section>
        <Section title="Tipo">
          {TYPES.map(([key, label]) => (
            <Chip key={key} label={label} on={filters.types.includes(key)} onPress={() => set({ types: toggle(filters.types, key) })} />
          ))}
        </Section>
        <Section title="Custo de mana">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
            <Chip key={n} label={n === 7 ? '7+' : `${n}`} on={filters.cmc.includes(n)} onPress={() => set({ cmc: toggle(filters.cmc, n) })} />
          ))}
        </Section>
        <Section title="Raridade">
          {RARITIES.map(([key, label]) => (
            <Chip key={key} label={label} on={filters.rarities.includes(key)} onPress={() => set({ rarities: toggle(filters.rarities, key) })} />
          ))}
        </Section>
        <Section title="Válida no formato">
          {FORMATS.filter((f) => f.id !== 'casual').map((f) => (
            <Chip key={f.id} label={f.label} on={filters.format === f.id} onPress={() => set({ format: filters.format === f.id ? null : f.id })} />
          ))}
        </Section>
        <Section title="Procurar em">
          <Chip label="Só no nome" on={!filters.inRules} onPress={() => set({ inRules: false })} />
          <Chip label="Nome, tipo e texto" on={filters.inRules} onPress={() => set({ inRules: true })} />
        </Section>
        <Section title="Ordem">
          {SORTS.map(([key, label]) => (
            <Chip key={key} label={label} on={filters.sort === key} onPress={() => set({ sort: key })} />
          ))}
        </Section>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          <Button kind="plain" label="Limpar" style={{ flex: 1 }} onPress={clear} />
          <Button label="Ver cartas" style={{ flex: 1 }} onPress={() => setFiltersOpen(false)} />
        </View>
      </Sheet>
    </View>
  );
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <View style={{ gap: 10 }}>
    <Label>{title}</Label>
    <View style={s.wrap}>{children}</View>
  </View>
);

const s = StyleSheet.create({
  bar: { paddingHorizontal: 14, paddingTop: 10 },
  field: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.raised, borderRadius: 26, paddingLeft: 16, paddingRight: 4 },
  fieldInput: { flex: 1, backgroundColor: 'transparent', paddingHorizontal: 10, minHeight: 52 },
  tools: { flexDirection: 'row', alignItems: 'center', paddingLeft: 12, paddingRight: 8, paddingVertical: 8 },
  colors: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 3 },
  color: { borderRadius: 19, borderWidth: 2, borderColor: 'transparent', padding: 3 },
  count: {
    position: 'absolute',
    right: 3,
    top: 3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  countText: { color: C.onAccent, fontSize: 11, lineHeight: 15, fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 14, paddingRight: 10 },
  itemCard: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    minWidth: 28,
    height: 28,
    paddingHorizontal: 6,
    borderRadius: 14,
    backgroundColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
