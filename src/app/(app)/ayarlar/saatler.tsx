import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { Button, Card, ErrorText, Field, Loading, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { isValidTime } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import type { AppSetting } from '@/lib/types';

type Kind = 'time' | 'number' | 'phone';
const FIELDS: { key: string; label: string; kind: Kind }[] = [
  { key: 'is_varis_saati', label: 'İş yerine varış saati', kind: 'time' },
  { key: 'okul_baslangic_saati', label: 'Okul ders başlangıcı', kind: 'time' },
  { key: 'okul_cikis_saati', label: 'Okul çıkışı', kind: 'time' },
  { key: 'okul_hatirlatma_dk', label: 'Okul çıkışından kaç dk önce hatırlat', kind: 'number' },
  { key: 'durak_secim_son_saat', label: 'Personel durak seçimi son saati (önceki gün)', kind: 'time' },
  { key: 'konum_araligi_sn', label: 'Canlı takip konum aralığı (saniye)', kind: 'number' },
  { key: 'baskan_whatsapp', label: 'Yönetim kurulu başkanı WhatsApp (905xxxxxxxxx)', kind: 'phone' },
];

export default function Saatler() {
  const { can } = useAuth();
  const canWrite = can('ayarlar', true);
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('app_settings').select('anahtar, deger');
    if (e) setError(e.message);
    const v: Record<string, string> = {};
    for (const row of (data as AppSetting[]) ?? []) v[row.anahtar] = row.deger == null ? '' : String(row.deger);
    setValues(v);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function save() {
    if (!values) return;
    const rows = [];
    for (const f of FIELDS) {
      const raw = (values[f.key] ?? '').trim();
      if (f.kind === 'time' && !isValidTime(raw)) return setError(`${f.label}: SS:DD biçiminde olmalı (örn. 08:00).`);
      if (f.kind === 'number' && !/^\d+$/.test(raw)) return setError(`${f.label}: sayı olmalı.`);
      if (f.kind === 'phone' && raw && !/^90\d{10}$/.test(raw)) return setError(`${f.label}: 90 ile başlayan 12 haneli numara girin.`);
      const deger = f.kind === 'number' ? Number(raw) : raw === '' ? null : raw;
      rows.push({ anahtar: f.key, deger });
    }
    setBusy(true);
    for (const r of rows) {
      const { error: e } = await supabase.from('app_settings').update({ deger: r.deger }).eq('anahtar', r.anahtar);
      if (e) {
        setBusy(false);
        return setError(e.message);
      }
    }
    setBusy(false);
    setError(null);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  if (!values) return <Loading />;
  return (
    <Screen>
      <Card>
        {FIELDS.map((f) => (
          <Field
            key={f.key}
            label={f.label}
            value={values[f.key] ?? ''}
            editable={canWrite}
            keyboardType={f.kind === 'time' ? 'numbers-and-punctuation' : 'number-pad'}
            onChangeText={(t) => setValues({ ...values, [f.key]: t })}
          />
        ))}
        <ErrorText>{error}</ErrorText>
        {canWrite ? <Button title={saved ? 'Kaydedildi' : 'Kaydet'} onPress={save} loading={busy} /> : <Muted>Bu ayarları değiştirme yetkiniz yok.</Muted>}
      </Card>
    </Screen>
  );
}
