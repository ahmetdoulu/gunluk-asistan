import { RouteCanvas, type RouteMapProps } from './RouteCanvas';

export type { MapMarkerSpec, RouteMapProps } from './RouteCanvas';

/** Web: harita anahtarı web'e açılmadı; şematik çizim kullanılır. */
export function RouteMap(props: RouteMapProps) {
  return <RouteCanvas {...props} />;
}

export const nativeMapsReady = false;
