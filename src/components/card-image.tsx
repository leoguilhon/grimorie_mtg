import { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { RemoteImage, type ImageStatus } from '@/components/remote-image';
import { Icon } from '@/components/ui';
import { imageUrl, type ImageSize } from '@/lib/cards';
import { C, FONT } from '@/lib/theme';
import type { Card } from '@/lib/types';

/** Fica guardada no aparelho depois de vista. Enquanto não chega, mostra o nome no lugar. */
export function CardImage({
  card,
  size,
  back = false,
  preview = false,
  style,
}: {
  card: Card;
  size: Exclude<ImageSize, 'art'>;
  back?: boolean;
  /** Mostra a miniatura, que costuma já estar no aparelho, até a imagem grande chegar. */
  preview?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const uri = imageUrl(card, size, back);
  const [last, setLast] = useState<{ uri: string; status: ImageStatus }>();
  const status = last?.uri === uri ? last.status : undefined;
  return (
    <View style={[s.frame, style]} accessible accessibilityRole="image" accessibilityLabel={card.name}>
      {status === 'failed' && <Icon name="image-off-outline" size={size === 'thumb' ? 20 : 26} color={C.muted} />}
      {status !== 'loaded' && size !== 'thumb' && (
        <Text style={s.name} numberOfLines={4}>
          {card.name}
        </Text>
      )}
      <RemoteImage
        uri={uri}
        recyclingKey={uri}
        placeholder={preview ? { uri: imageUrl(card, 'thumb', back) } : undefined}
        placeholderContentFit="cover"
        contentFit="cover"
        transition={120}
        onStatus={(next, from) => setLast({ uri: from, status: next })}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const s = StyleSheet.create({
  frame: {
    aspectRatio: 488 / 680,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: C.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { color: C.muted, fontFamily: FONT[500], fontSize: 13, textAlign: 'center', padding: 8 },
});
