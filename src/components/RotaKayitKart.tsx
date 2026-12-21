import { useFocusEffect } from 'expo-router';
import { Check, CircleDot, Route as RouteIcon, Trash2, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, Chip, ErrorText, Muted, Row } from '@/components/ui';
import { decodePolyline, overlapRatio, type LatLng, type Route, type Yon } from '@/lib/personel';
import { aktifKayit, kaydiBaslat, kaydiBitir, kayitDestekleniyor } from '@/lib/rotaKayit';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

interface Kayit {
  id: string;
  yon: Yon;
  baslangic: string;
  polyline: string;
  mesafe_m: number;
  sure_sn: number;
}

const km = (m: number) => `${(m / 1000).toFixed(1)} km`;
const dk = (sn: number) => `${Math.round(sn / 60)} dk`;

/**
 * "Rotamı kaydet": sahibin kendi kullandığı yolu kaydeder ve hesaplanan rotayla karşılaştırır.
 * Seçilen kayıt haritada turuncu çizgiyle gösterilir (onCompare).
 */
export function RotaKayitKart({ yon, route, routePts, onCompare }: { yon: Yon; route: Route | null; routePts: LatLng[]; onCompare: (pts: LatLng[] | null) => void }) {
  const [kayitlar, setKayitlar] = useState<Kayit[]>([]);
  const [secili, setSecili] = useState<string | null>(null);
  const [aktif, setAktif] = useState(aktifKayit());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('route_recordings').select('id, yon, baslangic, polyline, mesafe_m, sure_sn').eq('yon', yon).order('baslangic', { ascending: false }).limit(5);
    setKayitlar((data as Kayit[]) ?? []);
  }, [yon]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Kayıt sürerken nokta sayısını göster.
  useEffect(() => {
    if (!aktif) return;
    const t = setInterval(() => setAktif(aktifKayit()), 10000);
    return () => clearInterval(t);
  }, [aktif]);

  function sec(k: Kayit | null) {
    setSecili(k?.id ?? null);
    onCompare(k ? decodePolyline(k.polyline) : null);
  }

  async function islem(key: string, fn: () => Promise<string | null>) {
    setBusy(key);
    setError(null);
    const e = await fn();
    setBusy(null);
    if (e) setError(e);
    setAktif(aktifKayit());
    load();
  }

  async function sil(id: string) {
    await supabase.from('route_recordings').delete().eq('id', id);
    if (secili === id) sec(null);
    load();
  }

  const k = kayitlar.find((x) => x.id === secili) ?? null;
  const hesapSure = route ? (route.trafikli_sure_sn ?? route.sure_sn) : 0;
  const ortusme = k && routePts.length ? Math.round(overlapRatio(decodePolyline(k.polyline), routePts) * 100) : null;

  return (
    <Card>
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16, marginBottom: 6 }}>Kendi rotam</Text>
      {aktif ? (
        <>
          <Muted>{`${aktif.yon === 'sabah' ? 'Sabah' : 'Akşam'} rotanız kaydediliyor (${timeLabel(aktif.baslangic)}'dan beri, ${aktif.nokta} konum). Varınca "Kaydı bitir"e basın.`}</Muted>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <View style={{ flex: 2 }}>
              <Button title="Kaydı bitir" icon={Check} variant="success" onPress={() => islem('bitir', () => kaydiBitir())} loading={busy === 'bitir'} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="İptal" icon={X} variant="secondary" onPress={() => islem('iptal', () => kaydiBitir(true))} loading={busy === 'iptal'} />
            </View>
          </View>
        </>
      ) : kayitDestekleniyor ? (
        <>
          <Muted>Her zamanki yolunuzdan giderken kaydedin; hesaplanan rotayla karşılaştırılır. Bu kaydı personel görmez.</Muted>
          <View style={{ marginTop: 10 }}>
            <Button title={`${yon === 'sabah' ? 'Sabah' : 'Akşam'} rotamı kaydet`} icon={CircleDot} variant="secondary" onPress={() => islem('basla', () => kaydiBaslat(yon))} loading={busy === 'basla'} />
          </View>
        </>
      ) : (
        <Muted>Kayıt sadece tabletteki uygulamadan yapılır.</Muted>
      )}
      {error ? <ErrorText>{error}</ErrorText> : null}

      {kayitlar.length ? (
        <View style={{ marginTop: 12 }}>
          {kayitlar.map((x) => (
            <Row
              key={x.id}
              icon={RouteIcon}
              badgeColor={secili === x.id ? colors.warn : colors.faint}
              title={new Date(x.baslangic).toLocaleString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              subtitle={`${km(x.mesafe_m)} · ${dk(x.sure_sn)}${secili === x.id ? ' · haritada turuncu çizgi' : ' · karşılaştırmak için dokunun'}`}
              onPress={() => sec(secili === x.id ? null : x)}
              right={
                <Pressable onPress={() => sil(x.id)} hitSlop={10}>
                  <Trash2 size={18} color={colors.faint} />
                </Pressable>
              }
            />
          ))}
        </View>
      ) : null}

      {k && route ? (
        <View style={{ marginTop: 10, gap: 8 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip color={colors.warn} label={`Sizin: ${km(k.mesafe_m)} · ${dk(k.sure_sn)}`} />
            <Chip color={colors.primaryLight} label={`Hesaplanan: ${km(route.mesafe_m)} · ${dk(hesapSure)}`} />
            {ortusme != null ? <Chip label={`Aynı yol: %${ortusme}`} /> : null}
          </View>
          <Muted>{fark(k, route.mesafe_m, hesapSure)}</Muted>
        </View>
      ) : null}
    </Card>
  );
}

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

function fark(k: Kayit, mesafe: number, sure: number): string {
  const dDk = Math.round((k.sure_sn - sure) / 60);
  const dKm = (k.mesafe_m - mesafe) / 1000;
  const sureMetin = dDk > 0 ? `${dDk} dk daha uzun sürdü` : dDk < 0 ? `${-dDk} dk daha kısa sürdü` : 'aynı sürede bitti';
  const kmMetin = Math.abs(dKm) < 0.1 ? 'mesafe aynı' : `${Math.abs(dKm).toFixed(1)} km ${dKm > 0 ? 'daha uzun' : 'daha kısa'}`;
  return `Sizin yolunuz hesaplanan rotaya göre ${sureMetin}, ${kmMetin}. (Hesaplanan süre o saatin trafiğine göredir; sizin süreniz o günkü gerçek süre.)`;
}
