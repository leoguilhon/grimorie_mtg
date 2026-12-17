import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Identity } from '@/components/mana';
import { RemoteImage } from '@/components/remote-image';
import { Button, Empty, Icon, IconButton, Loading, MenuItem, Muted, Sheet, T, Title } from '@/components/ui';
import { imageUrl } from '@/lib/cards';
import meta from '@/lib/cards-meta.json';
import { setFavorite, useDecks } from '@/lib/decks';
import { getFormat } from '@/lib/formats';
import { countCards, coverOf, deckIdentity, validateDeck } from '@/lib/rules';
import { C, FONT, RADIUS } from '@/lib/theme';
import type { Deck } from '@/lib/types';

export default function DecksTab() {
  const decks = useDecks();
  const { top } = useSafeAreaInsets();
  const [about, setAbout] = useState(false);
  const [creating, setCreating] = useState(false);
  const go = (path: '/list' | '/list?code=1' | '/new') => {
    setCreating(false);
    router.push(path);
  };

  return (
    <View style={{ flex: 1, paddingTop: top }}>
      <View style={s.head}>
        <Title style={s.brand}>Grimoire</Title>
        <IconButton name="information-outline" label="Sobre o app" color={C.muted} onPress={() => setAbout(true)} />
      </View>
      {!decks ? (
        <Loading />
      ) : (
        <FlatList
          data={decks}
          keyExtractor={(d) => String(d.id)}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 96, gap: 14, flexGrow: 1 }}
          ListEmptyComponent={
            <Empty title="Monte seu primeiro deck">
              <Muted style={{ textAlign: 'center', fontSize: 15, lineHeight: 21, marginBottom: 8 }}>
                Cole uma lista pronta ou escolha as cartas pela busca.
              </Muted>
              <Button icon="text-box-plus-outline" label="Montar por lista" onPress={() => go('/list')} />
              <Button kind="plain" icon="code-tags" label="Importar por código" onPress={() => go('/list?code=1')} />
              <Button kind="plain" icon="plus" label="Deck em branco" onPress={() => go('/new')} />
            </Empty>
          }
          renderItem={({ item }) => <DeckTile deck={item} />}
        />
      )}
      {!!decks?.length && (
        <Button icon="plus" label="Novo deck" style={s.fab} onPress={() => setCreating(true)} />
      )}

      <Sheet open={creating} onClose={() => setCreating(false)} title="Novo deck">
        <View style={{ gap: 4 }}>
          <MenuItem
            icon="text-box-plus-outline"
            label="Montar por lista"
            detail="Cole a lista do Arena, da Liga ou de um site"
            onPress={() => go('/list')}
          />
          <MenuItem
            icon="code-tags"
            label="Importar por código"
            detail="Cole o código que alguém exportou do Grimoire"
            onPress={() => go('/list?code=1')}
          />
          <MenuItem icon="cards-outline" label="Deck em branco" detail="Escolha carta por carta na busca" onPress={() => go('/new')} />
        </View>
      </Sheet>
      <Sheet open={about} onClose={() => setAbout(false)} title="Sobre">
        <T>
          {meta.count.toLocaleString('pt-BR')} cartas diferentes, em {meta.prints.toLocaleString('pt-BR')} versões contando as
          reimpressões e artes alternativas. Tudo em inglês, atualizado em {meta.date.split('-').reverse().join('/')}.
        </T>
        <T>
          Os dados das cartas ficam no app. As imagens vêm do Scryfall na primeira vez que aparecem e depois ficam guardadas no
          aparelho.
        </T>
        <Muted>
          Grimoire MTG is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of
          the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
        </Muted>
      </Sheet>
    </View>
  );
}

function DeckTile({ deck }: { deck: Deck }) {
  const cover = coverOf(deck);
  const total = countCards(deck.entries.filter((e) => e.board !== 'side'));
  const format = getFormat(deck.format);
  const valid = useMemo(() => validateDeck(deck.format, deck.entries).length === 0, [deck]);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${deck.name}, ${format.label}, ${total} cartas`}
        onPress={() => router.push({ pathname: '/deck/[id]', params: { id: deck.id } })}
        style={({ pressed }) => [s.tile, pressed && { transform: [{ scale: 0.98 }] }]}>
        {cover && (
          <RemoteImage
            uri={imageUrl(cover, 'art')}
            contentFit="cover"
            contentPosition={{ top: '25%', left: '50%' }}
            transition={200}
            style={StyleSheet.absoluteFill}
          />
        )}
        <LinearGradient colors={['rgba(11,18,16,0)', 'rgba(11,18,16,0.1)', 'rgba(11,18,16,0.86)']} style={StyleSheet.absoluteFill} />
        <View style={s.edge} />
        {cover?.artist && <Muted style={s.credit}>Arte: {cover.artist}</Muted>}
        <View style={s.tileText}>
          <Title numberOfLines={1} style={{ fontSize: 27, lineHeight: 32 }}>
            {deck.name}
          </Title>
          <View style={s.metaRow}>
              {format.id !== 'casual' && total > 0 && (
                <Icon name={valid ? 'check-circle' : 'alert-circle-outline'} size={15} color={valid ? C.ok : C.accent} />
              )}
              <T style={{ flex: 1, fontSize: 14, color: '#D5DFD9' }} numberOfLines={1}>
                {format.label}, {total} {total === 1 ? 'carta' : 'cartas'}
              </T>
            {total > 0 && <Identity mask={deckIdentity(deck.entries)} />}
          </View>
        </View>
      </Pressable>
      <View style={s.star}>
        <IconButton
          glass
          name={deck.favorite ? 'star' : 'star-outline'}
          color={deck.favorite ? C.accent : C.text}
          label={deck.favorite ? `Tirar ${deck.name} dos favoritos` : `Favoritar ${deck.name}`}
          onPress={() => setFavorite(deck.id, !deck.favorite)}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 8, paddingTop: 12, paddingBottom: 12 },
  brand: { flex: 1, fontFamily: FONT.brand, fontSize: 38, lineHeight: 44, color: C.accent },
  tile: { height: 176, borderRadius: RADIUS + 4, overflow: 'hidden', backgroundColor: C.raised, justifyContent: 'flex-end' },
  edge: { ...StyleSheet.absoluteFill, borderRadius: RADIUS + 4, borderWidth: 1, borderColor: C.glassLine },
  star: { position: 'absolute', top: 8, left: 8 },
  tileText: { padding: 16 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  credit: {
    position: 'absolute',
    top: 10,
    right: 12,
    fontSize: 11,
    lineHeight: 15,
    color: C.text,
    backgroundColor: C.glass,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9,
    overflow: 'hidden',
  },
  fab: { position: 'absolute', right: 16, bottom: 16, boxShadow: '0 8px 24px rgba(0,0,0,0.45)' },
});
