import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { authStorage } from './storage';

// Proje adresi ve publishable anahtar gizli değildir (tarayıcıda da görünür; erişimi RLS korur).
// Ortam değişkeni yoksa (ör. EAS Update paketinde) bu varsayılanlar kullanılır.
const DEFAULT_URL = 'https://kxixepnuxcgxgxsbneok.supabase.co';
const DEFAULT_KEY = 'sb_publishable_pOevV4kp6uUZLGQVo1v5rQ_GgLe6_6p';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL || DEFAULT_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || DEFAULT_KEY;

export const supabaseConfigured = Boolean(url && key);

export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing-key', {
  auth: {
    storage: authStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
});

// Uygulama ön plandayken oturum yenilenir, arka plandayken durur.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
