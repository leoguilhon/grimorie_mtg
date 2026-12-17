import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Button, Empty, Loading, Muted } from '@/components/ui';
import { openDatabases } from '@/lib/db';
import { useAppFonts } from '@/lib/fonts';
import { retryImages } from '@/lib/image-status';
import { C } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, text: C.text, border: C.line, primary: C.accent },
};

export default function RootLayout() {
  const fonts = useAppFonts();
  const [state, setState] = useState<'loading' | 'ready' | Error>('loading');
  const start = useCallback(() => {
    openDatabases().then(
      () => setState('ready'),
      (e) => setState(e instanceof Error ? e : new Error(String(e))),
    );
  }, []);
  useEffect(start, [start]);

  // Ao voltar para o app, as imagens que falharam tentam de novo na hora.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && retryImages());
    return () => sub.remove();
  }, []);

  const settled = fonts && state !== 'loading';
  useEffect(() => {
    if (settled) SplashScreen.hide();
  }, [settled]);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaProvider>
        <ThemeProvider value={theme}>
          <StatusBar style="light" />
          {!settled ? (
            <Loading />
          ) : state === 'ready' ? (
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />
          ) : (
            <View style={{ flex: 1 }}>
              <Empty icon="database-alert-outline" title="Não foi possível abrir o banco de cartas">
                <Muted style={{ textAlign: 'center' }}>
                  Confira se há espaço livre no aparelho e tente de novo. Detalhe: {(state as Error).message}
                </Muted>
                <Button
                  label="Tentar de novo"
                  onPress={() => {
                    setState('loading');
                    start();
                  }}
                />
              </Empty>
            </View>
          )}
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
