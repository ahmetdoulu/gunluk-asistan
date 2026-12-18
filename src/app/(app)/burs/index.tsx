import { GraduationCap } from 'lucide-react-native';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { Button, ErrorText, Loading, Muted, Row, Screen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatTL, nextTermDate } from '@/lib/burs';
import { formatShortDate } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { BursTerm } from '@/lib/types';

interface TermRow extends BursTerm {
  bursiyer: number;
}

export default function BursHome() {
  const { can } = useAuth();
  const [terms, setTerms] = useState<TermRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase
      .from('scholarship_terms')
      .select('id, ad, baslangic_yili, aylik_tutar, karar_no, karar_tarihi, odeme_aylari, odeme_gunu, durum, scholars(count)')
      .order('baslangic_yili', { ascending: false });
    if (e) setError(e.message);
    setTerms(
      ((data as (BursTerm & { scholars: { count: number }[] })[]) ?? []).map((t) => ({
        ...t,
        aylik_tutar: Number(t.aylik_tutar),
        bursiyer: t.scholars?.[0]?.count ?? 0,
      })),
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!terms) return <Loading />;
  const aktif = terms.filter((t) => t.durum === 'aktif');
  const kapali = terms.filter((t) => t.durum === 'kapali');

  return (
    <Screen>
      <ErrorText>{error}</ErrorText>
      {terms.length === 0 ? <Muted>Henüz dönem yok. Yönetim kurulu kararındaki tutarla yeni dönemi açın.</Muted> : null}
      {aktif.length ? <SectionTitle>Aktif dönem</SectionTitle> : null}
      {aktif.map((t) => {
        const next = nextTermDate(t);
        return (
          <Row
            key={t.id}
            title={t.ad}
            subtitle={`${t.bursiyer} bursiyer · aylık ${formatTL(t.aylik_tutar)} · ${next ? `sıradaki ödeme ${formatShortDate(next.planlanan)}` : 'ödemeler bitti'}`}
            icon={GraduationCap}
            badgeColor={colors.burs}
            onPress={() => router.push(`/burs/${t.id}`)}
          />
        );
      })}
      {kapali.length ? <SectionTitle>Kapanan dönemler</SectionTitle> : null}
      {kapali.map((t) => (
        <Row key={t.id} title={t.ad} subtitle={`${t.bursiyer} bursiyer · ${formatTL(t.aylik_tutar)}`} onPress={() => router.push(`/burs/${t.id}`)} />
      ))}
      {can('burs', true) ? (
        <>
          <SectionTitle> </SectionTitle>
          <Button title="Yeni dönem aç" onPress={() => router.push('/burs/yeni-donem')} />
        </>
      ) : null}
    </Screen>
  );
}
