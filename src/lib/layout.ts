import { useWindowDimensions } from 'react-native';

/**
 * Ekran düzeni: telefon / tablet, dikey / yatay.
 * - tablet: kısa kenar ≥ 600 dp (Honor tablet dahil)
 * - wide: genişlik ≥ 900 dp (tablet yatay); iki sütunlu ekranlar ve yan menü
 */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  const tablet = Math.min(width, height) >= 600;
  const landscape = width > height;
  const wide = width >= 900;
  return {
    width,
    height,
    tablet,
    landscape,
    wide,
    /** Kart ızgarası için sütun sayısı. */
    columns: wide ? 3 : width >= 600 ? 2 : 1,
    /** İçerik için en fazla genişlik. */
    maxWidth: wide ? 1280 : 760,
  };
}
