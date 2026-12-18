import { router, useFocusEffect } from 'expo-router';
import { UserRound } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { OgrenciToday } from '@/components/OgrenciToday';
import { Button, Card, ErrorText, Grid, Loading, Muted, Screen, SectionTitle, Segmented } from '@/components/ui';
import { useLayout } from '@/lib/layout';
import { useAuth } from '@/lib/auth';
import { formatShortDate, toISODate } from '@/lib/dates';
import { fetchStudentData, fetchTodayLogs, nextDays, planFor, scheduleSchoolReminders, setDuty, type DayPlan, type TripLog } from '@/lib/ogrenci';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { DutyOwner, Student, StudentDay } from '@/lib/types';

const OWNERS: { value: DutyOwner; label: string; color: string }[] = [
  { value: 'ben', label: 'Ben', color: colors.ogrenci },
  { value: 'baska', label: 'Başkası', color: colors.servis },
  { value: 'yok', label: 'Yok', color: colors.muted },
];

function OwnerChips({ value, onChange, disabled }: { value: DutyOwner; onChange: (v: DutyOwner) => void; disabled?: boolean }) {
  return <Segmented value={value} options={OWNERS} onChange={onChange} disabled={disabled} />;
}

export default function OgrenciHome() {
  const { can } = useAuth();
  const canWrite = can('ogrenci', true);
  const [students, setStudents] = useState<Student[] | null>(null);
  const [days, setDays] = useState<StudentDay[]>([]);
  const [holidays, setHolidays] = useState<Map<string, string>>(new Map());
  const [logs, setLogs] = useState<Map<string, TripLog>>(new Map());
  const [saat, setSaat] = useState({
    baslangic: '09:00',
    cikis: '16:15',
    once: 30,
  });
  const [error, setError] = useState<string | null>(null);
  const { tablet } = useLayout();

  const dates = nextDays(14);

  const load = useCallback(async () => {
    const range = nextDays(14);
    const [data, l, st] = await Promise.all([
      fetchStudentData(range[0], range[range.length - 1]),
      fetchTodayLogs(toISODate(new Date())),
      supabase.from('app_settings').select('anahtar, deger').in('anahtar', ['okul_baslangic_saati', 'okul_cikis_saati', 'okul_hatirlatma_dk']),
    ]);
    setStudents(data.students);
    setDays(data.days);
    setHolidays(data.holidays);
    setLogs(l);
    setError(data.error);
    const m = new Map(((st.data as { anahtar: string; deger: unknown }[]) ?? []).map((r) => [r.anahtar, r.deger]));
    const s = {
      baslangic: String(m.get('okul_baslangic_saati') ?? '09:00'),
      cikis: String(m.get('okul_cikis_saati') ?? '16:15'),
      once: Number(m.get('okul_hatirlatma_dk') ?? 30),
    };
    setSaat(s);
    scheduleSchoolReminders(data.students, data.days, data.holidays, s.cikis, s.once).catch((e) => console.warn('Okul hatırlatması kurulamadı', e));
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function change(s: Student, plan: DayPlan, field: 'sabah' | 'aksam', v: DutyOwner) {
    const { error: e } = await setDuty(s.id, plan.tarih, field, v, plan);
    if (e) return setError(e.message);
    load();
  }

  if (!students) return <Loading />;

  if (students.length === 0) {
    return (
      <Screen>
        <Muted>Henüz öğrenci bilgisi girilmedi.</Muted>
        {canWrite ? <Button title="Öğrenci bilgilerini gir" onPress={() => router.push('/ogrenci/bilgiler')} /> : null}
      </Screen>
    );
  }

  return (
    <Screen wide>
      <ErrorText>{error}</ErrorText>
      {students.map((s) => {
        const map = new Map(days.filter((d) => d.student_id === s.id).map((d) => [d.tarih, d]));
        const today = planFor(dates[0], map, holidays);
        return (
          <View key={s.id}>
            <SectionTitle>Bugün</SectionTitle>
            <OgrenciToday sideBySide={tablet} student={s} plan={today} logs={logs} okulBaslangic={saat.baslangic} okulCikis={saat.cikis} canWrite={canWrite} onChange={load} />

            <SectionTitle>Önümüzdeki 2 hafta</SectionTitle>
            <Muted>{`Kim götürüyor? Varsayılan "Ben". Akşamı "Ben" olan günlerde okul çıkışından ${saat.once} dk önce hatırlatma gelir.`}</Muted>
            <Grid>
              {dates.map((d) => {
                const plan = planFor(d, map, holidays);
                if (plan.kapali && !plan.tatilAdi) return null; // hafta sonlarını gösterme
                return (
                  <Card key={plan.tarih} style={plan.kapali ? { opacity: 0.55 } : undefined}>
                    <Text
                      style={{
                        fontWeight: '700',
                        fontSize: 15,
                        color: colors.text,
                        marginBottom: 10,
                      }}
                    >
                      {formatShortDate(d)}
                    </Text>
                    {plan.kapali ? (
                      <Muted>{`Okul kapalı: ${plan.tatilAdi}`}</Muted>
                    ) : (
                      <>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: 8,
                          }}
                        >
                          <Text
                            style={{
                              color: colors.muted,
                              width: 60,
                              fontWeight: '600',
                            }}
                          >
                            Sabah
                          </Text>
                          <OwnerChips value={plan.sabah} onChange={(v) => change(s, plan, 'sabah', v)} disabled={!canWrite} />
                        </View>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}
                        >
                          <Text
                            style={{
                              color: colors.muted,
                              width: 60,
                              fontWeight: '600',
                            }}
                          >
                            Akşam
                          </Text>
                          <OwnerChips value={plan.aksam} onChange={(v) => change(s, plan, 'aksam', v)} disabled={!canWrite} />
                        </View>
                      </>
                    )}
                  </Card>
                );
              })}
            </Grid>
          </View>
        );
      })}
      {canWrite ? <Button title="Öğrenci bilgileri" icon={UserRound} variant="secondary" onPress={() => router.push('/ogrenci/bilgiler')} /> : null}
    </Screen>
  );
}
