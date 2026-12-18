import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, ErrorText, Field, Loading, Muted, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Place, Student } from '@/lib/types';

const empty = { id: '', takma_ad: '', ev_adres: '', ev_lat: '', ev_lng: '', okul_place_id: '', aile_whatsapp: '' };

export default function OgrenciBilgiler() {
  const [form, setForm] = useState<typeof empty | null>(null);
  const [okullar, setOkullar] = useState<Place[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [s, p] = await Promise.all([
      supabase.from('students').select('id, takma_ad, ev_adres, ev_lat, ev_lng, okul_place_id, aile_whatsapp, aktif').eq('aktif', true).limit(1).maybeSingle(),
      supabase.from('places').select('id, ad, tur, adres, lat, lng').eq('tur', 'okul'),
    ]);
    const st = s.data as Student | null;
    setOkullar((p.data as Place[]) ?? []);
    setForm(
      st
        ? { id: st.id, takma_ad: st.takma_ad, ev_adres: st.ev_adres ?? '', ev_lat: st.ev_lat?.toString() ?? '', ev_lng: st.ev_lng?.toString() ?? '', okul_place_id: st.okul_place_id ?? '', aile_whatsapp: st.aile_whatsapp ?? '' }
        : { ...empty },
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function here() {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return setError('Konum izni verilmedi.');
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    setForm((f) => f && { ...f, ev_lat: pos.coords.latitude.toFixed(6), ev_lng: pos.coords.longitude.toFixed(6) });
  }

  async function save() {
    if (!form) return;
    if (!form.takma_ad.trim()) return setError('Kısa bir ad girin (sadece ilk ad yeterli).');
    const tel = form.aile_whatsapp.replace(/\D/g, '');
    if (tel && !/^90\d{10}$/.test(tel)) return setError('WhatsApp numarası 90 ile başlayan 12 haneli olmalı (örn. 905321234567).');
    const row = {
      takma_ad: form.takma_ad.trim(),
      ev_adres: form.ev_adres.trim() || null,
      ev_lat: form.ev_lat ? Number(form.ev_lat.replace(',', '.')) : null,
      ev_lng: form.ev_lng ? Number(form.ev_lng.replace(',', '.')) : null,
      okul_place_id: form.okul_place_id || null,
      aile_whatsapp: tel || null,
    };
    setBusy(true);
    const { error: e } = form.id ? await supabase.from('students').update(row).eq('id', form.id) : await supabase.from('students').insert(row);
    setBusy(false);
    if (e) return setError(e.message);
    router.back();
  }

  if (!form) return <Loading />;
  return (
    <Screen>
      <Card>
        <Muted>Çocukla ilgili gereğinden fazla bilgi tutulmaz: kısa ad, ev konumu, okul ve ailenin WhatsApp numarası yeterli.</Muted>
        <Field label="Kısa ad" value={form.takma_ad} onChangeText={(takma_ad) => setForm({ ...form, takma_ad })} placeholder="Örn. Elif" />
        <Field label="Aile WhatsApp (905xxxxxxxxx)" value={form.aile_whatsapp} onChangeText={(aile_whatsapp) => setForm({ ...form, aile_whatsapp })} keyboardType="phone-pad" />
        <Field label="Ev adresi (isteğe bağlı)" value={form.ev_adres} onChangeText={(ev_adres) => setForm({ ...form, ev_adres })} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field label="Ev enlem" value={form.ev_lat} onChangeText={(ev_lat) => setForm({ ...form, ev_lat })} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Ev boylam" value={form.ev_lng} onChangeText={(ev_lng) => setForm({ ...form, ev_lng })} keyboardType="decimal-pad" />
          </View>
        </View>
        <Button title="Kapının önündeyim, konumu al" variant="secondary" onPress={here} />
        <Text style={{ fontSize: 13, color: colors.muted, marginVertical: 6 }}>Okul</Text>
        {okullar.length === 0 ? <Muted>Önce Ayarlar &gt; Sabit yerler bölümünden okulu ekleyin.</Muted> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {okullar.map((o) => (
            <Pressable key={o.id} onPress={() => setForm({ ...form, okul_place_id: o.id })} style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, backgroundColor: form.okul_place_id === o.id ? colors.ogrenci : colors.border }}>
              <Text style={{ fontWeight: '600', color: form.okul_place_id === o.id ? '#fff' : colors.text }}>{o.ad}</Text>
            </Pressable>
          ))}
        </View>
        <ErrorText>{error}</ErrorText>
        <Button title="Kaydet" onPress={save} loading={busy} />
      </Card>
    </Screen>
  );
}
