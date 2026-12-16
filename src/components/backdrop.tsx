import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { imageUrl } from '@/lib/cards';
import { C } from '@/lib/theme';
import type { Card } from '@/lib/types';

/** Arte de uma carta como ambiente da tela, sumindo no fundo. Trocar a carta faz a transição. */
export function Backdrop({ card, height = '70%', blur = false }: { card?: Card; height?: number | `${number}%`; blur?: boolean }) {
  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
      <View style={{ height, overflow: 'hidden' }}>
        {card && (
          <Image
            source={{ uri: imageUrl(card, 'art') }}
            cachePolicy="disk"
            contentFit="cover"
            contentPosition="top"
            blurRadius={blur ? 18 : 0}
            transition={450}
            style={[StyleSheet.absoluteFill, { opacity: blur ? 0.8 : 0.9 }]}
          />
        )}
        <LinearGradient
          colors={['rgba(11,18,16,0.45)', 'rgba(11,18,16,0.15)', 'rgba(11,18,16,0.72)', C.bg]}
          locations={[0, 0.3, 0.72, 1]}
          style={StyleSheet.absoluteFill}
        />
      </View>
    </View>
  );
}
