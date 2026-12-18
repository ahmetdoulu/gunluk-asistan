import { useState } from 'react';
import { Text, View } from 'react-native';

import { recordAndNotify, timeOf, type DayPlan, type TripLog } from '@/lib/ogrenci';
import { colors } from '@/lib/theme';
import type { Student } from '@/lib/types';

import { Button, Card, ErrorText, Muted } from './ui';

/** Bugünün sabah ve akşam görevleri: Aldım / Bıraktım (WhatsApp mesajı hazır açılır). */
export function OgrenciToday({
  student,
  plan,
  logs,
  okulBaslangic,
  okulCikis,
  canWrite,
  onChange,
}: {
  student: Student;
  plan: DayPlan;
  logs: Map<string, TripLog>;
  okulBaslangic: string;
  okulCikis: string;
  canWrite: boolean;
  onChange: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (plan.kapali) {
    return (
      <Card>
        <Text style={{ fontWeight: '700', color: colors.text }}>{student.takma_ad}</Text>
        <Muted>{plan.tatilAdi ? `Bugün okul kapalı: ${plan.tatilAdi}` : 'Bugün hafta sonu, okul servisi yok.'}</Muted>
      </Card>
    );
  }

  async function act(sabah: boolean, olay: 'alindi' | 'birakildi') {
    const key = `${sabah}-${olay}`;
    setBusy(key);
    const e = await recordAndNotify(student, plan.tarih, sabah, olay);
    setBusy(null);
    setError(e);
    onChange();
  }

  const leg = (sabah: boolean) => {
    const owner = sabah ? plan.sabah : plan.aksam;
    const log = logs.get(`${student.id}:${sabah ? 'ogrenci_sabah' : 'ogrenci_aksam'}`);
    const title = sabah ? `Sabah · evden al, okul ${okulBaslangic}` : `Akşam · okul çıkışı ${okulCikis}, eve bırak`;
    return (
      <Card key={String(sabah)} style={{ borderLeftWidth: 4, borderLeftColor: colors.ogrenci }}>
        <Text style={{ fontWeight: '700', fontSize: 15, color: colors.text }}>{`${student.takma_ad} · ${title}`}</Text>
        {owner !== 'ben' ? (
          <Muted>{owner === 'baska' ? 'Bugün başkası üstlendi.' : 'Bugün servis yok.'}</Muted>
        ) : (
          <>
            <Muted>
              {log?.birakildi
                ? `Alındı ${timeOf(log.alindi)} · Bırakıldı ${timeOf(log.birakildi)}`
                : log?.alindi
                  ? `Alındı ${timeOf(log.alindi)}`
                  : student.aile_whatsapp
                    ? 'Dokununca saat kaydedilir ve aileye WhatsApp mesajı hazır açılır.'
                    : 'Aile WhatsApp numarası girilmemiş; sadece saat kaydedilir.'}
            </Muted>
            {canWrite && !log?.birakildi ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button title={log?.alindi ? 'Aldım ✓' : 'Aldım'} variant={log?.alindi ? 'secondary' : 'whatsapp'} onPress={() => act(sabah, 'alindi')} loading={busy === `${sabah}-alindi`} disabled={Boolean(log?.alindi)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button title="Bıraktım" variant="whatsapp" onPress={() => act(sabah, 'birakildi')} loading={busy === `${sabah}-birakildi`} disabled={!log?.alindi} />
                </View>
              </View>
            ) : null}
          </>
        )}
      </Card>
    );
  };

  return (
    <>
      {leg(true)}
      {leg(false)}
      <ErrorText>{error}</ErrorText>
    </>
  );
}
