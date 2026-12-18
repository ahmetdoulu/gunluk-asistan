import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Card, Chip, Columns, ErrorText, GradientCard, Loading, Muted, Row, Screen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { donemLabel, formatTL, termDates } from '@/lib/burs';
import { formatShortDate, fromISODate, paymentReminderDates, toISODate } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { colors, gradients } from '@/lib/theme';
import type { BursRun, BursTerm } from '@/lib/types';

interface RunInfo extends BursRun {
  odenen: number;
  toplam: number;
}

const DURUM_ETIKET = {
  baslamadi: 'Başlamadı',
  devam: 'Yarıda kaldı',
  tamam: 'Tamamlandı',
} as const;

export default function TermDetail() {
  const { termId } = useLocalSearchParams<{ termId: string }>();
  const { can } = useAuth();
  const canWrite = can('burs', true);
  const [term, setTerm] = useState<BursTerm | null>(null);
  const [scholarCount, setScholarCount] = useState(0);
  const [runs, setRuns] = useState<Record<string, RunInfo>>({});
  const [holidays, setHolidays] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [t, c, r, h] = await Promise.all([
      supabase.from('scholarship_terms').select('id, ad, baslangic_yili, aylik_tutar, karar_no, karar_tarihi, odeme_aylari, odeme_gunu, durum').eq('id', termId).single(),
      supabase.from('scholars').select('id', { count: 'exact', head: true }).eq('term_id', termId).eq('aktif', true),
      supabase.from('scholarship_runs').select('id, term_id, donem, planlanan_tarih, durum, tamamlandi_at, scholarship_payments(durum)').eq('term_id', termId),
      supabase.from('holidays').select('tarih').eq('is_kapali', true),
    ]);
    if (t.error) setError(t.error.message);
    if (t.data)
      setTerm({
        ...(t.data as BursTerm),
        aylik_tutar: Number(t.data.aylik_tutar),
      });
    setScholarCount(c.count ?? 0);
    const map: Record<string, RunInfo> = {};
    for (const run of (r.data as (BursRun & {
      scholarship_payments: { durum: string }[];
    })[]) ?? []) {
      map[run.donem] = {
        ...run,
        toplam: run.scholarship_payments.length,
        odenen: run.scholarship_payments.filter((p) => p.durum !== 'bekliyor').length,
      };
    }
    setRuns(map);
    setHolidays(new Set((h.data ?? []).map((x: { tarih: string }) => x.tarih)));
  }, [termId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function openRun(donem: string) {
    setBusy(donem);
    const { data, error: e } = await supabase.rpc('burs_start_run', {
      p_term_id: termId,
      p_donem: donem,
    });
    setBusy(null);
    if (e) return setError(e.message);
    router.push(`/burs/odeme/${data}`);
  }

  async function toggleClosed() {
    if (!term) return;
    const { error: e } = await supabase
      .from('scholarship_terms')
      .update({ durum: term.durum === 'aktif' ? 'kapali' : 'aktif' })
      .eq('id', term.id);
    if (e) return setError(e.message);
    load();
  }

  if (!term) return <Loading />;
  const today = toISODate(new Date());
  const dates = termDates(term);
  const nextIdx = dates.findIndex((d) => !runs[d.donem] || runs[d.donem].durum !== 'tamam');

  return (
    <Screen wide>
      <Stack.Screen options={{ title: term.ad }} />
      <Columns
        ratio={0.9}
        left={
          <View>
            <GradientCard colors={gradients.accent}>
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: '700',
                  color: 'rgba(255,255,255,0.85)',
                  letterSpacing: 1,
                }}
              >
                AYLIK TOPLAM
              </Text>
              <Text
                style={{
                  fontSize: 34,
                  fontWeight: '800',
                  color: '#fff',
                  letterSpacing: -1,
                  marginTop: 4,
                }}
              >
                {formatTL(term.aylik_tutar * scholarCount)}
              </Text>
              <Text
                style={{
                  fontSize: 14,
                  color: 'rgba(255,255,255,0.9)',
                  marginTop: 2,
                }}
              >{`${scholarCount} aktif bursiyer × ${formatTL(term.aylik_tutar)}`}</Text>
              <Text
                style={{
                  fontSize: 12.5,
                  color: 'rgba(255,255,255,0.8)',
                  marginTop: 10,
                }}
              >
                {`Karar ${term.karar_no}, ${formatShortDate(fromISODate(term.karar_tarihi))}${term.durum === 'kapali' ? ' · Bu dönem kapalı' : ''}`}
              </Text>
            </GradientCard>
            <ErrorText>{error}</ErrorText>

            <SectionTitle>Bursiyerler</SectionTitle>
            <Row
              title="Bursiyer listesi"
              subtitle="Ad soyad ve IBAN, tek tek ekleme ve düzenleme"
              badge={String(scholarCount)}
              badgeColor={colors.burs}
              onPress={() => router.push(`/burs/${termId}/bursiyerler`)}
            />
            {canWrite ? (
              <Row title="Toplu ekle" subtitle="Excel dosyası veya yapıştırma ile" icon={Plus} badgeColor={colors.burs} onPress={() => router.push(`/burs/${termId}/toplu`)} />
            ) : null}

            {canWrite ? <Button title={term.durum === 'aktif' ? 'Dönemi kapat' : 'Dönemi yeniden aç'} variant="secondary" onPress={toggleClosed} /> : null}
          </View>
        }
        right={
          <View>
            <SectionTitle>Ödeme takvimi</SectionTitle>
            {dates.map((d, i) => {
              const run = runs[d.donem];
              const reminders = paymentReminderDates(d.yil, d.ay, term.odeme_gunu, holidays);
              const early = reminders.length > 1 ? ` (hatırlatma ${formatShortDate(reminders[0])})` : '';
              const status = run ? `${DURUM_ETIKET[run.durum]} · ${run.odenen}/${run.toplam}` : toISODate(d.planlanan) < today ? 'Kayıt yok' : 'Bekliyor';
              const isNext = i === nextIdx && term.durum === 'aktif';
              return (
                <Card
                  key={d.donem}
                  style={
                    isNext
                      ? {
                          borderColor: colors.primary,
                          backgroundColor: colors.cardHigh,
                        }
                      : undefined
                  }
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 15.5,
                          fontWeight: '700',
                          color: colors.text,
                        }}
                      >
                        {donemLabel(d.donem)}
                      </Text>
                      <Muted>{`${formatShortDate(d.planlanan)}${early}`}</Muted>
                    </View>
                    <Chip label={status} color={run?.durum === 'tamam' ? colors.success : run?.durum === 'devam' ? colors.warn : isNext ? colors.primaryLight : colors.faint} />
                  </View>
                  {canWrite && (isNext || run?.durum === 'devam') ? (
                    <Button
                      title={run?.durum === 'devam' ? 'Kaldığım yerden devam et' : 'Ödeme gününü başlat'}
                      onPress={() => openRun(d.donem)}
                      loading={busy === d.donem}
                      disabled={scholarCount === 0}
                    />
                  ) : run ? (
                    <Button title="Kayıtları gör" variant="secondary" onPress={() => router.push(`/burs/odeme/${run.id}`)} />
                  ) : null}
                </Card>
              );
            })}
          </View>
        }
      />
    </Screen>
  );
}
