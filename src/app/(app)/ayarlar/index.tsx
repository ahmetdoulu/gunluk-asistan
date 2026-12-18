import { router } from 'expo-router';
import { CalendarOff, Clock, MapPin, ShieldCheck, UserCog } from 'lucide-react-native';

import { Row, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors } from '@/lib/theme';

export default function AyarlarIndex() {
  const { profile } = useAuth();
  return (
    <Screen>
      <Row title="Sabit yerler" subtitle="Ev, iş yeri, okul konumları" icon={MapPin} badgeColor={colors.servis} onPress={() => router.push('/ayarlar/yerler')} />
      <Row title="Saatler ve genel ayarlar" subtitle="08:00, 09:00, 16:15, durak seçim saati" icon={Clock} badgeColor={colors.warn} onPress={() => router.push('/ayarlar/saatler')} />
      <Row title="Tatil günleri" subtitle="Hafta içi kapalı günler" icon={CalendarOff} badgeColor={colors.ogrenci} onPress={() => router.push('/ayarlar/tatiller')} />
      {profile?.rol === 'sahip' ? (
        <Row title="Kullanıcılar ve yetkiler" subtitle="Rol ve modül erişimi" icon={UserCog} badgeColor={colors.primaryLight} onPress={() => router.push('/ayarlar/kullanicilar')} />
      ) : null}
      <Row title="Güvenlik" subtitle="Uygulama kilidi, oturum" icon={ShieldCheck} badgeColor={colors.success} onPress={() => router.push('/ayarlar/guvenlik')} />
    </Screen>
  );
}
