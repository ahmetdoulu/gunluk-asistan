import { LinearGradient } from 'expo-linear-gradient';
import { Tabs } from 'expo-router';
import { Bus, ChartColumn, House, LayoutGrid, Users, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { useLayout } from '@/lib/layout';
import { colors, gradients } from '@/lib/theme';

function TabIcon({ icon: Icon, focused, color }: { icon: LucideIcon; focused: boolean; color: string }) {
  if (!focused) return <Icon color={color} size={22} strokeWidth={2} />;
  return (
    <LinearGradient colors={[gradients.accent[0], gradients.accent[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingHorizontal: 16, paddingVertical: 5, borderRadius: 99 }}>
      <Icon color="#fff" size={20} strokeWidth={2.2} />
    </LinearGradient>
  );
}

const TABS = [
  { name: 'index', title: 'Bugün', icon: House },
  { name: 'servis', title: 'Servis', icon: Bus },
  { name: 'dernek', title: 'Dernek', icon: Users },
  { name: 'rapor', title: 'Rapor', icon: ChartColumn },
  { name: 'diger', title: 'Diğer', icon: LayoutGrid },
] as const;

export default function TabsLayout() {
  const { wide } = useLayout();
  return (
    <Tabs
      screenOptions={{
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarVariant: wide ? 'material' : 'uikit',
        tabBarLabelPosition: 'below-icon',
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '800', fontSize: 20 },
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.faint,
        tabBarStyle: wide
          ? { backgroundColor: colors.inset, borderRightColor: colors.border, borderRightWidth: 1, width: 104, paddingTop: 24 }
          : { backgroundColor: colors.inset, borderTopColor: colors.border, height: 72, paddingTop: 8 },
        tabBarItemStyle: wide ? { height: 76, marginVertical: 4 } : undefined,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600', marginTop: 2 },
        sceneStyle: { backgroundColor: colors.bg },
        tabBarBackground: () => <View style={{ flex: 1, backgroundColor: colors.inset }} />,
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            headerShown: t.name !== 'index',
            tabBarIcon: ({ focused, color }) => <TabIcon icon={t.icon} focused={focused} color={String(color)} />,
          }}
        />
      ))}
    </Tabs>
  );
}
