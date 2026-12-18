import { router } from 'expo-router';

import { Row, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors } from '@/lib/theme';

export default function AyarlarIndex() {
  const { profile } = useAuth();
  return (
    <Screen>
      <Row title="Sabit yerler" subtitle="Ev, iş yeri, okul konumları" badge="Y" badgeColor={colors.ayarlar} onPress={() => router.push('/ayarlar/yerler')} />
      <Row title="Saatler ve genel ayarlar" subtitle="08:00, 09:00, 16:15, durak seçim saati" badge="⏱" badgeColor={colors.ayarlar} onPress={() => router.push('/ayarlar/saatler')} />
      <Row title="Tatil günleri" subtitle="Hafta içi kapalı günler" badge="T" badgeColor={colors.ayarlar} onPress={() => router.push('/ayarlar/tatiller')} />
      {profile?.rol === 'sahip' ? (
        <Row title="Kullanıcılar ve yetkiler" subtitle="Rol ve modül erişimi" badge="K" badgeColor={colors.ayarlar} onPress={() => router.push('/ayarlar/kullanicilar')} />
      ) : null}
      <Row title="Güvenlik" subtitle="Uygulama kilidi, oturum" badge="G" badgeColor={colors.ayarlar} onPress={() => router.push('/ayarlar/guvenlik')} />
    </Screen>
  );
}
