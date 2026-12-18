import { router } from 'expo-router';

import { LogOut, ShieldCheck, UserRound } from 'lucide-react-native';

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
      <Row title={profile?.ad_soyad || 'Hesabım'} subtitle={`Rol: ${profile?.rol ?? '-'}`} icon={UserRound} badgeColor={colors.primaryLight} />
      <Row title="Güvenlik" subtitle="Uygulama kilidi, oturum" icon={ShieldCheck} badgeColor={colors.success} onPress={() => router.push('/ayarlar/guvenlik')} />
      <Row title="Çıkış yap" icon={LogOut} badgeColor={colors.danger} onPress={signOut} />
    </Screen>
  );
}
