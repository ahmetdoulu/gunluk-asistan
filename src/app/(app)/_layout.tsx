import { Stack } from 'expo-router';

import { colors } from '@/lib/theme';

export const unstable_settings = { anchor: '(tabs)' };

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.primary },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' },
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="ayarlar/index" options={{ title: 'Ayarlar' }} />
      <Stack.Screen name="ayarlar/yerler" options={{ title: 'Sabit yerler' }} />
      <Stack.Screen name="ayarlar/saatler" options={{ title: 'Saatler ve genel ayarlar' }} />
      <Stack.Screen name="ayarlar/tatiller" options={{ title: 'Tatil günleri' }} />
      <Stack.Screen name="ayarlar/kullanicilar" options={{ title: 'Kullanıcılar ve yetkiler' }} />
      <Stack.Screen name="ayarlar/guvenlik" options={{ title: 'Güvenlik' }} />
    </Stack>
  );
}
