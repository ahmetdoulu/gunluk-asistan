// Personel hesapları: sadece "sahip" çağırabilir.
// Personel e-posta kullanmaz; telefon numarası arka planda giriş e-postasına çevrilir
// (905xxxxxxxxx@personel.gunluk-asistan.app). E-posta gönderilmez, SMS kullanılmaz.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export const phoneToEmail = (tel: string) => `${tel}@personel.gunluk-asistan.app`;

function normalizePhone(input: unknown): string | null {
  const d = String(input ?? '').replace(/\D/g, '');
  const n = d.startsWith('90') ? d : d.startsWith('0') ? `9${d}` : `90${d}`;
  return /^90[0-9]{10}$/.test(n) ? n : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Sadece POST.' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  // Çağıran kim? (JWT gateway'de doğrulandı; burada kullanıcı ve rol kontrol edilir.)
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  if (whoErr || !who.user) return json({ error: 'Oturum geçersiz.' }, 401);
  const { data: caller } = await admin.from('profiles').select('rol, aktif').eq('id', who.user.id).single();
  if (!caller || caller.rol !== 'sahip' || !caller.aktif) return json({ error: 'Bu işlemi sadece sahip yapabilir.' }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Geçersiz istek.' }, 400);
  }
  const islem = String(body.islem ?? '');
  const sifre = body.sifre == null ? null : String(body.sifre);
  if (sifre != null && sifre.length < 8) return json({ error: 'Şifre en az 8 karakter olmalı.' }, 400);

  if (islem === 'olustur') {
    const ad = String(body.ad_soyad ?? '').trim();
    const tel = normalizePhone(body.telefon);
    if (ad.length < 2) return json({ error: 'Ad soyad girin.' }, 400);
    if (!tel) return json({ error: 'Telefon numarası 05xx xxx xx xx biçiminde olmalı.' }, 400);
    if (!sifre) return json({ error: 'Şifre girin.' }, 400);

    const { data: created, error } = await admin.auth.admin.createUser({
      email: phoneToEmail(tel),
      password: sifre,
      email_confirm: true,
      user_metadata: { ad_soyad: ad, telefon: tel },
    });
    if (error || !created.user) {
      const msg = /already/i.test(error?.message ?? '') ? 'Bu telefon numarasıyla bir hesap zaten var.' : error?.message;
      return json({ error: msg ?? 'Hesap açılamadı.' }, 400);
    }
    const uid = created.user.id;
    const p = await admin.from('profiles').update({ rol: 'personel', ad_soyad: ad, created_by: who.user.id }).eq('id', uid);
    const s = await admin
      .from('staff')
      .upsert({ ad_soyad: ad, telefon: tel, user_id: uid, aktif: true, created_by: who.user.id }, { onConflict: 'telefon' })
      .select('id')
      .single();
    if (p.error || s.error) {
      await admin.auth.admin.deleteUser(uid);
      return json({ error: (p.error ?? s.error)!.message }, 400);
    }
    return json({ ok: true, staff_id: s.data.id });
  }

  const staffId = String(body.staff_id ?? '');
  const { data: staff } = await admin.from('staff').select('id, user_id, aktif').eq('id', staffId).single();
  if (!staff) return json({ error: 'Personel bulunamadı.' }, 404);

  if (islem === 'sifre') {
    if (!sifre || !staff.user_id) return json({ error: 'Şifre girin.' }, 400);
    const { error } = await admin.auth.admin.updateUserById(staff.user_id, { password: sifre });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  if (islem === 'durum') {
    const aktif = Boolean(body.aktif);
    if (staff.user_id) {
      const { error } = await admin.auth.admin.updateUserById(staff.user_id, { ban_duration: aktif ? 'none' : '876000h' });
      if (error) return json({ error: error.message }, 400);
      await admin.from('profiles').update({ aktif }).eq('id', staff.user_id);
    }
    await admin.from('staff').update({ aktif }).eq('id', staff.id);
    return json({ ok: true });
  }

  return json({ error: 'Bilinmeyen işlem.' }, 400);
});
