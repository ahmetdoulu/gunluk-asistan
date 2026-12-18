-- Personel servisi, 2. adım: çıkış saati ayarları, bildirim kuyruğunun gönderimi,
-- "servis yaklaşıyor" bildirimi ve zamanlayıcının kullandığı iç sır.
-- Supabase'e özgü kısımlar (pg_net, pg_cron) bir sonraki migration'da ve
-- eklentiler yoksa (yerel test) atlanır.

-- ---------------------------------------------------------------------
-- Ayarlar
-- ---------------------------------------------------------------------
insert into public.app_settings (anahtar, deger, aciklama, personel_gorebilir) values
  ('is_cikis_saati',   '"18:00"', 'Personel servisi: iş yerinden akşam çıkış saati', true),
  ('cikis_tampon_dk',  '5',       'Sabah çıkış saatine eklenen pay (dakika)', false)
on conflict (anahtar) do nothing;

-- ---------------------------------------------------------------------
-- İç sırlar (API'ye açık olmayan şemada). Zamanlayıcı ve bildirim
-- tetikleyicisi Edge Function'ları bu değerle çağırır.
-- ---------------------------------------------------------------------
create table if not exists app.internal_secrets (
  ad     text primary key,
  deger  text not null
);
revoke all on app.internal_secrets from public, anon, authenticated;

insert into app.internal_secrets (ad, deger)
values ('zamanlayici', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (ad) do nothing;

-- Edge Function'lar (service_role) gelen sırrı doğrular.
create or replace function public.internal_secret_ok(p_ad text, p_deger text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from app.internal_secrets s where s.ad = p_ad and s.deger = p_deger)
$$;
revoke all on function public.internal_secret_ok(text, text) from public, anon, authenticated;
grant execute on function public.internal_secret_ok(text, text) to service_role;

-- ---------------------------------------------------------------------
-- Bildirim kuyruğu: yeni satır eklenince "bildirim-gonder" fonksiyonu
-- çağrılır (pg_net varsa). Hata, kaydı asla engellemez.
-- ---------------------------------------------------------------------
create or replace function app.notification_dispatch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then
    return null;
  end if;
  select deger into v_url from app.internal_secrets where ad = 'functions_url';
  select deger into v_secret from app.internal_secrets where ad = 'zamanlayici';
  if v_url is null then
    return null;
  end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 5000)'
    using v_url || '/bildirim-gonder', '{}'::jsonb,
          jsonb_build_object('Content-Type', 'application/json', 'x-zamanlayici', v_secret);
  return null;
exception when others then
  raise warning 'Bildirim gönderimi tetiklenemedi: %', sqlerrm;
  return null;
end;
$$;

drop trigger if exists notifications_dispatch on public.notifications;
create trigger notifications_dispatch after insert on public.notifications
  for each statement execute function app.notification_dispatch();

-- ---------------------------------------------------------------------
-- "Servis yaklaşıyor": sürücünün cihazı, personelin noktasına ~2 dk kala
-- çağırır. Her yolculukta her personele bir kez bildirim gider.
-- ---------------------------------------------------------------------
create or replace function public.personel_yaklasiyor(p_trip uuid, p_staff uuid, p_dk integer default 2)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if not app.has_module('servis', true) then
    raise exception 'Personel servisinde yazma yetkiniz yok.' using errcode = '42501';
  end if;
  if not app.trip_is_live(p_trip) then
    return false;
  end if;
  if exists (
    select 1 from public.trip_events
    where trip_id = p_trip and staff_id = p_staff and olay = 'mesaj_gonderildi'
  ) then
    return false;
  end if;
  select user_id into v_user from public.staff where id = p_staff and aktif;
  insert into public.trip_events (trip_id, olay, staff_id, not_metni)
  values (p_trip, 'mesaj_gonderildi', p_staff, 'yaklaşıyor bildirimi');
  if v_user is not null then
    insert into public.notifications (user_id, tur, baslik, metin, veri)
    values (v_user, 'personel_yaklasiyor', 'Servis yaklaşıyor',
            'Servis yaklaşık ' || greatest(p_dk, 1) || ' dk sonra noktanızda.',
            jsonb_build_object('trip_id', p_trip, 'url', '/'));
  end if;
  return true;
end;
$$;
revoke all on function public.personel_yaklasiyor(uuid, uuid, integer) from public, anon;
grant execute on function public.personel_yaklasiyor(uuid, uuid, integer) to authenticated;

-- Personel kendi bildirimlerini okundu işaretleyebilir (mevcut politika yeterli);
-- personelin push aboneliği de mevcut "kendi satırı" politikasıyla çalışır.
