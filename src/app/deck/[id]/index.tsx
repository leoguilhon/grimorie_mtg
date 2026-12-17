import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Backdrop } from '@/components/backdrop';
import { CardImage } from '@/components/card-image';
import { CoverPicker } from '@/components/cover-picker';
import { DeckForm, useDeckForm } from '@/components/deck-form';
import { DeckOverview } from '@/components/deck-overview';
import { DeckStatus } from '@/components/deck-status';
import { ExportSheet } from '@/components/export-sheet';
import { Hand, type HandSection } from '@/components/hand';
import { ImagesNotice } from '@/components/images-notice';
import { ManaCost } from '@/components/mana';
import { RemoteImage } from '@/components/remote-image';
import { Button, Empty, Icon, IconButton, Loading, MenuItem, Muted, Sheet, T, Title, TopBar, type IconName } from '@/components/ui';
import { imageUrl } from '@/lib/cards';
import { getSetting, setSetting } from '@/lib/db';
import { deleteDeck, duplicateDeck, setCover, setFavorite, updateDeck, useDeck } from '@/lib/decks';
import { getFormat } from '@/lib/formats';
import { countCards, coverOf, groupOf, GROUP_ORDER } from '@/lib/rules';
import { C } from '@/lib/theme';
import type { Card, Deck, DeckEntry } from '@/lib/types';

type Row =
  | { kind: 'head'; key: string; title: string; count: number }
  | { kind: 'card'; key: string; entry: DeckEntry }
  | { kind: 'cards'; key: string; entries: DeckEntry[] };

const GRID_COLUMNS = 3;

type ViewMode = 'hand' | 'list' | 'grid';
const VIEWS: [ViewMode, string, IconName][] = [
  ['hand', 'Mão', 'cards-playing-outline'],
  ['list', 'Lista', 'view-list'],
  ['grid', 'Grade', 'view-grid'],
];
const VIEW_KEY = 'deck_view';

function sectionsOf(deck: Deck): HandSection[] {
  const main = deck.entries.filter((e) => e.board === 'main');
  return [
    { title: 'Comandante', entries: deck.entries.filter((e) => e.board === 'commander') },
    ...GROUP_ORDER.map((title) => ({ title, entries: main.filter((e) => groupOf(e.card) === title) })),
    { title: 'Sideboard', entries: deck.entries.filter((e) => e.board === 'side') },
  ].filter((x) => x.entries.length);
}

function buildRows(sections: HandSection[], grid: boolean): Row[] {
  const rows: Row[] = [];
  for (const { title, entries } of sections) {
    rows.push({ kind: 'head', key: title, title, count: countCards(entries) });
    if (grid)
      for (let i = 0; i < entries.length; i += GRID_COLUMNS)
        rows.push({ kind: 'cards', key: `${title}${i}`, entries: entries.slice(i, i + GRID_COLUMNS) });
    else for (const entry of entries) rows.push({ kind: 'card', key: `${title}${entry.card.oracle_id}${entry.print}`, entry });
  }
  return rows;
}

export default function DeckScreen() {
  const deck = useDeck(Number(useLocalSearchParams<{ id: string }>().id));
  if (deck === undefined) return <Loading />;
  if (deck === null)
    return (
      <View style={{ flex: 1 }}>
        <TopBar />
        <Empty title="Este deck não existe mais" />
      </View>
    );
  return <DeckView deck={deck} />;
}

function DeckView({ deck }: { deck: Deck }) {
  const { bottom } = useSafeAreaInsets();
  const [view, setView] = useState<ViewMode>(() => VIEWS.find(([v]) => v === getSetting(VIEW_KEY))?.[0] ?? 'hand');
  const [sheet, setSheet] = useState<'menu' | 'edit' | 'delete' | 'export' | 'cover' | null>(null);
  const [copied, setCopied] = useState('');
  const [ambient, setAmbient] = useState<Card>();
  const sections = useMemo(() => sectionsOf(deck), [deck]);
  const rows = useMemo(() => (view === 'hand' ? [] : buildRows(sections, view === 'grid')), [sections, view]);
  const addCards = () => router.push({ pathname: '/deck/[id]/add', params: { id: deck.id } });
  const addList = () => router.push({ pathname: '/list', params: { deck: deck.id } });
  const close = () => setSheet(null);
  const openCard = useCallback(
    (e: DeckEntry) => router.push({ pathname: '/card/[id]', params: { id: e.card.oracle_id, deck: deck.id, board: e.board, print: e.print } }),
    [deck.id],
  );
  const hand = view === 'hand';

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(''), 2500);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <View style={{ flex: 1 }}>
      {sections.length > 0 && (
        <Backdrop key={String(hand)} card={hand ? (ambient ?? coverOf(deck)) : coverOf(deck)} blur={hand} height={hand ? '86%' : 330} />
      )}
      <TopBar title={deck.name}>
        {deck.entries.length > 0 && (
          <IconButton glass name="export-variant" label="Exportar deck" onPress={() => setSheet('export')} />
        )}
        <IconButton glass name="plus" label="Adicionar cartas" color={C.accent} onPress={addCards} />
        <IconButton glass name="dots-horizontal" label="Opções do deck" onPress={() => setSheet('menu')} />
      </TopBar>
      <ImagesNotice />

      {sections.length > 0 && (
        <View style={s.views}>
          {VIEWS.map(([v, label, icon]) => (
            <Pressable
              key={v}
              accessibilityRole="button"
              accessibilityState={{ selected: view === v }}
              onPress={() => {
                setView(v);
                setSetting(VIEW_KEY, v);
              }}
              style={[s.view, view === v && { backgroundColor: C.text }]}>
              <Icon name={icon} size={18} color={view === v ? C.bg : C.text} />
              <T style={{ fontSize: 14, color: view === v ? C.bg : C.text, fontWeight: '600' }}>{label}</T>
            </Pressable>
          ))}
        </View>
      )}

      {sections.length === 0 ? (
        <View style={{ flex: 1 }}>
          <Empty title="Deck vazio">
            <Muted style={{ textAlign: 'center', fontSize: 15, lineHeight: 21, marginBottom: 8 }}>
              {getFormat(deck.format).commander
                ? 'Comece buscando o comandante e toque nele para defini-lo.'
                : 'Busque as cartas e use o + para incluir cópias.'}
            </Muted>
            <Button icon="magnify" label="Buscar cartas" onPress={addCards} />
            <Button kind="plain" icon="text-box-plus-outline" label="Adicionar por lista ou código" onPress={addList} />
          </Empty>
        </View>
      ) : hand ? (
        <View style={{ flex: 1, paddingBottom: bottom }}>
          <Hand sections={sections} onOpen={openCard} onSettle={setAmbient} />
          <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
            <DeckStatus deck={deck} />
          </View>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          contentContainerStyle={{ paddingBottom: 28 + bottom }}
          ListHeaderComponent={<DeckOverview deck={deck} />}
          renderItem={({ item }) => <DeckRow row={item} onOpen={openCard} />}
        />
      )}

      {!!copied && (
        <View style={[s.toast, { bottom: 84 + bottom }]} accessibilityLiveRegion="polite">
          <Icon name="check" size={18} color={C.onAccent} />
          <T style={{ color: C.onAccent, fontWeight: '600' }}>{copied}</T>
        </View>
      )}

      <Sheet open={sheet === 'menu'} onClose={close} title={deck.name}>
        <View style={{ gap: 2 }}>
          <MenuItem
            icon={deck.favorite ? 'star-off-outline' : 'star-outline'}
            label={deck.favorite ? 'Tirar dos favoritos' : 'Favoritar deck'}
            onPress={() => {
              close();
              setFavorite(deck.id, !deck.favorite);
            }}
          />
          {deck.entries.length > 0 && (
            <>
              <MenuItem icon="image-outline" label="Escolher capa" onPress={() => setSheet('cover')} />
              <MenuItem icon="export-variant" label="Exportar deck" onPress={() => setSheet('export')} />
            </>
          )}
          <MenuItem icon="pencil-outline" label="Editar nome e formato" onPress={() => setSheet('edit')} />
          <MenuItem
            icon="text-box-plus-outline"
            label="Adicionar por lista ou código"
            onPress={() => {
              close();
              addList();
            }}
          />
          <MenuItem
            icon="text-box-edit-outline"
            label="Editar como lista"
            onPress={() => {
              close();
              router.push({ pathname: '/list', params: { deck: deck.id, edit: 1 } });
            }}
          />
          <MenuItem
            icon="content-duplicate"
            label="Duplicar deck"
            onPress={async () => {
              close();
              router.replace({ pathname: '/deck/[id]', params: { id: await duplicateDeck(deck) } });
            }}
          />
          <MenuItem icon="trash-can-outline" label="Excluir deck" danger onPress={() => setSheet('delete')} />
        </View>
      </Sheet>
      <ExportSheet deck={deck} open={sheet === 'export'} onClose={close} onCopied={setCopied} />
      <CoverPicker
        deck={deck}
        open={sheet === 'cover'}
        onClose={close}
        onPick={(card) => {
          close();
          setCover(deck.id, card);
        }}
      />
      <EditSheet key={`${deck.name}/${deck.format}`} deck={deck} open={sheet === 'edit'} onClose={close} />
      <Sheet open={sheet === 'delete'} onClose={close} title="Excluir este deck?">
        <T>“{deck.name}” será apagado do aparelho e não dá para desfazer.</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="plain" label="Cancelar" style={{ flex: 1 }} onPress={close} />
          <Button
            kind="danger"
            label="Excluir deck"
            style={{ flex: 1 }}
            onPress={async () => {
              close();
              router.dismissTo('/');
              await deleteDeck(deck.id);
            }}
          />
        </View>
      </Sheet>
    </View>
  );
}

function DeckRow({ row, onOpen }: { row: Row; onOpen: (e: DeckEntry) => void }) {
  if (row.kind === 'head')
    return (
      <View style={s.sectionHead}>
        <Title>{row.title}</Title>
        <Muted style={{ fontSize: 15 }}>{row.count}</Muted>
      </View>
    );
  if (row.kind === 'card') {
    const { card, qty } = row.entry;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${qty}x ${card.name}`}
        style={({ pressed }) => [s.line, pressed && { backgroundColor: C.surface }]}
        onPress={() => onOpen(row.entry)}>
        <T style={s.lineQty}>{qty}</T>
        <RemoteImage uri={imageUrl(card, 'art')} recyclingKey={card.image_id} contentFit="cover" style={s.lineArt} />
        <T numberOfLines={1} style={{ flex: 1, fontSize: 16, fontWeight: '500' }}>
          {card.name.split(' // ')[0]}
        </T>
        <ManaCost cost={card.mana_cost} size={18} />
      </Pressable>
    );
  }
  return (
    <View style={s.gridRow}>
      {row.entries.map((e) => (
        <Pressable
          key={`${e.card.oracle_id}${e.print}`}
          style={({ pressed }) => [{ flex: 1 }, pressed && { transform: [{ scale: 0.97 }] }]}
          onPress={() => onOpen(e)}>
          <CardImage card={e.card} size="grid" />
          {e.qty > 1 && (
            <View style={s.badge}>
              <T style={{ color: C.onAccent, fontSize: 12, lineHeight: 16, fontWeight: '700' }}>{e.qty}</T>
            </View>
          )}
        </Pressable>
      ))}
      {Array.from({ length: GRID_COLUMNS - row.entries.length }, (_, i) => (
        <View key={i} style={{ flex: 1 }} />
      ))}
    </View>
  );
}

function EditSheet({ deck, open, onClose }: { deck: Deck; open: boolean; onClose: () => void }) {
  const form = useDeckForm(deck);
  return (
    <Sheet open={open} onClose={onClose} title="Editar deck">
      <DeckForm form={form} />
      <Button
        label="Salvar"
        disabled={!form.name.trim()}
        onPress={async () => {
          onClose();
          await updateDeck(deck.id, form.name.trim(), form.format);
        }}
      />
    </Sheet>
  );
}

const s = StyleSheet.create({
  views: {
    flexDirection: 'row',
    gap: 2,
    marginHorizontal: 14,
    marginBottom: 8,
    padding: 4,
    borderRadius: 24,
    backgroundColor: C.glass,
    borderWidth: 1,
    borderColor: C.glassLine,
  },
  view: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 38, borderRadius: 19 },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: C.accent,
  },
  sectionHead: { flexDirection: 'row', gap: 8, alignItems: 'baseline', paddingHorizontal: 18, paddingTop: 24, paddingBottom: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 54 },
  lineQty: { width: 24, textAlign: 'center', fontSize: 16, fontWeight: '700', color: C.accent, fontVariant: ['tabular-nums'] },
  lineArt: { width: 58, height: 42, borderRadius: 10, backgroundColor: C.raised },
  gridRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 12 },
  badge: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
