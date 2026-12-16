import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { imageUrl, type ImageSize } from '@/lib/cards';
import { C, FONT } from '@/lib/theme';
import type { Card } from '@/lib/types';

/** Fica guardada no aparelho depois de vista. Sem internet, mostra o nome no lugar. */
export function CardImage({
  card,
  size,
  back = false,
  style,
}: {
  card: Card;
  size: Exclude<ImageSize, 'art'>;
  back?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const uri = imageUrl(card, size, back);
  const [loaded, setLoaded] = useState<string>();
  return (
    <View style={[s.frame, style]} accessible accessibilityRole="image" accessibilityLabel={card.name}>
      {loaded !== uri && size !== 'thumb' && (
        <Text style={s.name} numberOfLines={4}>
          {card.name}
        </Text>
      )}
      <Image
        source={{ uri }}
        recyclingKey={uri}
        cachePolicy="disk"
        contentFit="cover"
        transition={120}
        onLoad={() => setLoaded(uri)}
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
