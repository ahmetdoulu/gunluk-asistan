import type { Yon } from './personel';

// Web'de arka plan konumu yok: rota kaydı sadece Android uygulamasında.
export const kayitDestekleniyor = false;

export function aktifKayit(): { yon: Yon; baslangic: string; nokta: number } | null {
  return null;
}

export async function kaydiBaslat(_yon: Yon): Promise<string | null> {
  return 'Rota kaydı sadece tabletteki Android uygulamasında çalışır.';
}

export async function kaydiBitir(_iptal = false): Promise<string | null> {
  return null;
}
