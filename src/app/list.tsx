import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DeckForm, useDeckForm } from '@/components/deck-form';
import { ManaCost } from '@/components/mana';
import { Button, Chip, Empty, Icon, input, Label, Loading, Muted, Panel, T, Title, TopBar } from '@/components/ui';
import { findCode } from '@/lib/deckcode';
import { formatDecklist } from '@/lib/decklist';
import { addToDeck, checkList, createDeck, replaceCards, useDeck, type CheckedList } from '@/lib/decks';
import { getFormat } from '@/lib/formats';
import { canBeCommander } from '@/lib/rules';
import { C } from '@/lib/theme';
import { BOARD_LABEL, type Board, type Deck } from '@/lib/types';

/**
 * Montar deck por lista ou por código. O campo aceita os dois; `code` só muda as instruções.
 *   /list               cria um deck novo
 *   /list?code=1        cria um deck novo, pedindo um código
 *   /list?deck=1        soma as cartas ao deck
 *   /list?deck=1&edit=1 edita o deck inteiro como texto
 */
export default function ListScreen() {
  const params = useLocalSearchParams<{ deck?: string; edit?: string; code?: string }>();
  const deck = useDeck(params.deck ? Number(params.deck) : null);
  if (!params.deck) return <ListEditor code={!!params.code} />;
  if (deck === undefined) return <Loading />;
  if (deck === null)
    return (
      <View style={{ flex: 1 }}>
        <TopBar />
        <Empty title="Este deck não existe mais" />
      </View>
    );
  return <ListEditor deck={deck} edit={!!params.edit} />;
}

const cartas = (n: number) => `${n} ${n === 1 ? 'carta' : 'cartas'}`;

function ListEditor({ deck, edit = false, code = false }: { deck?: Deck; edit?: boolean; code?: boolean }) {
  const form = useDeckForm({ name: '', format: deck?.format ?? 'commander' });
  const [text, setText] = useState(() => (deck && edit ? formatDecklist(deck, true) : ''));
  const [asCode, setAsCode] = useState(code);
  const [checked, setChecked] = useState<CheckedList & { text: string; checkedFormat: string }>();
  const appliedCode = useRef<string>(undefined);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { bottom } = useSafeAreaInsets();
  const format = getFormat(form.format);

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      checkList(text, format.commander).then((r) => {
        if (!live) return;
        setChecked({ ...r, text, checkedFormat: format.id });
        // O formato vem do código uma vez só: depois, vale o que a pessoa escolher.
        const found = findCode(text);
        if (!deck && r.format && found !== appliedCode.current) form.setFormat(r.format);
        appliedCode.current = found;
      });
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // `deck` e `form.setFormat` não mudam enquanto a tela está aberta.
  }, [text, format]);
  const pending = checked?.text !== text || checked.checkedFormat !== format.id;

  // Lista sem comandante: deixa escolher entre as cartas que podem ser.
  const needsCommander =
    format.commander && !(deck && !edit) && !checked?.items.some((i) => i.board === 'commander');
  const candidates = useMemo(
    () =>
      needsCommander
        ? (checked?.items ?? []).filter((i) => i.board === 'main' && canBeCommander(i.card, format.id))
        : [],
    [needsCommander, checked, format],
  );
  const items = (checked?.items ?? []).map((i) =>
    candidates.includes(i) && chosen.includes(i.card.oracle_id) ? { ...i, board: 'commander' as Board } : i,
  );
  const problems = checked?.problems ?? [];
  const autoName = checked?.name ?? items.find((i) => i.board === 'commander')?.card.name.split(' // ')[0];
  const total = items.reduce((n, i) => n + i.qty, 0);

  const paste = async () => {
    const clip = await Clipboard.getStringAsync().catch(() => '');
    if (!clip.trim()) return setError('A área de transferência está vazia. Copie a lista ou o código e toque em Colar de novo.');
    setError('');
    setText((old) => (old.trim() && !asCode ? `${old.trimEnd()}\n${clip}` : clip));
  };

  const fix = (line: number, raw: string, name: string) =>
    setText((old) =>
      old
        .split('\n')
        .map((l, i) => (i === line ? l.replace(raw, () => name) : l))
        .join('\n'),
    );

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      if (!deck) {
        const id = await createDeck(form.name.trim() || autoName || 'Novo deck', form.format, items, checked?.cover);
        router.replace({ pathname: '/deck/[id]', params: { id } });
      } else {
        await (edit ? replaceCards(deck.id, items) : addToDeck(deck.id, items));
        router.back();
      }
    } catch {
      setError('Não foi possível salvar. Tente de novo.');
      setBusy(false);
    }
  };

  const action = !deck ? `Criar deck com ${cartas(total)}` : edit ? `Salvar deck com ${cartas(total)}` : `Adicionar ${cartas(total)}`;
  const boards: Board[] = ['commander', 'main', 'side'];

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <TopBar title={edit ? 'Editar como lista' : deck ? 'Adicionar cartas' : asCode ? 'Importar por código' : 'Montar por lista'} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 8 }}>
          {!edit && (
            <View style={[s.wrap, { marginBottom: 8 }]}>
              <Chip label="Lista" on={!asCode} onPress={() => setAsCode(false)} />
              <Chip label="Código" on={asCode} onPress={() => setAsCode(true)} />
            </View>
          )}
          <View style={s.row}>
            <Label style={{ flex: 1 }}>{asCode ? 'Código do deck' : 'Lista de cartas'}</Label>
            {text.length > 0 && <Button kind="plain" label="Limpar" style={s.small} onPress={() => setText('')} />}
            <Button kind="plain" icon="content-paste" label="Colar" style={s.small} onPress={paste} />
          </View>
          <TextInput
            accessibilityLabel={asCode ? 'Código do deck' : 'Lista de cartas'}
            value={text}
            onChangeText={setText}
            multiline
            autoCorrect={false}
            autoCapitalize="none"
            placeholder={asCode ? 'GRM1...' : '4 Lightning Bolt\n4 Monastery Swiftspear\n20 Mountain\n\nSideboard\n2 Smash to Smithereens'}
            placeholderTextColor={C.muted}
            style={[input, s.area]}
          />
          <Muted>
            {asCode
              ? 'O código traz o deck inteiro, com a capa e a arte de cada carta.'
              : 'Uma carta por linha, com a quantidade na frente e o nome em inglês.'}
          </Muted>
          {checked?.badCode && (
            <T style={{ color: C.danger }}>
              {checked.badCode === 'newer'
                ? 'Este código foi feito em uma versão mais nova do app. Atualize o Grimoire para usá-lo.'
                : 'O código está incompleto ou foi alterado. Peça para copiarem e enviarem de novo.'}
            </T>
          )}
          {!!checked?.unknown && (
            <T style={{ color: C.danger }}>
              {cartas(checked.unknown)} do código {checked.unknown === 1 ? 'não existe' : 'não existem'} na sua base de cartas e{' '}
              {checked.unknown === 1 ? 'fica' : 'ficam'} de fora. Atualize o app para receber o deck completo.
            </T>
          )}
          {error !== '' && <T style={{ color: C.danger }}>{error}</T>}
        </View>

        {problems.length > 0 && (
          <Panel style={{ gap: 14 }}>
            <View style={s.row}>
              <Icon name="alert-circle-outline" color={C.danger} size={20} />
              <T style={{ flex: 1, fontWeight: '600' }}>
                {problems.length === 1 ? '1 linha não reconhecida' : `${problems.length} linhas não reconhecidas`}
              </T>
            </View>
            {problems.map((p) => (
              <View key={p.line} style={{ gap: 6 }}>
                <T>
                  {p.qty} {p.raw}
                </T>
                {p.suggestions.length > 0 ? (
                  <View style={s.wrap}>
                    {p.suggestions.map((name) => (
                      <Chip key={name} label={name} on={false} onPress={() => fix(p.line, p.raw, name)} />
                    ))}
                  </View>
                ) : (
                  <Muted>Nenhum nome parecido. Corrija na lista acima.</Muted>
                )}
              </View>
            ))}
          </Panel>
        )}

        {!deck && <DeckForm form={form} placeholder={autoName} />}

        {candidates.length > 0 && (
          <View style={{ gap: 8 }}>
            <Label>Qual é o comandante?</Label>
            <View style={s.wrap}>
              {candidates.map(({ card: { oracle_id: id, name } }) => (
                <Chip
                  key={id}
                  label={name}
                  on={chosen.includes(id)}
                  onPress={() => setChosen((old) => (old.includes(id) ? old.filter((x) => x !== id) : [...old, id].slice(-2)))}
                />
              ))}
            </View>
          </View>
        )}

        {boards.map((b) => {
          const rows = items.filter((i) => i.board === b);
          if (!rows.length) return null;
          return (
            <View key={b}>
              <View style={[s.row, { alignItems: 'baseline', marginBottom: 4 }]}>
                <Title>{BOARD_LABEL[b]}</Title>
                <Muted style={{ fontSize: 15 }}>{rows.reduce((n, i) => n + i.qty, 0)}</Muted>
              </View>
              {rows.map((i) => (
                <View key={i.card.image_id} style={s.item}>
                  <T style={s.qty}>{i.qty}</T>
                  <T numberOfLines={1} style={{ flex: 1 }}>
                    {i.card.name}
                  </T>
                  {i.card.chosen && (
                    <Muted>
                      {i.card.set_code.toUpperCase()} {i.card.collector_number}
                    </Muted>
                  )}
                  <ManaCost cost={i.card.mana_cost} size={17} />
                </View>
              ))}
            </View>
          );
        })}
      </ScrollView>

      <View style={[s.footer, { paddingBottom: 12 + bottom }]}>
        {problems.length > 0 && total > 0 && (
          <Muted style={{ textAlign: 'center' }}>
            {problems.length === 1 ? 'A linha não reconhecida fica de fora.' : 'As linhas não reconhecidas ficam de fora.'}
          </Muted>
        )}
        <Button label={total ? action : asCode ? 'Cole um código' : 'Cole ou digite uma lista'} disabled={busy || pending || !total} onPress={save} />
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  small: { minHeight: 42, paddingHorizontal: 16 },
  area: { height: 220, paddingVertical: 14, textAlignVertical: 'top', lineHeight: 24, borderRadius: 20 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 38 },
  qty: { width: 26, fontWeight: '700', color: C.accent, fontVariant: ['tabular-nums'] },
  footer: { paddingHorizontal: 16, paddingTop: 10, gap: 6, backgroundColor: C.bg },
});
