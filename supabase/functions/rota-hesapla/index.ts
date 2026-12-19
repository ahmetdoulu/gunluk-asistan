// Personel servisi rotası ve çıkış saati (Google Routes API).
// Google anahtarı sadece burada, Supabase secret'ı olarak durur (GOOGLE_ROUTES_KEY).
//
// islem:
//  - 'rota'        : ev→personel evleri→iş (sabah) ve iş→personel evleri→ev (akşam) için
//                    en hızlı sırayı ve rotayı hesaplar, kaydeder, personel noktalarını
//                    yeni rotaya göre günceller. (yönetim)
//  - 'plan'        : bugünün çıkış saatini hemen yeniden hesaplar. (yönetim)
//  - 'zamanlayici' : pg_cron 10 dakikada bir çağırır; sadece gerektiğinde Google'a gider.
//
// Gizlilik: evin ilk/son 300 metresi rotadan çıkarılır; personel evin yerini görmez.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const GIZLI_M = 300;
const TR_OFFSET = 3 * 3600 * 1000; // Türkiye UTC+3, yaz saati yok

type Yon = 'sabah' | 'aksam';
interface LatLng {
  lat: number;
  lng: number;
}

// ---------------------------------------------------------------- polyline
function decode(str: string): LatLng[] {
  const pts: LatLng[] = [];
  let i = 0,
    lat = 0,
    lng = 0;
  while (i < str.length) {
    for (const which of [0, 1]) {
      let shift = 0,
        result = 0,
        b: number;
      do {
        b = str.charCodeAt(i++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += d;
      else lng += d;
    }
    pts.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return pts;
}

function encode(pts: LatLng[]): string {
  let out = '',
    pLat = 0,
    pLng = 0;
  const enc = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    let s = '';
    while (n >= 0x20) {
      s += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    return s + String.fromCharCode(n + 63);
  };
  for (const p of pts) {
    const la = Math.round(p.lat * 1e5),
      ln = Math.round(p.lng * 1e5);
    out += enc(la - pLat) + enc(ln - pLng);
    pLat = la;
    pLng = ln;
  }
  return out;
}

function dist(a: LatLng, b: LatLng): number {
  const R = 6371000,
    r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r,
    dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Rotanın başından `m` metre keser. */
function trimStart(pts: LatLng[], m: number): LatLng[] {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (acc + d >= m) {
      const t = (m - acc) / d;
      const cut = { lat: pts[i - 1].lat + (pts[i].lat - pts[i - 1].lat) * t, lng: pts[i - 1].lng + (pts[i].lng - pts[i - 1].lng) * t };
      return [cut, ...pts.slice(i)];
    }
    acc += d;
  }
  return pts.slice(-2);
}

/** Noktayı rotaya iz düşürür; rota başından metre cinsinden uzaklığı döner. */
function snap(pts: LatLng[], p: LatLng): { along: number; off: number } {
  const kx = Math.cos((p.lat * Math.PI) / 180) * 111320,
    ky = 110540;
  let best = { along: 0, off: Infinity },
    acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1].lng * kx,
      ay = pts[i - 1].lat * ky,
      bx = pts[i].lng * kx,
      by = pts[i].lat * ky;
    const px = p.lng * kx,
      py = p.lat * ky;
    const dx = bx - ax,
      dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
    const off = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    const seg = Math.sqrt(len2);
    if (off < best.off) best = { along: acc + t * seg, off };
    acc += seg;
  }
  return best;
}

/** Noktanın rotadaki en yakın izdüşümü (nokta + uzaklık). */
function snapPoint(pts: LatLng[], p: LatLng): { point: LatLng; off: number } {
  let best = { point: pts[0], off: Infinity };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const kx = Math.cos((p.lat * Math.PI) / 180) * 111320, ky = 110540;
    const dx = (b.lng - a.lng) * kx, dy = (b.lat - a.lat) * ky;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((p.lng - a.lng) * kx * dx + (p.lat - a.lat) * ky * dy) / len2)) : 0;
    const q = { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
    const off = dist(q, p);
    if (off < best.off) best = { point: q, off };
  }
  return best;
}

/** Rotanın başından `m` metre ilerideki nokta. */
function pointAt(pts: LatLng[], m: number): LatLng {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (acc + d >= m) {
      const t = d ? (m - acc) / d : 0;
      return { lat: pts[i - 1].lat + (pts[i].lat - pts[i - 1].lat) * t, lng: pts[i - 1].lng + (pts[i].lng - pts[i - 1].lng) * t };
    }
    acc += d;
  }
  return pts[pts.length - 1];
}

function length(pts: LatLng[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  return s;
}

// ---------------------------------------------------------------- Google
async function computeRoute(from: LatLng, to: LatLng, traffic: boolean, departure?: Date, ara: LatLng[] = [], optimize = false) {
  const key = Deno.env.get('GOOGLE_ROUTES_KEY');
  if (!key) throw new Error('GOOGLE_ROUTES_KEY tanımlı değil (Supabase > Edge Functions > Secrets).');
  const body: Record<string, unknown> = {
    origin: { location: { latLng: { latitude: from.lat, longitude: from.lng } } },
    destination: { location: { latLng: { latitude: to.lat, longitude: to.lng } } },
    travelMode: 'DRIVE',
    routingPreference: traffic ? 'TRAFFIC_AWARE' : 'TRAFFIC_UNAWARE',
    languageCode: 'tr-TR',
    units: 'METRIC',
  };
  if (ara.length) {
    body.intermediates = ara.map((p) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } }));
    if (optimize && ara.length > 1) body.optimizeWaypointOrder = true;
  }
  if (traffic && departure) body.departureTime = departure.toISOString();
  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'routes.duration,routes.staticDuration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.optimizedIntermediateWaypointIndex,routes.legs.duration',
    },
    body: JSON.stringify(body),
  });
  const out = await res.json();
  if (!res.ok) throw new Error(`Google Routes hatası: ${out?.error?.message ?? res.status}`);
  const r = out.routes?.[0];
  if (!r) throw new Error('Google rota bulamadı.');
  const sec = (s?: string) => Math.round(Number(String(s ?? '0s').replace('s', '')));
  const sira: number[] = Array.isArray(r.optimizedIntermediateWaypointIndex) && r.optimizedIntermediateWaypointIndex.length === ara.length ? r.optimizedIntermediateWaypointIndex : ara.map((_, i) => i);
  const legs: number[] = Array.isArray(r.legs) ? r.legs.map((l: { duration?: string }) => sec(l.duration)) : [];
  return { polyline: r.polyline.encodedPolyline as string, mesafe: Number(r.distanceMeters), sure: sec(r.duration), statik: sec(r.staticDuration ?? r.duration), sira, legs };
}

// ---------------------------------------------------------------- yardımcılar
async function places(admin: SupabaseClient): Promise<{ ev: LatLng; is: LatLng }> {
  const { data } = await admin.from('places').select('tur, lat, lng').in('tur', ['ev', 'is_yeri']);
  const ev = data?.find((p) => p.tur === 'ev' && p.lat != null);
  const is = data?.find((p) => p.tur === 'is_yeri' && p.lat != null);
  if (!ev || !is) throw new Error('Ayarlar > Sabit yerler: Ev ve İş yeri konumu girilmeli.');
  return { ev: { lat: ev.lat, lng: ev.lng }, is: { lat: is.lat, lng: is.lng } };
}

async function settings(admin: SupabaseClient) {
  const { data } = await admin.from('app_settings').select('anahtar, deger').in('anahtar', ['is_varis_saati', 'is_cikis_saati', 'cikis_tampon_dk', 'yurume_m']);
  const m = new Map((data ?? []).map((r) => [r.anahtar, r.deger]));
  return { varis: String(m.get('is_varis_saati') ?? '08:00'), cikis: String(m.get('is_cikis_saati') ?? '18:00'), tampon: Number(m.get('cikis_tampon_dk') ?? 5), yurume: Number(m.get('yurume_m') ?? 0) };
}

const todayTR = () => new Date(Date.now() + TR_OFFSET).toISOString().slice(0, 10);
const atTR = (tarih: string, hhmm: string) => new Date(`${tarih}T${hhmm.padStart(5, '0')}:00+03:00`);
/** Bugün ya da (geçtiyse) yarın, verilen saate `dk` dakika eklenmiş an. */
function sonrakiSaat(saat: string, dk: number): Date {
  let d = new Date(atTR(todayTR(), saat).getTime() + dk * 60000);
  if (d.getTime() < Date.now() + 5 * 60000) d = new Date(d.getTime() + 24 * 3600000);
  return d;
}
const hhmm = (d: Date) => new Date(d.getTime() + TR_OFFSET).toISOString().slice(11, 16);

/** Rota polyline'ı (kırpılmış) + personelin noktası → toplam yol içindeki oran. */
function pickupFraction(yon: Yon, trimmed: LatLng[], fullM: number, along: number): number {
  const kalan = length(trimmed);
  const basOffset = yon === 'sabah' ? Math.max(0, fullM - kalan) : 0;
  return Math.max(0, Math.min(1, (basOffset + along) / fullM));
}

// ---------------------------------------------------------------- işlemler
async function rotaHesapla(admin: SupabaseClient, userId: string | null) {
  const { ev, is } = await places(admin);
  const st = await settings(admin);
  const { data: evler } = await admin.from('staff').select('id, ev_lat, ev_lng').eq('aktif', true).not('ev_lat', 'is', null).not('ev_lng', 'is', null);
  const personel = (evler ?? []).slice(0, 25).map((s) => ({ id: s.id as string, ev: { lat: s.ev_lat as number, lng: s.ev_lng as number } }));
  const sonuc: Record<string, unknown> = { personel_evi: personel.length };

  for (const yon of ['sabah', 'aksam'] as Yon[]) {
    const bas = yon === 'sabah' ? ev : is;
    const son = yon === 'sabah' ? is : ev;
    const an = yon === 'sabah' ? sonrakiSaat(st.varis, -45) : sonrakiSaat(st.cikis, 0);
    const { data: mevcut } = await admin.from('staff_pickups').select('staff_id, lat, lng, otomatik').eq('yon', yon);

    // 1) Duraksız en hızlı yol: evi bu yola yürüme mesafesinde olan personel buradan alınır.
    const direkt = st.yurume > 0 ? decode((await computeRoute(bas, son, true, an)).polyline) : [];

    // 2) Her personel için alış noktası: kendi seçtiği nokta; yoksa ana yol üstünde, evinden ~yürüme mesafesinde bir nokta.
    const duraklar: { id: string; p: LatLng; otomatik: boolean }[] = [];
    for (const k of personel) {
      const elle = mevcut?.find((m) => m.staff_id === k.id && !m.otomatik);
      if (elle) {
        duraklar.push({ id: k.id, p: { lat: elle.lat, lng: elle.lng }, otomatik: false });
        continue;
      }
      // Ayar 0 ise kapıdan kapıya: personel evinin önünden alınır.
      if (st.yurume <= 0) {
        duraklar.push({ id: k.id, p: k.ev, otomatik: false });
        continue;
      }
      const yakin = snapPoint(direkt, k.ev);
      if (yakin.off <= st.yurume * 0.8) {
        duraklar.push({ id: k.id, p: yakin.point, otomatik: true });
        continue;
      }
      // Evden çıkan araç (sabah) / eve giden araç (akşam) yolunda, evden yürüme mesafesindeki nokta:
      // genellikle mahalleden çıkılan ilk büyük cadde olur, araç sokaklara girmez.
      const yol = decode((yon === 'sabah' ? await computeRoute(k.ev, son, false) : await computeRoute(bas, k.ev, false)).polyline);
      const uz = length(yol);
      const m = Math.min(st.yurume, uz / 2);
      duraklar.push({ id: k.id, p: yon === 'sabah' ? pointAt(yol, m) : pointAt(yol, uz - m), otomatik: true });
    }

    // 3) Alış noktalarından geçen, o saatin trafiğine göre en hızlı sıra.
    const r = await computeRoute(bas, son, true, an, duraklar.map((d) => d.p), true);
    const pts = decode(r.polyline);
    const gizli = yon === 'sabah' ? trimStart(pts, GIZLI_M) : trimStart([...pts].reverse(), GIZLI_M).reverse();
    const sira = r.sira.map((i) => duraklar[i].id);
    await admin.from('routes').update({ aktif: false }).eq('yon', yon).eq('aktif', true);
    const { error } = await admin.from('routes').insert({ yon, polyline: encode(gizli), mesafe_m: r.mesafe, sure_sn: r.sure, durak_sirasi: sira, aktif: true, created_by: userId });
    if (error) throw new Error(error.message);

    // 4) Otomatik noktaları kaydet; tüm noktaların rota üzerindeki yerini güncelle.
    for (const d of duraklar) {
      const along = Math.round(snap(gizli, d.p).along);
      if (d.otomatik) {
        const { error: e } = await admin
          .from('staff_pickups')
          .upsert({ staff_id: d.id, yon, lat: d.p.lat, lng: d.p.lng, rota_mesafe_m: along, otomatik: true, not_metni: null }, { onConflict: 'staff_id,yon' });
        if (e) throw new Error(e.message);
      } else {
        await admin.from('staff_pickups').update({ rota_mesafe_m: along }).eq('staff_id', d.id).eq('yon', yon);
      }
    }
    sonuc[yon] = { mesafe_km: Math.round(r.mesafe / 100) / 10, sure_dk: Math.round(r.sure / 60) };
  }
  return sonuc;
}

/** Bugün gelen personelin, rotadaki sırayla duracağı noktalar (seçtiği nokta, yoksa evi). */
async function gunlukDuraklar(admin: SupabaseClient, yon: Yon, sira: string[], gelmiyor: Set<string>): Promise<(LatLng & { id: string })[]> {
  if (!sira.length) return [];
  const [{ data: st }, { data: pk }] = await Promise.all([
    admin.from('staff').select('id, ev_lat, ev_lng, aktif').in('id', sira),
    admin.from('staff_pickups').select('staff_id, lat, lng').eq('yon', yon).in('staff_id', sira),
  ]);
  const out: (LatLng & { id: string })[] = [];
  for (const id of sira) {
    if (gelmiyor.has(id)) continue;
    const s = st?.find((x) => x.id === id);
    if (!s?.aktif) continue;
    const p = pk?.find((x) => x.staff_id === id);
    if (p) out.push({ id, lat: p.lat, lng: p.lng });
    else if (s.ev_lat != null && s.ev_lng != null) out.push({ id, lat: s.ev_lat, lng: s.ev_lng });
  }
  return out;
}

async function isGunu(admin: SupabaseClient, tarih: string) {
  const gun = new Date(`${tarih}T12:00:00Z`).getUTCDay();
  if (gun === 0 || gun === 6) return false;
  const { data } = await admin.from('holidays').select('id').eq('tarih', tarih).eq('is_kapali', true).maybeSingle();
  return !data;
}

async function notify(admin: SupabaseClient, rows: { user_id: string; tur: string; baslik: string; metin: string; veri: Record<string, unknown> }[]) {
  if (rows.length) await admin.from('notifications').insert(rows);
}

async function planYon(admin: SupabaseClient, yon: Yon, force: boolean) {
  const tarih = todayTR();
  const now = new Date();
  const st = await settings(admin);
  const sabit = yon === 'sabah' ? atTR(tarih, st.varis) : atTR(tarih, st.cikis);

  // Pencere: sabah varıştan 120-15 dk önce; akşam çıkıştan 60 dk önce - 5 dk sonra.
  const bas = new Date(sabit.getTime() - (yon === 'sabah' ? 120 : 60) * 60000);
  const son = new Date(sabit.getTime() + (yon === 'sabah' ? -15 : 5) * 60000);
  const pencerede = now >= bas && now <= son;
  if (!force && !pencerede) return { yon, atlandi: 'pencere dışı' };

  const { data: eski } = await admin.from('departure_plans').select('onerilen_cikis, hedef_varis, bildirim_at, hesaplandi_at').eq('tarih', tarih).eq('yon', yon).maybeSingle();
  if (!force && eski && now.getTime() - new Date(eski.hesaplandi_at).getTime() < 19 * 60000) return { yon, atlandi: 'yakın zamanda hesaplandı' };

  const { data: route } = await admin.from('routes').select('polyline, mesafe_m, durak_sirasi').eq('yon', yon).eq('aktif', true).maybeSingle();
  if (!route) return { yon, atlandi: 'rota yok' };

  const { ev, is } = await places(admin);
  const { data: abs } = await admin.from('staff_absences').select('staff_id, kisim').eq('tarih', tarih);
  const gelmiyor = new Set((abs ?? []).filter((a) => a.kisim === 'tum_gun' || a.kisim === yon).map((a) => a.staff_id));
  const ara = await gunlukDuraklar(admin, yon, (route.durak_sirasi as string[]) ?? [], gelmiyor);
  let cikis: Date, varis: Date, sure: number;
  let gunPolyline: string | null = null;
  let alinmaSn: Record<string, number> = {};
  if (yon === 'sabah') {
    const tahmin = eski ? new Date(eski.onerilen_cikis) : new Date(sabit.getTime() - 45 * 60000);
    // Canlı trafiğe göre bugünkü en hızlı sıra (gelmeyenler hariç).
    const r = await computeRoute(ev, is, true, tahmin > now ? tahmin : new Date(now.getTime() + 60000), ara, true);
    sure = r.sure;
    varis = sabit;
    cikis = new Date(sabit.getTime() - (sure + st.tampon * 60) * 1000);
    gunPolyline = encode(trimStart(decode(r.polyline), GIZLI_M));
    // legs[k] → k. sırada ziyaret edilen ara nokta (ara[r.sira[k]])
    let acc = 0;
    r.sira.forEach((idx, k) => {
      acc += r.legs[k] ?? 0;
      alinmaSn[ara[idx].id] = acc;
    });
    if (r.legs.length !== ara.length + 1) alinmaSn = {};
  } else {
    const r = await computeRoute(is, ev, true, sabit > now ? sabit : new Date(now.getTime() + 60000), ara);
    sure = r.sure;
    cikis = sabit;
    varis = new Date(sabit.getTime() + sure * 1000);
  }
  // Dakikaya yuvarla
  cikis = new Date(Math.floor(cikis.getTime() / 60000) * 60000);

  const farkDk = eski ? Math.abs(new Date(eski.onerilen_cikis).getTime() - cikis.getTime()) / 60000 : 0;
  // Bildirim sadece pencere içinde: ilk kez (sabah varıştan 100 dk, akşam çıkıştan 45 dk önce) ve 5 dk+ değişince.
  const bildir = pencerede && (!eski?.bildirim_at ? now.getTime() >= sabit.getTime() - (yon === 'sabah' ? 100 : 45) * 60000 : farkDk >= 5);

  await admin
    .from('departure_plans')
    .upsert(
      { tarih, yon, hedef_varis: varis.toISOString(), onerilen_cikis: cikis.toISOString(), trafikli_sure_sn: sure, polyline: gunPolyline, alinma_sn: alinmaSn, hesaplandi_at: now.toISOString(), ...(bildir ? { bildirim_at: now.toISOString() } : {}) },
      { onConflict: 'tarih,yon' },
    );
  await admin.from('routes').update({ trafikli_sure_sn: sure }).eq('yon', yon).eq('aktif', true);

  if (!bildir) return { yon, cikis: hhmm(cikis), sure_dk: Math.round(sure / 60), bildirim: false };

  const guncel = Boolean(eski?.bildirim_at);
  const yonAd = yon === 'sabah' ? 'Sabah' : 'Akşam';
  const pts = decode(route.polyline);

  // Personel: gelmeyenler hariç, kendi noktasının tahmini saati.
  const [{ data: staff }, { data: pickups }, { data: owners }] = await Promise.all([
    admin.from('staff').select('id, user_id, ad_soyad').eq('aktif', true).not('user_id', 'is', null),
    admin.from('staff_pickups').select('staff_id, rota_mesafe_m').eq('yon', yon),
    admin.from('profiles').select('id').eq('rol', 'sahip').eq('aktif', true),
  ]);
  const rows: Parameters<typeof notify>[1] = [];
  for (const s of staff ?? []) {
    if (gelmiyor.has(s.id)) continue;
    const p = pickups?.find((x) => x.staff_id === s.id);
    let metin: string;
    const sn = alinmaSn[s.id];
    if (sn != null) {
      metin = `Sizi tahminen ${hhmm(new Date(cikis.getTime() + sn * 1000))} civarında ${p ? 'noktanızdan' : 'evinizin önünden'} alacağım. Çıkış ${hhmm(cikis)}.`;
    } else if (p) {
      const frac = pickupFraction(yon, pts, route.mesafe_m, p.rota_mesafe_m);
      const alinma = new Date(cikis.getTime() + frac * sure * 1000);
      metin = `Sizi tahminen ${hhmm(alinma)} civarında noktanızdan alacağım. Çıkış ${hhmm(cikis)}.`;
    } else {
      metin = `Çıkış ${hhmm(cikis)}. Alınacağınız noktayı uygulamadan seçmediniz.`;
    }
    rows.push({ user_id: s.user_id, tur: 'personel_cikis', baslik: `${yonAd} servisi${guncel ? ' (güncellendi)' : ''}`, metin, veri: { yon, url: '/' } });
  }
  const gelenSay = (staff ?? []).filter((s) => !gelmiyor.has(s.id)).length;
  for (const o of owners ?? []) {
    rows.push({
      user_id: o.id,
      tur: 'personel_cikis',
      baslik: `${yonAd} çıkışı ${hhmm(cikis)}${guncel ? ' (güncellendi)' : ''}`,
      metin: `Trafikle yol ${Math.round(sure / 60)} dk · ${gelenSay} personel${gelmiyor.size ? ` · ${gelmiyor.size} gelmiyor` : ''}`,
      veri: { yon, url: '/personel' },
    });
  }
  await notify(admin, rows);
  return { yon, cikis: hhmm(cikis), sure_dk: Math.round(sure / 60), bildirim: true };
}

// ---------------------------------------------------------------- giriş
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Sadece POST.' }, 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    /* boş gövde */
  }
  const islem = String(body.islem ?? '');

  // Yetki: zamanlayıcı sırrı ya da servis modülünde yazma yetkisi olan kullanıcı.
  let userId: string | null = null;
  const secret = req.headers.get('x-zamanlayici');
  if (secret) {
    const { data: ok } = await admin.rpc('internal_secret_ok', { p_ad: 'zamanlayici', p_deger: secret });
    if (ok !== true) return json({ error: 'Yetkisiz.' }, 401);
  } else {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: who } = await admin.auth.getUser(token);
    if (!who?.user) return json({ error: 'Oturum geçersiz.' }, 401);
    userId = who.user.id;
    const { data: p } = await admin.from('profiles').select('rol, aktif').eq('id', userId).single();
    let ok = p?.aktif && p.rol === 'sahip';
    if (!ok && p?.aktif && p.rol === 'yetkili') {
      const { data: m } = await admin.from('module_permissions').select('yetki').eq('user_id', userId).eq('modul', 'servis').maybeSingle();
      ok = m?.yetki === 'yaz';
    }
    if (!ok) return json({ error: 'Personel servisinde yazma yetkiniz yok.' }, 403);
    if (islem === 'zamanlayici') return json({ error: 'Geçersiz işlem.' }, 400);
  }

  try {
    if (islem === 'rota') return json({ rota: await rotaHesapla(admin, userId) });
    if (islem === 'plan' || islem === 'zamanlayici') {
      const tarih = todayTR();
      if (!(await isGunu(admin, tarih))) return json({ atlandi: 'iş günü değil' });
      const force = islem === 'plan';
      // Akşam çıkış saati sabit (is_cikis_saati): sadece sabah planlanır ve bildirilir.
      if (body.yon === 'aksam') return json({ atlandi: 'akşam çıkışı sabit' });
      const yonler: Yon[] = ['sabah'];
      const out = [];
      for (const y of yonler) out.push(await planYon(admin, y, force));
      return json({ plan: out });
    }
    return json({ error: 'Bilinmeyen işlem.' }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
