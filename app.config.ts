import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.json'daki ayarlara gizli olmayan ortam değerlerini ekler.
// EAS projesi bağlanınca EAS_PROJECT_ID verilir (eas init çıktısı).
export default ({ config }: ConfigContext): ExpoConfig => {
  const projectId = process.env.EAS_PROJECT_ID;
  return {
    ...(config as ExpoConfig),
    android: {
      ...config.android,
      config: {
        ...config.android?.config,
        // Paket adı + SHA-1 ile kısıtlanmış Android anahtarı (Maps SDK for Android).
        googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_KEY },
      },
    },
    updates: projectId ? { url: `https://u.expo.dev/${projectId}` } : config.updates,
    extra: {
      ...config.extra,
      eas: projectId ? { projectId } : undefined,
    },
  };
};
