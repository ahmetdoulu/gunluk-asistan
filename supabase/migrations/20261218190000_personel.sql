-- =====================================================================
-- Personel servisi
-- Sabit durak yok: sabah ev -> iş, akşam iş -> ev rotası hesaplanır;
-- her personel rota üzerinde alınacağı noktayı kendisi seçer.
-- Personel giriş yapar ama SADECE kendi satırlarını ve aktif yolculuğun
-- canlı konumunu görür (RLS). Ev konumu personele gösterilmez.
-- =====================================================================

create type public.route_dir as enum ('sabah', 'aksam');
create type public.absence_part as enum ('sabah', 'aksam', 'tum_gun');

-- ---------------------------------------------------------------------
-- staff: personel kartı (giriş hesabı user_id ile bağlanır)
-- ---------------------------------------------------------------------
create table public.staff (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid unique references public.profiles (id) on delete set null,
  ad_soyad    text not null check (length(trim(ad_soyad)) > 1),
  telefon     text not null unique check (telefon ~ '^90[0-9]{10}$'),
  aktif       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid
);

create trigger staff_timestamps before insert or update on public.staff
  for each row execute function app.set_timestamps();
create trigger staff_audit after insert or update or delete on public.staff
  for each row execute function app.audit_trigger();

-- Giriş yapan personelin kart id'si (yoksa null).
create or replace function app.my_staff_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id from public.staff s
  where s.user_id = auth.uid() and s.aktif and app.is_personel()
$$;
grant execute on function app.my_staff_id() to authenticated;

-- Türkiye saatine göre bugün.
create or replace function app.today_tr()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Europe/Istanbul')::date
$$;
grant execute on function app.today_tr() to authenticated;

-- ---------------------------------------------------------------------
-- routes: hesaplanan rota (Google Routes, kodlanmış çizgi)
-- ---------------------------------------------------------------------
create table public.routes (
  id                uuid primary key default gen_random_uuid(),
  yon               public.route_dir not null,
  polyline          text not null,
  mesafe_m          integer not null check (mesafe_m > 0),
  sure_sn           integer not null check (sure_sn > 0),
  trafikli_sure_sn  integer,
  aktif             boolean not null default true,
  hesaplandi_at     timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  created_by        uuid
);

create unique index routes_aktif_uq on public.routes (yon) where aktif;
create trigger routes_timestamps before insert or update on public.routes
  for each row execute function app.set_timestamps();

-- ---------------------------------------------------------------------
-- staff_pickups: personelin rota üzerinde seçtiği alınma noktası
-- rota_mesafe_m: rotanın başından bu noktaya kadar olan mesafe (sıra ve varış süresi için)
-- ---------------------------------------------------------------------
create table public.staff_pickups (
  id             uuid primary key default gen_random_uuid(),
  staff_id       uuid not null references public.staff (id) on delete cascade,
  yon            public.route_dir not null,
  lat            double precision not null check (lat between -90 and 90),
  lng            double precision not null check (lng between -180 and 180),
  rota_mesafe_m  integer not null check (rota_mesafe_m >= 0),
  not_metni      text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid,
  unique (staff_id, yon)
);

create trigger staff_pickups_timestamps before insert or update on public.staff_pickups
  for each row execute function app.set_timestamps();

-- ---------------------------------------------------------------------
-- staff_absences: "bugün gelmiyorum"
-- ---------------------------------------------------------------------
create table public.staff_absences (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid not null references public.staff (id) on delete cascade,
  tarih       date not null,
  kisim       public.absence_part not null default 'tum_gun',
  aciklama    text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid,
  unique (staff_id, tarih, kisim)
);

create trigger staff_absences_timestamps before insert or update on public.staff_absences
  for each row execute function app.set_timestamps();

-- Gelmeyecek bildirimi: sahiplerin bildirim kutusuna düşer (push gönderimi ayrıca).
create or replace function app.staff_absence_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ad text;
begin
  select ad_soyad into v_ad from public.staff where id = new.staff_id;
  insert into public.notifications (user_id, tur, baslik, metin, veri)
  select p.id, 'personel_gelmiyor',
         v_ad || ' gelmiyor',
         to_char(new.tarih, 'DD.MM.YYYY') || ' · ' ||
           case new.kisim when 'sabah' then 'sabah' when 'aksam' then 'akşam' else 'tüm gün' end ||
           coalesce(' · ' || nullif(trim(new.aciklama), ''), ''),
         jsonb_build_object('staff_id', new.staff_id, 'tarih', new.tarih, 'kisim', new.kisim, 'url', '/personel')
  from public.profiles p
  where p.rol = 'sahip' and p.aktif;
  return new;
end;
$$;

create trigger staff_absences_notify after insert on public.staff_absences
  for each row execute function app.staff_absence_notify();

-- ---------------------------------------------------------------------
-- Personel yolculukları: günde sabah ve akşam birer tane
-- ---------------------------------------------------------------------
alter table public.trip_events add column staff_id uuid references public.staff (id) on delete set null;

create unique index trips_personel_uq on public.trips (tarih, tur)
  where tur in ('personel_sabah', 'personel_aksam');

-- Yolculuğu başlat: canlı takip açılır. Aynı gün tekrar çağrılırsa aynı yolculuk döner.
create or replace function public.personel_trip_start(p_yon public.route_dir)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tur public.trip_kind := case p_yon when 'sabah' then 'personel_sabah'::public.trip_kind else 'personel_aksam'::public.trip_kind end;
  v_route uuid;
  v_trip uuid;
begin
  if not app.has_module('servis', true) then
    raise exception 'Personel servisinde yazma yetkiniz yok.' using errcode = '42501';
  end if;
  select id into v_route from public.routes where yon = p_yon and aktif;
  insert into public.trips (tarih, tur, route_id, baslangic, durum, canli_takip)
  values (app.today_tr(), v_tur, v_route, now(), 'suruyor', true)
  on conflict (tarih, tur) where tur in ('personel_sabah', 'personel_aksam')
  do update set durum = 'suruyor', canli_takip = true, bitis = null,
                baslangic = coalesce(public.trips.baslangic, now())
  returning id into v_trip;
  return v_trip;
end;
$$;

-- Yolculuğu bitir: canlı takip kapanır, konumlar artık personele görünmez.
create or replace function public.personel_trip_end(p_trip uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not app.has_module('servis', true) then
    raise exception 'Personel servisinde yazma yetkiniz yok.' using errcode = '42501';
  end if;
  update public.trips set durum = 'bitti', bitis = now(), canli_takip = false
  where id = p_trip and tur in ('personel_sabah', 'personel_aksam');
end;
$$;

grant execute on function public.personel_trip_start(public.route_dir), public.personel_trip_end(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- live_locations: yolculuk sırasında 2 dakikada bir konum
-- ---------------------------------------------------------------------
create table public.live_locations (
  id          bigint generated always as identity primary key,
  trip_id     uuid not null references public.trips (id) on delete cascade,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  hiz_kmh     numeric(6, 1),
  dogruluk_m  numeric(8, 1),
  alinan_at   timestamptz not null,
  created_at  timestamptz not null default now()
);

create index live_locations_trip_idx on public.live_locations (trip_id, alinan_at desc);

-- Yolculuk canlı mı (personel görünürlüğü için)?
create or replace function app.trip_is_live(p_trip uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip and t.tur in ('personel_sabah', 'personel_aksam')
      and t.durum = 'suruyor' and t.canli_takip
  )
$$;
grant execute on function app.trip_is_live(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- departure_plans: canlı trafikle hesaplanan çıkış saati
-- ---------------------------------------------------------------------
create table public.departure_plans (
  id                uuid primary key default gen_random_uuid(),
  tarih             date not null,
  yon               public.route_dir not null,
  hedef_varis       timestamptz not null,
  onerilen_cikis    timestamptz not null,
  trafikli_sure_sn  integer not null,
  bildirim_at       timestamptz,
  hesaplandi_at     timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  created_by        uuid,
  unique (tarih, yon)
);

create trigger departure_plans_timestamps before insert or update on public.departure_plans
  for each row execute function app.set_timestamps();

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.staff            enable row level security;
alter table public.routes           enable row level security;
alter table public.staff_pickups    enable row level security;
alter table public.staff_absences   enable row level security;
alter table public.live_locations   enable row level security;
alter table public.departure_plans  enable row level security;

-- staff: yönetim (servis modülü) hepsini; personel sadece kendi kartını görür.
create policy staff_select on public.staff for select to authenticated
  using (app.has_module('servis') or id = app.my_staff_id());
create policy staff_write on public.staff for all to authenticated
  using (app.has_module('servis', true)) with check (app.has_module('servis', true));

-- routes: personel aktif rotaları görür (nokta seçmek için).
create policy routes_select on public.routes for select to authenticated
  using (app.has_module('servis') or (app.my_staff_id() is not null and aktif));
create policy routes_write on public.routes for all to authenticated
  using (app.has_module('servis', true)) with check (app.has_module('servis', true));

-- staff_pickups: personel sadece kendi noktasını görür ve değiştirir.
create policy staff_pickups_select on public.staff_pickups for select to authenticated
  using (app.has_module('servis') or staff_id = app.my_staff_id());
create policy staff_pickups_write on public.staff_pickups for all to authenticated
  using (app.has_module('servis', true) or staff_id = app.my_staff_id())
  with check (app.has_module('servis', true) or staff_id = app.my_staff_id());

-- staff_absences: personel kendi kaydını görür; geçmiş güne kayıt açamaz/silemez.
create policy staff_absences_select on public.staff_absences for select to authenticated
  using (app.has_module('servis') or staff_id = app.my_staff_id());
create policy staff_absences_write on public.staff_absences for all to authenticated
  using (app.has_module('servis', true) or (staff_id = app.my_staff_id() and tarih >= app.today_tr()))
  with check (app.has_module('servis', true) or (staff_id = app.my_staff_id() and tarih >= app.today_tr()));

-- live_locations: yönetim görür; personel SADECE canlı (süren) personel yolculuğunu görür.
create policy live_locations_select on public.live_locations for select to authenticated
  using (app.has_module('servis') or (app.my_staff_id() is not null and app.trip_is_live(trip_id)));
create policy live_locations_insert on public.live_locations for insert to authenticated
  with check (app.has_module('servis', true) and app.trip_is_live(trip_id));

-- departure_plans: personel çıkış saatini görebilir (ne zaman hazır olacağını bilsin).
create policy departure_plans_select on public.departure_plans for select to authenticated
  using (app.has_module('servis') or app.my_staff_id() is not null);
create policy departure_plans_write on public.departure_plans for all to authenticated
  using (app.has_module('servis', true)) with check (app.has_module('servis', true));

-- trips / trip_events: personel bugünkü ve dünkü personel yolculuklarını görür.
create policy trips_personel_select on public.trips for select to authenticated
  using (app.my_staff_id() is not null and tur in ('personel_sabah', 'personel_aksam') and tarih >= app.today_tr() - 1);
create policy trip_events_personel_select on public.trip_events for select to authenticated
  using (staff_id is not null and staff_id = app.my_staff_id());

revoke all on public.staff, public.routes, public.staff_pickups, public.staff_absences,
  public.live_locations, public.departure_plans from anon;
grant select, insert, update, delete on public.staff, public.routes, public.staff_pickups,
  public.staff_absences, public.departure_plans to authenticated;
grant select, insert on public.live_locations to authenticated;

-- Canlı takip için Realtime (Supabase'te yayın varsa).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.live_locations, public.trips;
  end if;
end $$;
