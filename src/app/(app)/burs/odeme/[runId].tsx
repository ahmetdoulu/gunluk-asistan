import * as Clipboard from 'expo-clipboard';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, Copy, Info, List, Undo2 } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Chip, Columns, ErrorText, Grid, Loading, Muted, Screen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { donemLabel, formatTL } from '@/lib/burs';
import { formatIban } from '@/lib/iban';
import { useLayout } from '@/lib/layout';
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

const ETIKET: Record<BursPaymentStatus, string> = {
  bekliyor: 'Bekliyor',
  odendi: 'Ödendi',
  atlandi: 'Atlandı',
};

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
  const { wide } = useLayout();

  const load = useCallback(async () => {
    const [r, p] = await Promise.all([
      supabase.from('scholarship_runs').select('id, term_id, donem, planlanan_tarih, durum, tamamlandi_at').eq('id', runId).single(),
      supabase.from('scholarship_payments').select('id, tutar, durum, odendi_at, scholar:scholars(ad_soyad, iban, sira_no)').eq('run_id', runId),
    ]);
    if (r.error || p.error) setError((r.error ?? p.error)!.message);
    setRun(r.data as BursRun);
    const list = ((p.data as unknown as Item[]) ?? []).map((x) => ({ ...x, tutar: Number(x.tutar) })).sort((a, b) => a.scholar.sira_no - b.scholar.sira_no);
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
    const next = (items ?? []).map((x) =>
      x.id === item.id
        ? {
            ...x,
            durum,
            odendi_at: durum === 'odendi' ? new Date().toISOString() : null,
          }
        : x,
    );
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
      <Screen wide>
        <Stack.Screen options={{ title }} />
        <Card>
          <Text style={s.summaryTitle}>{stats.bekliyor === 0 ? 'Bu ayın ödemeleri tamamlandı' : `${stats.bekliyor} ödeme bekliyor`}</Text>
          <Muted>{`${stats.odendi} ödendi · ${stats.atlandi} atlandı · toplam ödenen ${formatTL(stats.toplamOdenen)}`}</Muted>
          {stats.bekliyor > 0 && canWrite ? <Button title="Sıradakine geç" icon={ChevronRight} onPress={() => setListMode(false)} /> : null}
        </Card>
        <SectionTitle>Tüm kayıtlar</SectionTitle>
        <Grid>
          {items.map((x, i) => (
            <Pressable
              key={x.id}
              onPress={
                canWrite
                  ? () => {
                      setIndex(i);
                      setListMode(false);
                    }
                  : undefined
              }
            >
              <Card>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <Text
                    style={{
                      width: 28,
                      color: colors.faint,
                      fontWeight: '700',
                    }}
                  >
                    {x.scholar.sira_no}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', color: colors.text }}>{x.scholar.ad_soyad}</Text>
                    <Text style={{ fontSize: 12, color: colors.muted }}>{formatIban(x.scholar.iban)}</Text>
                  </View>
                  <Chip label={ETIKET[x.durum]} color={x.durum === 'odendi' ? colors.success : x.durum === 'atlandi' ? colors.warn : colors.faint} />
                </View>
              </Card>
            </Pressable>
          ))}
        </Grid>
      </Screen>
    );
  }

  const item = items[index];
  const done = stats.odendi + stats.atlandi;
  const kalan = items.filter((x) => x.durum === 'bekliyor').reduce((sum, x) => sum + x.tutar, 0);
  const upcoming = items.filter((x, i) => i > index && x.durum === 'bekliyor').slice(0, 5);
  return (
    <Screen wide>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <Pressable onPress={() => setListMode(true)} hitSlop={10} accessibilityLabel="Listeyi göster" style={s.headerBtn}>
              <List color={colors.text} size={20} />
            </Pressable>
          ),
        }}
      />
      <View style={s.progressRow}>
        <Text style={s.progressText}>{`${done} / ${stats.toplam} işlendi`}</Text>
        <Text style={s.progressText}>{`${formatTL(kalan)} kaldı`}</Text>
      </View>
      <View style={s.segments}>
        {items.map((x, i) => (
          <View
            key={x.id}
            style={[
              s.segment,
              {
                backgroundColor: i === index ? colors.ogrenci : x.durum === 'odendi' ? colors.primary : x.durum === 'atlandi' ? colors.warn : colors.border,
              },
            ]}
          />
        ))}
      </View>

      <Columns
        ratio={1.25}
        left={
          <Card
            style={{
              padding: wide ? 28 : 20,
              borderRadius: 24,
              backgroundColor: colors.cardHigh,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Chip label={`Sıra ${item.scholar.sira_no}`} color={colors.primaryLight} />
              <Text style={s.copyHint}>Dokun = kopyala</Text>
            </View>
            <Pressable onPress={() => copy('ad', item.scholar.ad_soyad)}>
              <Text style={s.name}>{item.scholar.ad_soyad}</Text>
              {copied === 'ad' ? <Chip label="Ad soyad kopyalandı" color={colors.success} icon={Check} /> : null}
            </Pressable>

            <Pressable onPress={() => copy('iban', item.scholar.iban)} style={({ pressed }) => [s.ibanBox, { opacity: pressed ? 0.7 : 1 }]}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Text style={s.label}>IBAN</Text>
                {copied === 'iban' ? <Chip label="Kopyalandı" color={colors.success} icon={Check} /> : <Copy color={colors.faint} size={18} />}
              </View>
              <Text style={s.iban}>{formatIban(item.scholar.iban)}</Text>
            </Pressable>

            <Pressable onPress={() => copy('tutar', String(item.tutar))} style={{ marginTop: 18 }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Text style={s.label}>TUTAR</Text>
                {copied === 'tutar' ? <Chip label="Kopyalandı" color={colors.success} icon={Check} /> : null}
              </View>
              <Text style={s.amount}>{formatTL(item.tutar)}</Text>
            </Pressable>

            {item.durum !== 'bekliyor' ? (
              <View style={{ marginTop: 10 }}>
                <Chip label={`Durum: ${ETIKET[item.durum]}`} color={item.durum === 'odendi' ? colors.success : colors.warn} />
              </View>
            ) : null}
          </Card>
        }
        right={
          <View>
            <ErrorText>{error}</ErrorText>
            {canWrite && item.durum === 'bekliyor' ? (
              <Button title="Ödendi, sıradakine geç" variant="success" icon={Check} large onPress={() => setStatus(item, 'odendi', true)} loading={busy} />
            ) : null}
            {canWrite && item.durum !== 'bekliyor' ? (
              <Button title="Geri al (bekliyor yap)" variant="secondary" icon={Undo2} onPress={() => setStatus(item, 'bekliyor', false)} disabled={busy} />
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button title="Önceki" icon={ChevronLeft} variant="secondary" onPress={() => setIndex(Math.max(0, index - 1))} disabled={index === 0} />
              </View>
              {canWrite && item.durum === 'bekliyor' ? (
                <View style={{ flex: 1 }}>
                  <Button title="Bu ay atla" variant="secondary" onPress={() => setStatus(item, 'atlandi', true)} disabled={busy} />
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Button
                  title="Sonraki"
                  icon={ChevronRight}
                  variant="secondary"
                  onPress={() => setIndex(Math.min(items.length - 1, index + 1))}
                  disabled={index === items.length - 1}
                />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <Info color={colors.faint} size={16} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Muted>Ödemeyi banka uygulamanızdan yapın; bu ekran sadece kayıt tutar. Uygulamayı kapatırsanız bir sonraki açılışta kaldığınız öğrenciden devam eder.</Muted>
              </View>
            </View>
            {wide && upcoming.length ? (
              <>
                <SectionTitle>Sıradakiler</SectionTitle>
                {upcoming.map((x) => (
                  <View key={x.id} style={s.nextRow}>
                    <Text style={s.nextNo}>{x.scholar.sira_no}</Text>
                    <Text style={s.nextName} numberOfLines={1}>
                      {x.scholar.ad_soyad}
                    </Text>
                    <Text style={s.nextAmount}>{formatTL(x.tutar)}</Text>
                  </View>
                ))}
              </>
            ) : null}
          </View>
        }
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginHorizontal: 4,
  },
  progressText: { color: colors.muted, fontWeight: '600', fontSize: 13 },
  segments: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 18,
    marginHorizontal: 4,
  },
  segment: { flex: 1, height: 8, borderRadius: 4 },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
    letterSpacing: 1,
  },
  name: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.6,
    marginTop: 14,
    marginBottom: 6,
  },
  copyHint: { fontSize: 12.5, color: colors.faint },
  ibanBox: {
    backgroundColor: colors.inset,
    borderRadius: 18,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  iban: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums'],
    marginTop: 8,
    lineHeight: 30,
  },
  amount: {
    fontSize: 44,
    fontWeight: '800',
    color: colors.primaryLight,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 6,
  },
  nextNo: { width: 24, color: colors.faint, fontWeight: '700' },
  nextName: { flex: 1, color: colors.text, fontWeight: '600', fontSize: 15 },
  nextAmount: { color: colors.muted, fontWeight: '600' },
  summaryTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 4,
  },
});
