export type AppRole = 'sahip' | 'yetkili' | 'izleyici' | 'personel';
export type AppModule = 'servis' | 'ogrenci' | 'aile' | 'burs' | 'rapor' | 'ayarlar';
export type PermLevel = 'oku' | 'yaz' | 'kendi';
export type PlaceType = 'ev' | 'is_yeri' | 'okul' | 'diger';

export interface Profile {
  id: string;
  ad_soyad: string;
  rol: AppRole;
  aktif: boolean;
}

export interface ModulePermission {
  id: string;
  user_id: string;
  modul: AppModule;
  yetki: PermLevel;
}

export interface Place {
  id: string;
  ad: string;
  tur: PlaceType;
  adres: string | null;
  lat: number | null;
  lng: number | null;
}

export interface Holiday {
  id: string;
  tarih: string; // YYYY-MM-DD
  ad: string;
  okul_kapali: boolean;
  is_kapali: boolean;
}

export interface AppSetting {
  anahtar: string;
  deger: unknown;
  aciklama: string | null;
  personel_gorebilir: boolean;
}
