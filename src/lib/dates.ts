// Tarih yardımcıları. Tüm hesaplar Türkiye saatine (UTC+3, yaz saati yok) göredir.

export const TR_TZ = 'Europe/Istanbul';

const pad = (n: number) => String(n).padStart(2, '0');

/** Date -> 'YYYY-MM-DD' (yerel takvim günü). */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 'YYYY-MM-DD' -> yerel gece yarısı Date. */
export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isWeekend(d: Date): boolean {
  const day = d.getDay();
  return day === 0 || day === 6;
}

/** Hafta sonu veya iş tatili değilse iş günüdür. */
export function isWorkday(d: Date, holidays: ReadonlySet<string> = new Set()): boolean {
  return !isWeekend(d) && !holidays.has(toISODate(d));
}

/** Verilen günden önceki ilk iş günü. */
export function previousWorkday(d: Date, holidays: ReadonlySet<string> = new Set()): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  while (!isWorkday(x, holidays)) x.setDate(x.getDate() - 1);
  return x;
}

/**
 * Ödeme günü hatırlatmaları: ödeme günü her zaman hatırlatılır; ödeme günü
 * iş günü değilse (hafta sonu/tatil) bir önceki iş günü de hatırlatılır.
 */
export function paymentReminderDates(
  year: number,
  month: number, // 1-12
  dayOfMonth: number,
  holidays: ReadonlySet<string> = new Set(),
): Date[] {
  const due = new Date(year, month - 1, dayOfMonth);
  if (isWorkday(due, holidays)) return [due];
  return [previousWorkday(due, holidays), due];
}

const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const AYLAR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

export function formatLongDate(d: Date): string {
  return `${GUNLER[d.getDay()]}, ${d.getDate()} ${AYLAR[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatShortDate(d: Date): string {
  return `${d.getDate()} ${AYLAR[d.getMonth()]} (${GUNLER[d.getDay()]})`;
}

export function monthName(month: number): string {
  return AYLAR[month - 1];
}

/** 'HH:MM' doğrulaması. */
export function isValidTime(s: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

export function greeting(d: Date): string {
  const h = d.getHours();
  if (h < 11) return 'Günaydın';
  if (h < 18) return 'İyi günler';
  return 'İyi akşamlar';
}
