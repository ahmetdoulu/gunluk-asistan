import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radius } from '@/lib/theme';

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView style={s.screen} edges={['left', 'right']}>
      {scroll ? <ScrollView contentContainerStyle={s.content}>{children}</ScrollView> : <View style={s.content}>{children}</View>}
    </SafeAreaView>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={s.section}>{children}</Text>;
}

export function Card({ children, style, warn }: { children: ReactNode; style?: ViewStyle; warn?: boolean }) {
  return <View style={[s.card, warn && s.warn, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'whatsapp';
  loading?: boolean;
  disabled?: boolean;
}) {
  const bg = {
    primary: colors.primaryLight,
    secondary: colors.border,
    danger: colors.danger,
    whatsapp: colors.whatsapp,
  }[variant];
  const fg = variant === 'secondary' ? colors.text : '#fff';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [s.button, { backgroundColor: bg, opacity: pressed || disabled ? 0.6 : 1 }]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#9ca3af" style={s.input} {...props} />
    </View>
  );
}

export function Row({
  title,
  subtitle,
  right,
  onPress,
  badge,
  badgeColor,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  badge?: string;
  badgeColor?: string;
}) {
  const body = (
    <View style={s.row}>
      {badge ? (
        <View style={[s.badge, { backgroundColor: badgeColor ?? colors.primary }]}>
          <Text style={s.badgeText}>{badge}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle}>{title}</Text>
        {subtitle ? <Text style={s.rowSub}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
  if (!onPress) return <Card style={{ padding: 0 }}>{body}</Card>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.card, { padding: 0, opacity: pressed ? 0.7 : 1 }]}>
      {body}
    </Pressable>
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
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 }}>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 14, paddingBottom: 40, maxWidth: 720, width: '100%', alignSelf: 'center' },
  section: { fontSize: 12, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 14, marginBottom: 8, marginHorizontal: 2 },
  card: { backgroundColor: colors.card, borderRadius: radius, padding: 12, marginBottom: 8, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  warn: { backgroundColor: colors.warnBg, borderWidth: 1, borderColor: colors.warnBorder },
  button: { borderRadius: 12, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', marginVertical: 4 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 13, color: colors.muted, marginBottom: 4 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  rowSub: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  badge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontWeight: '800', fontSize: 17 },
  muted: { fontSize: 13, color: colors.muted, lineHeight: 19 },
  error: { color: colors.danger, fontSize: 14, marginVertical: 6 },
});
