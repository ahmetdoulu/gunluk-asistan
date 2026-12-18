import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, Muted, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { fetchActiveTerms, formatTL, nextTermDate, scheduleBursReminders } from '@/lib/burs';
import { formatLongDate, formatShortDate, greeting, paymentReminderDates } from '@/lib/dates';
import { MODULES } from '@/lib/modules';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

interface Upcoming {
  key: string;
  title: string;
  subtitle: string;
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
        list.push({
          key: t.id,
          title: `Burs ödemesi · ${formatShortDate(n.planlanan)}`,
          subtitle: `${t.ad} · kişi başı ${formatTL(t.aylik_tutar)}`,
          due: n.planlanan,
          reminders: paymentReminderDates(n.yil, n.ay, t.odeme_gunu, hs),
          href: `/burs/${t.id}`,
        });
      }
      scheduleBursReminders(terms, hs).catch((e) => console.warn('Hatırlatma kurulamadı', e));
    }
    setUpcoming(list.sort((a, b) => a.due.getTime() - b.due.getTime()));
  }, [canBurs]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const modules = MODULES.filter((m) => can(m.modul));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.primary }} edges={['top']}>
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <View style={s.header}>
          <Text style={s.hello}>{greeting(now)}{profile?.ad_soyad ? `, ${profile.ad_soyad.split(' ')[0]}` : ''}</Text>
          <Text style={s.date}>{formatLongDate(now)} · Gaziantep</Text>
        </View>
        <View style={s.body}>
          <SectionTitle>Bugünün planı</SectionTitle>
          <Card>
            <Muted>Servis ve adres işleri, ilgili modüller eklendikçe burada saat sırasıyla görünecek.</Muted>
          </Card>

          {upcoming.length ? <SectionTitle>Yaklaşan ödemeler</SectionTitle> : null}
          {upcoming.map((u) => (
            <Pressable key={u.key} onPress={() => router.push(u.href as never)}>
              <Card warn={u.reminders.length > 1}>
                <Text style={s.cardTitle}>{u.title}</Text>
                <Muted>{u.subtitle}</Muted>
                <Muted>
                  {u.reminders.length > 1
                    ? `Ödeme günü iş günü değil: ${formatShortDate(u.reminders[0])} günü de hatırlatılacak.`
                    : 'Ödeme günü sabah 09:00\'da hatırlatılacak.'}
                </Muted>
              </Card>
            </Pressable>
          ))}

          <SectionTitle>Modüller</SectionTitle>
          <View style={s.grid}>
            {modules.map((m) => (
              <Pressable
                key={m.key}
                style={({ pressed }) => [s.tile, { opacity: pressed ? 0.7 : 1 }]}
                onPress={m.href ? () => router.push(m.href as never) : undefined}
              >
                <View style={[s.icon, { backgroundColor: m.color }]}>
                  <Text style={s.iconText}>{m.icon}</Text>
                </View>
                <Text style={s.tileTitle}>{m.title}</Text>
                <Text style={s.tileSub}>{m.href ? ' ' : 'Yakında'}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  header: { backgroundColor: colors.primary, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 20 },
  hello: { color: '#fff', fontSize: 24, fontWeight: '800' },
  date: { color: '#d1fae5', fontSize: 14, marginTop: 4 },
  body: { padding: 14, maxWidth: 720, width: '100%', alignSelf: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '31.5%', backgroundColor: colors.card, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 6, alignItems: 'center', elevation: 1 },
  icon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  iconText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  tileTitle: { fontSize: 12.5, fontWeight: '700', color: colors.text, textAlign: 'center' },
  tileSub: { fontSize: 10.5, color: colors.muted, marginTop: 2 },
});
