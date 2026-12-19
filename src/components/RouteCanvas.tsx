import { useMemo, useState } from 'react';
import { Pressable, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import type { LatLng } from '@/lib/personel';
import { colors } from '@/lib/theme';

export interface MapMarkerSpec {
  id: string;
  coord: LatLng;
  color: string;
  label?: string;
  /** 'ev': personelin evi (içi boş halka); yoksa alış noktası. */
  kind?: 'ev' | 'nokta';
}

export interface RouteMapProps {
  route: LatLng[];
  markers?: MapMarkerSpec[];
  car?: LatLng | null;
  selected?: LatLng | null;
  onPick?: (c: LatLng) => void;
  height?: number;
  /** Karşılaştırma için ikinci rota (ör. kendi kaydınız), turuncu çizilir. */
  compare?: LatLng[] | null;
}

/**
 * Harita yüklenemediğinde (web, eski APK) rotanın şematik çizimi.
 * Dokunulan nokta koordinata çevrilir; böylece nokta seçimi yine çalışır.
 */
export function RouteCanvas({ route, markers = [], car, selected, onPick, height = 320, compare }: RouteMapProps) {
  const [w, setW] = useState(0);
  const pad = 24;

  const proj = useMemo(() => {
    const all = [...route, ...(compare ?? []), ...markers.map((m) => m.coord), ...(car ? [car] : [])];
    if (!all.length || !w) return null;
    const lats = all.map((p) => p.latitude);
    const lngs = all.map((p) => p.longitude);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const kx = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
    const spanX = Math.max((maxLng - minLng) * kx, 1e-4);
    const spanY = Math.max(maxLat - minLat, 1e-4);
    const scale = Math.min((w - 2 * pad) / spanX, (height - 2 * pad) / spanY);
    const ox = (w - spanX * scale) / 2;
    const oy = (height - spanY * scale) / 2;
    return {
      to: (p: LatLng) => ({ x: ox + (p.longitude - minLng) * kx * scale, y: oy + (maxLat - p.latitude) * scale }),
      from: (x: number, y: number): LatLng => ({ latitude: maxLat - (y - oy) / scale, longitude: minLng + (x - ox) / (kx * scale) }),
    };
  }, [route, compare, markers, car, w, height]);

  const d = proj && route.length ? route.map((p, i) => `${i ? 'L' : 'M'}${proj.to(p).x.toFixed(1)},${proj.to(p).y.toFixed(1)}`).join(' ') : '';

  function press(e: GestureResponderEvent) {
    if (!proj || !onPick) return;
    onPick(proj.from(e.nativeEvent.locationX, e.nativeEvent.locationY));
  }

  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ height, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.inset, borderWidth: 1, borderColor: colors.border }}>
      {proj ? (
        <Pressable onPress={press} disabled={!onPick} style={{ flex: 1 }}>
          <Svg width={w} height={height} pointerEvents="none">
            <Rect x={0} y={0} width={w} height={height} fill={colors.inset} />
            {proj && compare?.length ? (
              <Path d={compare.map((p, i) => `${i ? 'L' : 'M'}${proj.to(p).x.toFixed(1)},${proj.to(p).y.toFixed(1)}`).join(' ')} stroke={colors.warn} strokeWidth={3} strokeDasharray="6 5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            ) : null}
            <Path d={d} stroke={colors.primary} strokeOpacity={0.35} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d={d} stroke={colors.primaryLight} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {route.length ? (
              <G>
                <Circle cx={proj.to(route[0]).x} cy={proj.to(route[0]).y} r={6} fill={colors.text} />
                <Circle cx={proj.to(route[route.length - 1]).x} cy={proj.to(route[route.length - 1]).y} r={6} fill={colors.text} stroke={colors.primary} strokeWidth={3} />
              </G>
            ) : null}
            {markers.map((m) => (
              m.kind === 'ev' ? (
                <Circle key={m.id} cx={proj.to(m.coord).x} cy={proj.to(m.coord).y} r={7} fill={colors.bg} stroke={m.color} strokeWidth={3} />
              ) : (
                <Circle key={m.id} cx={proj.to(m.coord).x} cy={proj.to(m.coord).y} r={8} fill={m.color} stroke={colors.bg} strokeWidth={2} />
              )
            ))}
            {selected ? <Circle cx={proj.to(selected).x} cy={proj.to(selected).y} r={11} fill={colors.success} stroke="#fff" strokeWidth={3} /> : null}
            {car ? (
              <G>
                <Circle cx={proj.to(car).x} cy={proj.to(car).y} r={18} fill={colors.warn} fillOpacity={0.25} />
                <Circle cx={proj.to(car).x} cy={proj.to(car).y} r={9} fill={colors.warn} stroke="#fff" strokeWidth={3} />
              </G>
            ) : null}
          </Svg>
        </Pressable>
      ) : null}
      {!route.length ? (
        <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <Text style={{ color: colors.muted, textAlign: 'center' }}>Rota henüz hesaplanmadı.</Text>
        </View>
      ) : null}
    </View>
  );
}
