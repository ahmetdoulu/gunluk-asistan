import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strToU8, zipSync } from 'fflate';

import { parseScholarText, xlsxToText } from '../src/lib/bursImport.ts';
import { formatIban, ibanError, isValidTrIban } from '../src/lib/iban.ts';

const OK1 = 'TR330006100519786457841326';
const OK2 = 'TR320010009999901234567890';

test('IBAN doğrulama', () => {
  assert.equal(isValidTrIban('tr33 0006 1005 1978 6457 8413 26'), true);
  assert.equal(isValidTrIban('TR330006100519786457841327'), false);
  assert.match(ibanError('TR3300061005')!, /26 karakter/);
  assert.equal(formatIban(OK1), 'TR33 0006 1005 1978 6457 8413 26');
});

test('Excel yapıştırma ve serbest satırlar', () => {
  const text = `Ad Soyad\tIBAN\nAyşe Yılmaz\t${OK1}\n2. Mehmet Kaya - TR32 0010 0099 9990 1234 5678 90\nAli Veli\tTR330006100519786457841327\n\nZeynep\t${OK1}`;
  const rows = parseScholarText(text);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], { satir: 2, ad_soyad: 'Ayşe Yılmaz', iban: OK1, hata: null });
  assert.equal(rows[1].ad_soyad, 'Mehmet Kaya');
  assert.equal(rows[1].iban, OK2);
  assert.equal(rows[1].hata, null);
  assert.match(rows[2].hata!, /kontrol hanesi/);
  assert.match(rows[3].hata!, /iki kez/);
});

test('kayıtlı IBAN uyarısı', () => {
  const rows = parseScholarText(`Ayşe Yılmaz;${OK1}`, new Set([OK1]));
  assert.match(rows[0].hata!, /zaten kayıtlı/);
});

test('xlsx okuma', () => {
  const shared = `<sst><si><t>Ad Soyad</t></si><si><t>IBAN</t></si><si><t>Ayşe Yılmaz</t></si><si><t>${OK1}</t></si></sst>`;
  const sheet = `<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c></row></sheetData></worksheet>`;
  const zip = zipSync({ 'xl/sharedStrings.xml': strToU8(shared), 'xl/worksheets/sheet1.xml': strToU8(sheet) });
  const text = xlsxToText(zip);
  assert.equal(text, `Ad Soyad\tIBAN\nAyşe Yılmaz\t${OK1}`);
  assert.equal(parseScholarText(text)[0].hata, null);
});
