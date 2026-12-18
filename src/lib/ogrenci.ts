import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';

import { isWeekend, toISODate } from './dates';
import { supabase } from './supabase';
import type { DutyOwner, Student, StudentDay, TripEventKind } from './types';

export interface DayPlan {
  tarih: string;
  date: Date;
  kapali: boolean; // hafta sonu veya okul tatili
  tatilAdi?: string;
  sabah: DutyOwner;
  aksam: DutyOwner;
  kayitli: boolean;
}

/** Gün için geçerli plan: kayıt varsa o, yoksa hafta içi "ben", kapalı günler "yok". */
export function planFor(date: Date, days: Map<string, StudentDay>, holidays: Map<string, string>): DayPlan {
  const tarih = toISODate(date);
  const tatilAdi = holidays.get(tarih);
  const kapali = isWeekend(date) || tatilAdi !== undefined;
  const rec = days.get(tarih);
  if (kapali) return { tarih, date, kapali, tatilAdi, sabah: 'yok', aksam: 'yok', kayitli: false };
  return { tarih, date, kapali, sabah: rec?.sabah ?? 'ben', aksam: rec?.aksam ?? 'ben', kayitli: Boolean(rec) };
}

/** Bugünden itibaren n gün (hafta sonları dahil, ekranda gri görünür). */
export function nextDays(n: number, from = new Date()): Date[] {
  return Array.from({ length: n }, (_, i) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + i));
}

export async function fetchStudentData(from: Date, to: Date) {
  const [s, d, h] = await Promise.all([
    supabase.from('students').select('id, takma_ad, ev_adres, ev_lat, ev_lng, okul_place_id, aile_whatsapp, aktif').eq('aktif', true).order('created_at'),
    supabase.from('student_days').select('id, student_id, tarih, sabah, aksam, not_metni').gte('tarih', toISODate(from)).lte('tarih', toISODate(to)),
    supabase.from('holidays').select('tarih, ad').eq('okul_kapali', true).gte('tarih', toISODate(from)).lte('tarih', toISODate(to)),
  ]);
  const holidays = new Map<string, string>(((h.data as { tarih: string; ad: string }[]) ?? []).map((x) => [x.tarih, x.ad]));
  return {
    students: (s.data as Student[]) ?? [],
    days: (d.data as StudentDay[]) ?? [],
    holidays,
    error: s.error?.message ?? d.error?.message ?? null,
  };
}

export async function setDuty(studentId: string, tarih: string, field: 'sabah' | 'aksam', value: DutyOwner, current: DayPlan) {
  const row = { student_id: studentId, tarih, sabah: current.sabah, aksam: current.aksam, [field]: value };
  return supabase.from('student_days').upsert(row, { onConflict: 'student_id,tarih' });
}

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function familyMessage(s: Student, olay: TripEventKind, sabah: boolean, at = new Date()): string {
  const ad = s.takma_ad;
  const saat = `saat ${hhmm(at)}`;
  if (sabah) {
    return olay === 'alindi' ? `Günaydın, ${ad} servise bindi (${saat}). Okula gidiyoruz.` : `${ad} okula bırakıldı (${saat}).`;
  }
  return olay === 'alindi' ? `${ad} okuldan alındı (${saat}). Eve geliyoruz.` : `${ad} eve bırakıldı (${saat}). İyi akşamlar.`;
}

/** Olayı kaydeder ve aileye WhatsApp mesajını hazır açar (gönder tuşuna siz basarsınız). */
export async function recordAndNotify(s: Student, tarih: string, sabah: boolean, olay: 'alindi' | 'birakildi') {
  const { error } = await supabase.rpc('ogrenci_event', {
    p_student_id: s.id,
    p_tarih: tarih,
    p_tur: sabah ? 'ogrenci_sabah' : 'ogrenci_aksam',
    p_olay: olay,
  });
  if (error) return error.message;
  if (s.aile_whatsapp) {
    const url = `https://wa.me/${s.aile_whatsapp}?text=${encodeURIComponent(familyMessage(s, olay, sabah))}`;
    await Linking.openURL(url).catch(() => undefined);
  }
  return null;
}

export interface TripLog {
  tur: 'ogrenci_sabah' | 'ogrenci_aksam';
  alindi?: string;
  birakildi?: string;
}

export async function fetchTodayLogs(tarih: string): Promise<Map<string, TripLog>> {
  const { data } = await supabase
    .from('trips')
    .select('student_id, tur, trip_events(olay, zaman)')
    .eq('tarih', tarih)
    .in('tur', ['ogrenci_sabah', 'ogrenci_aksam']);
  const map = new Map<string, TripLog>();
  for (const t of (data as { student_id: string; tur: TripLog['tur']; trip_events: { olay: string; zaman: string }[] }[]) ?? []) {
    const log: TripLog = { tur: t.tur };
    for (const e of t.trip_events) {
      if (e.olay === 'alindi' && !log.alindi) log.alindi = e.zaman;
      if (e.olay === 'birakildi') log.birakildi = e.zaman;
    }
    map.set(`${t.student_id}:${t.tur}`, log);
  }
  return map;
}

export function timeOf(iso?: string) {
  return iso ? hhmm(new Date(iso)) : '';
}

const TAG = 'okul-cikis';

/** Önümüzdeki 14 günde akşamı "ben" olan günler için okul çıkışından önce hatırlatma. */
export async function scheduleSchoolReminders(
  students: Student[],
  days: StudentDay[],
  holidays: Map<string, string>,
  cikis: string,
  onceDk: number,
) {
  if (Platform.OS === 'web') return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    existing
      .filter((n) => (n.content.data as { tag?: string } | null)?.tag === TAG)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  const [h, m] = cikis.split(':').map(Number);
  const now = Date.now();
  for (const s of students) {
    const map = new Map(days.filter((d) => d.student_id === s.id).map((d) => [d.tarih, d]));
    for (const date of nextDays(14)) {
      const plan = planFor(date, map, holidays);
      if (plan.aksam !== 'ben') continue;
      const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m - onceDk);
      if (at.getTime() <= now) continue;
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Okul çıkışı ${cikis}`,
          body: `Okul çıkışına ${onceDk} dakika kaldı: ${s.takma_ad}.`,
          data: { tag: TAG, url: '/ogrenci' },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: 'default' },
      });
    }
  }
}
