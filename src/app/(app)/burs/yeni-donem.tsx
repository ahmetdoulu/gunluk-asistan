import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { Button, Card, ErrorText, Field, Muted, Screen } from '@/components/ui';
import { DEFAULT_AYLAR, formatTL, suggestedTermName, termDates } from '@/lib/burs';
import { formatShortDate, fromISODate } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

export default function YeniDonem() {
  const now = new Date();
  const defaultYear = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  const [yil, setYil] = useState(String(defaultYear));
  const [ad, setAd] = useState(suggestedTermName(defaultYear));
  const [tutar, setTutar] = useState('');
  const [kararNo, setKararNo] = useState('');
  const [kararTarihi, setKararTarihi] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const year = Number(yil);
  const amount = Number(tutar.replace(/\./g, '').replace(',', '.'));
  const preview = Number.isInteger(year) && year > 2020 ? termDates({ baslangic_yili: year, odeme_aylari: DEFAULT_AYLAR, odeme_gunu: 10 }) : [];

  async function save() {
    if (!Number.isInteger(year) || year < 2020) return setError('Başlangıç yılını girin (örn. 2026).');
    if (!ad.trim()) return setError('Dönem adı gerekli.');
    if (!(amount > 0)) return setError('Aylık tutarı girin (örn. 2500).');
    if (!kararNo.trim()) return setError('Yönetim kurulu karar numarasını girin.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(kararTarihi) || Number.isNaN(fromISODate(kararTarihi).getTime())) return setError('Karar tarihi YYYY-AA-GG biçiminde olmalı.');
    setBusy(true);
    const { data, error: e } = await supabase
      .from('scholarship_terms')
      .insert({ ad: ad.trim(), baslangic_yili: year, aylik_tutar: amount, karar_no: kararNo.trim(), karar_tarihi: kararTarihi })
      .select('id')
      .single();
    setBusy(false);
    if (e) return setError(e.code === '23505' ? `${year} yılı için zaten bir dönem var.` : e.message);
    router.replace(`/burs/${data.id}`);
  }

  return (
    <Screen>
      <Card>
        <Field label="Başlangıç yılı" value={yil} keyboardType="number-pad" onChangeText={(v) => { setYil(v); if (/^\d{4}$/.test(v)) setAd(suggestedTermName(Number(v))); }} />
        <Field label="Dönem adı" value={ad} onChangeText={setAd} />
        <Field label="Aylık tutar (TL, herkese aynı)" value={tutar} onChangeText={setTutar} keyboardType="decimal-pad" placeholder="2500" />
        <Field label="Yönetim kurulu karar no" value={kararNo} onChangeText={setKararNo} placeholder="2026/14" />
        <Field label="Karar tarihi (YYYY-AA-GG)" value={kararTarihi} onChangeText={setKararTarihi} placeholder="2026-09-20" keyboardType="numbers-and-punctuation" />
        <Text style={{ fontSize: 13, color: colors.muted, marginBottom: 4 }}>{"Ödeme takvimi (her ayın 10'u)"}</Text>
        <Muted>{preview.map((d) => formatShortDate(d.planlanan)).join(' · ') || '-'}</Muted>
        {amount > 0 ? <Muted>{`Kişi başı yıllık: ${formatTL(amount * preview.length)}`}</Muted> : null}
        <ErrorText>{error}</ErrorText>
        <Button title="Dönemi aç" onPress={save} loading={busy} />
      </Card>
    </Screen>
  );
}
