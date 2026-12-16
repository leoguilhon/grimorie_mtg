import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DeckForm, useDeckForm } from '@/components/deck-form';
import { Button, T, TopBar } from '@/components/ui';
import { createDeck } from '@/lib/decks';
import { C } from '@/lib/theme';

export default function NewDeck() {
  const form = useDeckForm({ name: '', format: 'commander' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const { bottom } = useSafeAreaInsets();

  const create = async () => {
    setBusy(true);
    setError(false);
    try {
      const id = await createDeck(form.name.trim() || 'Novo deck', form.format, []);
      router.replace({ pathname: '/deck/[id]', params: { id } });
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Novo deck" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 24, paddingBottom: 24 + bottom }} keyboardShouldPersistTaps="handled">
        <DeckForm form={form} />
        {error && <T style={{ color: C.danger }}>Não foi possível salvar o deck. Tente de novo.</T>}
        <View style={{ gap: 10 }}>
          <Button label="Criar deck" disabled={busy} onPress={create} />
          <Button kind="plain" icon="text-box-plus-outline" label="Montar por lista" onPress={() => router.replace('/list')} />
        </View>
      </ScrollView>
    </View>
  );
}
