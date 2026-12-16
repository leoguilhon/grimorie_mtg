import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { CardSearch } from '@/components/card-search';
import { Empty, Loading, T, TopBar } from '@/components/ui';
import type { Filters } from '@/lib/cards';
import { useDeck } from '@/lib/decks';
import { getFormat } from '@/lib/formats';
import { allowedIdentity, countCards } from '@/lib/rules';
import { C } from '@/lib/theme';
import type { Deck } from '@/lib/types';

/** A busca já abre só com o que cabe no deck: formato e cores do comandante. */
function filtersFor(deck: Deck): Partial<Filters> {
  const format = getFormat(deck.format);
  const identity = allowedIdentity(deck.entries, format);
  return {
    format: format.id === 'casual' ? null : format.id,
    ...(identity === null ? {} : { colors: identity, colorless: true }),
  };
}

export default function AddCards() {
  const deck = useDeck(Number(useLocalSearchParams<{ id: string }>().id));
  if (deck === undefined) return <Loading />;
  if (deck === null)
    return (
      <View style={{ flex: 1 }}>
        <TopBar />
        <Empty title="Este deck não existe mais" />
      </View>
    );
  return <Search deck={deck} />;
}

function Search({ deck }: { deck: Deck }) {
  const [initial] = useState(() => filtersFor(deck));
  const total = countCards(deck.entries.filter((e) => e.board !== 'side'));
  const { size } = getFormat(deck.format);
  return (
    <View style={{ flex: 1 }}>
      <TopBar title={deck.name}>
        <View style={{ backgroundColor: C.raised, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 }}>
          <T style={{ fontWeight: '700', fontVariant: ['tabular-nums'], color: total === size ? C.ok : C.text }}>
            {total}
            {size ? `/${size}` : ''}
          </T>
        </View>
      </TopBar>
      <CardSearch deck={deck} initial={initial} />
    </View>
  );
}
