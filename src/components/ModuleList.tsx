import { router } from 'expo-router';
import { Text } from 'react-native';

import { useAuth } from '@/lib/auth';
import { modulesForTab, type TabKey } from '@/lib/modules';
import { colors } from '@/lib/theme';

import { Muted, Row } from './ui';

export function ModuleList({ tab }: { tab: TabKey }) {
  const { can } = useAuth();
  const items = modulesForTab(tab).filter((m) => can(m.modul));
  if (items.length === 0) return <Muted>Bu bölümde size açık bir modül yok.</Muted>;
  return (
    <>
      {items.map((m) => (
        <Row
          key={m.key}
          title={m.title}
          subtitle={m.subtitle}
          icon={m.icon}
          badgeColor={m.color}
          onPress={m.href ? () => router.push(m.href as never) : undefined}
          right={m.href ? undefined : <Text style={{ color: colors.faint, fontSize: 12, fontWeight: '600' }}>Yakında</Text>}
        />
      ))}
    </>
  );
}
