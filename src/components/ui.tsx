import { LinearGradient } from 'expo-linear-gradient';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Children, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLayout } from '@/lib/layout';
import { colors, radius, soft } from '@/lib/theme';

export function Screen({ children, scroll = true, wide }: { children: ReactNode; scroll?: boolean; wide?: boolean }) {
  const { maxWidth } = useLayout();
  const content = [s.content, { maxWidth: wide ? maxWidth : 760 }];
  return (
    <SafeAreaView style={s.screen} edges={['left', 'right']}>
      {scroll ? <ScrollView contentContainerStyle={content}>{children}</ScrollView> : <View style={content}>{children}</View>}
    </SafeAreaView>
  );
}

/** Kartları sütunlara dizer (tablette 2-3 sütun, telefonda tek sütun). */
export function Grid({ children, columns, gap = 10 }: { children: ReactNode; columns?: number; gap?: number }) {
  const layout = useLayout();
  const n = columns ?? layout.columns;
  const items = Children.toArray(children).filter(Boolean);
  if (n <= 1) return <>{items}</>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -gap / 2 }}>
      {items.map((c, i) => (
        <View key={i} style={{ width: `${100 / n}%`, paddingHorizontal: gap / 2 }}>
          {c}
        </View>
      ))}
    </View>
  );
}

/** İki sütun: geniş ekranda yan yana, dar ekranda alt alta. */
export function Columns({ left, right, ratio = 1 }: { left: ReactNode; right: ReactNode; ratio?: number }) {
  const { wide } = useLayout();
  if (!wide) {
    return (
      <>
        {left}
        {right}
      </>
    );
  }
  return (
    <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
      <View style={{ flex: ratio }}>{left}</View>
      <View style={{ flex: 1 }}>{right}</View>
    </View>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={s.section}>{children}</Text>;
}

export function Card({ children, style, warn }: { children: ReactNode; style?: StyleProp<ViewStyle>; warn?: boolean }) {
  return <View style={[s.card, warn && s.warn, style]}>{children}</View>;
}

/** Degrade zeminli vurgu kartı (ör. yaklaşan ödeme). */
export function GradientCard({ children, colors: c, style }: { children: ReactNode; colors: readonly [string, string, ...string[]]; style?: StyleProp<ViewStyle> }) {
  return (
    <LinearGradient colors={c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.gradCard, style]}>
      <View style={s.gradBlob} />
      {children}
    </LinearGradient>
  );
}

/** Renkli zeminde ikon. `solid` verilirse degrade dolgu, yoksa yarı saydam zemin. */
export function IconBox({ icon: Icon, color, size = 44, solid }: { icon: LucideIcon; color: string; size?: number; solid?: readonly [string, string] }) {
  const inner = <Icon color={solid ? '#fff' : color} size={Math.round(size * 0.5)} strokeWidth={2} />;
  const box = { width: size, height: size, borderRadius: Math.round(size * 0.32), alignItems: 'center' as const, justifyContent: 'center' as const };
  if (solid) {
    return (
      <LinearGradient colors={solid} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={box}>
        {inner}
      </LinearGradient>
    );
  }
  return <View style={[box, { backgroundColor: soft(color) }]}>{inner}</View>;
}

export function Chip({ label, color = colors.muted, icon: Icon, filled }: { label: string; color?: string; icon?: LucideIcon; filled?: boolean }) {
  return (
    <View style={[s.chip, { backgroundColor: filled ? color : soft(color) }]}>
      {Icon ? <Icon color={filled ? '#fff' : color} size={13} strokeWidth={2.6} /> : null}
      <Text style={[s.chipText, { color: filled ? '#fff' : color }]}>{label}</Text>
    </View>
  );
}

type ButtonVariant = 'primary' | 'success' | 'secondary' | 'danger' | 'whatsapp';
const BUTTON: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
  primary: { bg: colors.primary, fg: colors.onAccent },
  success: { bg: colors.success, fg: colors.successInk },
  secondary: { bg: colors.card, fg: colors.text, border: colors.border },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  whatsapp: { bg: colors.success, fg: colors.successInk },
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon: Icon,
  large,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  icon?: LucideIcon;
  large?: boolean;
}) {
  const v = BUTTON[variant];
  const off = disabled && !loading;
  const fg = off ? colors.faint : v.fg;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        s.button,
        large && s.buttonLarge,
        { backgroundColor: off ? colors.cardHigh : v.bg, opacity: pressed ? 0.75 : 1 },
        v.border && !off ? { borderWidth: 1, borderColor: v.border } : null,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {Icon ? <Icon color={fg} size={large ? 20 : 18} strokeWidth={2.6} /> : null}
          <Text style={[s.buttonText, large && { fontSize: 16.5 }, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.faint} style={[s.input, style]} {...props} />
    </View>
  );
}

/** Tek satırlık metin kutusu stili (Field dışında kullanılan TextInput'lar için). */
export const inputStyle = {
  backgroundColor: colors.inset,
  borderWidth: 1,
  borderColor: colors.borderStrong,
  borderRadius: 14,
  paddingHorizontal: 14,
  paddingVertical: 12,
  fontSize: 16,
  color: colors.text,
} as const;

export function Row({
  title,
  subtitle,
  right,
  onPress,
  icon,
  badge,
  badgeColor,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  icon?: LucideIcon;
  badge?: string;
  badgeColor?: string;
}) {
  const c = badgeColor ?? colors.primary;
  const body = (
    <View style={s.row}>
      {icon ? (
        <IconBox icon={icon} color={c} />
      ) : badge ? (
        <View style={[s.badge, { backgroundColor: soft(c) }]}>
          <Text style={[s.badgeText, { color: c }]}>{badge}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle}>{title}</Text>
        {subtitle ? <Text style={s.rowSub}>{subtitle}</Text> : null}
      </View>
      {right ?? (onPress ? <ChevronRight color={colors.faint} size={20} /> : null)}
    </View>
  );
  if (!onPress) return <Card style={{ padding: 0 }}>{body}</Card>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.card, { padding: 0, opacity: pressed ? 0.7 : 1 }]}>
      {body}
    </Pressable>
  );
}

/** Seçim düğmeleri (ör. ben / başkası / yok). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  disabled,
}: {
  value: T;
  options: { value: T; label: string; color?: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <View style={s.seg}>
      {options.map((o) => {
        const on = o.value === value;
        const c = o.color ?? colors.primary;
        return (
          <Pressable key={o.value} disabled={disabled} onPress={() => onChange(o.value)} style={[s.segItem, on && { backgroundColor: soft(c, 0.22), borderColor: soft(c, 0.5) }]}>
            <Text style={[s.segText, { color: on ? c : colors.muted }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={s.muted}>{children}</Text>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <Text style={s.error}>{children}</Text>;
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, backgroundColor: colors.bg }}>
      <ActivityIndicator color={colors.primaryLight} size="large" />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 48, width: '100%', alignSelf: 'center' },
  section: { fontSize: 12.5, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 1.2, marginTop: 22, marginBottom: 10, marginHorizontal: 4 },
  card: { backgroundColor: colors.card, borderRadius: radius, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  warn: { backgroundColor: colors.warnBg, borderColor: colors.warnBorder },
  gradCard: { borderRadius: 24, padding: 20, marginBottom: 10, overflow: 'hidden' },
  gradBlob: { position: 'absolute', right: -40, bottom: -60, width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(255,255,255,0.12)' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, alignSelf: 'flex-start' },
  chipText: { fontSize: 12, fontWeight: '700' },
  button: { flexDirection: 'row', gap: 8, borderRadius: 15, minHeight: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', marginVertical: 4 },
  buttonLarge: { minHeight: 58, borderRadius: 18 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 12.5, fontWeight: '600', color: colors.muted, marginBottom: 6, letterSpacing: 0.3 },
  input: inputStyle,
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  rowTitle: { fontSize: 15.5, fontWeight: '700', color: colors.text },
  rowSub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontWeight: '800', fontSize: 16 },
  seg: { flexDirection: 'row', gap: 6 },
  segItem: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.inset, borderWidth: 1, borderColor: colors.border },
  segText: { fontSize: 13, fontWeight: '700' },
  muted: { fontSize: 13.5, color: colors.muted, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 14, marginVertical: 6 },
});
