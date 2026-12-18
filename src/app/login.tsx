import { useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { CalendarCheck } from 'lucide-react-native';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, ErrorText, Field, Muted } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { loginIdentifier } from '@/lib/personel';
import { supabaseConfigured } from '@/lib/supabase';
import { colors, gradients } from '@/lib/theme';

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email || !password) {
      setError('E-posta / telefon ve şifre girin.');
      return;
    }
    setBusy(true);
    setError(await signIn(loginIdentifier(email), password));
    setBusy(false);
  }

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.center}>
        <LinearGradient colors={[gradients.accent[0], gradients.accent[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.logo}>
          <CalendarCheck color="#fff" size={34} strokeWidth={2} />
        </LinearGradient>
        <Text style={styles.title}>Günlük Asistan</Text>
        <Text style={styles.subtitle}>Devam etmek için giriş yapın</Text>
        <Card style={styles.card}>
          {!supabaseConfigured ? (
            <ErrorText>{"Supabase ayarları eksik (.env dosyası). README'deki kurulum adımlarına bakın."}</ErrorText>
          ) : null}
          <Field
            label="E-posta veya telefon"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="username"
            keyboardType="email-address"
            placeholder="ornek@mail.com ya da 05xx xxx xx xx"
            textContentType="username"
          />
          <Field
            label="Şifre"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
            textContentType="password"
            onSubmitEditing={submit}
          />
          <ErrorText>{error}</ErrorText>
          <Button title="Giriş yap" onPress={submit} loading={busy} large />
          <View style={{ marginTop: 10 }}>
            <Muted>Hesabınız yoksa uygulama yöneticisinden isteyin. Kişisel veriler KVKK kapsamında korunur.</Muted>
          </View>
        </Card>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  logo: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 18 },
  center: { flex: 1, justifyContent: 'center', padding: 20, maxWidth: 480, width: '100%', alignSelf: 'center' },
  title: { color: colors.text, fontSize: 30, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: colors.muted, fontSize: 15, textAlign: 'center', marginTop: 6, marginBottom: 20 },
  card: { padding: 20, borderRadius: 24 },
});
