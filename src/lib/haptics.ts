import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const play = (kind: Haptics.AndroidHaptics) => {
  if (Platform.OS === 'android') Haptics.performAndroidHapticsAsync(kind).catch(() => {});
};

/** Passou uma carta. */
export const tick = () => play(Haptics.AndroidHaptics.Clock_Tick);
/** Pegou uma carta para ampliar. */
export const grab = () => play(Haptics.AndroidHaptics.Context_Click);
