import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { decodePolyline, distanceM, etaMinutes, type LatLng, type Pickup, type Route, type Yon } from './personel';
import { supabase } from './supabase';

/**
 * Sürücü modu (sadece yönetimin Android uygulamasında).
 * "Yolculuğu başlat" → arka planda ~2 dakikada bir konum → live_locations.
 * Gizlilik: evin 300 m yakınındaki konumlar hiç gönderilmez.
 * Bağlantı yoksa konumlar cihazda kuyruğa alınır, sonra gönderilir.
 */
const TASK = 'servis-konum';
const KEY_AKTIF = 'surucu.aktif';
const KEY_KUYRUK = 'surucu.kuyruk';
const GIZLI_M = 300;

interface Aktif {
  tripId: string;
  yon: Yon;
  ev: LatLng | null;
  route: Route | null;
  pickups: Pickup[]; // gelmeyenler çıkarılmış
}

interface Nokta {
  trip_id: string;
  lat: number;
  lng: number;
  hiz_kmh: number | null;
  dogruluk_m: number | null;
  alinan_at: string;
}

const store = globalThis.localStorage;

function readAktif(): Aktif | null {
  try {
    const v = store?.getItem(KEY_AKTIF);
    return v ? (JSON.parse(v) as Aktif) : null;
  } catch {
    return null;
  }
}

function readKuyruk(): Nokta[] {
  try {
    return JSON.parse(store?.getItem(KEY_KUYRUK) ?? '[]') as Nokta[];
  } catch {
    return [];
  }
}

async function gonder(yeni: Nokta[]) {
  const hepsi = [...readKuyruk(), ...yeni].slice(-500);
  if (!hepsi.length) return;
  const { error } = await supabase.from('live_locations').insert(hepsi);
  // Yolculuk bitmişse (RLS reddeder) eski noktaları tutmanın anlamı yok.
  if (!error || error.code === '42501') store?.setItem(KEY_KUYRUK, '[]');
  else store?.setItem(KEY_KUYRUK, JSON.stringify(hepsi));
}

async function yaklasanlar(a: Aktif, car: LatLng) {
  if (!a.route) return;
  const pts = decodePolyline(a.route.polyline);
  for (const p of a.pickups) {
    const eta = etaMinutes(a.route, pts, car, p.rota_mesafe_m);
    if (eta != null && eta <= 3) {
      await supabase.rpc('personel_yaklasiyor', { p_trip: a.tripId, p_staff: p.staff_id, p_dk: Math.max(1, eta) });
    }
  }
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data) return;
  const a = readAktif();
  if (!a) return;
  const noktalar: Nokta[] = [];
  for (const l of data.locations) {
    const c = { latitude: l.coords.latitude, longitude: l.coords.longitude };
    if (a.ev && distanceM(a.ev, c) < GIZLI_M) continue;
    noktalar.push({
      trip_id: a.tripId,
      lat: c.latitude,
      lng: c.longitude,
      hiz_kmh: l.coords.speed != null && l.coords.speed >= 0 ? Math.round(l.coords.speed * 36) / 10 : null,
      dogruluk_m: l.coords.accuracy != null ? Math.round(l.coords.accuracy) : null,
      alinan_at: new Date(l.timestamp).toISOString(),
    });
  }
  await gonder(noktalar);
  const son = noktalar[noktalar.length - 1];
  if (son) await yaklasanlar(a, { latitude: son.lat, longitude: son.lng });
});

export const surucuDestekleniyor = true;

export function aktifYolculuk(): { tripId: string; yon: Yon } | null {
  const a = readAktif();
  return a ? { tripId: a.tripId, yon: a.yon } : null;
}

export async function yolculuguBaslat(yon: Yon): Promise<string | null> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return 'Konum izni verilmedi.';
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (!bg.granted) return 'Arka plan konum izni gerekli: Ayarlar > Konum > "Her zaman izin ver" seçin.';

  const { data: tripId, error } = await supabase.rpc('personel_trip_start', { p_yon: yon });
  if (error || !tripId) return error?.message ?? 'Yolculuk başlatılamadı.';

  const tarih = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
  const [ev, route, pickups, abs, ayar] = await Promise.all([
    supabase.from('places').select('lat, lng').eq('tur', 'ev').not('lat', 'is', null).limit(1).maybeSingle(),
    supabase.from('routes').select('id, yon, polyline, mesafe_m, sure_sn, trafikli_sure_sn, hesaplandi_at').eq('yon', yon).eq('aktif', true).maybeSingle(),
    supabase.from('staff_pickups').select('id, staff_id, yon, lat, lng, rota_mesafe_m, not_metni').eq('yon', yon),
    supabase.from('staff_absences').select('staff_id, kisim').eq('tarih', tarih),
    supabase.from('app_settings').select('deger').eq('anahtar', 'konum_araligi_sn').maybeSingle(),
  ]);
  const gelmiyor = new Set(((abs.data as { staff_id: string; kisim: string }[]) ?? []).filter((x) => x.kisim === 'tum_gun' || x.kisim === yon).map((x) => x.staff_id));
  const a: Aktif = {
    tripId: tripId as string,
    yon,
    ev: ev.data ? { latitude: ev.data.lat as number, longitude: ev.data.lng as number } : null,
    route: (route.data as Route | null) ?? null,
    pickups: ((pickups.data as Pickup[]) ?? []).filter((p) => !gelmiyor.has(p.staff_id)),
  };
  store?.setItem(KEY_AKTIF, JSON.stringify(a));

  const aralik = Math.max(30, Number(ayar.data?.deger ?? 120)) * 1000;
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: aralik,
    distanceInterval: 0,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'Servis yolculuğu sürüyor',
      notificationBody: 'Personel aracın konumunu görüyor. Bitirmek için uygulamayı açın.',
      notificationColor: '#7C5CFF',
    },
  });
  return null;
}

export async function yolculuguBitir(): Promise<string | null> {
  const a = readAktif();
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(TASK);
  await gonder([]).catch(() => undefined);
  store?.removeItem(KEY_AKTIF);
  if (!a) return null;
  const { error } = await supabase.rpc('personel_trip_end', { p_trip: a.tripId });
  return error?.message ?? null;
}
