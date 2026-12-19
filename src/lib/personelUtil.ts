import type { LatLng, Route, Yon } from './personel';

/** Personel girişinde telefon numarası arka planda bu e-postaya çevrilir (e-posta gönderilmez). */
export const PERSONEL_DOMAIN = 'personel.gunluk-asistan.app';

/** 0532 123 45 67, 532..., +90 532... → 905321234567. Geçersizse null. */
export function normalizePhone(input: string): string | null {
  const d = input.replace(/\D/g, '');
  const n = d.startsWith('90') ? d : d.startsWith('0') ? `9${d}` : `90${d}`;
  return /^90[0-9]{10}$/.test(n) ? n : null;
}

export function formatPhone(tel: string): string {
  const d = tel.replace(/^90/, '0');
  return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9, 11)}`;
}

/** Giriş kutusuna e-posta da telefon da yazılabilir. */
export function loginIdentifier(input: string): string {
  const v = input.trim();
  if (v.includes('@')) return v;
  const tel = normalizePhone(v);
  return tel ? `${tel}@${PERSONEL_DOMAIN}` : v;
}

// ------------------------------------------------------------ geometri
export function decodePolyline(str: string): LatLng[] {
  const pts: LatLng[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  while (i < str.length) {
    for (let which = 0; which < 2; which++) {
      let shift = 0;
      let result = 0;
      let b: number;
      do {
        b = str.charCodeAt(i++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += d;
      else lng += d;
    }
    pts.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return pts;
}

/** Google encoded polyline (5 basamak). */
export function encodePolyline(pts: LatLng[]): string {
  let out = '';
  let pLat = 0;
  let pLng = 0;
  const enc = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    while (n >= 0x20) {
      out += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    out += String.fromCharCode(n + 63);
  };
  for (const p of pts) {
    const lat = Math.round(p.latitude * 1e5);
    const lng = Math.round(p.longitude * 1e5);
    enc(lat - pLat);
    enc(lng - pLng);
    pLat = lat;
    pLng = lng;
  }
  return out;
}

/** Kaydedilen izin hesaplanan rotayla örtüşme oranı (izin, rotaya `esikM` metreden yakın kısmı). */
export function overlapRatio(iz: LatLng[], rota: LatLng[], esikM = 120): number {
  if (iz.length < 2 || rota.length < 2) return 0;
  let yakin = 0;
  let toplam = 0;
  for (let i = 1; i < iz.length; i++) {
    const d = distanceM(iz[i - 1], iz[i]);
    toplam += d;
    if (snapToRoute(rota, iz[i]).off <= esikM) yakin += d;
  }
  return toplam ? yakin / toplam : 0;
}

export function distanceM(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const r = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * r;
  const dLng = (b.longitude - a.longitude) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function routeLength(pts: LatLng[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += distanceM(pts[i - 1], pts[i]);
  return s;
}

/** Noktayı rotaya iz düşürür: rota üzerindeki en yakın nokta, rota başından uzaklık ve rotaya uzaklık (m). */
export function snapToRoute(pts: LatLng[], p: LatLng): { point: LatLng; along: number; off: number } {
  const kx = Math.cos((p.latitude * Math.PI) / 180) * 111320;
  const ky = 110540;
  let best = { point: pts[0], along: 0, off: Infinity };
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const ax = a.longitude * kx;
    const ay = a.latitude * ky;
    const dx = b.longitude * kx - ax;
    const dy = b.latitude * ky - ay;
    const px = p.longitude * kx;
    const py = p.latitude * ky;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
    const off = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    const seg = Math.sqrt(len2);
    if (off < best.off) {
      best = { point: { latitude: a.latitude + (b.latitude - a.latitude) * t, longitude: a.longitude + (b.longitude - a.longitude) * t }, along: acc + t * seg, off };
    }
    acc += seg;
  }
  return best;
}

/**
 * Personelin noktasına tahmini varış (dakika). Aracın son konumu ve noktanın
 * rota üzerindeki yerinden, rotanın trafikli ortalama hızıyla hesaplanır.
 */
export function etaMinutes(route: Route, pts: LatLng[], car: LatLng, pickupAlong: number): number | null {
  const c = snapToRoute(pts, car);
  if (c.off > 1500) return null; // araç rotadan çok uzakta
  const kalan = pickupAlong - c.along;
  if (kalan < -100) return null; // nokta geçildi
  const sure = route.trafikli_sure_sn ?? route.sure_sn;
  const secPerM = sure / route.mesafe_m;
  return Math.max(0, Math.round((Math.max(0, kalan) * secPerM) / 60));
}

export function tripYon(t: { tur: string }): Yon {
  return t.tur === 'personel_sabah' ? 'sabah' : 'aksam';
}

export function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
}

/** Bugünün Türkiye tarihi (YYYY-MM-DD). */
export function todayTR(offsetDays = 0): string {
  return new Date(Date.now() + 3 * 3600 * 1000 + offsetDays * 86400000).toISOString().slice(0, 10);
}


/** "37,1469889, 37,4056182" ya da "37.1469889,37.4056182" → koordinat. */
export function parseCoords(input: string): { lat: number; lng: number } | null {
  const nums = (input.match(/-?\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(',', '.')));
  if (nums.length !== 2) return null;
  const [lat, lng] = nums;
  if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) return null;
  return { lat, lng };
}
