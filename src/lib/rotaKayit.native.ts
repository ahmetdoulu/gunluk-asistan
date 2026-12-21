import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import type { LatLng, Yon } from './personel';
import { encodePolyline, routeLength } from './personelUtil';
import { supabase } from './supabase';

/**
 * "Rotamı kaydet": sahibin kendi sürdüğü yolu kaydeder (hesaplanan rotayla karşılaştırmak için).
 * Konumlar birkaç saniyede bir alınır ve SADECE cihazda biriktirilir; kayıt bitince
 * tek satır olarak route_recordings tablosuna yazılır. Personel bu kayıtları göremez.
 */
const TASK = 'rota-kayit';
const KEY = 'rotaKayit.aktif';
const KEY_IZ = 'rotaKayit.iz';
const store = globalThis.localStorage;

interface Aktif {
  yon: Yon;
  baslangic: string;
}

type IzNokta = [number, number, number]; // lat, lng, zaman (ms)

function readAktif(): Aktif | null {
  try {
    const v = store?.getItem(KEY);
    return v ? (JSON.parse(v) as Aktif) : null;
  } catch {
    return null;
  }
}

function readIz(): IzNokta[] {
  try {
    return JSON.parse(store?.getItem(KEY_IZ) ?? '[]') as IzNokta[];
  } catch {
    return [];
  }
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data || !readAktif()) return;
  const iz = readIz();
  for (const l of data.locations) {
    if (l.coords.accuracy != null && l.coords.accuracy > 60) continue; // kötü GPS okuması
    iz.push([l.coords.latitude, l.coords.longitude, l.timestamp]);
  }
  store?.setItem(KEY_IZ, JSON.stringify(iz.slice(-5000)));
});

export const kayitDestekleniyor = true;

export function aktifKayit(): (Aktif & { nokta: number }) | null {
  const a = readAktif();
  return a ? { ...a, nokta: readIz().length } : null;
}

export async function kaydiBaslat(yon: Yon): Promise<string | null> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return 'Konum izni verilmedi.';
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (!bg.granted) return 'Arka plan konum izni gerekli: Ayarlar > Konum > "Her zaman izin ver" seçin.';
  store?.setItem(KEY, JSON.stringify({ yon, baslangic: new Date().toISOString() } satisfies Aktif));
  store?.setItem(KEY_IZ, '[]');
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 3000,
    distanceInterval: 10,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'Rotanız kaydediliyor',
      notificationBody: 'Varınca uygulamadan "Kaydı bitir"e basın. Bu kaydı personel görmez.',
      notificationColor: '#7C5CFF',
    },
  });
  return null;
}

/** Kaydı bitirir ve kaydeder. `iptal` ise kaydetmeden siler. */
export async function kaydiBitir(iptal = false): Promise<string | null> {
  const a = readAktif();
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(TASK);
  const iz = readIz();
  store?.removeItem(KEY);
  store?.removeItem(KEY_IZ);
  if (!a || iptal) return null;
  if (iz.length < 5) return 'Kayıtta yeterli konum yok (araç hareket etmedi ya da GPS alınamadı).';
  const pts: LatLng[] = iz.map(([lat, lng]) => ({ latitude: lat, longitude: lng }));
  const { error } = await supabase.from('route_recordings').insert({
    yon: a.yon,
    baslangic: new Date(iz[0][2]).toISOString(),
    bitis: new Date(iz[iz.length - 1][2]).toISOString(),
    polyline: encodePolyline(pts),
    mesafe_m: Math.round(routeLength(pts)),
    sure_sn: Math.round((iz[iz.length - 1][2] - iz[0][2]) / 1000),
    nokta_sayisi: iz.length,
  });
  return error?.message ?? null;
}
