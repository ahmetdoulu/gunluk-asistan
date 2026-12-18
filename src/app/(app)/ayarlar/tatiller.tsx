import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { Button, Card, ErrorText, Field, Loading, Muted, Row, Screen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatShortDate, fromISODate } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import type { Holiday } from '@/lib/types';

// Tarihi sabit resmi tatiller. Dini bayramlar her yıl değiştiği için elle eklenir.
const SABIT_TATILLER: [string, string][] = [
  ['01-01', 'Yılbaşı'],
  ['04-23', 'Ulusal Egemenlik ve Çocuk Bayramı'],
  ['05-01', 'Emek ve Dayanışma Günü'],
  ['05-19', 'Atatürk\'ü Anma, Gençlik ve Spor Bayramı'],
  ['07-15', 'Demokrasi ve Millî Birlik Günü'],
  ['08-30', 'Zafer Bayramı'],
  ['10-29', 'Cumhuriyet Bayramı'],
];

export default function Tatiller() {
  const { can } = useAuth();
  const canWrite = can('ayarlar', true);
  const [items, setItems] = useState<Holiday[] | null>(null);
  const [tarih, setTarih] = useState('');
  const [ad, setAd] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const year = new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0);

  const load = useCallback(async () => {
    const today = new Date().toISOString().slice(0, 10);
    const { data, error: e } = await supabase.from('holidays').select('id, tarih, ad, okul_kapali, is_kapali').gte('tarih', today).order('tarih');
    if (e) setError(e.message);
    setItems((data as Holiday[]) ?? []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function add() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih) || Number.isNaN(fromISODate(tarih).getTime())) return setError('Tarih YYYY-AA-GG biçiminde olmalı (örn. 2027-03-20).');
    if (!ad.trim()) return setError('Tatil adı gerekli.');
    setBusy(true);
    const { error: e } = await supabase.from('holidays').insert({ tarih, ad: ad.trim() });
    setBusy(false);
    if (e) return setError(e.code === '23505' ? 'Bu tarih zaten ekli.' : e.message);
    setTarih('');
    setAd('');
    setError(null);
    load();
  }

  async function addFixed() {
    setBusy(true);
    const rows = SABIT_TATILLER.map(([md, name]) => ({ tarih: `${year}-${md}`, ad: name }));
    const { error: e } = await supabase.from('holidays').upsert(rows, { onConflict: 'tarih', ignoreDuplicates: true });
    setBusy(false);
    if (e) return setError(e.message);
    load();
  }

  async function remove(id: string) {
    const { error: e } = await supabase.from('holidays').delete().eq('id', id);
    if (e) return setError(e.message);
    load();
  }

  if (!items) return <Loading />;
  return (
    <Screen>
      <Muted>Burada eklenen günlerde öğrenci servisi kapalı sayılır ve ödeme günü hatırlatmaları bir önceki iş gününe kayar.</Muted>
      <SectionTitle>Yaklaşan tatiller</SectionTitle>
      {items.length === 0 ? <Muted>Kayıtlı tatil yok.</Muted> : null}
      {items.map((h) => (
        <Row
          key={h.id}
          title={formatShortDate(fromISODate(h.tarih))}
          subtitle={h.ad}
          onPress={canWrite ? () => remove(h.id) : undefined}
          right={canWrite ? <Muted>Sil</Muted> : undefined}
        />
      ))}
      {canWrite ? (
        <>
          <SectionTitle>Ekle</SectionTitle>
          <Card>
            <Field label="Tarih (YYYY-AA-GG)" value={tarih} onChangeText={setTarih} placeholder="2027-03-20" keyboardType="numbers-and-punctuation" />
            <Field label="Ad" value={ad} onChangeText={setAd} placeholder="Ramazan Bayramı" />
            <ErrorText>{error}</ErrorText>
            <Button title="Tatil ekle" onPress={add} loading={busy} />
            <Button title={`${year} sabit resmi tatillerini ekle`} variant="secondary" onPress={addFixed} disabled={busy} />
            <Muted>Ramazan ve Kurban Bayramı tarihleri her yıl değişir; onları yukarıdan elle ekleyin.</Muted>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
