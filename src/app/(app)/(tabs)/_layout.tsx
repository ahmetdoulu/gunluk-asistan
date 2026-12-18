import { Tabs } from 'expo-router';
import { Text, View } from 'react-native';

import { colors } from '@/lib/theme';

function TabIcon({ letter, focused }: { letter: string; focused: boolean }) {
  return (
    <View
      style={{
        width: 26,
        height: 26,
        borderRadius: 8,
        backgroundColor: focused ? colors.primary : colors.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: focused ? '#fff' : colors.muted, fontWeight: '800', fontSize: 13 }}>{letter}</Text>
    </View>
  );
}

const TABS = [
  { name: 'index', title: 'Bugün', letter: 'B' },
  { name: 'servis', title: 'Servis', letter: 'S' },
  { name: 'dernek', title: 'Dernek', letter: 'D' },
  { name: 'rapor', title: 'Rapor', letter: 'R' },
  { name: 'diger', title: 'Diğer', letter: '⋯' },
] as const;

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.primary },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            headerShown: t.name !== 'index',
            tabBarIcon: ({ focused }) => <TabIcon letter={t.letter} focused={focused} />,
          }}
        />
      ))}
    </Tabs>
  );
}
