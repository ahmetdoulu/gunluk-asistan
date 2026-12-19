import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useEffect, useRef } from 'react';
import { House } from 'lucide-react-native';
import { View } from 'react-native';
import type MapViewType from 'react-native-maps';

import { colors } from '@/lib/theme';
import { RouteCanvas, type RouteMapProps } from './RouteCanvas';

export type { MapMarkerSpec, RouteMapProps } from './RouteCanvas';

function versionAtLeast(v: string | null | undefined, min: string): boolean {
  const a = (v ?? '0').split('.').map(Number);
  const b = min.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return true;
}

/**
 * Google haritası sadece harita anahtarıyla derlenmiş APK'da (1.1.0+) açılır;
 * eski APK'da anahtarsız harita uygulamayı kapatacağı için şematik çizim gösterilir.
 */
export const nativeMapsReady =
  versionAtLeast(Updates.runtimeVersion, '1.1.0') || versionAtLeast(Constants.nativeAppVersion, '1.1.0');

export function RouteMap(props: RouteMapProps) {
  if (!nativeMapsReady) return <RouteCanvas {...props} />;
  return <GoogleRouteMap {...props} />;
}

function GoogleRouteMap({ route, markers = [], car, selected, onPick, height = 320, compare }: RouteMapProps) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- sadece hazır APK'da yüklenir
  const Maps = require('react-native-maps') as typeof import('react-native-maps');
  const MapView = Maps.default;
  const ref = useRef<MapViewType>(null);

  useEffect(() => {
    const hepsi = [...route, ...(compare ?? [])];
    if (!hepsi.length) return;
    const t = setTimeout(() => ref.current?.fitToCoordinates(hepsi, { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: false }), 300);
    return () => clearTimeout(t);
  }, [route, compare]);

  return (
    <View style={{ height, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>
      <MapView
        ref={ref}
        style={{ flex: 1 }}
        provider={Maps.PROVIDER_GOOGLE}
        userInterfaceStyle="dark"
        customMapStyle={SADE_KOYU}
        showsPointsOfInterests={false}
        showsBuildings={false}
        showsIndoors={false}
        showsTraffic={false}
        toolbarEnabled={false}
        initialRegion={route.length ? { latitude: route[0].latitude, longitude: route[0].longitude, latitudeDelta: 0.12, longitudeDelta: 0.12 } : undefined}
        onPress={onPick ? (e) => onPick(e.nativeEvent.coordinate) : undefined}
      >
        {compare?.length ? <Maps.Polyline coordinates={compare} strokeColor={colors.warn} strokeWidth={4} lineDashPattern={[12, 8]} /> : null}
        {route.length ? <Maps.Polyline coordinates={route} strokeColor={colors.primaryLight} strokeWidth={5} /> : null}
        {markers.map((m) => (
          m.kind === 'ev' ? (
            <Maps.Marker key={m.id} coordinate={m.coord} title={m.label} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.bg, borderWidth: 2, borderColor: m.color, alignItems: 'center', justifyContent: 'center' }}>
                <House size={14} color={m.color} />
              </View>
            </Maps.Marker>
          ) : (
            <Maps.Marker key={m.id} coordinate={m.coord} pinColor={m.color} title={m.label} />
          )
        ))}
        {selected ? <Maps.Marker coordinate={selected} pinColor={colors.success} title="Seçilen nokta" /> : null}
        {car ? <Maps.Marker coordinate={car} pinColor={colors.warn} title="Servis" /> : null}
      </MapView>
    </View>
  );
}

/** Koyu, sade harita: mekanlar, işletmeler, toplu taşıma ve ikonlar gizli; sadece yollar ve yer adları. */
const SADE_KOYU = [
  { elementType: 'geometry', stylers: [{ color: '#151b26' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8a94a6' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0b0f17' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2a3346' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#202838' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3a4560' }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0e1a2b' }] },
  { featureType: 'landscape.man_made', stylers: [{ color: '#171e2b' }] },
];
