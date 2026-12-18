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

export type DutyOwner = 'ben' | 'baska' | 'yok';
export type TripKind = 'personel_sabah' | 'personel_aksam' | 'ogrenci_sabah' | 'ogrenci_aksam' | 'adres_isi';
export type TripEventKind = 'alindi' | 'birakildi' | 'durak_gecildi' | 'mesaj_gonderildi';

export interface Student {
  id: string;
  takma_ad: string;
  ev_adres: string | null;
  ev_lat: number | null;
  ev_lng: number | null;
  okul_place_id: string | null;
  aile_whatsapp: string | null;
  aktif: boolean;
}

export interface StudentDay {
  id: string;
  student_id: string;
  tarih: string;
  sabah: DutyOwner;
  aksam: DutyOwner;
  not_metni: string | null;
}
