import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Copy, MessageCircle, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { Button, Card, ErrorText, Field, Muted, Screen } from '@/components/ui';
import { callHesap, loginMessage, normalizePhone, randomPassword } from '@/lib/personel';
import { colors } from '@/lib/theme';

export default function PersonelEkle() {
  const [ad, setAd] = useState('');
  const [tel, setTel] = useState('');
  const [sifre, setSifre] = useState(randomPassword());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ ad: string; tel: string; sifre: string } | null>(null);

  async function save() {
    const n = normalizePhone(tel);
    if (ad.trim().length < 2) return setError('Ad soyad girin.');
    if (!n) return setError('Telefon numarası 05xx xxx xx xx biçiminde olmalı.');
    if (sifre.length < 8) return setError('Şifre en az 8 karakter olmalı.');
    setBusy(true);
    setError(null);
    const e = await callHesap({ islem: 'olustur', ad_soyad: ad.trim(), telefon: n, sifre });
    setBusy(false);
    if (e) return setError(e);
    setDone({ ad: ad.trim(), tel: n, sifre });
  }

  if (done) {
    const msg = loginMessage(done.ad, done.tel, done.sifre);
    return (
      <Screen>
        <Card>
          <Text style={{ color: colors.success, fontWeight: '800', fontSize: 18, marginBottom: 8 }}>{done.ad} eklendi</Text>
          <Muted>Giriş bilgilerini personele iletin. Şifre burada bir daha gösterilmez; unutulursa personel kartından yeni şifre verebilirsiniz.</Muted>
          <View style={{ backgroundColor: colors.inset, borderRadius: 14, padding: 14, marginVertical: 12 }}>
            <Text style={{ color: colors.text, fontSize: 15, lineHeight: 22 }}>{msg}</Text>
          </View>
          <View style={{ gap: 8 }}>
            <Button title="WhatsApp ile gönder" icon={MessageCircle} variant="whatsapp" onPress={() => Linking.openURL(`https://wa.me/${done.tel}?text=${encodeURIComponent(msg)}`)} />
            <Button title="Kopyala" icon={Copy} variant="secondary" onPress={() => Clipboard.setStringAsync(msg)} />
            <Button title="Tamam" variant="secondary" onPress={() => router.back()} />
          </View>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Card>
        <Field label="Ad soyad" value={ad} onChangeText={setAd} autoCapitalize="words" />
        <Field label="Telefon" value={tel} onChangeText={setTel} keyboardType="phone-pad" placeholder="05xx xxx xx xx" />
        <Field label="Şifre (en az 8 karakter)" value={sifre} onChangeText={setSifre} autoCapitalize="none" autoCorrect={false} />
        <Muted>Personel e-posta kullanmaz; telefon numarası ve bu şifreyle girer. SMS gönderilmez. Personel sadece servis ekranını görür.</Muted>
        <ErrorText>{error}</ErrorText>
        <View style={{ marginTop: 10 }}>
          <Button title="Personeli ekle" icon={UserPlus} onPress={save} loading={busy} large />
        </View>
      </Card>
    </Screen>
  );
}
