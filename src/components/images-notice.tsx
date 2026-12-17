import { StyleSheet, View } from 'react-native';
import { Icon, Muted } from '@/components/ui';
import { useImagesDown } from '@/lib/image-status';
import { C } from '@/lib/theme';

/** Aparece só enquanto as imagens não baixam. */
export function ImagesNotice() {
  if (!useImagesDown()) return null;
  return (
    <View style={s.box} accessibilityLiveRegion="polite">
      <Icon name="image-off-outline" size={20} color={C.accent} />
      <Muted style={{ flex: 1 }}>
        As imagens não estão baixando: você está sem internet ou o Scryfall está fora do ar. O app continua tentando.
      </Muted>
    </View>
  );
}

const s = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 14,
    marginVertical: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: C.surface,
  },
});
