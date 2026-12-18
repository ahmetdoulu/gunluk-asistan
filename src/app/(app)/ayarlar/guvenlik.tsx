import { Platform } from 'react-native';

import { Button, Card, Muted, Screen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useLock } from '@/lib/lock';

export default function Guvenlik() {
  const { signOut, session } = useAuth();
  const { available } = useLock();
  return (
    <Screen>
      <SectionTitle>Uygulama kilidi</SectionTitle>
      <Card>
        <Muted>
          {Platform.OS === 'web'
            ? 'Web sürümünde kilit yok; ortak bilgisayarda işiniz bitince çıkış yapın.'
            : available
              ? 'Açık. Uygulama açılırken ve 2 dakikadan uzun arka planda kaldıktan sonra parmak izi veya cihaz şifresi istenir.'
              : 'Cihazda parmak izi veya ekran kilidi tanımlı değil. Hassas veriler için cihaz ayarlarından ekran kilidi açın.'}
        </Muted>
      </Card>
      <SectionTitle>Oturum</SectionTitle>
      <Card>
        <Muted>Giriş yapılan hesap: {session?.user.email}</Muted>
        <Button title="Çıkış yap" variant="danger" onPress={signOut} />
      </Card>
    </Screen>
  );
}
