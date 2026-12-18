import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card, ErrorText, Loading, Muted, Screen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { AppModule, AppRole, ModulePermission, PermLevel, Profile } from '@/lib/types';

const ROLLER: { value: AppRole; label: string }[] = [
  { value: 'sahip', label: 'Sahip' },
  { value: 'yetkili', label: 'Yetkili' },
  { value: 'izleyici', label: 'İzleyici' },
  { value: 'personel', label: 'Personel' },
];

const MODULLER: { value: AppModule; label: string }[] = [
  { value: 'servis', label: 'Personel servisi' },
  { value: 'ogrenci', label: 'Öğrenci servisi' },
  { value: 'aile', label: 'Aile yardımları' },
  { value: 'burs', label: 'Burs' },
  { value: 'rapor', label: 'Rapor' },
  { value: 'ayarlar', label: 'Ayarlar' },
];

function Chips<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 }}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          onPress={() => onChange(o.value)}
          style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, backgroundColor: value === o.value ? colors.primary : colors.border }}
        >
          <Text style={{ color: value === o.value ? '#fff' : colors.text, fontSize: 13, fontWeight: '600' }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function Kullanicilar() {
  const { profile: me, refreshProfile } = useAuth();
  const [users, setUsers] = useState<Profile[] | null>(null);
  const [perms, setPerms] = useState<ModulePermission[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [u, p] = await Promise.all([
      supabase.from('profiles').select('id, ad_soyad, rol, aktif').order('created_at'),
      supabase.from('module_permissions').select('id, user_id, modul, yetki'),
    ]);
    if (u.error || p.error) setError((u.error ?? p.error)!.message);
    setUsers((u.data as Profile[]) ?? []);
    setPerms((p.data as ModulePermission[]) ?? []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function setRole(u: Profile, rol: AppRole) {
    const { error: e } = await supabase.from('profiles').update({ rol }).eq('id', u.id);
    if (e) return setError(e.message);
    if (rol === 'personel') await supabase.from('module_permissions').delete().eq('user_id', u.id);
    if (u.id === me?.id) await refreshProfile();
    load();
  }

  async function setPerm(u: Profile, modul: AppModule, level: PermLevel | 'yok') {
    const { error: e } = level === 'yok'
      ? await supabase.from('module_permissions').delete().eq('user_id', u.id).eq('modul', modul)
      : await supabase.from('module_permissions').upsert({ user_id: u.id, modul, yetki: level }, { onConflict: 'user_id,modul' });
    if (e) return setError(e.message);
    load();
  }

  if (me?.rol !== 'sahip') return <Screen><Muted>Bu ekran sadece sahip hesabına açıktır.</Muted></Screen>;
  if (!users) return <Loading />;

  return (
    <Screen>
      <Muted>Yeni kullanıcıyı Supabase panelinden (Authentication, Add user) ekleyin; burada rolünü ve modül yetkilerini verin. Personel hesapları personel servisi modülünde uygulamadan açılabilecek.</Muted>
      <ErrorText>{error}</ErrorText>
      {users.map((u) => (
        <Card key={u.id}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{u.ad_soyad || 'İsimsiz kullanıcı'}{u.id === me.id ? ' (siz)' : ''}</Text>
          <SectionTitle>Rol</SectionTitle>
          <Chips options={ROLLER} value={u.rol} onChange={(r) => setRole(u, r)} />
          {u.rol === 'yetkili' || u.rol === 'izleyici' ? (
            <>
              <SectionTitle>Modül yetkileri</SectionTitle>
              {MODULLER.map((m) => {
                const cur = perms.find((p) => p.user_id === u.id && p.modul === m.value)?.yetki ?? 'yok';
                const opts = [
                  { value: 'yok' as const, label: 'Yok' },
                  { value: 'oku' as const, label: 'Okur' },
                  ...(u.rol === 'yetkili' ? [{ value: 'yaz' as const, label: 'Yazar' }] : []),
                ];
                return (
                  <View key={m.value} style={{ marginBottom: 4 }}>
                    <Text style={{ fontSize: 13, color: colors.muted }}>{m.label}</Text>
                    <Chips options={opts} value={cur as 'yok' | 'oku' | 'yaz'} onChange={(v) => setPerm(u, m.value, v)} />
                  </View>
                );
              })}
            </>
          ) : null}
          {u.rol === 'personel' ? <Muted>Personel sadece servis ekranını görür; dernek, aile, burs ve IBAN verilerine veritabanında erişemez.</Muted> : null}
        </Card>
      ))}
    </Screen>
  );
}
