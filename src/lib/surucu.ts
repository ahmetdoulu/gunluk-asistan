import type { Yon } from './personel';

// Web'de arka plan konumu yok: sürücü modu sadece Android uygulamasında.
export const surucuDestekleniyor = false;

export function aktifYolculuk(): { tripId: string; yon: Yon } | null {
  return null;
}

export async function yolculuguBaslat(_yon: Yon): Promise<string | null> {
  return 'Sürücü modu sadece tabletteki Android uygulamasında çalışır.';
}

export async function yolculuguBitir(): Promise<string | null> {
  return null;
}
