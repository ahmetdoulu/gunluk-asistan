import { useFocusEffect } from 'expo-router';
import * as Location from 'expo-location';
import { CalendarX, Check, Clock, House, LogOut, MapPin, Navigation, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { RouteMap } from '@/components/RouteMap';
import { Button, Card, Chip, Columns, ErrorText, Field, GradientCard, Loading, Muted, Row, Screen, SectionTitle, Segmented } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  decodePolyline,
  etaMinutes,
  fetchLastPoint,
  fetchIsCikis,
  fetchPlans,
  fetchRoutes,
  fetchTodayTrips,
  KISIM_AD,
  routeLength,
  snapToRoute,
  timeOf,
  todayTR,
  tripYon,
  type Absence,
  type AbsencePart,
  type DeparturePlan,
  type LatLng,
  type LivePoint,
  type LiveTrip,
  type Pickup,
  type Route,
  type Yon,
} from '@/lib/personel';
import { supabase } from '@/lib/supabase';
import { colors, gradients } from '@/lib/theme';

const MAX_UZAKLIK_M = 400;

function tarihAd(t: string): string {
  if (t === todayTR()) return 'Bugün';
  if (t === todayTR(1)) return 'Yarın';
  return new Date(`${t}T12:00:00`).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
}

export default function PersonelHome() {
  const { profile, signOut } = useAuth();
  const [staffId, setStaffId] = useState<string | null | undefined>(undefined);
  const [evVar, setEvVar] = useState(false);
  const [ev, setEv] = useState<{ latitude: number; longitude: number } | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [pickups, setPickups] = useState<Pickup[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [plans, setPlans] = useState<DeparturePlan[]>([]);
  const [isCikis, setIsCikis] = useState('18:00');
  const [trips, setTrips] = useState<LiveTrip[]>([]);
  const [last, setLast] = useState<LivePoint | null>(null);
  const [yon, setYon] = useState<Yon>(new Date().getHours() < 13 ? 'sabah' : 'aksam');
  const [secim, setSecim] = useState<{ point: LatLng; along: number } | null>(null);
  const [not, setNot] = useState('');
  const [gTarih, setGTarih] = useState<'bugun' | 'yarin'>('bugun');
  const [gKisim, setGKisim] = useState<AbsencePart>('tum_gun');
  const [gAciklama, setGAciklama] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [st, r, p, a, pl, t, ic] = await Promise.all([
      supabase.from('staff').select('id, ev_lat, ev_lng').maybeSingle(),
      fetchRoutes(),
      supabase.from('staff_pickups').select('id, staff_id, yon, lat, lng, rota_mesafe_m, not_metni, otomatik'),
      supabase.from('staff_absences').select('id, staff_id, tarih, kisim, aciklama').gte('tarih', todayTR()).order('tarih'),
      fetchPlans(),
      fetchTodayTrips(),
      fetchIsCikis(),
    ]);
    setStaffId((st.data?.id as string | undefined) ?? null);
    setEvVar(st.data?.ev_lat != null);
    setEv(st.data?.ev_lat != null && st.data?.ev_lng != null ? { latitude: st.data.ev_lat as number, longitude: st.data.ev_lng as number } : null);
    setRoutes(r);
    setPickups((p.data as Pickup[]) ?? []);
    setAbsences((a.data as Absence[]) ?? []);
    setPlans(pl);
    setTrips(t);
    setIsCikis(ic);
    const live = t.find((x) => x.durum === 'suruyor');
    setLast(live ? await fetchLastPoint(live.id) : null);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Canlı konum ve yolculuk değişiklikleri anında gelsin; ayrıca dakikada bir yenile.
  useEffect(() => {
    const ch = supabase
      .channel('personel-canli')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_locations' }, (m) => {
        const r = m.new as LivePoint;
        setLast({ lat: r.lat, lng: r.lng, alinan_at: r.alinan_at, hiz_kmh: r.hiz_kmh });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, () => load())
      .subscribe();
    const iv = setInterval(load, 60000);
    return () => {
      clearInterval(iv);
      supabase.removeChannel(ch);
    };
  }, [load]);

  const route = routes.find((r) => r.yon === yon) ?? null;
  const pts = useMemo(() => (route ? decodePolyline(route.polyline) : []), [route]);
  const pickup = pickups.find((p) => p.yon === yon);
  const plan = plans.find((p) => p.yon === yon);
  const liveTrip = trips.find((t) => t.durum === 'suruyor');
  const car = liveTrip && last ? { latitude: last.lat, longitude: last.lng } : null;
  const showYon: Yon = liveTrip ? tripYon(liveTrip) : yon;

  // Tahmini alınma saati
  let tahmin: string | null = null;
  let etaDk: number | null = null;
  const benimSn = staffId ? plan?.alinma_sn?.[staffId] : undefined;
  const planPolyline = plan?.polyline ?? null;
  const gunPts = planPolyline ? decodePolyline(planPolyline) : null;
  const benimNokta = pickup ? { latitude: pickup.lat, longitude: pickup.lng } : ev;
  if (liveTrip && car && route && tripYon(liveTrip) === yon && gunPts && benimNokta && tripYon(liveTrip) === 'sabah') {
    // Bugünkü canlı trafikli rota üzerinde kalan yol
    const gunRoute = { ...route, mesafe_m: routeLength(gunPts), trafikli_sure_sn: plan?.trafikli_sure_sn ?? route.sure_sn, sure_sn: plan?.trafikli_sure_sn ?? route.sure_sn };
    etaDk = etaMinutes(gunRoute, gunPts, car, snapToRoute(gunPts, benimNokta).along);
  } else if (liveTrip && car && route && pickup && tripYon(liveTrip) === yon) {
    etaDk = etaMinutes(route, pts, car, pickup.rota_mesafe_m);
  } else if (plan && benimSn != null) {
    tahmin = timeOf(new Date(new Date(plan.onerilen_cikis).getTime() + benimSn * 1000).toISOString());
  } else if (plan && route && pickup) {
    const full = route.mesafe_m;
    const kesik = routeLength(pts);
    const bas = yon === 'sabah' ? Math.max(0, full - kesik) : 0;
    const frac = Math.min(1, (bas + pickup.rota_mesafe_m) / full);
    tahmin = timeOf(new Date(new Date(plan.onerilen_cikis).getTime() + frac * plan.trafikli_sure_sn * 1000).toISOString());
  }

  function pick(c: LatLng) {
    if (!pts.length) return;
    const s = snapToRoute(pts, c);
    if (s.off > MAX_UZAKLIK_M) {
      setSecim(null);
      return setError(`Rotaya çok uzak (${Math.round(s.off)} m). Mor çizginin üzerine ya da yakınına dokunun.`);
    }
    setError(null);
    setSecim({ point: s.point, along: s.along });
  }

  async function kaydet() {
    if (!secim || !staffId) return;
    setBusy('nokta');
    const { error: e } = await supabase
      .from('staff_pickups')
      .upsert(
        { staff_id: staffId, yon, lat: secim.point.latitude, lng: secim.point.longitude, rota_mesafe_m: Math.round(secim.along), not_metni: not.trim() || null, otomatik: false },
        { onConflict: 'staff_id,yon' },
      );
    setBusy(null);
    if (e) return setError(e.message);
    setSecim(null);
    setNot('');
    setInfo(`${yon === 'sabah' ? 'Sabah' : 'Akşam'} noktanız kaydedildi.`);
    load();
  }

  async function gelmiyorum() {
    if (!staffId) return;
    setBusy('gelmiyor');
    const { error: e } = await supabase
      .from('staff_absences')
      .upsert({ staff_id: staffId, tarih: gTarih === 'bugun' ? todayTR() : todayTR(1), kisim: gKisim, aciklama: gAciklama.trim() || null }, { onConflict: 'staff_id,tarih,kisim' });
    setBusy(null);
    if (e) return setError(e.message);
    setGAciklama('');
    setInfo('Bildirildi, servis sahibine haber gitti.');
    load();
  }

  async function evKaydet() {
    setBusy('ev');
    setError(null);
    try {
      const izin = await Location.requestForegroundPermissionsAsync();
      if (!izin.granted) throw new Error('Konum izni verilmedi.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { error: e } = await supabase.rpc('personel_ev_kaydet', { p_lat: pos.coords.latitude, p_lng: pos.coords.longitude });
      if (e) throw new Error(e.message);
      setInfo('Ev konumunuz kaydedildi. Servis rotası buna göre yeniden hesaplanacak.');
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(null);
  }

  async function iptal(a: Absence) {
    const { error: e } = await supabase.from('staff_absences').delete().eq('id', a.id);
    if (e) return setError(e.message);
    load();
  }

  if (staffId === undefined) return <Loading />;
  if (staffId === null) {
    return (
      <Screen>
        <Card>
          <Muted>Hesabınız bir personel kartına bağlı değil ya da pasif. Servis sahibiyle görüşün.</Muted>
        </Card>
        <Button title="Çıkış yap" icon={LogOut} variant="secondary" onPress={signOut} />
      </Screen>
    );
  }

  const durum = (
    <GradientCard colors={liveTrip ? gradients.servis : gradients.accent}>
      <Text style={{ color: '#fff', opacity: 0.85, fontSize: 14, fontWeight: '600' }}>
        {liveTrip ? `${tripYon(liveTrip) === 'sabah' ? 'Sabah' : 'Akşam'} servisi yolda` : `${yon === 'sabah' ? 'Sabah' : 'Akşam'} servisi`}
      </Text>
      {liveTrip ? (
        <>
          <Text style={{ color: '#fff', fontSize: 34, fontWeight: '800', marginTop: 4 }}>
            {etaDk != null ? (etaDk <= 1 ? 'Geliyor' : `~${etaDk} dk`) : car ? 'Yolda' : 'Başladı'}
          </Text>
          <Text style={{ color: '#fff', opacity: 0.85, marginTop: 4 }}>
            {last ? `Son konum ${timeOf(last.alinan_at)}${last.hiz_kmh != null ? ` · ${Math.round(last.hiz_kmh)} km/s` : ''}` : 'Konum bekleniyor'}
            {!pickup ? ' · noktanızı seçmediniz' : ''}
          </Text>
        </>
      ) : yon === 'aksam' ? (
        <>
          <Text style={{ color: '#fff', fontSize: 34, fontWeight: '800', marginTop: 4 }}>{isCikis}</Text>
          <Text style={{ color: '#fff', opacity: 0.85, marginTop: 4 }}>İş yerinden çıkış saati</Text>
        </>
      ) : plan ? (
        <>
          <Text style={{ color: '#fff', fontSize: 34, fontWeight: '800', marginTop: 4 }}>{tahmin ?? timeOf(plan.onerilen_cikis)}</Text>
          <Text style={{ color: '#fff', opacity: 0.85, marginTop: 4 }}>{tahmin ? `Tahmini alınma saatiniz · çıkış ${timeOf(plan.onerilen_cikis)}` : `Çıkış saati · trafikle ${Math.round(plan.trafikli_sure_sn / 60)} dk`}</Text>
        </>
      ) : (
        <Text style={{ color: '#fff', marginTop: 6 }}>Çıkış saati, servisten önce trafiğe göre hesaplanınca burada görünür ve bildirim gelir.</Text>
      )}
    </GradientCard>
  );

  const harita = (
    <>
      {!liveTrip ? (
        <Segmented
          value={yon}
          onChange={(v) => {
            setYon(v);
            setSecim(null);
          }}
          options={[
            { value: 'sabah', label: 'Sabah' },
            { value: 'aksam', label: 'Akşam' },
          ]}
        />
      ) : null}
      <View style={{ height: 10 }} />
      <RouteMap
        route={showYon === yon ? pts : []}
        car={car}
        selected={secim?.point ?? (pickup ? { latitude: pickup.lat, longitude: pickup.lng } : null)}
        onPick={liveTrip ? undefined : pick}
        height={380}
      />
      {!route ? (
        <Muted>Rota henüz hazır değil.</Muted>
      ) : secim ? (
        <Card>
          <Text style={{ color: colors.text, fontWeight: '700', marginBottom: 6 }}>Bu nokta: {`rotanın ${(secim.along / 1000).toFixed(1)}. km'si`}</Text>
          <Field label="Not (isteğe bağlı, ör. eczane önü)" value={not} onChangeText={setNot} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button title="Kaydet" icon={Check} variant="success" onPress={kaydet} loading={busy === 'nokta'} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Vazgeç" icon={X} variant="secondary" onPress={() => setSecim(null)} />
            </View>
          </View>
        </Card>
      ) : !liveTrip ? (
        <Muted>{pickup ? `${pickup.otomatik ? 'Alış noktanız ana yol üzerinde, evinize kısa yürüme mesafesinde önerildi' : 'Noktanız kayıtlı'}${pickup.not_metni ? ` (${pickup.not_metni})` : ''}. Değiştirmek için haritada rota üzerinde başka bir yere dokunun.` : 'Alınmak istediğiniz yere, mor rota çizgisinin üzerinde dokunun.'}</Muted>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
        <Chip icon={MapPin} label={`Sabah noktası ${pickups.some((p) => p.yon === 'sabah') ? '✓' : '—'}`} />
        <Chip icon={MapPin} label={`Akşam noktası ${pickups.some((p) => p.yon === 'aksam') ? '✓' : '—'}`} />
        {car ? <Chip icon={Navigation} color={colors.warn} label="Turuncu: servis" /> : null}
      </View>
    </>
  );

  const gelmeme = (
    <>
      <SectionTitle>Gelmiyorum</SectionTitle>
      <Card>
        <Segmented
          value={gTarih}
          onChange={setGTarih}
          options={[
            { value: 'bugun', label: 'Bugün' },
            { value: 'yarin', label: 'Yarın' },
          ]}
        />
        <View style={{ height: 8 }} />
        <Segmented
          value={gKisim}
          onChange={setGKisim}
          options={[
            { value: 'tum_gun', label: 'Tüm gün' },
            { value: 'sabah', label: 'Sabah' },
            { value: 'aksam', label: 'Akşam' },
          ]}
        />
        <View style={{ height: 10 }} />
        <Field label="Açıklama (isteğe bağlı)" value={gAciklama} onChangeText={setGAciklama} />
        <Button title="Bildir" icon={CalendarX} variant="danger" onPress={gelmiyorum} loading={busy === 'gelmiyor'} />
      </Card>
      {absences.map((a) => (
        <Row key={a.id} icon={Clock} badgeColor={colors.warn} title={`${tarihAd(a.tarih)} · ${KISIM_AD[a.kisim]}`} subtitle={a.aciklama ?? undefined} right={<Button title="İptal" variant="secondary" onPress={() => iptal(a)} />} />
      ))}
    </>
  );

  return (
    <Screen wide>
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '800', marginBottom: 12 }}>Merhaba {profile?.ad_soyad?.split(' ')[0] ?? ''}</Text>
      <ErrorText>{error}</ErrorText>
      {info ? <Text style={{ color: colors.success, marginBottom: 8 }}>{info}</Text> : null}
      <Columns
        ratio={1.3}
        left={
          <>
            {durum}
            <View style={{ height: 12 }} />
            {harita}
          </>
        }
        right={
          <>
            <SectionTitle>Ev konumum</SectionTitle>
            <Card>
              <Muted>{evVar ? 'Kayıtlı. Taşındıysanız evdeyken tekrar kaydedin.' : 'Servis rotası evlerin konumuna göre çıkarılır. Evdeyken aşağıdaki düğmeye basın.'} Ev konumunuzu sadece servis sahibi görür.</Muted>
              <View style={{ height: 10 }} />
              <Button title={evVar ? 'Ev konumumu güncelle' : 'Şu an evdeyim, konumumu kaydet'} icon={House} variant={evVar ? 'secondary' : 'primary'} onPress={evKaydet} loading={busy === 'ev'} />
            </Card>
            {gelmeme}
            <View style={{ height: 16 }} />
            <Button title="Çıkış yap" icon={LogOut} variant="secondary" onPress={signOut} />
          </>
        }
      />
    </Screen>
  );
}
