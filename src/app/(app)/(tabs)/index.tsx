import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { Bell, Bus, Settings } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OgrenciToday } from '@/components/OgrenciToday';
import { Columns, GradientCard, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { fetchActiveTerms, formatTL, nextTermDate, scheduleBursReminders } from '@/lib/burs';
import { formatLongDate, formatShortDate, greeting, paymentReminderDates, toISODate } from '@/lib/dates';
import { useLayout } from '@/lib/layout';
import { MODULES } from '@/lib/modules';
import { fetchStudentData, fetchTodayLogs, planFor, type DayPlan, type TripLog } from '@/lib/ogrenci';
import { supabase } from '@/lib/supabase';
import { colors, gradients } from '@/lib/theme';
import type { Student } from '@/lib/types';

interface Upcoming {
  key: string;
  title: string;
  subtitle: string;
  total: number;
  due: Date;
  reminders: Date[];
  href: string;
}

export default function Today() {
  const { profile, can } = useAuth();
  const [now, setNow] = useState(new Date());
  const [refreshing, setRefreshing] = useState(false);
  const [upcoming, setUpcoming] = useState<Upcoming[]>([]);
  const canBurs = can('burs');
  const canOgrenci = can('ogrenci');
  const [ogrenci, setOgrenci] = useState<{ s: Student; plan: DayPlan }[]>([]);
  const [logs, setLogs] = useState<Map<string, TripLog>>(new Map());
  const [okul, setOkul] = useState({ baslangic: '09:00', cikis: '16:15' });

  const load = useCallback(async () => {
    const { data } = await supabase.from('holidays').select('tarih').eq('is_kapali', true);
    const hs = new Set((data ?? []).map((h: { tarih: string }) => h.tarih));
    const today = new Date();
    setNow(today);
    const list: Upcoming[] = [];
    if (canBurs) {
      const terms = await fetchActiveTerms();
      for (const t of terms) {
        const n = nextTermDate(t, today);
        if (!n) continue;
        const { count } = await supabase.from('scholars').select('id', { count: 'exact', head: true }).eq('term_id', t.id).eq('aktif', true);
        list.push({
          key: t.id,
          title: 'Burs ödemesi',
          subtitle: `${formatShortDate(n.planlanan)} · ${count ?? 0} bursiyer × ${formatTL(t.aylik_tutar)}`,
          total: (count ?? 0) * t.aylik_tutar,
          due: n.planlanan,
          reminders: paymentReminderDates(n.yil, n.ay, t.odeme_gunu, hs),
          href: `/burs/${t.id}`,
        });
      }
      scheduleBursReminders(terms, hs).catch((e) => console.warn('Hatırlatma kurulamadı', e));
    }
    setUpcoming(list.sort((a, b) => a.due.getTime() - b.due.getTime()));

    if (canOgrenci) {
      const [d, l, st] = await Promise.all([
        fetchStudentData(today, today),
        fetchTodayLogs(toISODate(today)),
        supabase.from('app_settings').select('anahtar, deger').in('anahtar', ['okul_baslangic_saati', 'okul_cikis_saati']),
      ]);
      setOgrenci(
        d.students.map((st2) => ({
          s: st2,
          plan: planFor(today, new Map(d.days.filter((x) => x.student_id === st2.id).map((x) => [x.tarih, x])), d.holidays),
        })),
      );
      setLogs(l);
      const m = new Map(((st.data as { anahtar: string; deger: unknown }[]) ?? []).map((r) => [r.anahtar, String(r.deger)]));
      setOkul({
        baslangic: m.get('okul_baslangic_saati') ?? '09:00',
        cikis: m.get('okul_cikis_saati') ?? '16:15',
      });
    }
  }, [canBurs, canOgrenci]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const modules = MODULES.filter((m) => can(m.modul));
  const { wide, tablet, maxWidth } = useLayout();
  const firstName = profile?.ad_soyad ? `, ${profile.ad_soyad.split(' ')[0]}` : '';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            tintColor={colors.muted}
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={[s.body, { maxWidth }]}>
          <View style={s.header}>
            <View style={{ flex: 1 }}>
              <Text style={s.date}>{formatLongDate(now).toLocaleUpperCase('tr-TR')}</Text>
              <Text style={s.hello}>{`${greeting(now)}${firstName}`}</Text>
            </View>
            {can('ayarlar') ? (
              <Pressable onPress={() => router.push('/ayarlar')} style={s.round} accessibilityLabel="Ayarlar">
                <Settings color={colors.text} size={20} />
              </Pressable>
            ) : null}
          </View>

          <Columns
            ratio={1.15}
            left={
              <View>
                <SectionTitle>Bugün</SectionTitle>
                {ogrenci.map(({ s: st, plan }) => (
                  <OgrenciToday
                    key={st.id}
                    sideBySide={tablet && !wide}
                    student={st}
                    plan={plan}
                    logs={logs}
                    okulBaslangic={okul.baslangic}
                    okulCikis={okul.cikis}
                    canWrite={can('ogrenci', true)}
                    onChange={load}
                  />
                ))}
                <View style={s.note}>
                  <Bus color={colors.faint} size={16} />
                  <Text style={s.noteText}>Personel servisi ve adres işleri, modülleri eklendikçe burada saat sırasıyla görünecek.</Text>
                </View>

                {upcoming.map((u) => {
                  const days = Math.max(0, Math.round((u.due.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000));
                  return (
                    <Pressable
                      key={u.key}
                      onPress={() => router.push(u.href as never)}
                      style={({ pressed }) => ({
                        opacity: pressed ? 0.85 : 1,
                        marginTop: 6,
                      })}
                    >
                      <GradientCard colors={gradients.accent}>
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <Text style={s.payLabel}>{u.title.toLocaleUpperCase('tr-TR')}</Text>
                          <View style={s.payChip}>
                            <Text style={s.payChipText}>{days === 0 ? 'Bugün' : `${days} gün kaldı`}</Text>
                          </View>
                        </View>
                        <Text style={s.payAmount}>{formatTL(u.total)}</Text>
                        <Text style={s.paySub}>{u.subtitle}</Text>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            marginTop: 12,
                          }}
                        >
                          <Bell color="rgba(255,255,255,0.85)" size={14} />
                          <Text style={s.payNote}>
                            {u.reminders.length > 1 ? `${formatShortDate(u.reminders[0])} günü de hatırlatılacak` : "Ödeme günü sabah 09:00'da hatırlatılacak"}
                          </Text>
                        </View>
                      </GradientCard>
                    </Pressable>
                  );
                })}
              </View>
            }
            right={
              <View>
                <SectionTitle>Modüller</SectionTitle>
                <View style={s.grid}>
                  {modules.map((m) => {
                    const Icon = m.icon;
                    return (
                      <Pressable
                        key={m.key}
                        style={({ pressed }) => [s.tile, tablet && { paddingVertical: 22 }, { opacity: !m.href ? 0.5 : pressed ? 0.7 : 1 }]}
                        onPress={m.href ? () => router.push(m.href as never) : undefined}
                      >
                        <LinearGradient colors={m.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.icon}>
                          <Icon color="#fff" size={24} strokeWidth={2} />
                        </LinearGradient>
                        <Text style={[s.tileTitle, tablet && { fontSize: 14.5 }]}>{m.title}</Text>
                        <Text style={s.tileSub}>{m.href ? 'Aktif' : 'Yakında'}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            }
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  body: { padding: 16, width: '100%', alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingTop: 8,
  },
  date: {
    color: colors.muted,
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 1,
  },
  hello: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.6,
    marginTop: 4,
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  noteText: { flex: 1, color: colors.faint, fontSize: 12.5, lineHeight: 18 },
  payLabel: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  payChip: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  payChipText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  payAmount: {
    color: '#fff',
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -1,
    marginTop: 8,
  },
  paySub: { color: 'rgba(255,255,255,0.92)', fontSize: 14, marginTop: 2 },
  payNote: { color: 'rgba(255,255,255,0.85)', fontSize: 12.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    paddingVertical: 16,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  icon: {
    width: 50,
    height: 50,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  tileTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    lineHeight: 17,
  },
  tileSub: { fontSize: 11, color: colors.muted, marginTop: 3 },
});
