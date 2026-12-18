import * as Clipboard from 'expo-clipboard';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CalendarX, Copy, House, KeyRound, MessageCircle, Phone, Power, Trash2 } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { RouteMap } from '@/components/RouteMap';
import { Button, Card, Columns, ErrorText, Field, Loading, Muted, Row, Screen, SectionTitle, Segmented } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  callHesap,
  decodePolyline,
  fetchRoutes,
  formatPhone,
  KISIM_AD,
  loginMessage,
  parseCoords,
  randomPassword,
  todayTR,
  type Absence,
  type AbsencePart,
  type Pickup,
  type Route,
  type Staff,
  type Yon,
} from '@/lib/personel';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

export default function PersonelKart() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can, profile } = useAuth();
  const canWrite = can('servis', true);
  const isOwner = profile?.rol === 'sahip';
  const [s, setS] = useState<Staff | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [pickups, setPickups] = useState<Pickup[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [yon, setYon] = useState<Yon>('sabah');
  const [sifre, setSifre] = useState<string | null>(null);
  const [kisim, setKisim] = useState<AbsencePart>('tum_gun');
  const [tarih, setTarih] = useState(todayTR(1));
  const [evText, setEvText] = useState('');
  const [evInfo, setEvInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [st, r, p, a] = await Promise.all([
      supabase.from('staff').select('id, user_id, ad_soyad, telefon, aktif, ev_lat, ev_lng, ev_guncellendi_at').eq('id', id).maybeSingle(),
      fetchRoutes(),
      supabase.from('staff_pickups').select('id, staff_id, yon, lat, lng, rota_mesafe_m, not_metni, otomatik').eq('staff_id', id),
      supabase.from('staff_absences').select('id, staff_id, tarih, kisim, aciklama').eq('staff_id', id).gte('tarih', todayTR()).order('tarih'),
    ]);
    if (st.error) setError(st.error.message);
    const staff = (st.data as Staff | null) ?? null;
    setS(staff);
    if (staff?.ev_lat != null && staff.ev_lng != null) setEvText(`${staff.ev_lat}, ${staff.ev_lng}`);
    setRoutes(r);
    setPickups((p.data as Pickup[]) ?? []);
    setAbsences((a.data as Absence[]) ?? []);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const route = routes.find((r) => r.yon === yon);
  const pts = useMemo(() => (route ? decodePolyline(route.polyline) : []), [route]);
  const pickup = pickups.find((p) => p.yon === yon);

  if (!s) return <Loading />;

  async function yeniSifre() {
    const p = randomPassword();
    setBusy('sifre');
    setError(null);
    const e = await callHesap({ islem: 'sifre', staff_id: s!.id, sifre: p });
    setBusy(null);
    if (e) return setError(e);
    setSifre(p);
  }

  async function durum() {
    setBusy('durum');
    setError(null);
    const e = await callHesap({ islem: 'durum', staff_id: s!.id, aktif: !s!.aktif });
    setBusy(null);
    if (e) return setError(e);
    load();
  }

  async function evKaydet() {
    const c = parseCoords(evText);
    if (!c) return setError('Ev konumu: enlem ve boylamı yazın (ör. 37,1469889, 37,4056182).');
    setError(null);
    const { error: e } = await supabase.from('staff').update({ ev_lat: c.lat, ev_lng: c.lng }).eq('id', s!.id);
    if (e) return setError(e.message);
    setEvInfo('Ev konumu kaydedildi. Personel servisi ekranında rotayı yeniden hesaplayın.');
    load();
  }

  async function gelmiyor() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) return setError('Tarih YYYY-AA-GG biçiminde olmalı.');
    const { error: e } = await supabase.from('staff_absences').upsert({ staff_id: s!.id, tarih, kisim }, { onConflict: 'staff_id,tarih,kisim' });
    if (e) return setError(e.message);
    load();
  }

  async function sil(a: Absence) {
    const { error: e } = await supabase.from('staff_absences').delete().eq('id', a.id);
    if (e) return setError(e.message);
    load();
  }

  const msg = sifre ? loginMessage(s.ad_soyad, s.telefon, sifre) : '';

  const sol = (
    <>
      <Card>
        <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>{s.ad_soyad}</Text>
        <Muted>{`${formatPhone(s.telefon)} · ${s.aktif ? 'aktif' : 'pasif (giriş yapamaz)'}${s.user_id ? '' : ' · hesap bağlı değil'}`}</Muted>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <Button title="Ara" icon={Phone} variant="secondary" onPress={() => Linking.openURL(`tel:+${s.telefon}`)} />
          <Button title="WhatsApp" icon={MessageCircle} variant="secondary" onPress={() => Linking.openURL(`https://wa.me/${s.telefon}`)} />
        </View>
      </Card>

      <SectionTitle>Ev konumu</SectionTitle>
      <Card>
        <Muted>{s.ev_lat != null ? `Kayıtlı${s.ev_guncellendi_at ? ` (${new Date(s.ev_guncellendi_at).toLocaleDateString('tr-TR')})` : ''}. Rota bu konumdan geçecek şekilde hesaplanır.` : 'Henüz yok. Siz yazabilirsiniz ya da personel kendi uygulamasından "Ev konumumu kaydet" ile girebilir.'}</Muted>
        {canWrite ? (
          <>
            <View style={{ height: 8 }} />
            <Field label="Enlem, boylam" value={evText} onChangeText={setEvText} placeholder="37,1469889, 37,4056182" autoCapitalize="none" />
            <Button title="Ev konumunu kaydet" icon={House} variant="secondary" onPress={evKaydet} />
            {evInfo ? <Text style={{ color: colors.success, marginTop: 8 }}>{evInfo}</Text> : null}
          </>
        ) : null}
      </Card>

      <SectionTitle>Alınacağı nokta</SectionTitle>
      <Segmented
        value={yon}
        onChange={setYon}
        options={[
          { value: 'sabah', label: 'Sabah' },
          { value: 'aksam', label: 'Akşam' },
        ]}
      />
      <View style={{ height: 10 }} />
      <RouteMap route={pts} selected={pickup ? { latitude: pickup.lat, longitude: pickup.lng } : null} height={280} />
      <Muted>{pickup ? `Rotanın ${(pickup.rota_mesafe_m / 1000).toFixed(1)}. km'sinde.${pickup.not_metni ? ` Not: ${pickup.not_metni}` : ''}` : 'Personel bu yön için henüz nokta seçmedi.'}</Muted>
    </>
  );

  const sag = (
    <>
      <SectionTitle>Gelmeyeceği günler</SectionTitle>
      {absences.map((a) => (
        <Row
          key={a.id}
          icon={CalendarX}
          badgeColor={colors.warn}
          title={new Date(`${a.tarih}T12:00:00`).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })}
          subtitle={`${KISIM_AD[a.kisim]}${a.aciklama ? ` · ${a.aciklama}` : ''}`}
          right={canWrite ? <Button title="" icon={Trash2} variant="danger" onPress={() => sil(a)} /> : undefined}
        />
      ))}
      {!absences.length ? <Muted>Kayıt yok.</Muted> : null}
      {canWrite ? (
        <Card>
          <Field label="Tarih (YYYY-AA-GG)" value={tarih} onChangeText={setTarih} autoCapitalize="none" />
          <Segmented
            value={kisim}
            onChange={setKisim}
            options={[
              { value: 'tum_gun', label: 'Tüm gün' },
              { value: 'sabah', label: 'Sabah' },
              { value: 'aksam', label: 'Akşam' },
            ]}
          />
          <View style={{ marginTop: 10 }}>
            <Button title="Gelmeyecek olarak ekle" variant="secondary" onPress={gelmiyor} />
          </View>
        </Card>
      ) : null}

      {isOwner ? (
        <>
          <SectionTitle>Hesap</SectionTitle>
          <Card>
            {sifre ? (
              <>
                <Text style={{ color: colors.success, fontWeight: '700', marginBottom: 6 }}>Yeni şifre: {sifre}</Text>
                <View style={{ gap: 8 }}>
                  <Button title="WhatsApp ile gönder" icon={MessageCircle} variant="whatsapp" onPress={() => Linking.openURL(`https://wa.me/${s.telefon}?text=${encodeURIComponent(msg)}`)} />
                  <Button title="Kopyala" icon={Copy} variant="secondary" onPress={() => Clipboard.setStringAsync(msg)} />
                </View>
              </>
            ) : (
              <Button title="Yeni şifre ver" icon={KeyRound} variant="secondary" onPress={yeniSifre} loading={busy === 'sifre'} />
            )}
            <View style={{ height: 8 }} />
            <Button title={s.aktif ? 'Pasif yap (giriş kapanır)' : 'Tekrar aktif yap'} icon={Power} variant={s.aktif ? 'danger' : 'success'} onPress={durum} loading={busy === 'durum'} />
          </Card>
        </>
      ) : null}
    </>
  );

  return (
    <Screen wide>
      <Stack.Screen options={{ title: s.ad_soyad }} />
      <ErrorText>{error}</ErrorText>
      <Columns left={sol} right={sag} ratio={1.2} />
    </Screen>
  );
}
