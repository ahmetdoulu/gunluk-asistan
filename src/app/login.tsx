import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, ErrorText, Field, Muted } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabaseConfigured } from '@/lib/supabase';
import { colors } from '@/lib/theme';

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email || !password) {
      setError('E-posta ve şifre girin.');
      return;
    }
    setBusy(true);
    setError(await signIn(email, password));
    setBusy(false);
  }

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.center}>
        <Text style={styles.title}>Günlük Asistan</Text>
        <Text style={styles.subtitle}>Devam etmek için giriş yapın</Text>
        <Card style={styles.card}>
          {!supabaseConfigured ? (
            <ErrorText>{"Supabase ayarları eksik (.env dosyası). README'deki kurulum adımlarına bakın."}</ErrorText>
          ) : null}
          <Field
            label="E-posta"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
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
          <Button title="Giriş yap" onPress={submit} loading={busy} />
          <View style={{ marginTop: 10 }}>
            <Muted>Hesabınız yoksa uygulama yöneticisinden isteyin. Kişisel veriler KVKK kapsamında korunur.</Muted>
          </View>
        </Card>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.primary },
  center: { flex: 1, justifyContent: 'center', padding: 20, maxWidth: 480, width: '100%', alignSelf: 'center' },
  title: { color: '#fff', fontSize: 28, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: '#d1fae5', fontSize: 15, textAlign: 'center', marginTop: 6, marginBottom: 20 },
  card: { padding: 18 },
});
