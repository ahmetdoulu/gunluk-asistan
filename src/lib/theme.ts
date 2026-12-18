/**
 * Koyu tema ("Gece"). Tüm ekranlar renkleri buradan alır; sabit renk yazmayın.
 * Modül renkleri hem düz renk (color) hem degrade (gradients) olarak tanımlı.
 */
export const colors = {
  // zemin ve yüzeyler
  bg: '#0B0F17',
  card: '#141A25',
  cardHigh: '#191F2E',
  inset: '#0E131C',
  border: '#202838',
  borderStrong: '#2A3346',
  // yazı
  text: '#EEF1F6',
  muted: '#8A94A6',
  faint: '#5E6879',
  onAccent: '#FFFFFF',
  // vurgu
  primary: '#7C5CFF',
  primaryLight: '#A78BFA',
  primarySoft: 'rgba(124,92,255,0.16)',
  success: '#34D399',
  successInk: '#062B1E',
  successSoft: 'rgba(52,211,153,0.15)',
  warn: '#FBBF24',
  warnBg: 'rgba(251,191,36,0.10)',
  warnBorder: 'rgba(251,191,36,0.35)',
  danger: '#F87171',
  dangerSoft: 'rgba(248,113,113,0.15)',
  whatsapp: '#25D366',
  // modüller
  servis: '#3B82F6',
  ogrenci: '#F472B6',
  aile: '#FB923C',
  burs: '#A78BFA',
  rapor: '#22D3EE',
  ayarlar: '#94A3B8',
};

export const gradients = {
  accent: ['#6D4AFF', '#A64BF4', '#E9579B'] as const,
  servis: ['#3B82F6', '#2563EB'] as const,
  ogrenci: ['#F472B6', '#DB2777'] as const,
  aile: ['#FB923C', '#EA580C'] as const,
  burs: ['#A78BFA', '#7C3AED'] as const,
  rapor: ['#22D3EE', '#0891B2'] as const,
  ayarlar: ['#64748B', '#334155'] as const,
};

/** Bir rengin yarı saydam hali (ikon zeminleri için). */
export function soft(hex: string, alpha = 0.15): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export const radius = 20;
