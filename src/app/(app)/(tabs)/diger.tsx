import { router } from 'expo-router';

import { ModuleList } from '@/components/ModuleList';
import { Row, Screen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors } from '@/lib/theme';

export default function DigerTab() {
  const { profile, signOut } = useAuth();
  return (
    <Screen>
      <ModuleList tab="diger" />
      <SectionTitle>Hesap</SectionTitle>
      <Row title={profile?.ad_soyad || 'Hesabım'} subtitle={`Rol: ${profile?.rol ?? '-'}`} badge="H" badgeColor={colors.primary} />
      <Row title="Güvenlik" subtitle="Uygulama kilidi, oturum" onPress={() => router.push('/ayarlar/guvenlik')} />
      <Row title="Çıkış yap" onPress={signOut} />
    </Screen>
  );
}
