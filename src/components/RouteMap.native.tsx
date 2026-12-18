import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useEffect, useRef } from 'react';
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

function GoogleRouteMap({ route, markers = [], car, selected, onPick, height = 320 }: RouteMapProps) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- sadece hazır APK'da yüklenir
  const Maps = require('react-native-maps') as typeof import('react-native-maps');
  const MapView = Maps.default;
  const ref = useRef<MapViewType>(null);

  useEffect(() => {
    if (!route.length) return;
    const t = setTimeout(() => ref.current?.fitToCoordinates(route, { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: false }), 300);
    return () => clearTimeout(t);
  }, [route]);

  return (
    <View style={{ height, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>
      <MapView
        ref={ref}
        style={{ flex: 1 }}
        provider={Maps.PROVIDER_GOOGLE}
        userInterfaceStyle="dark"
        toolbarEnabled={false}
        initialRegion={route.length ? { latitude: route[0].latitude, longitude: route[0].longitude, latitudeDelta: 0.12, longitudeDelta: 0.12 } : undefined}
        onPress={onPick ? (e) => onPick(e.nativeEvent.coordinate) : undefined}
      >
        {route.length ? <Maps.Polyline coordinates={route} strokeColor={colors.primaryLight} strokeWidth={5} /> : null}
        {markers.map((m) => (
          <Maps.Marker key={m.id} coordinate={m.coord} pinColor={m.color} title={m.label} />
        ))}
        {selected ? <Maps.Marker coordinate={selected} pinColor={colors.success} title="Seçilen nokta" /> : null}
        {car ? <Maps.Marker coordinate={car} pinColor={colors.warn} title="Servis" /> : null}
      </MapView>
    </View>
  );
}
