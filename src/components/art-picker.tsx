import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CardImage } from '@/components/card-image';
import { ImagesNotice } from '@/components/images-notice';
import { Button, Chip, Empty, Icon, IconButton, input, Muted, T, TopBar } from '@/components/ui';
import { normalize } from '@/lib/normalize';
import { onePerArt, printLabel, withPrint } from '@/lib/prints';
import { C } from '@/lib/theme';
import type { Card, Print } from '@/lib/types';

interface Props {
  open: boolean;
  onClose: () => void;
  card: Card;
  prints: Print[];
  /** Cópias no deck com a arte atual; com mais de uma, dá para trocar só parte delas. */
  copies: number;
  onPick: (print: Print, qty: number) => void;
}

/** Todas as versões de uma carta, em tela cheia. */
export function ArtPicker({ open, onClose, ...rest }: Props) {
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.bg }}>{open && <Picker onClose={onClose} {...rest} />}</View>
    </Modal>
  );
}

function Picker({ onClose, card, prints, copies, onPick }: Omit<Props, 'open'>) {
  const { bottom } = useSafeAreaInsets();
  const current = card.image_id;
  const arts = useMemo(() => onePerArt(prints, current), [prints, current]);
  const [all, setAll] = useState(false);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Print>();
  const [qty, setQty] = useState(copies);

  const shown = useMemo(() => {
    const words = normalize(text).split(' ').filter(Boolean);
    const list = (all ? prints : arts).filter((p) => {
      if (!words.length) return true;
      const target = normalize(`${p.set_name} ${p.set_code} ${p.artist ?? ''} ${p.year} ${printLabel(p) ?? ''}`);
      return words.every((w) => target.includes(w));
    });
    // A que está em uso vem primeiro, como referência.
    return [...list.filter((p) => p.id === current), ...list.filter((p) => p.id !== current)];
  }, [all, text, prints, arts, current]);

  const selected = picked?.id ?? current;
  const changed = picked && picked.id !== current;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <TopBar title="Escolher arte" onBack={onClose} />
      {prints.length > 12 && (
        <View style={s.field}>
          <Icon name="magnify" size={21} color={C.muted} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Coleção, artista ou ano"
            placeholderTextColor={C.muted}
            autoCorrect={false}
            autoCapitalize="none"
            style={[input, s.fieldInput]}
          />
          {text !== '' && <IconButton name="close-circle" label="Limpar" color={C.muted} onPress={() => setText('')} />}
        </View>
      )}
      {arts.length < prints.length && (
        <View style={s.chips}>
          <Chip label={`Artes diferentes (${arts.length})`} on={!all} onPress={() => setAll(false)} />
          <Chip label={`Todas (${prints.length})`} on={all} onPress={() => setAll(true)} />
        </View>
      )}
      <ImagesNotice />
      <FlatList
        data={shown}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 14 }}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 24 + bottom, gap: 16 }}
        initialNumToRender={6}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListEmptyComponent={<Empty icon="image-search-outline" title="Nenhuma versão encontrada" />}
        renderItem={({ item }) => <Option card={card} print={item} on={item.id === selected} onPress={() => setPicked(item)} />}
      />
      {changed && (
        <View style={[s.footer, { paddingBottom: 14 + bottom }]}>
          {copies > 1 && (
            <View style={s.copies}>
              <T style={{ flex: 1, fontWeight: '500' }}>
                Trocar em {qty} de {copies} cópias
              </T>
              <IconButton name="minus" label="Trocar em menos cópias" disabled={qty <= 1} onPress={() => setQty(qty - 1)} />
              <IconButton name="plus" label="Trocar em mais cópias" color={C.accent} disabled={qty >= copies} onPress={() => setQty(qty + 1)} />
            </View>
          )}
          <Button label="Usar esta arte" onPress={() => onPick(picked, qty)} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

function Option({ card, print, on, onPress }: { card: Card; print: Print; on: boolean; onPress: () => void }) {
  const label = printLabel(print);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${print.set_name}, ${print.year}, arte de ${print.artist ?? 'artista desconhecido'}${label ? `, ${label}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [s.option, pressed && { transform: [{ scale: 0.97 }] }]}>
      <View style={[s.frame, on && { borderColor: C.accent }]}>
        <CardImage card={withPrint(card, print)} size="grid" style={{ borderRadius: 9 }} />
        {on && (
          <View style={s.check}>
            <Icon name="check" size={18} color={C.onAccent} />
          </View>
        )}
      </View>
      <View style={{ paddingHorizontal: 4 }}>
        <T numberOfLines={1} style={{ fontSize: 14, fontWeight: '600' }}>
          {print.set_name}
        </T>
        <Muted numberOfLines={1}>
          {print.year}
          {label ? `, ${label.toLowerCase()}` : ''}
        </Muted>
        {print.artist && <Muted numberOfLines={1}>{print.artist}</Muted>}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.raised,
    borderRadius: 26,
    paddingLeft: 16,
    paddingRight: 4,
    marginHorizontal: 14,
    marginTop: 4,
  },
  fieldInput: { flex: 1, backgroundColor: 'transparent', paddingHorizontal: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  option: { flex: 1, maxWidth: '48.2%', gap: 6 },
  frame: { borderWidth: 3, borderColor: 'transparent', borderRadius: 13 },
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
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 8,
    backgroundColor: C.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  copies: { flexDirection: 'row', alignItems: 'center' },
});
