import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Loading } from '@/components/ui';
import { AuthProvider, useAuth } from '@/lib/auth';
import { LockProvider, useLock } from '@/lib/lock';
import { addNotificationRouting, registerExpoPush } from '@/lib/push';
import '@/lib/surucu'; // arka plan konum görevi uygulama açılışında tanımlanmalı
import '@/lib/rotaKayit'; // rota kaydı görevi de açılışta tanımlanmalı
import { colors } from '@/lib/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Root />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const { loading, session, profile } = useAuth();
  const signedIn = Boolean(session);
  const isPersonel = profile?.rol === 'personel';

  useEffect(() => {
    // Personel de aynı Android uygulamasını kullanır: çıkış saati ve "servis yaklaşıyor" bildirimleri için.
    if (signedIn && profile) {
      registerExpoPush().catch((e) => console.warn('Push kaydı başarısız', e));
    }
  }, [signedIn, profile]);

  const ready = signedIn && Boolean(profile);
  useEffect(() => {
    if (!ready) return;
    return addNotificationRouting((url) => router.push(url as never));
  }, [ready]);

  if (loading || (signedIn && !profile)) return <Loading />;

  return (
    <LockProvider enabled={signedIn && !isPersonel}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && isPersonel}>
          <Stack.Screen name="(personel)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !isPersonel}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
      <LockOverlay />
    </LockProvider>
  );
}

function LockOverlay() {
  const { locked, unlock } = useLock();
  useEffect(() => {
    if (locked) unlock();
  }, [locked, unlock]);
  if (!locked) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.lock]}>
      <Text style={styles.lockTitle}>Günlük Asistan kilitli</Text>
      <Text style={styles.lockText}>Hassas veriler için parmak izi veya cihaz şifresi gerekiyor.</Text>
      <Pressable onPress={unlock} style={styles.lockButton}>
        <Text style={styles.lockButtonText}>Kilidi aç</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  lock: { backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 32 },
  lockTitle: { color: colors.text, fontSize: 22, fontWeight: '800', marginBottom: 8 },
  lockText: { color: colors.muted, fontSize: 15, textAlign: 'center', marginBottom: 24 },
  lockButton: { backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 32 },
  lockButtonText: { color: colors.onAccent, fontWeight: '800', fontSize: 16 },
});
