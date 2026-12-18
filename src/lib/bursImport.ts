import { strFromU8, unzipSync } from 'fflate';

import { ibanError, normalizeIban } from './iban';

export interface ImportRow {
  satir: number;
  ad_soyad: string;
  iban: string;
  hata: string | null;
}

// Satırdaki IBAN'ı bulur: "TR" + 24 rakam, arada boşluk olabilir.
const IBAN_RE = /TR(?:\s*\d){24}/i;

/**
 * Yapıştırılan metni (Excel'den kopyalanmış sekmeli satırlar, CSV veya
 * "Ad Soyad - IBAN" gibi serbest satırlar) bursiyer satırlarına çevirir.
 */
export function parseScholarText(text: string, existingIbans: ReadonlySet<string> = new Set()): ImportRow[] {
  const seen = new Set<string>();
  const rows: ImportRow[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const raw = line.trim();
    if (!raw) return;
    const m = raw.match(IBAN_RE) ?? raw.match(/TR[\d\s]{10,40}/i);
    const ibanRaw = m ? m[0] : '';
    const name = (m ? raw.replace(m[0], ' ') : raw)
      .replace(/[\t;,|]+/g, ' ')
      .replace(/^\s*\d+[.)-]?\s+/, '') // baştaki sıra numarası
      .replace(/\s*[-–:]\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    // Başlık satırını atla.
    if (!m && /ad|soyad|iban/i.test(raw) && i === 0) return;
    const iban = normalizeIban(ibanRaw);
    let hata: string | null = null;
    if (name.length < 3) hata = 'Ad soyad eksik.';
    else if (!ibanRaw) hata = 'Satırda IBAN bulunamadı.';
    else hata = ibanError(iban);
    if (!hata && existingIbans.has(iban)) hata = 'Bu IBAN dönemde zaten kayıtlı.';
    if (!hata && seen.has(iban)) hata = 'Listede bu IBAN iki kez var.';
    if (!hata) seen.add(iban);
    rows.push({ satir: i + 1, ad_soyad: name, iban, hata });
  });
  return rows;
}

/** .xlsx dosyasının ilk sayfasını sekmeli metne çevirir (harici kütüphane olmadan). */
export function xlsxToText(data: Uint8Array): string {
  const files = unzipSync(data, {
    filter: (f) => f.name === 'xl/sharedStrings.xml' || f.name === 'xl/workbook.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(f.name),
  });
  const shared: string[] = [];
  const ss = files['xl/sharedStrings.xml'];
  if (ss) {
    const xml = strFromU8(ss);
    for (const si of xml.match(/<si>[\s\S]*?<\/si>/g) ?? []) {
      shared.push((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) ?? []).map((t) => decodeXml(t.replace(/<[^>]+>/g, ''))).join(''));
    }
  }
  const sheetName = Object.keys(files).filter((n) => n.startsWith('xl/worksheets/')).sort()[0];
  if (!sheetName) throw new Error('Excel dosyasında sayfa bulunamadı.');
  const sheet = strFromU8(files[sheetName]);
  const lines: string[] = [];
  for (const row of sheet.match(/<row[^>]*>[\s\S]*?<\/row>/g) ?? []) {
    const cells: string[] = [];
    for (const c of row.match(/<c [^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) ?? []) {
      const ref = c.match(/r="([A-Z]+)\d+"/)?.[1] ?? '';
      const col = ref.split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const type = c.match(/t="(\w+)"/)?.[1];
      const v = c.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      const inline = c.match(/<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>/)?.[1];
      let val = '';
      if (type === 's' && v != null) val = shared[Number(v)] ?? '';
      else if (type === 'inlineStr' && inline != null) val = decodeXml(inline);
      else if (v != null) val = decodeXml(v);
      if (col >= 0) cells[col] = val;
    }
    lines.push(Array.from(cells, (x) => x ?? '').join('\t'));
  }
  return lines.join('\n');
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&');
}
