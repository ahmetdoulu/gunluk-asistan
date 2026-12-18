import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Button, Card, ErrorText, Field, Loading, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatIban, ibanError, normalizeIban } from '@/lib/iban';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Scholar } from '@/lib/types';

type Form = { id?: string; ad_soyad: string; iban: string; aktif: boolean };

export default function Bursiyerler() {
  const { termId } = useLocalSearchParams<{ termId: string }>();
  const { can } = useAuth();
  const canWrite = can('burs', true);
  const [items, setItems] = useState<Scholar[] | null>(null);
  const [q, setQ] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('scholars').select('id, term_id, ad_soyad, iban, sira_no, aktif').eq('term_id', termId).order('sira_no');
    if (e) setError(e.message);
    setItems((data as Scholar[]) ?? []);
  }, [termId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const filtered = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('tr');
    if (!items) return [];
    if (!s) return items;
    return items.filter((x) => x.ad_soyad.toLocaleLowerCase('tr').includes(s) || x.iban.includes(normalizeIban(s)));
  }, [items, q]);

  async function save() {
    if (!form) return;
    if (form.ad_soyad.trim().length < 3) return setError('Ad soyad girin.');
    const ie = ibanError(form.iban);
    if (ie) return setError(ie);
    setBusy(true);
    const row = { ad_soyad: form.ad_soyad, iban: normalizeIban(form.iban), aktif: form.aktif };
    const { error: e } = form.id
      ? await supabase.from('scholars').update(row).eq('id', form.id)
      : await supabase.from('scholars').insert({ ...row, term_id: termId });
    setBusy(false);
    if (e) return setError(e.code === '23505' ? 'Bu IBAN bu dönemde zaten kayıtlı.' : e.message);
    setForm(null);
    setError(null);
    load();
  }

  if (!items) return <Loading />;

  if (form) {
    const liveErr = form.iban.length >= 4 ? ibanError(form.iban) : null;
    return (
      <Screen>
        <Card>
          <Field label="Ad soyad" value={form.ad_soyad} onChangeText={(ad_soyad) => setForm({ ...form, ad_soyad })} autoCapitalize="words" />
          <Field label="IBAN" value={form.iban} onChangeText={(iban) => setForm({ ...form, iban })} autoCapitalize="characters" placeholder="TR00 0000 0000 0000 0000 0000 00" />
          {form.iban.length >= 4 ? (
            <Text style={{ color: liveErr ? colors.danger : colors.primaryLight, marginTop: -6, marginBottom: 10 }}>{liveErr ?? `Geçerli: ${formatIban(form.iban)}`}</Text>
          ) : null}
          {form.id ? (
            <Pressable onPress={() => setForm({ ...form, aktif: !form.aktif })} style={{ paddingVertical: 8 }}>
              <Text style={{ color: colors.text }}>{form.aktif ? '☑ Aktif (ödeme listesinde)' : '☐ Pasif (ödeme listesinde değil)'}</Text>
            </Pressable>
          ) : null}
          <ErrorText>{error}</ErrorText>
          <Button title="Kaydet" onPress={save} loading={busy} />
          <Button title="Vazgeç" variant="secondary" onPress={() => { setForm(null); setError(null); }} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <TextInput
        placeholder="Ad veya IBAN ile ara"
        value={q}
        onChangeText={setQ}
        style={{ backgroundColor: colors.inset, color: colors.text, borderRadius: 10, padding: 11, fontSize: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 10 }}
      />
      <Muted>{`${items.filter((x) => x.aktif).length} aktif, ${items.filter((x) => !x.aktif).length} pasif bursiyer`}</Muted>
      <ErrorText>{error}</ErrorText>
      {filtered.map((s) => (
        <Pressable key={s.id} onPress={canWrite ? () => setForm({ id: s.id, ad_soyad: s.ad_soyad, iban: s.iban, aktif: s.aktif }) : undefined}>
          <Card style={{ opacity: s.aktif ? 1 : 0.5 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Text style={{ width: 30, color: colors.muted, fontWeight: '700' }}>{s.sira_no}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{s.ad_soyad}{s.aktif ? '' : ' (pasif)'}</Text>
                <Text style={{ fontSize: 12.5, color: colors.muted, fontVariant: ['tabular-nums'] }}>{formatIban(s.iban)}</Text>
              </View>
            </View>
          </Card>
        </Pressable>
      ))}
      {canWrite ? <Button title="Bursiyer ekle" onPress={() => setForm({ ad_soyad: '', iban: '', aktif: true })} /> : null}
    </Screen>
  );
}
