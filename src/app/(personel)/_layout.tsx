import { Stack } from 'expo-router';

import { colors } from '@/lib/theme';

export default function PersonelLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        title: 'Servis',
      }}
    />
  );
}
