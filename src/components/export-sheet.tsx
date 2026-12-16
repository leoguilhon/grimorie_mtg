import * as Clipboard from 'expo-clipboard';
import { useMemo, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import { Button, Chip, Muted, Sheet, T } from '@/components/ui';
import { encodeDeck } from '@/lib/deckcode';
import { formatDecklist } from '@/lib/decklist';
import { C } from '@/lib/theme';
import type { Deck } from '@/lib/types';

interface Props {
  deck: Deck;
  open: boolean;
  onClose: () => void;
  /** Aviso do que foi copiado. */
  onCopied: (text: string) => void;
}

/** Exportar o deck como código ou como lista. */
export function ExportSheet({ open, onClose, ...rest }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="Exportar deck">
      {open && <Export onClose={onClose} {...rest} />}
    </Sheet>
  );
}

function Export({ deck, onClose, onCopied }: Omit<Props, 'open'>) {
  const [asCode, setAsCode] = useState(true);
  const [failed, setFailed] = useState(false);
  const text = useMemo(() => (asCode ? encodeDeck(deck) : formatDecklist(deck)), [asCode, deck]);

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(text);
      onClose();
      onCopied(asCode ? 'Código copiado' : 'Lista copiada');
    } catch {
      setFailed(true);
    }
  };

  return (
    <>
      <View style={s.row}>
        <Chip label="Código" on={asCode} onPress={() => setAsCode(true)} />
        <Chip label="Lista" on={!asCode} onPress={() => setAsCode(false)} />
      </View>
      <Muted style={{ fontSize: 14, lineHeight: 20 }}>
        {asCode
          ? 'Para quem usa o Grimoire: cria o mesmo deck, com a capa e a arte que você escolheu em cada carta.'
          : 'Para o Arena, a Liga e outros sites: só quantidades e nomes, sem as artes.'}
      </Muted>
      <View style={s.preview}>
        <T selectable numberOfLines={7} style={{ fontSize: 14, lineHeight: 20 }}>
          {text}
        </T>
      </View>
      {failed && <T style={{ color: C.danger }}>Não foi possível copiar. Tente de novo.</T>}
      <View style={s.row}>
        <Button icon="content-copy" label={asCode ? 'Copiar código' : 'Copiar lista'} style={{ flex: 1 }} onPress={copy} />
        {Platform.OS !== 'web' && (
          <Button
            kind="plain"
            icon="share-variant-outline"
            label="Enviar"
            onPress={() => {
              onClose();
              Share.share({ title: deck.name, message: text }).catch(() => {});
            }}
          />
        )}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  preview: { backgroundColor: C.raised, borderRadius: 16, padding: 14 },
});
