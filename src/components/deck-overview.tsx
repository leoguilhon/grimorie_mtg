import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { DeckStatus } from '@/components/deck-status';
import { Pip } from '@/components/mana';
import { Label, Muted, Panel, Title } from '@/components/ui';
import { COLOR_NAME, COLORS } from '@/lib/colors';
import { getFormat } from '@/lib/formats';
import { countCards, coverOf, deckStats } from '@/lib/rules';
import { C, MANA } from '@/lib/theme';
import type { Deck } from '@/lib/types';

const BAR = 84;

/** Topo da lista e da grade: números, validade no formato e curva de mana. */
export function DeckOverview({ deck }: { deck: Deck }) {
  const format = getFormat(deck.format);
  const cover = coverOf(deck);
  const total = countCards(deck.entries.filter((e) => e.board !== 'side'));
  const side = countCards(deck.entries.filter((e) => e.board === 'side'));
  const stats = useMemo(() => deckStats(deck.entries), [deck]);
  const peak = Math.max(1, ...stats.curve);
  const pipTotal = COLORS.reduce((n, c) => n + stats.pips[c], 0);

  return (
    <View style={{ gap: 12, paddingHorizontal: 14, paddingTop: 78 }}>
      {cover?.artist && <Muted style={s.credit}>Arte: {cover.artist}</Muted>}
      <View style={s.facts}>
        <Fact label={format.label} value={`${total}`} of={format.size ? `/${format.size}` : ''} />
        {side > 0 && <Fact label="Sideboard" value={`${side}`} />}
        <Fact label="Terrenos" value={`${stats.lands}`} />
        <Fact label="Custo médio" value={stats.averageCmc.toFixed(2).replace('.', ',')} />
      </View>

      <DeckStatus deck={deck} />

      <Panel>
        <View>
          <Label>Curva de mana</Label>
          <Muted>Sem terrenos. Dourado: multicoloridas.</Muted>
        </View>
        <View style={s.curve}>
          {stats.curve.map((n, i) => (
            <View key={i} style={s.column} accessible accessibilityLabel={`Custo ${i === 7 ? '7 ou mais' : i}: ${n} cartas`}>
              <Muted style={[s.num, { color: C.text }]}>{n || ' '}</Muted>
              <View style={[s.bar, { height: n ? Math.max(6, (n / peak) * BAR) : 3 }]}>
                {stats.curveColors[i].map(([color, qty]) => (
                  <View key={color} style={{ flex: qty, backgroundColor: MANA[color] }} />
                ))}
              </View>
              <Muted style={s.num}>{i === 7 ? '7+' : i}</Muted>
            </View>
          ))}
        </View>
        {pipTotal > 0 && (
          <View style={s.pips}>
            {COLORS.filter((c) => stats.pips[c]).map((c) => (
              <View
                key={c}
                style={s.pip}
                accessible
                accessibilityLabel={`${COLOR_NAME[c]}: ${stats.pips[c]} símbolos de mana, ${Math.round((stats.pips[c] / pipTotal) * 100)}%`}>
                <Pip symbol={c} />
                <Muted style={s.num}>{Math.round((stats.pips[c] / pipTotal) * 100)}%</Muted>
              </View>
            ))}
          </View>
        )}
      </Panel>
    </View>
  );
}

const Fact = ({ label, value, of }: { label: string; value: string; of?: string }) => (
  <View>
    <Title style={s.value}>
      {value}
      {of ? <Title style={[s.value, s.of]}>{of}</Title> : null}
    </Title>
    <Muted style={{ color: '#C6D2CB' }}>{label}</Muted>
  </View>
);

const s = StyleSheet.create({
  credit: { position: 'absolute', right: 16, top: 2, fontSize: 11, lineHeight: 15, color: '#D5DFD9' },
  facts: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', columnGap: 28, rowGap: 8, paddingHorizontal: 4, paddingBottom: 4 },
  value: { fontSize: 34, lineHeight: 38, fontVariant: ['tabular-nums'] },
  of: { fontSize: 22, lineHeight: 38, color: '#C6D2CB' },
  curve: { flexDirection: 'row', alignItems: 'flex-end', gap: 7, height: BAR + 40 },
  column: { flex: 1, justifyContent: 'flex-end' },
  bar: { borderRadius: 5, overflow: 'hidden', backgroundColor: C.line, gap: 1, marginVertical: 3 },
  num: { textAlign: 'center', fontVariant: ['tabular-nums'] },
  pips: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  pip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
