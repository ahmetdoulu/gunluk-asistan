import { Bus, ChartColumn, GraduationCap, HandHeart, School, Settings, type LucideIcon } from 'lucide-react-native';

import type { AppModule } from './types';
import { colors, gradients } from './theme';

/**
 * Modül kayıt defteri. Yeni bir modül eklemek için buraya bir satır eklenir;
 * ana ekran kutucukları ve sekmelerdeki listeler buradan üretilir.
 * `href` boşsa modül henüz geliştirilmedi ("Yakında" görünür).
 */
export type TabKey = 'servis' | 'dernek' | 'rapor' | 'diger';

export interface ModuleEntry {
  key: string;
  modul: AppModule;
  tab: TabKey;
  title: string;
  subtitle: string;
  color: string;
  icon: LucideIcon;
  gradient: readonly [string, string];
  href?: string;
}

export const MODULES: ModuleEntry[] = [
  { key: 'personel-servisi', modul: 'servis', tab: 'servis', title: 'Personel Servisi', subtitle: 'Rota, personel noktaları, canlı takip', color: colors.servis, gradient: gradients.servis, icon: Bus, href: '/personel' },
  { key: 'ogrenci-servisi', modul: 'ogrenci', tab: 'servis', title: 'Öğrenci Servisi', subtitle: 'Okul, ben / başkası takvimi', color: colors.ogrenci, gradient: gradients.ogrenci, icon: School, href: '/ogrenci' },
  { key: 'aileler', modul: 'aile', tab: 'dernek', title: 'Aile Yardımları', subtitle: 'Aile kartı, ziyaret, nakdi ve ayni yardım', color: colors.aile, gradient: gradients.aile, icon: HandHeart },
  { key: 'burs', modul: 'burs', tab: 'dernek', title: 'Üniversite Bursu', subtitle: 'Dönemler, bursiyerler, ödeme günü', color: colors.burs, gradient: gradients.burs, icon: GraduationCap, href: '/burs' },
  { key: 'haftalik-rapor', modul: 'rapor', tab: 'rapor', title: 'Haftalık Rapor', subtitle: 'PDF ve WhatsApp ile gönderim', color: colors.rapor, gradient: gradients.rapor, icon: ChartColumn },
  { key: 'ayarlar', modul: 'ayarlar', tab: 'diger', title: 'Ayarlar', subtitle: 'Yerler, saatler, tatiller, kullanıcılar', color: colors.ayarlar, gradient: gradients.ayarlar, icon: Settings, href: '/ayarlar' },
];

export function modulesForTab(tab: TabKey): ModuleEntry[] {
  return MODULES.filter((m) => m.tab === tab);
}
