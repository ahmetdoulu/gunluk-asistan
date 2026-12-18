import { useFocusEffect } from 'expo-router';
import * as Location from 'expo-location';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, ErrorText, Field, Loading, Muted, Row, Screen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Place, PlaceType } from '@/lib/types';

const TURLER: { value: PlaceType; label: string }[] = [
  { value: 'ev', label: 'Ev' },
  { value: 'is_yeri', label: 'İş yeri' },
  { value: 'okul', label: 'Okul' },
  { value: 'diger', label: 'Diğer' },
];

const empty = { id: '', ad: '', tur: 'diger' as PlaceType, adres: '', lat: '', lng: '' };

export default function Yerler() {
  const { can } = useAuth();
  const canWrite = can('ayarlar', true);
  const [items, setItems] = useState<Place[] | null>(null);
  const [form, setForm] = useState<typeof empty | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('places').select('id, ad, tur, adres, lat, lng').order('tur').order('ad');
    if (e) setError(e.message);
    setItems((data as Place[]) ?? []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function useMyLocation() {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) {
      setError('Konum izni verilmedi.');
      return;
    }
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    setForm((f) => f && { ...f, lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) });
  }

  async function save() {
    if (!form) return;
    const lat = form.lat ? Number(form.lat.replace(',', '.')) : null;
    const lng = form.lng ? Number(form.lng.replace(',', '.')) : null;
    if (!form.ad.trim()) return setError('Yer adı gerekli.');
    if ((lat !== null && Number.isNaN(lat)) || (lng !== null && Number.isNaN(lng))) return setError('Konum sayısal olmalı.');
    setBusy(true);
    const row = { ad: form.ad.trim(), tur: form.tur, adres: form.adres.trim() || null, lat, lng };
    const { error: e } = form.id
      ? await supabase.from('places').update(row).eq('id', form.id)
      : await supabase.from('places').insert(row);
    setBusy(false);
    if (e) return setError(e.message);
    setForm(null);
    setError(null);
    load();
  }

  async function remove() {
    if (!form?.id) return;
    setBusy(true);
    const { error: e } = await supabase.from('places').delete().eq('id', form.id);
    setBusy(false);
    if (e) return setError(e.message);
    setForm(null);
    load();
  }

  if (!items) return <Loading />;

  if (form) {
    return (
      <Screen>
        <Card>
          <Field label="Yer adı" value={form.ad} onChangeText={(ad) => setForm({ ...form, ad })} placeholder="Örn. İş yeri" />
          <Text style={{ fontSize: 13, color: colors.muted, marginBottom: 6 }}>Tür</Text>
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
            {TURLER.map((t) => (
              <Pressable
                key={t.value}
                onPress={() => setForm({ ...form, tur: t.value })}
                style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, backgroundColor: form.tur === t.value ? colors.primary : colors.border }}
              >
                <Text style={{ color: form.tur === t.value ? '#fff' : colors.text, fontWeight: '600' }}>{t.label}</Text>
              </Pressable>
            ))}
          </View>
          <Field label="Adres" value={form.adres} onChangeText={(adres) => setForm({ ...form, adres })} multiline />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Field label="Enlem" value={form.lat} onChangeText={(lat) => setForm({ ...form, lat })} keyboardType="decimal-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Boylam" value={form.lng} onChangeText={(lng) => setForm({ ...form, lng })} keyboardType="decimal-pad" />
            </View>
          </View>
          <Button title="Şu anki konumumu kullan" variant="secondary" onPress={useMyLocation} />
          <Muted>Haritadan seçim, personel servisi modülünde Google Haritalar ile eklenecek.</Muted>
          <ErrorText>{error}</ErrorText>
          <Button title="Kaydet" onPress={save} loading={busy} />
          {form.id ? <Button title="Sil" variant="danger" onPress={remove} disabled={busy} /> : null}
          <Button title="Vazgeç" variant="secondary" onPress={() => { setForm(null); setError(null); }} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <ErrorText>{error}</ErrorText>
      {items.length === 0 ? <Muted>Henüz yer eklenmedi. Evinizi, iş yerini ve okulu ekleyin.</Muted> : null}
      {items.map((p) => (
        <Row
          key={p.id}
          title={p.ad}
          subtitle={`${TURLER.find((t) => t.value === p.tur)?.label ?? p.tur}${p.lat != null ? ` · ${p.lat.toFixed(4)}, ${p.lng?.toFixed(4)}` : ' · konum yok'}`}
          onPress={canWrite ? () => setForm({ id: p.id, ad: p.ad, tur: p.tur, adres: p.adres ?? '', lat: p.lat?.toString() ?? '', lng: p.lng?.toString() ?? '' }) : undefined}
        />
      ))}
      {canWrite ? (
        <>
          <SectionTitle> </SectionTitle>
          <Button title="Yeni yer ekle" onPress={() => setForm({ ...empty })} />
        </>
      ) : null}
    </Screen>
  );
}
