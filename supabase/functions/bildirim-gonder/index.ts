// Bildirim kuyruğunu (notifications, durum = 'bekliyor') Expo push ile gönderir.
// Veritabanı tetikleyicisi çağırır; iç sır (x-zamanlayici) olmadan çalışmaz.
// Kullanıcının kayıtlı Expo token'ı yoksa satır 'hata' olarak işaretlenir (uygulama içinde yine görünür).
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

interface Row {
  id: string;
  user_id: string;
  baslik: string;
  metin: string | null;
  veri: Record<string, unknown> | null;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Sadece POST.' }, 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  const secret = req.headers.get('x-zamanlayici') ?? '';
  const { data: ok } = await admin.rpc('internal_secret_ok', { p_ad: 'zamanlayici', p_deger: secret });
  if (ok !== true) return json({ error: 'Yetkisiz.' }, 401);

  const since = new Date(Date.now() - 6 * 3600 * 1000).toISOString();
  const { data: rows, error } = await admin
    .from('notifications')
    .select('id, user_id, baslik, metin, veri')
    .eq('durum', 'bekliyor')
    .gte('created_at', since)
    .order('created_at')
    .limit(100);
  if (error) return json({ error: error.message }, 500);
  if (!rows?.length) return json({ gonderilen: 0 });

  const users = [...new Set(rows.map((r) => r.user_id))];
  const { data: subs } = await admin.from('push_subscriptions').select('user_id, expo_token').eq('tur', 'expo').eq('aktif', true).in('user_id', users);
  const tokens = new Map<string, string[]>();
  for (const s of subs ?? []) {
    if (!s.expo_token) continue;
    tokens.set(s.user_id, [...(tokens.get(s.user_id) ?? []), s.expo_token]);
  }

  // Aynı satırı iki çağrı birden göndermesin: önce sahiplen.
  const ids = (rows as Row[]).map((r) => r.id);
  const { data: claimed } = await admin.from('notifications').update({ durum: 'gonderildi', gonderildi_at: new Date().toISOString() }).in('id', ids).eq('durum', 'bekliyor').select('id');
  const mine = new Set((claimed ?? []).map((c) => c.id));

  const messages: Record<string, unknown>[] = [];
  const noToken: string[] = [];
  for (const r of rows as Row[]) {
    if (!mine.has(r.id)) continue;
    const list = tokens.get(r.user_id);
    if (!list?.length) {
      noToken.push(r.id);
      continue;
    }
    for (const to of list) {
      messages.push({ to, title: r.baslik, body: r.metin ?? '', sound: 'default', priority: 'high', channelId: 'default', data: { ...(r.veri ?? {}), notification_id: r.id } });
    }
  }
  if (noToken.length) await admin.from('notifications').update({ durum: 'hata' }).in('id', noToken);

  let failed = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages.slice(i, i + 100)),
    });
    if (!res.ok) {
      failed += Math.min(100, messages.length - i);
      continue;
    }
    const out = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
    const batch = messages.slice(i, i + 100);
    for (const [k, t] of (out.data ?? []).entries()) {
      if (t.status === 'ok') continue;
      failed++;
      if (t.details?.error === 'DeviceNotRegistered') await admin.from('push_subscriptions').update({ aktif: false }).eq('expo_token', batch[k].to as string);
    }
  }
  return json({ gonderilen: messages.length - failed, hatali: failed, tokensiz: noToken.length });
});
