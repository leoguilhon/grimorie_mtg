import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Label, Muted, Sheet, T } from '@/components/ui';
import meta from '@/lib/cards-meta.json';
import { FORMATS, getFormat } from '@/lib/formats';
import { validateDeck, type Issue } from '@/lib/rules';
import { C } from '@/lib/theme';
import type { Deck } from '@/lib/types';

const describe = (i: Issue) => (i.cards ? `${i.text}: ${i.cards.join('; ')}` : i.text);

/** Situação do deck no formato dele; ao tocar, o que corrigir e em quais outros se encaixa. */
export function DeckStatus({ deck }: { deck: Deck }) {
  const [open, setOpen] = useState(false);
  const format = getFormat(deck.format);
  const issues = useMemo(() => {
    const list = validateDeck(deck.format, deck.entries);
    if (deck.missing.length)
      list.push({ text: 'Não existem mais no banco de cartas', cards: deck.missing.map((m) => `${m.qty}x ${m.name}`) });
    return list;
  }, [deck]);
  const others = useMemo(
    () =>
      open
        ? FORMATS.filter((f) => f.id !== 'casual' && f.id !== deck.format)
            .map((f) => ({ format: f, issues: validateDeck(f.id, deck.entries) }))
            .sort((a, b) => Number(a.issues.length > 0) - Number(b.issues.length > 0))
        : [],
    [open, deck],
  );
  const ok = issues.length === 0;

  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={({ pressed }) => [s.status, pressed && { opacity: 0.7 }]}>
        <StatusIcon ok={ok} />
        <T style={{ flex: 1, fontWeight: '500' }} numberOfLines={1}>
          {!ok
            ? issues.length === 1
              ? issues[0].text
              : `${issues.length} pontos a corrigir em ${format.label}`
            : format.id === 'casual'
              ? 'Formato livre'
              : `Válido em ${format.label}`}
        </T>
        <Icon name="chevron-right" size={20} color={C.muted} />
      </Pressable>

      <Sheet open={open} onClose={() => setOpen(false)} title="Formatos do deck">
        {format.id !== 'casual' || !ok ? (
          <View style={{ gap: 10 }}>
            <View style={s.row}>
              <StatusIcon ok={ok} />
              <Label>{ok ? `Válido em ${format.label}` : `A corrigir em ${format.label}`}</Label>
            </View>
            {issues.map((i) => (
              <View key={i.text} style={s.issue}>
                <T>{i.text}</T>
                {i.cards && <Muted>{i.cards.join('; ')}</Muted>}
              </View>
            ))}
          </View>
        ) : null}
        <Label style={{ marginTop: 6 }}>{format.id === 'casual' ? 'Formatos' : 'Outros formatos'}</Label>
        {others.map((o) => (
          <View key={o.format.id} style={s.row}>
            <StatusIcon ok={!o.issues.length} />
            <View style={{ flex: 1 }}>
              <T>{o.format.label}</T>
              <Muted numberOfLines={3}>{o.issues.length ? o.issues.map(describe).join('\n') : 'Válido'}</Muted>
            </View>
          </View>
        ))}
        <Muted>Banimentos e formatos conforme a base de {meta.date.split('-').reverse().join('/')}.</Muted>
      </Sheet>
    </>
  );
}

const StatusIcon = ({ ok }: { ok: boolean }) => (
  <Icon name={ok ? 'check-circle' : 'alert-circle-outline'} size={20} color={ok ? C.ok : C.accent} />
);

const s = StyleSheet.create({
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.surface,
    borderRadius: 25,
    paddingHorizontal: 16,
    minHeight: 50,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  issue: { paddingLeft: 30, gap: 2 },
});
