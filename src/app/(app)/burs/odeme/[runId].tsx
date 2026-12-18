import * as Clipboard from 'expo-clipboard';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card, ErrorText, Loading, Muted, Screen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { donemLabel, formatTL } from '@/lib/burs';
import { formatIban } from '@/lib/iban';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { BursPaymentStatus, BursRun } from '@/lib/types';

interface Item {
  id: string;
  tutar: number;
  durum: BursPaymentStatus;
  odendi_at: string | null;
  scholar: { ad_soyad: string; iban: string; sira_no: number };
}

const ETIKET: Record<BursPaymentStatus, string> = { bekliyor: 'Bekliyor', odendi: 'Ödendi', atlandi: 'Atlandı' };

export default function OdemeEkrani() {
  const { runId } = useLocalSearchParams<{ runId: string }>();
  const { can } = useAuth();
  const canWrite = can('burs', true);
  const [run, setRun] = useState<BursRun | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [index, setIndex] = useState(0);
  const [listMode, setListMode] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [r, p] = await Promise.all([
      supabase.from('scholarship_runs').select('id, term_id, donem, planlanan_tarih, durum, tamamlandi_at').eq('id', runId).single(),
      supabase.from('scholarship_payments').select('id, tutar, durum, odendi_at, scholar:scholars(ad_soyad, iban, sira_no)').eq('run_id', runId),
    ]);
    if (r.error || p.error) setError((r.error ?? p.error)!.message);
    setRun(r.data as BursRun);
    const list = ((p.data as unknown as Item[]) ?? [])
      .map((x) => ({ ...x, tutar: Number(x.tutar) }))
      .sort((a, b) => a.scholar.sira_no - b.scholar.sira_no);
    setItems(list);
    // Kaldığı yerden devam: ilk bekleyen öğrenci.
    const first = list.findIndex((x) => x.durum === 'bekliyor');
    setIndex(first === -1 ? 0 : first);
    if (first === -1 && list.length) setListMode(true);
  }, [runId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const stats = useMemo(() => {
    const l = items ?? [];
    const odendi = l.filter((x) => x.durum === 'odendi');
    return {
      odendi: odendi.length,
      atlandi: l.filter((x) => x.durum === 'atlandi').length,
      bekliyor: l.filter((x) => x.durum === 'bekliyor').length,
      toplamOdenen: odendi.reduce((s, x) => s + x.tutar, 0),
      toplam: l.length,
    };
  }, [items]);

  async function copy(label: string, value: string) {
    await Clipboard.setStringAsync(value);
    setCopied(label);
    setTimeout(() => setCopied(null), 1500);
  }

  async function setStatus(item: Item, durum: BursPaymentStatus, advance: boolean) {
    setBusy(true);
    const { error: e } = await supabase.from('scholarship_payments').update({ durum }).eq('id', item.id);
    setBusy(false);
    if (e) return setError(e.message);
    setError(null);
    const next = (items ?? []).map((x) => (x.id === item.id ? { ...x, durum, odendi_at: durum === 'odendi' ? new Date().toISOString() : null } : x));
    setItems(next);
    if (advance) {
      const after = next.findIndex((x, i) => i > index && x.durum === 'bekliyor');
      const any = next.findIndex((x) => x.durum === 'bekliyor');
      if (after !== -1) setIndex(after);
      else if (any !== -1) setIndex(any);
      else setListMode(true);
    }
  }

  if (!items || !run) return <Loading />;
  const title = `${donemLabel(run.donem)} bursu`;

  if (listMode || items.length === 0) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <Card>
          <Text style={s.summaryTitle}>{stats.bekliyor === 0 ? 'Bu ayın ödemeleri tamamlandı' : `${stats.bekliyor} ödeme bekliyor`}</Text>
          <Muted>{`${stats.odendi} ödendi · ${stats.atlandi} atlandı · toplam ödenen ${formatTL(stats.toplamOdenen)}`}</Muted>
          {stats.bekliyor > 0 && canWrite ? <Button title="Sıradakine geç" onPress={() => setListMode(false)} /> : null}
        </Card>
        <SectionTitle>Tüm kayıtlar</SectionTitle>
        {items.map((x, i) => (
          <Pressable key={x.id} onPress={canWrite ? () => { setIndex(i); setListMode(false); } : undefined}>
            <Card warn={x.durum === 'atlandi'}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ width: 28, color: colors.muted }}>{x.scholar.sira_no}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: colors.text }}>{x.scholar.ad_soyad}</Text>
                  <Text style={{ fontSize: 12, color: colors.muted }}>{formatIban(x.scholar.iban)}</Text>
                </View>
                <Text style={{ fontWeight: '700', color: x.durum === 'odendi' ? colors.primaryLight : x.durum === 'atlandi' ? colors.aile : colors.muted }}>{ETIKET[x.durum]}</Text>
              </View>
            </Card>
          </Pressable>
        ))}
      </Screen>
    );
  }

  const item = items[index];
  const done = stats.odendi + stats.atlandi;
  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      <View style={s.progressRow}>
        <Text style={s.progressText}>{`${done} / ${stats.toplam} işlendi`}</Text>
        <Pressable onPress={() => setListMode(true)}>
          <Text style={{ color: colors.servis, fontWeight: '700' }}>Liste</Text>
        </Pressable>
      </View>
      <View style={s.progressBar}>
        <View style={[s.progressFill, { width: `${stats.toplam ? (done / stats.toplam) * 100 : 0}%` }]} />
      </View>

      <Card style={{ padding: 18 }}>
        <Text style={s.order}>{`Sıra ${item.scholar.sira_no}`}</Text>
        <Pressable onPress={() => copy('ad', item.scholar.ad_soyad)}>
          <Text style={s.name}>{item.scholar.ad_soyad}</Text>
          <Text style={s.copyHint}>{copied === 'ad' ? 'Ad soyad kopyalandı' : 'Ad soyadı kopyalamak için dokunun'}</Text>
        </Pressable>

        <Pressable onPress={() => copy('iban', item.scholar.iban)} style={({ pressed }) => [s.ibanBox, { opacity: pressed ? 0.7 : 1 }]}>
          <Text style={s.iban}>{formatIban(item.scholar.iban)}</Text>
          <Text style={s.ibanCopy}>{copied === 'iban' ? '✓ IBAN kopyalandı' : 'IBAN\'ı kopyalamak için dokunun'}</Text>
        </Pressable>

        <Pressable onPress={() => copy('tutar', String(item.tutar))}>
          <Text style={s.amount}>{formatTL(item.tutar)}</Text>
          <Text style={s.copyHint}>{copied === 'tutar' ? 'Tutar kopyalandı' : 'Tutarı kopyalamak için dokunun'}</Text>
        </Pressable>

        {item.durum !== 'bekliyor' ? <Text style={s.state}>{`Durum: ${ETIKET[item.durum]}`}</Text> : null}
      </Card>

      <ErrorText>{error}</ErrorText>
      {canWrite && item.durum === 'bekliyor' ? (
        <>
          <Button title="Ödendi, sıradakine geç" onPress={() => setStatus(item, 'odendi', true)} loading={busy} />
          <Button title="Bu ay atla" variant="secondary" onPress={() => setStatus(item, 'atlandi', true)} disabled={busy} />
        </>
      ) : null}
      {canWrite && item.durum !== 'bekliyor' ? (
        <Button title="Geri al (bekliyor yap)" variant="secondary" onPress={() => setStatus(item, 'bekliyor', false)} disabled={busy} />
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button title="‹ Önceki" variant="secondary" onPress={() => setIndex(Math.max(0, index - 1))} disabled={index === 0} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Sonraki ›" variant="secondary" onPress={() => setIndex(Math.min(items.length - 1, index + 1))} disabled={index === items.length - 1} />
        </View>
      </View>
      <Muted>Ödemeyi banka uygulamanızdan yapın; bu ekran sadece kayıt tutar. Uygulamayı kapatırsanız bir sonraki açılışta kaldığınız öğrenciden devam eder.</Muted>
    </Screen>
  );
}

const s = StyleSheet.create({
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  progressText: { color: colors.muted, fontWeight: '700' },
  progressBar: { height: 8, backgroundColor: colors.border, borderRadius: 4, overflow: 'hidden', marginBottom: 12 },
  progressFill: { height: 8, backgroundColor: colors.burs },
  order: { color: colors.muted, fontSize: 13, marginBottom: 4 },
  name: { fontSize: 26, fontWeight: '800', color: colors.text },
  copyHint: { fontSize: 12, color: colors.muted, marginBottom: 14 },
  ibanBox: { backgroundColor: '#f3f0ff', borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#ddd6fe' },
  iban: { fontSize: 21, fontWeight: '700', color: colors.text, letterSpacing: 0.5, fontVariant: ['tabular-nums'] },
  ibanCopy: { fontSize: 13, color: colors.burs, fontWeight: '700', marginTop: 6 },
  amount: { fontSize: 28, fontWeight: '800', color: colors.primary },
  state: { fontSize: 15, fontWeight: '700', color: colors.aile, marginTop: 4 },
  summaryTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: 4 },
});
