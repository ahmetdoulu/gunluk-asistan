import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { supabase } from './supabase';
import type { AppModule, ModulePermission, Profile } from './types';

interface AuthState {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  permissions: ModulePermission[];
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  can: (modul: AppModule, write?: boolean) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [permissions, setPermissions] = useState<ModulePermission[]>([]);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      setPermissions([]);
      return;
    }
    const [p, m] = await Promise.all([
      supabase.from('profiles').select('id, ad_soyad, rol, aktif').eq('id', userId).maybeSingle(),
      supabase.from('module_permissions').select('id, user_id, modul, yetki').eq('user_id', userId),
    ]);
    setProfile((p.data as Profile | null) ?? null);
    setPermissions((m.data as ModulePermission[] | null) ?? []);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session?.user.id);
      if (active) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      // Supabase önerisi: dinleyici içinde başka bir auth çağrısını beklememek.
      setTimeout(() => {
        loadProfile(s?.user.id);
      }, 0);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const value = useMemo<AuthState>(() => ({
    loading,
    session,
    profile,
    permissions,
    async signIn(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (!error) return null;
      if (error.message.toLowerCase().includes('invalid')) return 'Giriş bilgileri veya şifre hatalı.';
      return error.message;
    },
    async signOut() {
      await supabase.auth.signOut();
    },
    async refreshProfile() {
      await loadProfile(session?.user.id);
    },
    can(modul, write = false) {
      if (!profile || !profile.aktif) return false;
      if (profile.rol === 'sahip') return true;
      if (profile.rol === 'personel') return false;
      const p = permissions.find((x) => x.modul === modul);
      if (!p) return false;
      return write ? p.yetki === 'yaz' : p.yetki === 'oku' || p.yetki === 'yaz';
    },
  }), [loading, session, profile, permissions, loadProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth, AuthProvider içinde kullanılmalı');
  return ctx;
}
