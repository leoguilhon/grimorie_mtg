import { StyleSheet, Text, View } from 'react-native';
import { colorsOf } from '@/lib/colors';
import { C, FONT, MANA, ON_MANA } from '@/lib/theme';

const COLORED = /^[WUBRGC]$/;
const symbolsOf = (cost: string) => (cost.match(/\{[^}]+\}/g) ?? []).map((x) => x.slice(1, -1));

/** Símbolo próprio: círculo com a cor e a letra (não usa a arte oficial). */
export function Pip({ symbol, size = 20 }: { symbol: string; size?: number }) {
  const parts = symbol.split('/').filter((p) => COLORED.test(p));
  const label = symbol.replace(/\//g, '');
  return (
    <View
      style={[
        s.pip,
        { height: size, minWidth: size, borderRadius: size / 2, backgroundColor: MANA[parts[0]] ?? MANA.C },
        label.length > 1 && { paddingHorizontal: size * 0.22 },
      ]}>
      {parts.length > 1 && <View style={[s.half, { backgroundColor: MANA[parts[1]] }]} />}
      <Text style={[s.pipText, { fontSize: size * 0.6, lineHeight: size }]}>{label}</Text>
    </View>
  );
}

export function ManaCost({ cost, size }: { cost: string; size?: number }) {
  if (!cost) return null;
  return (
    <View style={s.row} accessible accessibilityLabel={`Custo ${symbolsOf(cost).join(' ')}`}>
      {cost.split(' // ').map((part, i) => (
        <View key={i} style={s.row}>
          {i > 0 && <Text style={s.slash}>/</Text>}
          {symbolsOf(part).map((x, j) => (
            <Pip key={j} symbol={x} size={size} />
          ))}
        </View>
      ))}
    </View>
  );
}

export function Identity({ mask, size = 18 }: { mask: number; size?: number }) {
  const list = colorsOf(mask);
  return (
    <View style={s.row}>
      {(list.length ? list : ['C']).map((c) => (
        <Pip key={c} symbol={c} size={size} />
      ))}
    </View>
  );
}

/** Texto de regras com os símbolos destacados no meio da frase. */
export function RulesText({ text }: { text: string }) {
  if (!text) return null;
  return (
    <View style={{ gap: 10 }}>
      {text
        .split('\n')
        .filter(Boolean)
        .map((line, i) => (
          <Text key={i} selectable style={s.rules}>
            {line.split(/(\{[^}]+\})/g).map((part, j) => {
              if (!part.startsWith('{')) return part;
              const symbol = part.slice(1, -1);
              const color = symbol.split('/').find((p) => COLORED.test(p));
              return (
                <Text key={j} style={[s.inline, { backgroundColor: MANA[color ?? 'C'] }]}>
                  {` ${symbol} `}
                </Text>
              );
            })}
          </Text>
        ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  pip: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  half: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '50%' },
  pipText: { color: ON_MANA, fontFamily: FONT[700], textAlign: 'center', includeFontPadding: false },
  slash: { color: C.muted, marginHorizontal: 2, fontFamily: FONT[400] },
  rules: { color: C.text, fontFamily: FONT[400], fontSize: 16, lineHeight: 25 },
  inline: { color: ON_MANA, fontFamily: FONT[700], fontSize: 13 },
});
