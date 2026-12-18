import { Button, Card, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';

// Personelin tek ekranı. Durak seçimi, "bugün gelmiyorum" ve canlı takip
// personel servisi modülünde buraya eklenecek.
export default function PersonelHome() {
  const { profile, signOut } = useAuth();
  return (
    <Screen>
      <Card>
        <Muted>Merhaba {profile?.ad_soyad || ''}. Servis ekranı hazırlanıyor; durak seçimi ve aracın canlı konumu yakında burada olacak.</Muted>
      </Card>
      <Button title="Çıkış yap" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
