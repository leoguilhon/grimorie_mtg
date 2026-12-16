import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, FONT, MANA, RADIUS } from '@/lib/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export const Icon = ({ name, size = 22, color = C.text }: { name: IconName; size?: number; color?: string }) => (
  <MaterialCommunityIcons name={name} size={size} color={color} />
);

/** Troca fontWeight pela família daquele peso (fontes próprias no Android exigem isso). */
export function withFont(style: StyleProp<TextStyle>): TextStyle {
  const { fontWeight, ...flat } = StyleSheet.flatten(style) ?? {};
  const weight = Math.min(700, Number(fontWeight ?? 400) || 400) as 400 | 500 | 600 | 700;
  return { ...flat, fontFamily: flat.fontFamily ?? FONT[weight] };
}

type TProps = {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  selectable?: boolean;
  adjustsFontSizeToFit?: boolean;
};
export const T = ({ style, ...p }: TProps) => <Text {...p} style={withFont([s.text, style])} />;
export const Muted = ({ style, ...p }: TProps) => <Text {...p} style={withFont([s.text, s.muted, style])} />;
export const Label = ({ style, ...p }: TProps) => <Text {...p} style={withFont([s.text, s.label, style])} />;
export const Title = ({ style, ...p }: TProps) => <Text {...p} style={withFont([s.text, s.title, style])} />;

export function Button({
  label,
  icon,
  onPress,
  kind = 'primary',
  disabled,
  style,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  kind?: 'primary' | 'plain' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const color = kind === 'primary' ? C.onAccent : kind === 'danger' ? C.danger : C.text;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        kind === 'primary' ? { backgroundColor: C.accent } : s.plain,
        pressed && { transform: [{ scale: 0.97 }], opacity: 0.85 },
        disabled && { opacity: 0.4 },
        style,
      ]}>
      {icon && <Icon name={icon} size={20} color={color} />}
      <T style={{ color, fontSize: 16, fontWeight: '600' }} numberOfLines={1}>
        {label}
      </T>
    </Pressable>
  );
}

export function IconButton({
  name,
  label,
  onPress,
  color,
  disabled,
  glass,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
  /** Fundo redondo translúcido, para usar sobre arte. */
  glass?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.iconButton, glass && s.glass, pressed && { opacity: 0.5 }, disabled && { opacity: 0.35 }]}>
      <Icon name={name} color={color} />
    </Pressable>
  );
}

/** Barra do alto das telas internas: voltar, título e ações. */
const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

export function TopBar({ title, children, onBack = goBack }: { title?: string; children?: ReactNode; onBack?: () => void }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[s.topBar, { paddingTop: top + 8 }]}>
      <IconButton glass name="arrow-left" label="Voltar" onPress={onBack} />
      <Title style={{ flex: 1, fontSize: 23, lineHeight: 28 }} numberOfLines={1}>
        {title ?? ''}
      </Title>
      {children}
    </View>
  );
}

export const Panel = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[s.panel, style]}>{children}</View>
);

export function Chip({
  label,
  on,
  onPress,
  color = C.accent,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => [s.chip, on && { backgroundColor: color, borderColor: color }, pressed && { opacity: 0.7 }]}>
      <T style={{ fontSize: 14, fontWeight: on ? '600' : '500', color: on ? C.onAccent : C.text }}>{label}</T>
    </Pressable>
  );
}

/** Quantidade de cópias com - e +. Sem cópias, mostra só o +. */
export function Stepper({
  qty,
  onChange,
  label,
  canAdd = true,
}: {
  qty: number;
  onChange: (delta: 1 | -1) => void;
  label: string;
  canAdd?: boolean;
}) {
  return (
    <View style={[s.stepper, qty > 0 && { backgroundColor: C.raised }]}>
      {qty > 0 && (
        <>
          <IconButton name="minus" label={`Tirar uma cópia: ${label}`} onPress={() => onChange(-1)} />
          <T style={s.qty}>{qty}</T>
        </>
      )}
      <IconButton
        name="plus"
        label={`Adicionar uma cópia: ${label}`}
        onPress={() => onChange(1)}
        color={C.accent}
        disabled={!canAdd}
      />
    </View>
  );
}

/** Painel que sobe da base da tela. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={s.sheetRoot}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Fechar" onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.handle} />
          <View style={s.sheetHead}>
            <Title style={{ flex: 1, fontSize: 25, lineHeight: 30 }} numberOfLines={2}>
              {title}
            </Title>
            <IconButton name="close" label="Fechar" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.sheetBody, { paddingBottom: 28 + bottom }]}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function MenuItem({
  icon,
  label,
  detail,
  onPress,
  danger,
}: {
  icon: IconName;
  label: string;
  detail?: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const color = danger ? C.danger : C.text;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.menuItem, pressed && { opacity: 0.5 }]}>
      <View style={s.menuIcon}>
        <Icon name={icon} color={danger ? C.danger : C.accent} size={21} />
      </View>
      <View style={{ flex: 1 }}>
        <T style={{ color, fontSize: 16, fontWeight: '500' }}>{label}</T>
        {detail && <Muted>{detail}</Muted>}
      </View>
    </Pressable>
  );
}

export const Loading = () => (
  <View style={s.center}>
    <ActivityIndicator color={C.accent} size="large" />
  </View>
);

/** Leque desenhado com as cinco cores, o mesmo motivo do ícone do app. */
export function FanArt({ size = 60 }: { size?: number }) {
  const cards = ['U', 'G', 'B', 'R', 'W']; // de trás para a frente
  const angle: Record<string, number> = { U: -30, B: -15, W: 0, R: 15, G: 30 };
  return (
    <View style={{ width: size * 2.6, height: size * 1.75 }} accessible={false}>
      {cards.map((c) => (
        <View
          key={c}
          style={{
            position: 'absolute',
            left: size * 0.8,
            top: size * 0.12,
            width: size,
            height: size * 1.4,
            borderRadius: size * 0.13,
            borderWidth: size * 0.055,
            borderColor: C.bg,
            backgroundColor: MANA[c],
            transformOrigin: '50% 115%',
            transform: [{ rotate: `${angle[c]}deg` }],
            alignItems: 'center',
            paddingTop: size * 0.36,
          }}>
          {c === 'W' && (
            <View style={{ width: size * 0.26, height: size * 0.26, backgroundColor: C.raised, transform: [{ rotate: '45deg' }] }} />
          )}
        </View>
      ))}
    </View>
  );
}

export const Empty = ({ icon, title, children }: { icon?: IconName; title: string; children?: ReactNode }) => (
  <View style={s.center}>
    {icon ? <Icon name={icon} size={48} color={C.muted} /> : <FanArt />}
    <Title style={{ textAlign: 'center', fontSize: 27, lineHeight: 32, marginTop: 8 }}>{title}</Title>
    {children}
  </View>
);

export const input: TextStyle = {
  fontFamily: FONT[400],
  backgroundColor: C.raised,
  color: C.text,
  borderRadius: 16,
  paddingHorizontal: 16,
  minHeight: 50,
  fontSize: 16,
};

const s = StyleSheet.create({
  text: { color: C.text, fontSize: 15, lineHeight: 21 },
  muted: { color: C.muted, fontSize: 13, lineHeight: 18 },
  label: { fontSize: 15, fontWeight: '600' },
  title: { fontFamily: FONT.title, fontSize: 22, lineHeight: 27 },
  button: {
    minHeight: 52,
    borderRadius: 26,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  plain: { backgroundColor: C.raised },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  glass: { backgroundColor: C.glass, borderWidth: 1, borderColor: C.glassLine },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 8 },
  panel: { backgroundColor: C.surface, borderRadius: RADIUS, padding: 16, gap: 12 },
  chip: {
    minHeight: 40,
    minWidth: 42,
    paddingHorizontal: 15,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 22 },
  qty: { fontSize: 17, fontWeight: '700', minWidth: 22, textAlign: 'center', fontVariant: ['tabular-nums'] },
  sheetRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { backgroundColor: C.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '88%' },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: C.line, marginTop: 10 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingLeft: 22, paddingRight: 10, paddingTop: 8 },
  sheetBody: { paddingHorizontal: 22, paddingTop: 8, gap: 16 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58 },
  menuIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: C.raised, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
});
