import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from './supabase';

/**
 * Tablet (Android APK) için Expo push kaydı. Token, kullanıcının kendi
 * push_subscriptions satırına yazılır. Web push (personel) personel
 * servisi modülünde eklenecek.
 */
export async function registerExpoPush(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Genel',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  const current = await Notifications.getPermissionsAsync();
  let granted = current.granted;
  if (!granted) granted = (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!projectId) {
    console.warn('EAS projectId tanımlı değil; Expo push kaydı atlandı.');
    return null;
  }

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return token;

  await supabase.from('push_subscriptions').upsert(
    {
      user_id: auth.user.id,
      tur: 'expo',
      expo_token: token,
      cihaz: `${Device.manufacturer ?? ''} ${Device.modelName ?? ''}`.trim(),
      aktif: true,
      son_gorulme: new Date().toISOString(),
    },
    { onConflict: 'expo_token' },
  );
  return token;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});
