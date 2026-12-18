import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { monthName, paymentReminderDates, toISODate } from './dates';
import { supabase } from './supabase';
import type { BursTerm } from './types';

export const DEFAULT_AYLAR = [10, 11, 12, 1, 3, 4, 5, 6];

export interface TermDate {
  donem: string; // YYYY-MM-01
  planlanan: Date;
  ay: number;
  yil: number;
}

/** Veritabanındaki burs_term_dates ile aynı kural: Eylül ve sonrası başlangıç yılı. */
export function termDates(t: Pick<BursTerm, 'baslangic_yili' | 'odeme_aylari' | 'odeme_gunu'>): TermDate[] {
  return t.odeme_aylari
    .map((ay) => {
      const yil = ay >= 9 ? t.baslangic_yili : t.baslangic_yili + 1;
      return { ay, yil, donem: `${yil}-${String(ay).padStart(2, '0')}-01`, planlanan: new Date(yil, ay - 1, t.odeme_gunu) };
    })
    .sort((a, b) => a.donem.localeCompare(b.donem));
}

export function donemLabel(donem: string): string {
  const [y, m] = donem.split('-').map(Number);
  return `${monthName(m)} ${y}`;
}

export function formatTL(n: number): string {
  return `${new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n)} TL`;
}

/** Bugünden itibaren ilk ödeme tarihi (bugün dahil). */
export function nextTermDate(t: BursTerm, today = new Date()): TermDate | null {
  const key = toISODate(today);
  return termDates(t).find((d) => toISODate(d.planlanan) >= key) ?? null;
}

export function suggestedTermName(year: number): string {
  return `${year}-${year + 1} Dönemi bursiyer listesi`;
}

export async function fetchActiveTerms(): Promise<BursTerm[]> {
  const { data } = await supabase
    .from('scholarship_terms')
    .select('id, ad, baslangic_yili, aylik_tutar, karar_no, karar_tarihi, odeme_aylari, odeme_gunu, durum')
    .eq('durum', 'aktif')
    .order('baslangic_yili', { ascending: false });
  return ((data as BursTerm[]) ?? []).map((t) => ({ ...t, aylik_tutar: Number(t.aylik_tutar) }));
}

const REMINDER_TAG = 'burs-odeme';

/**
 * Tablette burs ödeme hatırlatmalarını yeniden kurar: ödeme günü 09:00,
 * ödeme günü hafta sonu/tatilse bir önceki iş günü 09:00 da.
 */
export async function scheduleBursReminders(terms: BursTerm[], holidays: ReadonlySet<string>): Promise<void> {
  if (Platform.OS === 'web') return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => (n.content.data as { tag?: string } | null)?.tag === REMINDER_TAG)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );

  const now = Date.now();
  for (const t of terms) {
    for (const d of termDates(t)) {
      const reminders = paymentReminderDates(d.yil, d.ay, t.odeme_gunu, holidays);
      for (const r of reminders) {
        const at = new Date(r.getFullYear(), r.getMonth(), r.getDate(), 9, 0);
        if (at.getTime() <= now) continue;
        const early = toISODate(r) !== toISODate(d.planlanan);
        await Notifications.scheduleNotificationAsync({
          content: {
            title: early ? 'Burs ödemesi: ödeme günü tatile denk geliyor' : 'Bugün burs ödeme günü',
            body: early
              ? `${donemLabel(d.donem)} bursu ${d.planlanan.getDate()} ${monthName(d.ay)} tatile denk geliyor. Ödemeleri bugün yapabilirsiniz.`
              : `${donemLabel(d.donem)} bursu: ${t.ad}. Ödeme ekranını açmak için dokunun.`,
            data: { tag: REMINDER_TAG, url: `/burs/${t.id}` },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: 'default' },
        });
      }
    }
  }
}
