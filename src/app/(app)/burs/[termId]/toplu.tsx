import * as DocumentPicker from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { Button, Card, ErrorText, Muted, Screen, SectionTitle } from '@/components/ui';
import { parseScholarText, xlsxToText, type ImportRow } from '@/lib/bursImport';
import { formatIban } from '@/lib/iban';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

export default function TopluEkle() {
  const { termId } = useLocalSearchParams<{ termId: string }>();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [existing, setExisting] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase
      .from('scholars')
      .select('iban')
      .eq('term_id', termId)
      .then(({ data }) => setExisting(new Set((data ?? []).map((r: { iban: string }) => r.iban))));
  }, [termId]);

  async function pickFile() {
    setError(null);
    const res = await DocumentPicker.getDocumentAsync({
      type: [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/csv',
        'text/plain',
        'text/comma-separated-values',
        'application/vnd.ms-excel',
      ],
      copyToCacheDirectory: true,
    });
    if (res.canceled) return;
    const asset = res.assets[0];
    try {
      const buf = new Uint8Array(await (await fetch(asset.uri)).arrayBuffer());
      const isXlsx = asset.name.toLowerCase().endsWith('.xlsx') || (buf[0] === 0x50 && buf[1] === 0x4b);
      if (asset.name.toLowerCase().endsWith('.xls') && !isXlsx) {
        return setError('Eski .xls biçimi desteklenmiyor. Excel\'de "Farklı kaydet > .xlsx" yapın veya hücreleri kopyalayıp yapıştırın.');
      }
      const content = isXlsx ? xlsxToText(buf) : new TextDecoder('utf-8').decode(buf);
      setText(content);
      setRows(parseScholarText(content, existing));
    } catch (e) {
      setError(`Dosya okunamadı: ${(e as Error).message}`);
    }
  }

  async function save() {
    if (!rows) return;
    const ok = rows.filter((r) => !r.hata);
    if (ok.length === 0) return setError('Kaydedilecek geçerli satır yok.');
    setBusy(true);
    const { error: e } = await supabase.from('scholars').insert(ok.map((r) => ({ term_id: termId, ad_soyad: r.ad_soyad, iban: r.iban })));
    setBusy(false);
    if (e) return setError(e.message);
    router.back();
  }

  const okCount = rows?.filter((r) => !r.hata).length ?? 0;
  const badCount = rows ? rows.length - okCount : 0;

  return (
    <Screen>
      <Card>
        <Muted>{'Excel\'den "Ad Soyad" ve "IBAN" sütunlarını kopyalayıp aşağıya yapıştırın, ya da .xlsx / .csv dosyası seçin. Her satırda bir bursiyer olmalı; sütun sırası önemli değil.'}</Muted>
        <Button title="Excel / CSV dosyası seç" variant="secondary" onPress={pickFile} />
        <TextInput
          multiline
          value={text}
          onChangeText={(t) => {
            setText(t);
            setRows(null);
          }}
          placeholder={'Ayşe Yılmaz\tTR33 0006 1005 1978 6457 8413 26\nMehmet Kaya\tTR32 0010 0099 9990 1234 5678 90'}
          placeholderTextColor="#9ca3af"
          style={{ minHeight: 140, backgroundColor: colors.inset, color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, fontSize: 14, textAlignVertical: 'top', marginVertical: 8 }}
        />
        <Button title="Kontrol et" onPress={() => setRows(parseScholarText(text, existing))} disabled={!text.trim()} />
        <ErrorText>{error}</ErrorText>
      </Card>

      {rows ? (
        <>
          <SectionTitle>{`${okCount} geçerli, ${badCount} hatalı satır`}</SectionTitle>
          {rows.map((r) => (
            <Card key={r.satir} warn={!!r.hata}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Text style={{ width: 28, color: colors.muted }}>{r.satir}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: colors.text }}>{r.ad_soyad || '(ad yok)'}</Text>
                  <Text style={{ fontSize: 12.5, color: colors.muted }}>{r.iban ? formatIban(r.iban) : '-'}</Text>
                  {r.hata ? <Text style={{ fontSize: 12.5, color: colors.danger }}>{r.hata}</Text> : null}
                </View>
              </View>
            </Card>
          ))}
          {badCount > 0 ? <Muted>{'Hatalı satırlar kaydedilmez. Yukarıdaki metni düzeltip yeniden "Kontrol et" diyebilirsiniz.'}</Muted> : null}
          <Button title={`${okCount} bursiyeri kaydet`} onPress={save} loading={busy} disabled={okCount === 0} />
        </>
      ) : null}
    </Screen>
  );
}
