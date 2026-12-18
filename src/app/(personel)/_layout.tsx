import { Stack } from 'expo-router';

import { colors } from '@/lib/theme';

export default function PersonelLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.servis },
        headerTintColor: '#fff',
        title: 'Servis',
      }}
    />
  );
}
