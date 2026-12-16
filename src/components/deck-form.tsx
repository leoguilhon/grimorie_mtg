import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Chip, input, Label } from '@/components/ui';
import { FORMATS, type FormatId } from '@/lib/formats';
import { C } from '@/lib/theme';

export function useDeckForm(initial: { name: string; format: FormatId }) {
  const [name, setName] = useState(initial.name);
  const [format, setFormat] = useState<FormatId>(initial.format);
  return { name, setName, format, setFormat };
}

/** Nome e formato: usado ao criar e ao editar um deck. */
export function DeckForm({ form, placeholder }: { form: ReturnType<typeof useDeckForm>; placeholder?: string }) {
  return (
    <>
      <View style={{ gap: 10 }}>
        <Label>Nome</Label>
        <TextInput
          value={form.name}
          onChangeText={form.setName}
          placeholder={placeholder ?? 'Ex.: Atraxa Superfriends'}
          placeholderTextColor={C.muted}
          maxLength={80}
          style={input}
        />
      </View>
      <View style={{ gap: 10 }}>
        <Label>Formato</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FORMATS.map((f) => (
            <Chip key={f.id} label={f.label} on={form.format === f.id} onPress={() => form.setFormat(f.id)} />
          ))}
        </View>
      </View>
    </>
  );
}
