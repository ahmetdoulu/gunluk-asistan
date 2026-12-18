-- =====================================================================
-- Günlük Asistan · Altyapı
-- Roller, modül yetkileri, ortak tablolar, RLS yardımcı fonksiyonları.
-- Her yeni modül kendi migration dosyasında tablolarını ekler ve
-- yetki kontrolü için app.has_module(...) fonksiyonunu kullanır.
-- =====================================================================

create schema if not exists app;
grant usage on schema app to authenticated;

-- ---------------------------------------------------------------------
-- Tipler
-- ---------------------------------------------------------------------
create type public.app_role as enum ('sahip', 'yetkili', 'izleyici', 'personel');
create type public.app_module as enum ('servis', 'ogrenci', 'aile', 'burs', 'rapor', 'ayarlar');
create type public.perm_level as enum ('oku', 'yaz', 'kendi');
create type public.place_type as enum ('ev', 'is_yeri', 'okul', 'diger');
create type public.push_kind as enum ('expo', 'web_push');

-- ---------------------------------------------------------------------
-- Ortak tetikleyiciler
-- ---------------------------------------------------------------------
create or replace function app.set_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, now());
    new.created_by := coalesce(new.created_by, auth.uid());
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  ad_soyad    text not null default '',
  rol         public.app_role not null default 'izleyici',
  aktif       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid
);

create trigger profiles_timestamps before insert or update on public.profiles
  for each row execute function app.set_timestamps();

-- ---------------------------------------------------------------------
-- module_permissions
-- ---------------------------------------------------------------------
create table public.module_permissions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  modul       public.app_module not null,
  yetki       public.perm_level not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid,
  unique (user_id, modul)
);

create trigger module_permissions_timestamps before insert or update on public.module_permissions
  for each row execute function app.set_timestamps();

-- ---------------------------------------------------------------------
-- Yetki yardımcıları (SECURITY DEFINER: RLS içinden güvenle çağrılır)
-- ---------------------------------------------------------------------
create or replace function app.current_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.rol from public.profiles p where p.id = auth.uid() and p.aktif
$$;

create or replace function app.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(app.current_role() = 'sahip', false)
$$;

create or replace function app.is_personel()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(app.current_role() = 'personel', false)
$$;

-- Yönetim tarafı kullanıcısı mı (sahip / yetkili / izleyici)?
create or replace function app.is_staff_side()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(app.current_role() in ('sahip', 'yetkili', 'izleyici'), false)
$$;

-- Kullanıcının bir modülü okuma (p_write=false) veya yazma (p_write=true) yetkisi.
-- Personel rolü burada HER ZAMAN false döner: personelin erişimi sadece
-- servis tablolarındaki "kendi satırı" politikalarıyla verilir.
create or replace function app.has_module(p_modul public.app_module, p_write boolean default false)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when app.current_role() is null then false
    when app.current_role() = 'sahip' then true
    when app.current_role() = 'personel' then false
    else exists (
      select 1
      from public.module_permissions mp
      where mp.user_id = auth.uid()
        and mp.modul = p_modul
        and (
          (not p_write and mp.yetki in ('oku', 'yaz'))
          or (p_write and mp.yetki = 'yaz')
        )
    )
  end
$$;

grant execute on function app.current_role(), app.is_owner(), app.is_personel(),
  app.is_staff_side(), app.has_module(public.app_module, boolean) to authenticated;

-- Yeni kullanıcı: profil satırı açılır. İlk kullanıcı "sahip" olur,
-- sonrakiler yetkisiz "izleyici" olarak başlar; rolü sahip verir.
create or replace function app.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rol public.app_role;
begin
  perform pg_advisory_xact_lock(hashtext('app.handle_new_user'));
  if exists (select 1 from public.profiles where rol = 'sahip') then
    v_rol := 'izleyici';
  else
    v_rol := 'sahip';
  end if;
  insert into public.profiles (id, ad_soyad, rol, created_by)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'ad_soyad', ''), v_rol, new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_user();

-- Sahip kendi rolünü düşüremez ve son sahip silinemez (kilitlenmeyi önler).
create or replace function app.protect_last_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.rol = 'sahip'
     and (tg_op = 'DELETE' or new.rol <> 'sahip' or not new.aktif)
     and not exists (
       select 1 from public.profiles
       where rol = 'sahip' and aktif and id <> old.id
     ) then
    raise exception 'Son sahip hesabının rolü değiştirilemez.';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger profiles_protect_last_owner
  before update or delete on public.profiles
  for each row execute function app.protect_last_owner();

-- ---------------------------------------------------------------------
-- places: ev, iş yeri, okul gibi sabit noktalar
-- ---------------------------------------------------------------------
create table public.places (
  id          uuid primary key default gen_random_uuid(),
  ad          text not null,
  tur         public.place_type not null,
  adres       text,
  lat         double precision check (lat between -90 and 90),
  lng         double precision check (lng between -180 and 180),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid
);

create trigger places_timestamps before insert or update on public.places
  for each row execute function app.set_timestamps();

-- ---------------------------------------------------------------------
-- app_settings: anahtar/değer ayarları
-- ---------------------------------------------------------------------
create table public.app_settings (
  anahtar             text primary key,
  deger               jsonb not null,
  aciklama            text,
  personel_gorebilir  boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  created_by          uuid
);

create trigger app_settings_timestamps before insert or update on public.app_settings
  for each row execute function app.set_timestamps();

insert into public.app_settings (anahtar, deger, aciklama, personel_gorebilir) values
  ('is_varis_saati',        '"08:00"', 'Personel servisi: iş yerinde olma saati', true),
  ('okul_baslangic_saati',  '"09:00"', 'Öğrenci servisi: ders başlangıcı', false),
  ('okul_cikis_saati',      '"16:15"', 'Öğrenci servisi: okul çıkışı', false),
  ('okul_hatirlatma_dk',    '30',      'Okul çıkışından kaç dakika önce hatırlatılsın', false),
  ('durak_secim_son_saat',  '"22:00"', 'Personel durak seçimi: bir önceki gün son saat', true),
  ('konum_araligi_sn',      '120',     'Canlı takipte konum gönderme aralığı (saniye)', false),
  ('baskan_whatsapp',       'null',    'Yönetim kurulu başkanının WhatsApp numarası', false);

-- ---------------------------------------------------------------------
-- holidays: hafta içi kapalı günler (resmi tatil, okul tatili)
-- ---------------------------------------------------------------------
create table public.holidays (
  id          uuid primary key default gen_random_uuid(),
  tarih       date not null unique,
  ad          text not null,
  okul_kapali boolean not null default true,
  is_kapali   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid
);

create trigger holidays_timestamps before insert or update on public.holidays
  for each row execute function app.set_timestamps();

-- ---------------------------------------------------------------------
-- audit_log: kim, hangi tabloda, hangi kayıtta, ne yaptı.
-- Hassas verinin kopyası tutulmaz; sadece değişen alan adları yazılır.
-- ---------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  user_id     uuid,
  tablo       text not null,
  kayit_id    text,
  islem       text not null,
  alanlar     text[],
  zaman       timestamptz not null default now()
);

create index audit_log_zaman_idx on public.audit_log (zaman desc);

create or replace function app.audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id text;
  v_alanlar text[];
begin
  if tg_op = 'DELETE' then
    v_id := to_jsonb(old) ->> 'id';
  else
    v_id := to_jsonb(new) ->> 'id';
  end if;
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into v_alanlar
    from jsonb_each(to_jsonb(new)) n
    join jsonb_each(to_jsonb(old)) o using (key)
    where n.value is distinct from o.value
      and n.key not in ('updated_at');
  end if;
  insert into public.audit_log (user_id, tablo, kayit_id, islem, alanlar)
  values (auth.uid(), tg_table_name, v_id, lower(tg_op), v_alanlar);
  return coalesce(new, old);
end;
$$;

create trigger profiles_audit after insert or update or delete on public.profiles
  for each row execute function app.audit_trigger();
create trigger module_permissions_audit after insert or update or delete on public.module_permissions
  for each row execute function app.audit_trigger();

-- ---------------------------------------------------------------------
-- push_subscriptions: Expo push (tablet) ve web push (personel)
-- ---------------------------------------------------------------------
create table public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  tur          public.push_kind not null,
  expo_token   text,
  endpoint     text,
  p256dh       text,
  auth_key     text,
  cihaz        text,
  aktif        boolean not null default true,
  son_gorulme  timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid,
  constraint push_subscriptions_fields check (
    (tur = 'expo' and expo_token is not null)
    or (tur = 'web_push' and endpoint is not null and p256dh is not null and auth_key is not null)
  )
);

create unique index push_subscriptions_expo_uq on public.push_subscriptions (expo_token) where expo_token is not null;
create unique index push_subscriptions_web_uq on public.push_subscriptions (endpoint) where endpoint is not null;

create trigger push_subscriptions_timestamps before insert or update on public.push_subscriptions
  for each row execute function app.set_timestamps();

-- ---------------------------------------------------------------------
-- notifications: gönderilen bildirimlerin günlüğü
-- ---------------------------------------------------------------------
create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  tur           text not null,
  baslik        text not null,
  metin         text,
  veri          jsonb,
  gonderildi_at timestamptz,
  okundu_at     timestamptz,
  durum         text not null default 'bekliyor' check (durum in ('bekliyor', 'gonderildi', 'hata')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);

create trigger notifications_timestamps before insert or update on public.notifications
  for each row execute function app.set_timestamps();

-- Kullanıcı kendi bildiriminde sadece "okundu" alanını değiştirebilir.
create or replace function app.notifications_only_read()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and not app.is_owner() then
    if (to_jsonb(new) - 'okundu_at' - 'updated_at') is distinct from (to_jsonb(old) - 'okundu_at' - 'updated_at') then
      raise exception 'Bildirimde sadece okundu bilgisi değiştirilebilir.';
    end if;
  end if;
  return new;
end;
$$;

create trigger notifications_only_read before update on public.notifications
  for each row execute function app.notifications_only_read();

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.profiles            enable row level security;
alter table public.module_permissions  enable row level security;
alter table public.places              enable row level security;
alter table public.app_settings        enable row level security;
alter table public.holidays            enable row level security;
alter table public.audit_log           enable row level security;
alter table public.push_subscriptions  enable row level security;
alter table public.notifications       enable row level security;

-- Anonim kullanıcı hiçbir tabloya erişemez.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

-- profiles: herkes kendini görür; sahip herkesi görür ve yönetir.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or app.is_owner());
create policy profiles_update on public.profiles for update to authenticated
  using (app.is_owner()) with check (app.is_owner());
create policy profiles_delete on public.profiles for delete to authenticated
  using (app.is_owner());

-- module_permissions: kullanıcı kendi yetkilerini görür; sadece sahip yönetir.
create policy module_permissions_select on public.module_permissions for select to authenticated
  using (user_id = auth.uid() or app.is_owner());
create policy module_permissions_write on public.module_permissions for all to authenticated
  using (app.is_owner()) with check (app.is_owner());

-- places: yönetim tarafı görür; personel sadece iş yerini görür (evin konumu gizli).
create policy places_select on public.places for select to authenticated
  using (app.is_staff_side() or (app.is_personel() and tur = 'is_yeri'));
create policy places_write on public.places for all to authenticated
  using (app.has_module('ayarlar', true)) with check (app.has_module('ayarlar', true));

-- app_settings: personel sadece işaretli ayarları görür.
create policy app_settings_select on public.app_settings for select to authenticated
  using (app.is_staff_side() or (app.is_personel() and personel_gorebilir));
create policy app_settings_write on public.app_settings for all to authenticated
  using (app.has_module('ayarlar', true)) with check (app.has_module('ayarlar', true));

-- holidays: giriş yapan herkes görür; ayarlar yetkisi olan yönetir.
create policy holidays_select on public.holidays for select to authenticated
  using (app.current_role() is not null);
create policy holidays_write on public.holidays for all to authenticated
  using (app.has_module('ayarlar', true)) with check (app.has_module('ayarlar', true));

-- audit_log: sadece sahip okur; yazma sadece tetikleyiciyle.
create policy audit_log_select on public.audit_log for select to authenticated
  using (app.is_owner());

-- push_subscriptions: herkes sadece kendi aboneliklerini yönetir.
create policy push_subscriptions_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- notifications: kendi bildirimlerini görür ve okundu işaretler; sahip hepsini görür.
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid() or app.is_owner());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Yetkiler (RLS ayrıca satır bazında kısıtlar)
grant select, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.module_permissions to authenticated;
grant select, insert, update, delete on public.places to authenticated;
grant select, insert, update, delete on public.app_settings to authenticated;
grant select, insert, update, delete on public.holidays to authenticated;
grant select on public.audit_log to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, update on public.notifications to authenticated;
