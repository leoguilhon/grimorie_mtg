import { useMemo } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ImagesNotice } from '@/components/images-notice';
import { RemoteImage } from '@/components/remote-image';
import { Chip, Icon, Muted, T, TopBar } from '@/components/ui';
import { imageUrl } from '@/lib/cards';
import { autoCover, chosenCover } from '@/lib/rules';
import { C } from '@/lib/theme';
import type { Card, Deck } from '@/lib/types';

interface Props {
  deck: Deck;
  open: boolean;
  onClose: () => void;
  /** Sem carta: capa automática. */
  onPick: (card?: Card) => void;
}

/** Escolhe qual carta do deck é a capa, em tela cheia. */
export function CoverPicker({ open, onClose, ...rest }: Props) {
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.bg }}>{open && <Picker onClose={onClose} {...rest} />}</View>
    </Modal>
  );
}

function Picker({ deck, onClose, onPick }: Omit<Props, 'open'>) {
  const { bottom } = useSafeAreaInsets();
  const chosen = chosenCover(deck);
  const auto = autoCover(deck);
  // A mesma arte no principal e no sideboard aparece uma vez só.
  const cards = useMemo(() => [...new Map(deck.entries.map((e) => [e.card.image_id, e.card])).values()], [deck]);

  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Escolher capa" onBack={onClose} />
      <View style={s.auto}>
        <Chip label="Automática" on={!chosen} onPress={() => onPick()} />
        {auto && (
          <Muted style={{ flex: 1 }} numberOfLines={2}>
            {auto.name.split(' // ')[0]}
          </Muted>
        )}
      </View>
      <ImagesNotice />
      <FlatList
        data={cards}
        keyExtractor={(c) => c.image_id}
        numColumns={2}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24 + bottom, gap: 14 }}
        initialNumToRender={10}
        renderItem={({ item }) => {
          const on = item.image_id === chosen?.image_id;
          const name = item.name.split(' // ')[0];
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`Usar ${name} como capa`}
              onPress={() => onPick(item)}
              style={({ pressed }) => [s.option, pressed && { transform: [{ scale: 0.97 }] }]}>
              <View style={[s.frame, on && { borderColor: C.accent }]}>
                <RemoteImage
                  uri={imageUrl(item, 'art')}
                  recyclingKey={item.image_id}
                  contentFit="cover"
                  style={s.art}
                />
                {on && (
                  <View style={s.check}>
                    <Icon name="check" size={18} color={C.onAccent} />
                  </View>
                )}
              </View>
              <T numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', paddingHorizontal: 4 }}>
                {name}
              </T>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  auto: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingTop: 4, paddingBottom: 14 },
  option: { flex: 1, maxWidth: '48.4%', gap: 4 },
  frame: { borderWidth: 3, borderColor: 'transparent', borderRadius: 17 },
  art: { width: '100%', aspectRatio: 1.37, borderRadius: 14, backgroundColor: C.raised },
  check: {
    position: 'absolute',
    right: 8,
    top: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
