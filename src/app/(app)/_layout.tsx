import { Stack } from 'expo-router';

import { colors } from '@/lib/theme';

export const unstable_settings = { anchor: '(tabs)' };

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '700', fontSize: 17 },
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
      <Stack.Screen name="ogrenci/index" options={{ title: 'Öğrenci servisi' }} />
      <Stack.Screen name="ogrenci/bilgiler" options={{ title: 'Öğrenci bilgileri' }} />
      <Stack.Screen name="burs/index" options={{ title: 'Üniversite bursu' }} />
      <Stack.Screen name="burs/yeni-donem" options={{ title: 'Yeni dönem' }} />
      <Stack.Screen name="burs/[termId]/index" options={{ title: 'Dönem' }} />
      <Stack.Screen name="burs/[termId]/bursiyerler" options={{ title: 'Bursiyerler' }} />
      <Stack.Screen name="burs/[termId]/toplu" options={{ title: 'Toplu ekle' }} />
      <Stack.Screen name="burs/odeme/[runId]" options={{ title: 'Ödeme günü' }} />
      <Stack.Screen name="personel/index" options={{ title: 'Personel servisi' }} />
      <Stack.Screen name="personel/ekle" options={{ title: 'Personel ekle' }} />
      <Stack.Screen name="personel/[id]" options={{ title: 'Personel' }} />
    </Stack>
  );
}
