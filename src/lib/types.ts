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

export type BursTermStatus = 'aktif' | 'kapali';
export type BursRunStatus = 'baslamadi' | 'devam' | 'tamam';
export type BursPaymentStatus = 'bekliyor' | 'odendi' | 'atlandi';

export interface BursTerm {
  id: string;
  ad: string;
  baslangic_yili: number;
  aylik_tutar: number;
  karar_no: string;
  karar_tarihi: string;
  odeme_aylari: number[];
  odeme_gunu: number;
  durum: BursTermStatus;
}

export interface Scholar {
  id: string;
  term_id: string;
  ad_soyad: string;
  iban: string;
  sira_no: number;
  aktif: boolean;
}

export interface BursRun {
  id: string;
  term_id: string;
  donem: string;
  planlanan_tarih: string;
  durum: BursRunStatus;
  tamamlandi_at: string | null;
}

export interface BursPayment {
  id: string;
  run_id: string;
  scholar_id: string;
  tutar: number;
  durum: BursPaymentStatus;
  odendi_at: string | null;
  not_metni: string | null;
}
