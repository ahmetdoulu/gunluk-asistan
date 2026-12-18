import { useState } from 'react';
import { Check, Clock, House, MessageCircle, Moon, Navigation, School, Sun } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { recordAndNotify, timeOf, type DayPlan, type TripLog } from '@/lib/ogrenci';
import { colors } from '@/lib/theme';
import type { Student } from '@/lib/types';

import { Button, Card, Chip, ErrorText, IconBox } from './ui';

/** Bugünün sabah ve akşam görevleri: Aldım / Bıraktım (WhatsApp mesajı hazır açılır). */
export function OgrenciToday({
  student,
  plan,
  logs,
  okulBaslangic,
  okulCikis,
  canWrite,
  onChange,
  sideBySide,
}: {
  student: Student;
  plan: DayPlan;
  logs: Map<string, TripLog>;
  okulBaslangic: string;
  okulCikis: string;
  canWrite: boolean;
  onChange: () => void;
  /** Tablette sabah ve akşam kartlarını yan yana gösterir. */
  sideBySide?: boolean;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (plan.kapali) {
    return (
      <Card>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <IconBox icon={School} color={colors.faint} />
          <View style={{ flex: 1 }}>
            <Text style={st.title}>{student.takma_ad}</Text>
            <Text style={st.sub}>{plan.tatilAdi ? `Bugün okul kapalı: ${plan.tatilAdi}` : 'Bugün hafta sonu, okul servisi yok.'}</Text>
          </View>
        </View>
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
    const sub = sabah ? `Evden al, okul ${okulBaslangic}` : 'Okul çıkışı, eve bırak';
    const chip =
      owner === 'baska' ? (
        <Chip label="Başkası" color={colors.faint} />
      ) : owner === 'yok' ? (
        <Chip label="Servis yok" color={colors.faint} />
      ) : log?.birakildi ? (
        <Chip label="Bitti" color={colors.success} icon={Check} />
      ) : log?.alindi ? (
        <Chip label="Yolda" color={colors.servis} icon={Navigation} />
      ) : (
        <Chip label={sabah ? okulBaslangic : okulCikis} color={colors.warn} icon={Clock} />
      );
    return (
      <Card key={String(sabah)} style={owner !== 'ben' ? { opacity: 0.6 } : undefined}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <IconBox icon={sabah ? Sun : Moon} color={colors.ogrenci} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text style={st.title}>{`${student.takma_ad} · ${sabah ? 'Sabah' : 'Akşam'}`}</Text>
              {chip}
            </View>
            <Text style={st.sub}>
              {owner !== 'ben'
                ? owner === 'baska'
                  ? 'Bugün başkası üstlendi.'
                  : 'Bugün servis yok.'
                : log?.birakildi
                  ? `Alındı ${timeOf(log.alindi)} · Bırakıldı ${timeOf(log.birakildi)}`
                  : log?.alindi
                    ? `Alındı ${timeOf(log.alindi)} · ${sub}`
                    : sub}
            </Text>
          </View>
        </View>
        {owner === 'ben' && canWrite && !log?.birakildi ? (
          <>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <View style={{ flex: 1 }}>
                <Button title="Aldım" icon={Check} variant={log?.alindi ? 'secondary' : 'success'} onPress={() => act(sabah, 'alindi')} loading={busy === `${sabah}-alindi`} disabled={Boolean(log?.alindi)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button title="Bıraktım" icon={House} variant="success" onPress={() => act(sabah, 'birakildi')} loading={busy === `${sabah}-birakildi`} disabled={!log?.alindi} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
              <MessageCircle color={student.aile_whatsapp ? colors.whatsapp : colors.faint} size={14} />
              <Text style={st.hint}>
                {student.aile_whatsapp ? 'Dokununca saat kaydedilir, aileye WhatsApp mesajı hazırlanır' : 'Aile WhatsApp numarası yok; sadece saat kaydedilir'}
              </Text>
            </View>
          </>
        ) : null}
      </Card>
    );
  };

  return (
    <>
      {sideBySide ? (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'stretch' }}>
          <View style={{ flex: 1 }}>{leg(true)}</View>
          <View style={{ flex: 1 }}>{leg(false)}</View>
        </View>
      ) : (
        <>
          {leg(true)}
          {leg(false)}
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </>
  );
}

const st = StyleSheet.create({
  title: { fontSize: 16, fontWeight: '700', color: colors.text, flexShrink: 1 },
  sub: { fontSize: 13.5, color: colors.muted, marginTop: 3 },
  hint: { fontSize: 12, color: colors.faint, flex: 1 },
});
