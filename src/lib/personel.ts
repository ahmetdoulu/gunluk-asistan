import * as Crypto from 'expo-crypto';

import { supabase } from './supabase';
import { formatPhone, todayTR } from './personelUtil';

export * from './personelUtil';

export type Yon = 'sabah' | 'aksam';
export type AbsencePart = 'sabah' | 'aksam' | 'tum_gun';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface Staff {
  id: string;
  user_id: string | null;
  ad_soyad: string;
  telefon: string;
  aktif: boolean;
  ev_lat: number | null;
  ev_lng: number | null;
  ev_guncellendi_at: string | null;
}

export interface Route {
  id: string;
  yon: Yon;
  polyline: string;
  mesafe_m: number;
  sure_sn: number;
  trafikli_sure_sn: number | null;
  hesaplandi_at: string;
  durak_sirasi?: string[];
}

export interface Pickup {
  id: string;
  staff_id: string;
  yon: Yon;
  lat: number;
  lng: number;
  rota_mesafe_m: number;
  not_metni: string | null;
  /** Rota hesaplanırken önerilen nokta (personel kendisi seçmedi). */
  otomatik?: boolean;
}

export interface Absence {
  id: string;
  staff_id: string;
  tarih: string;
  kisim: AbsencePart;
  aciklama: string | null;
}

export interface DeparturePlan {
  tarih: string;
  yon: Yon;
  hedef_varis: string;
  onerilen_cikis: string;
  trafikli_sure_sn: number;
  hesaplandi_at: string;
  /** Bugünkü canlı trafikli rota (sadece sabah). */
  polyline?: string | null;
  /** staff_id → çıkıştan sonra alınma süresi (sn). */
  alinma_sn?: Record<string, number> | null;
}

export interface LiveTrip {
  id: string;
  tur: 'personel_sabah' | 'personel_aksam';
  durum: string;
  baslangic: string | null;
  canli_takip: boolean;
}

export interface LivePoint {
  lat: number;
  lng: number;
  alinan_at: string;
  hiz_kmh: number | null;
}

export const YON_AD: Record<Yon, string> = { sabah: 'Sabah (ev → iş)', aksam: 'Akşam (iş → ev)' };
export const KISIM_AD: Record<AbsencePart, string> = { sabah: 'Sabah', aksam: 'Akşam', tum_gun: 'Tüm gün' };

// ------------------------------------------------------------ veri
export async function fetchRoutes(): Promise<Route[]> {
  const { data } = await supabase.from('routes').select('id, yon, polyline, mesafe_m, sure_sn, trafikli_sure_sn, hesaplandi_at, durak_sirasi').eq('aktif', true);
  return (data as Route[]) ?? [];
}

/** Sadece sabah planı: akşam iş yerinden çıkış saati sabittir (ayar: is_cikis_saati). */
export async function fetchPlans(tarih = todayTR()): Promise<DeparturePlan[]> {
  const { data } = await supabase
    .from('departure_plans')
    .select('tarih, yon, hedef_varis, onerilen_cikis, trafikli_sure_sn, polyline, alinma_sn, hesaplandi_at')
    .eq('tarih', tarih)
    .eq('yon', 'sabah');
  return (data as DeparturePlan[]) ?? [];
}

/** Akşam iş yerinden sabit çıkış saati ("18:00"). */
export async function fetchIsCikis(): Promise<string> {
  const { data } = await supabase.from('app_settings').select('deger').eq('anahtar', 'is_cikis_saati').maybeSingle();
  return typeof data?.deger === 'string' ? data.deger : '18:00';
}

export async function fetchTodayTrips(): Promise<LiveTrip[]> {
  const { data } = await supabase.from('trips').select('id, tur, durum, baslangic, canli_takip').eq('tarih', todayTR()).in('tur', ['personel_sabah', 'personel_aksam']);
  return (data as LiveTrip[]) ?? [];
}

export async function fetchLastPoint(tripId: string): Promise<LivePoint | null> {
  const { data } = await supabase.from('live_locations').select('lat, lng, alinan_at, hiz_kmh').eq('trip_id', tripId).order('alinan_at', { ascending: false }).limit(1).maybeSingle();
  return (data as LivePoint | null) ?? null;
}

/** Edge Function hatasını okunur metne çevirir. */
export async function invokeError(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response }).context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const b = await ctx.json();
      if (b?.error) return String(b.error);
    } catch {
      /* gövde yok */
    }
  }
  return error instanceof Error ? error.message : String(error);
}

export async function callRota(body: Record<string, unknown>): Promise<{ data: Record<string, unknown> | null; error: string | null }> {
  const { data, error } = await supabase.functions.invoke('rota-hesapla', { body });
  if (error) return { data: null, error: await invokeError(error) };
  return { data, error: null };
}

export async function callHesap(body: Record<string, unknown>): Promise<string | null> {
  const { error } = await supabase.functions.invoke('personel-hesap', { body });
  return error ? invokeError(error) : null;
}

/** Okunması kolay, karışmayan harf/rakamlardan 10 karakterlik şifre. */
export function randomPassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = Crypto.getRandomBytes(10);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export function loginMessage(ad: string, tel: string, sifre: string): string {
  return `Merhaba ${ad.split(' ')[0]}, servis uygulamasına giriş bilgilerin:\nTelefon: ${formatPhone(tel)}\nŞifre: ${sifre}\nUygulamayı açıp "E-posta veya telefon" kutusuna telefon numaranı yaz.`;
}

