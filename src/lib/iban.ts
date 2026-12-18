// TR IBAN yardımcıları. Veritabanındaki app.iban_valid ile aynı kural.

export function normalizeIban(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export function isValidTrIban(raw: string): boolean {
  const v = normalizeIban(raw);
  if (!/^TR\d{24}$/.test(v)) return false;
  const r = v.slice(4) + '2927' + v.slice(2, 4); // T=29, R=27
  let rem = 0;
  for (const ch of r) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1;
}

/** Ekranda okunaklı: TR33 0006 1005 1978 6457 8413 26 */
export function formatIban(raw: string): string {
  return normalizeIban(raw).replace(/(.{4})/g, '$1 ').trim();
}

/** IBAN yazımındaki hatayı kullanıcıya anlatır; geçerliyse null. */
export function ibanError(raw: string): string | null {
  const v = normalizeIban(raw);
  if (!v) return 'IBAN boş.';
  if (!v.startsWith('TR')) return 'IBAN TR ile başlamalı.';
  if (!/^TR\d+$/.test(v)) return 'TR\'den sonra sadece rakam olmalı.';
  if (v.length !== 26) return `IBAN 26 karakter olmalı (şu an ${v.length}).`;
  if (!isValidTrIban(v)) return 'IBAN kontrol hanesi tutmuyor; bir rakam yanlış yazılmış olabilir.';
  return null;
}
