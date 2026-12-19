import { router, useFocusEffect } from 'expo-router';
import { CalendarX, Car, Clock, MapPin, Plus, RefreshCw, Square, UserRound } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { RotaKayitKart } from '@/components/RotaKayitKart';
import { RouteMap } from '@/components/RouteMap';
import { Button, Card, Chip, Columns, ErrorText, Loading, Muted, Row, Screen, SectionTitle, Segmented } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  callRota,
  decodePolyline,
  fetchLastPoint,
  fetchIsCikis,
  fetchPlans,
  fetchRoutes,
  fetchTodayTrips,
  formatPhone,
  KISIM_AD,
  timeOf,
  todayTR,
  tripYon,
  type Absence,
  type DeparturePlan,
  type LivePoint,
  type LiveTrip,
  type Pickup,
  type Route,
  type LatLng,
  type Staff,
  type Yon,
} from '@/lib/personel';
import { aktifYolculuk, surucuDestekleniyor, yolculuguBaslat, yolculuguBitir } from '@/lib/surucu';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

const STAFF_COLORS = ['#F472B6', '#38BDF8', '#FBBF24', '#34D399', '#A78BFA', '#FB923C'];

export default function PersonelServisi() {
  const { can } = useAuth();
  const canWrite = can('servis', true);
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [pickups, setPickups] = useState<Pickup[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [plans, setPlans] = useState<DeparturePlan[]>([]);
  const [isCikis, setIsCikis] = useState('18:00');
  const [trips, setTrips] = useState<LiveTrip[]>([]);
  const [last, setLast] = useState<LivePoint | null>(null);
  const [yon, setYon] = useState<Yon>(new Date().getHours() < 13 ? 'sabah' : 'aksam');
  const [busy, setBusy] = useState<string | null>(null);
  const [kiyas, setKiyas] = useState<LatLng[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [aktif, setAktif] = useState(aktifYolculuk());

  const load = useCallback(async () => {
    const [s, r, p, a, pl, t, ic] = await Promise.all([
      supabase.from('staff').select('id, user_id, ad_soyad, telefon, aktif, ev_lat, ev_lng, ev_guncellendi_at').order('ad_soyad'),
      fetchRoutes(),
      supabase.from('staff_pickups').select('id, staff_id, yon, lat, lng, rota_mesafe_m, not_metni, otomatik'),
      supabase.from('staff_absences').select('id, staff_id, tarih, kisim, aciklama').gte('tarih', todayTR()).lte('tarih', todayTR(7)).order('tarih'),
      fetchPlans(),
      fetchTodayTrips(),
      fetchIsCikis(),
    ]);
    if (s.error) setError(s.error.message);
    setStaff((s.data as Staff[]) ?? []);
    setRoutes(r);
    setPickups((p.data as Pickup[]) ?? []);
    setAbsences((a.data as Absence[]) ?? []);
    setPlans(pl);
    setTrips(t);
    setIsCikis(ic);
    const live = t.find((x) => x.durum === 'suruyor');
    setLast(live ? await fetchLastPoint(live.id) : null);
    setAktif(aktifYolculuk());
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const route = routes.find((r) => r.yon === yon) ?? null;
  const plan = plans.find((p) => p.yon === yon);
  // Sabah: bugünkü canlı trafikli sıra hesaplandıysa o rota gösterilir.
  const bugunRota = yon === 'sabah' && plan?.polyline ? plan.polyline : null;
  const pts = decodePolyline(bugunRota ?? route?.polyline ?? '');
  const colorOf = (id: string) => STAFF_COLORS[Math.max(0, (staff ?? []).findIndex((s) => s.id === id)) % STAFF_COLORS.length];
  const nameOf = (id: string) => staff?.find((s) => s.id === id)?.ad_soyad ?? '';
  const trip = trips.find((t) => tripYon(t) === yon);
  const bugunGelmeyen = absences.filter((a) => a.tarih === todayTR() && (a.kisim === 'tum_gun' || a.kisim === yon));
  const yonPickups = pickups.filter((p) => p.yon === yon);
  const markerColor = (staffId: string) => (bugunGelmeyen.some((a) => a.staff_id === staffId) ? colors.faint : colorOf(staffId));
  // Alış noktaları (dolu) ve personel evleri (ev simgesi) birlikte gösterilir.
  const markers = [
    ...yonPickups.map((p) => ({ id: p.id, coord: { latitude: p.lat, longitude: p.lng }, color: markerColor(p.staff_id), label: `${nameOf(p.staff_id)} · ${p.otomatik ? 'önerilen nokta' : 'kendi seçtiği nokta'}` })),
    ...(staff ?? [])
      .filter((s) => s.aktif && s.ev_lat != null && s.ev_lng != null)
      .map((s) => ({ id: `ev-${s.id}`, kind: 'ev' as const, coord: { latitude: s.ev_lat as number, longitude: s.ev_lng as number }, color: markerColor(s.id), label: `${s.ad_soyad} · ev` })),
  ];

  async function run(key: string, fn: () => Promise<string | null>) {
    setBusy(key);
    setError(null);
    setInfo(null);
    const e = await fn();
    setBusy(null);
    if (e) setError(e);
    load();
  }

  const rotaHesapla = () =>
    run('rota', async () => {
      const { data, error: e } = await callRota({ islem: 'rota' });
      if (!e) setInfo('Rota güncellendi. Personel noktaları yeni rotaya göre ayarlandı.');
      return e ?? (data ? null : 'Yanıt yok');
    });
  const planHesapla = () =>
    run('plan', async () => {
      const { error: e } = await callRota({ islem: 'plan', yon });
      return e;
    });

  if (!staff) return <Loading />;

  const sol = (
    <>
      <Segmented
        value={yon}
        onChange={(v) => {
          setYon(v);
          setKiyas(null);
        }}
        options={[
          { value: 'sabah', label: 'Sabah · ev → iş' },
          { value: 'aksam', label: 'Akşam · iş → ev' },
        ]}
      />
      <View style={{ height: 12 }} />
      <RouteMap route={pts} compare={kiyas} markers={markers} car={trip?.durum === 'suruyor' && last ? { latitude: last.lat, longitude: last.lng } : null} height={360} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {route ? <Chip icon={MapPin} label={`${(route.mesafe_m / 1000).toFixed(1)} km`} /> : null}
        {route ? <Chip icon={Clock} label={`${Math.round((route.trafikli_sure_sn ?? route.sure_sn) / 60)} dk`} /> : null}
        {route ? <Chip label={`Hesaplandı ${new Date(route.hesaplandi_at).toLocaleDateString('tr-TR')}`} /> : null}
      </View>
      {bugunRota ? <Muted>{`Haritadaki rota, bugün ${timeOf(plan!.hesaplandi_at)} itibarıyla canlı trafiğe göre en hızlı sıradır.`}</Muted> : null}
      {markers.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 10 }}>
          {(staff ?? [])
            .filter((s) => s.aktif && (s.ev_lat != null || yonPickups.some((p) => p.staff_id === s.id)))
            .map((s) => (
              <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: markerColor(s.id) }} />
                <Text style={{ color: colors.muted, fontSize: 13 }}>{s.ad_soyad}</Text>
              </View>
            ))}
          <Text style={{ color: colors.faint, fontSize: 13 }}>Ev simgesi: personelin evi · dolu işaret: alış noktası</Text>
        </View>
      ) : null}
      {canWrite ? (
        <View style={{ marginTop: 10 }}>
          <Button title={route ? 'Rotayı yeniden hesapla' : 'Rotayı hesapla'} icon={RefreshCw} variant="secondary" onPress={rotaHesapla} loading={busy === 'rota'} />
        </View>
      ) : null}
      {route && staff.some((s) => s.aktif && s.ev_guncellendi_at && new Date(s.ev_guncellendi_at) > new Date(route.hesaplandi_at)) ? (
        <Card warn>
          <Text style={{ color: colors.warn, fontWeight: '700' }}>Bazı personelin ev konumu rota hesaplandıktan sonra değişti. Rotayı yeniden hesaplayın.</Text>
        </Card>
      ) : null}
      {staff.some((s) => s.aktif && s.ev_lat == null) ? <Muted>{`Ev konumu girilmemiş: ${staff.filter((s) => s.aktif && s.ev_lat == null).map((s) => s.ad_soyad).join(', ')}. Bu kişiler rotaya dahil edilmez.`}</Muted> : null}
      <Muted>Rota, sizin evinizden çıkıp personellerin evlerinden (kendi nokta seçen personelde o noktadan) geçen en hızlı sırayla hesaplanır. Evinizin ilk 300 metresi personele gösterilmez.</Muted>
    </>
  );

  const sag = (
    <>
      <SectionTitle>Bugün · {yon === 'sabah' ? 'sabah' : 'akşam'}</SectionTitle>
      <Card>
        {yon === 'aksam' ? (
          <>
            <Text style={{ color: colors.muted, fontSize: 13 }}>Çıkış (iş yerinden)</Text>
            <Text style={{ color: colors.text, fontSize: 40, fontWeight: '800' }}>{isCikis}</Text>
            <Muted>Akşam çıkış saati sabit; hesaplanmaz ve bildirim gönderilmez.</Muted>
          </>
        ) : plan ? (
          <>
            <Text style={{ color: colors.muted, fontSize: 13 }}>Önerilen çıkış (evden)</Text>
            <Text style={{ color: colors.text, fontSize: 40, fontWeight: '800' }}>{timeOf(plan.onerilen_cikis)}</Text>
            <Muted>{`Trafikle ${Math.round(plan.trafikli_sure_sn / 60)} dk · ${timeOf(plan.hesaplandi_at)} itibarıyla`}</Muted>
          </>
        ) : (
          <Muted>Çıkış saati, saatinden önce canlı trafikle otomatik hesaplanır ve bildirim gelir.</Muted>
        )}
        {canWrite && route && yon === 'sabah' ? (
          <View style={{ marginTop: 10 }}>
            <Button title="Şimdi hesapla" icon={RefreshCw} variant="secondary" onPress={planHesapla} loading={busy === 'plan'} />
          </View>
        ) : null}
      </Card>

      {canWrite ? (
        <Card>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16, marginBottom: 6 }}>Yolculuk</Text>
          {aktif ? (
            <>
              <Muted>{`${aktif.yon === 'sabah' ? 'Sabah' : 'Akşam'} yolculuğu sürüyor. Konum yaklaşık 2 dakikada bir gönderiliyor.`}</Muted>
              <View style={{ marginTop: 10 }}>
                <Button title="Yolculuğu bitir" icon={Square} variant="danger" large onPress={() => run('bitir', yolculuguBitir)} loading={busy === 'bitir'} />
              </View>
            </>
          ) : trip?.durum === 'suruyor' ? (
            <>
              <Muted>Yolculuk başka bir cihazda sürüyor.</Muted>
              <View style={{ marginTop: 10 }}>
                <Button
                  title="Yolculuğu bitir"
                  variant="danger"
                  onPress={() =>
                    run('bitir', async () => {
                      const { error: e } = await supabase.rpc('personel_trip_end', { p_trip: trip.id });
                      return e?.message ?? null;
                    })
                  }
                />
              </View>
            </>
          ) : surucuDestekleniyor ? (
            <>
              <Muted>Başlatınca personel aracın yerini ve tahmini varışı görür; noktasına ~2 dk kala bildirim alır.</Muted>
              <View style={{ marginTop: 10 }}>
                <Button title={`${yon === 'sabah' ? 'Sabah' : 'Akşam'} yolculuğunu başlat`} icon={Car} variant="success" large onPress={() => run('basla', () => yolculuguBaslat(yon))} loading={busy === 'basla'} disabled={!route} />
              </View>
            </>
          ) : (
            <Muted>Yolculuk sadece tabletteki uygulamadan başlatılır.</Muted>
          )}
          {trip?.durum === 'bitti' ? <Muted>{`Bugünkü yolculuk bitti${trip.baslangic ? ` (başlangıç ${timeOf(trip.baslangic)})` : ''}.`}</Muted> : null}
        </Card>
      ) : null}

      {canWrite ? <RotaKayitKart key={yon} yon={yon} route={route} routePts={pts} onCompare={setKiyas} /> : null}

      <SectionTitle>Gelmeyenler (7 gün)</SectionTitle>
      {absences.length ? (
        absences.map((a) => <Row key={a.id} icon={CalendarX} badgeColor={colors.warn} title={nameOf(a.staff_id)} subtitle={`${new Date(`${a.tarih}T12:00:00`).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })} · ${KISIM_AD[a.kisim]}${a.aciklama ? ` · ${a.aciklama}` : ''}`} />)
      ) : (
        <Muted>Bildirilen yok.</Muted>
      )}

      <SectionTitle>Personel</SectionTitle>
      {staff.map((s) => {
        const sb = pickups.some((p) => p.staff_id === s.id && p.yon === 'sabah');
        const ak = pickups.some((p) => p.staff_id === s.id && p.yon === 'aksam');
        return (
          <Row
            key={s.id}
            icon={UserRound}
            badgeColor={s.aktif ? colorOf(s.id) : colors.faint}
            title={`${s.ad_soyad}${s.aktif ? '' : ' (pasif)'}`}
            subtitle={`${formatPhone(s.telefon)} · nokta: sabah ${sb ? '✓' : '—'}, akşam ${ak ? '✓' : '—'}`}
            onPress={() => router.push({ pathname: '/personel/[id]', params: { id: s.id } })}
          />
        );
      })}
      {!staff.length ? <Muted>Henüz personel eklenmedi.</Muted> : null}
      {canWrite ? <Button title="Personel ekle" icon={Plus} onPress={() => router.push('/personel/ekle')} /> : null}
    </>
  );

  return (
    <Screen wide>
      <ErrorText>{error}</ErrorText>
      {info ? <Text style={{ color: colors.success, marginBottom: 8 }}>{info}</Text> : null}
      <Columns left={sol} right={sag} ratio={1.3} />
    </Screen>
  );
}
