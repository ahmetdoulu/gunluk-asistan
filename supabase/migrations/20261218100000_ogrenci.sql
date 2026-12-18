-- =====================================================================
-- Günlük Asistan · Öğrenci servisi + ortak yolculuk kayıtları
-- Çocukla ilgili gereğinden fazla bilgi tutulmaz: takma ad, ev konumu,
-- okul ve ailenin WhatsApp numarası. TC, doğum tarihi, fotoğraf yok.
-- trips / trip_events tüm servisler için ortaktır; personel servisi
-- modülü kendi politikalarını ayrıca ekler.
-- =====================================================================

create type public.duty_owner as enum ('ben', 'baska', 'yok');
create type public.trip_kind as enum ('personel_sabah', 'personel_aksam', 'ogrenci_sabah', 'ogrenci_aksam', 'adres_isi');
create type public.trip_status as enum ('planlandi', 'suruyor', 'bitti', 'iptal');
create type public.trip_event_kind as enum ('alindi', 'birakildi', 'durak_gecildi', 'mesaj_gonderildi');

-- Yolculuk türü hangi modüle ait?
create or replace function app.trip_module(p_tur public.trip_kind)
returns public.app_module
language sql
immutable
set search_path = ''
as $$
  select case
    when p_tur in ('personel_sabah', 'personel_aksam') then 'servis'::public.app_module
    when p_tur in ('ogrenci_sabah', 'ogrenci_aksam') then 'ogrenci'::public.app_module
    else 'aile'::public.app_module
  end
$$;

-- ---------------------------------------------------------------------
-- students
-- ---------------------------------------------------------------------
create table public.students (
  id             uuid primary key default gen_random_uuid(),
  takma_ad       text not null check (length(trim(takma_ad)) between 1 and 40),
  ev_adres       text,
  ev_lat         double precision check (ev_lat between -90 and 90),
  ev_lng         double precision check (ev_lng between -180 and 180),
  okul_place_id  uuid references public.places (id) on delete set null,
  aile_whatsapp  text check (aile_whatsapp is null or aile_whatsapp ~ '^90[0-9]{10}$'),
  aktif          boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid
);

create trigger students_timestamps before insert or update on public.students
  for each row execute function app.set_timestamps();

-- ---------------------------------------------------------------------
-- student_days: sadece varsayılandan farklı günler kaydedilir.
-- Kayıt yoksa: hafta içi ve okul tatili değilse sabah/akşam "ben".
-- ---------------------------------------------------------------------
create table public.student_days (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.students (id) on delete cascade,
  tarih       date not null,
  sabah       public.duty_owner not null default 'ben',
  aksam       public.duty_owner not null default 'ben',
  not_metni   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid,
  unique (student_id, tarih)
);

create trigger student_days_timestamps before insert or update on public.student_days
  for each row execute function app.set_timestamps();

-- ---------------------------------------------------------------------
-- trips / trip_events (ortak)
-- ---------------------------------------------------------------------
create table public.trips (
  id           uuid primary key default gen_random_uuid(),
  tarih        date not null,
  tur          public.trip_kind not null,
  student_id   uuid references public.students (id) on delete set null,
  route_id     uuid,
  baslangic    timestamptz,
  bitis        timestamptz,
  km           numeric(8, 2),
  durum        public.trip_status not null default 'planlandi',
  canli_takip  boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid
);

create unique index trips_ogrenci_uq on public.trips (tarih, tur, student_id) where student_id is not null;
create index trips_tarih_idx on public.trips (tarih);

create trigger trips_timestamps before insert or update on public.trips
  for each row execute function app.set_timestamps();

create table public.trip_events (
  id          uuid primary key default gen_random_uuid(),
  trip_id     uuid not null references public.trips (id) on delete cascade,
  olay        public.trip_event_kind not null,
  stop_id     uuid,
  zaman       timestamptz not null default now(),
  not_metni   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid
);

create index trip_events_trip_idx on public.trip_events (trip_id, zaman);

create trigger trip_events_timestamps before insert or update on public.trip_events
  for each row execute function app.set_timestamps();

-- Alındı/bırakıldı olayı yolculuğun başlangıç/bitiş zamanını ve durumunu günceller.
create or replace function app.trip_event_apply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.olay = 'alindi' then
    update public.trips set baslangic = coalesce(baslangic, new.zaman), durum = 'suruyor' where id = new.trip_id;
  elsif new.olay = 'birakildi' then
    update public.trips set bitis = new.zaman, durum = 'bitti', canli_takip = false where id = new.trip_id;
  end if;
  return new;
end;
$$;

create trigger trip_events_apply after insert on public.trip_events
  for each row execute function app.trip_event_apply();

-- Öğrenci yolculuğu kaydı: yoksa açar, olayı ekler, yolculuk id'sini döner.
create or replace function public.ogrenci_event(p_student_id uuid, p_tarih date, p_tur public.trip_kind, p_olay public.trip_event_kind)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_trip uuid;
begin
  if p_tur not in ('ogrenci_sabah', 'ogrenci_aksam') then
    raise exception 'Geçersiz yolculuk türü.';
  end if;
  if not app.has_module('ogrenci', true) then
    raise exception 'Öğrenci servisinde yazma yetkiniz yok.' using errcode = '42501';
  end if;
  insert into public.trips (tarih, tur, student_id)
  values (p_tarih, p_tur, p_student_id)
  on conflict (tarih, tur, student_id) where student_id is not null do nothing;
  select id into v_trip from public.trips where tarih = p_tarih and tur = p_tur and student_id = p_student_id;
  insert into public.trip_events (trip_id, olay) values (v_trip, p_olay);
  return v_trip;
end;
$$;

grant execute on function public.ogrenci_event(uuid, date, public.trip_kind, public.trip_event_kind) to authenticated;

create trigger students_audit after insert or update or delete on public.students
  for each row execute function app.audit_trigger();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.students      enable row level security;
alter table public.student_days  enable row level security;
alter table public.trips         enable row level security;
alter table public.trip_events   enable row level security;

create policy students_select on public.students for select to authenticated using (app.has_module('ogrenci'));
create policy students_write on public.students for all to authenticated
  using (app.has_module('ogrenci', true)) with check (app.has_module('ogrenci', true));

create policy student_days_select on public.student_days for select to authenticated using (app.has_module('ogrenci'));
create policy student_days_write on public.student_days for all to authenticated
  using (app.has_module('ogrenci', true)) with check (app.has_module('ogrenci', true));

-- Yolculuklar: türün ait olduğu modüle göre.
create policy trips_select on public.trips for select to authenticated using (app.has_module(app.trip_module(tur)));
create policy trips_write on public.trips for all to authenticated
  using (app.has_module(app.trip_module(tur), true)) with check (app.has_module(app.trip_module(tur), true));

create policy trip_events_select on public.trip_events for select to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and app.has_module(app.trip_module(t.tur))));
create policy trip_events_write on public.trip_events for all to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and app.has_module(app.trip_module(t.tur), true)))
  with check (exists (select 1 from public.trips t where t.id = trip_id and app.has_module(app.trip_module(t.tur), true)));

revoke all on public.students, public.student_days, public.trips, public.trip_events from anon;
grant select, insert, update, delete on public.students, public.student_days, public.trips, public.trip_events to authenticated;
