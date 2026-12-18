import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.json'daki ayarlara gizli olmayan ortam değerlerini ekler.
// EAS proje kimliği app.json'da (extra.eas.projectId) ya da EAS_PROJECT_ID ortam değişkeninde olabilir.
export default ({ config }: ConfigContext): ExpoConfig => {
  const projectId = process.env.EAS_PROJECT_ID || (config.extra?.eas?.projectId as string | undefined);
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
    updates: projectId ? { ...config.updates, url: `https://u.expo.dev/${projectId}` } : config.updates,
    extra: {
      ...config.extra,
      eas: projectId ? { ...config.extra?.eas, projectId } : config.extra?.eas,
    },
  };
};
