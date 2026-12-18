import * as LocalAuthentication from 'expo-local-authentication';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

/**
 * Uygulama kilidi (sadece Android/iOS): açılışta ve 2 dakikadan uzun
 * arka planda kaldıktan sonra parmak izi / yüz / cihaz şifresi istenir.
 * Cihazda kilit tanımlı değilse kilit devre dışı kalır ve uyarı gösterilir.
 */
const LOCK_AFTER_MS = 2 * 60 * 1000;

interface LockState {
  locked: boolean;
  available: boolean;
  unlock: () => Promise<void>;
}

const LockContext = createContext<LockState>({ locked: false, available: false, unlock: async () => {} });

export function LockProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const isNative = Platform.OS !== 'web';
  const [available, setAvailable] = useState(false);
  const [locked, setLocked] = useState(isNative);
  const backgroundAt = useRef<number | null>(null);

  useEffect(() => {
    if (!isNative) return;
    (async () => {
      const has = await LocalAuthentication.hasHardwareAsync();
      const level = await LocalAuthentication.getEnrolledLevelAsync();
      const ok = has && level !== LocalAuthentication.SecurityLevel.NONE;
      setAvailable(ok);
      if (!ok) setLocked(false);
    })();
  }, [isNative]);

  useEffect(() => {
    if (!isNative) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') backgroundAt.current = Date.now();
      if (state === 'active' && backgroundAt.current && Date.now() - backgroundAt.current > LOCK_AFTER_MS) {
        setLocked(true);
      }
    });
    return () => sub.remove();
  }, [isNative]);

  const unlock = useCallback(async () => {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Günlük Asistan kilidini aç',
      cancelLabel: 'Vazgeç',
      disableDeviceFallback: false,
    });
    if (r.success) {
      setLocked(false);
      backgroundAt.current = null;
    }
  }, []);

  const effectiveLocked = enabled && isNative && available && locked;
  return <LockContext.Provider value={{ locked: effectiveLocked, available, unlock }}>{children}</LockContext.Provider>;
}

export const useLock = () => useContext(LockContext);
