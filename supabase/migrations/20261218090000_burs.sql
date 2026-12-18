-- =====================================================================
-- Günlük Asistan · Üniversite bursu
-- Dönemler, bursiyerler (sadece ad soyad + IBAN), aylık ödeme oturumları
-- ve ödeme kayıtları. Uygulama ödeme YAPMAZ, sadece kayıt tutar.
-- =====================================================================

create type public.burs_term_status as enum ('aktif', 'kapali');
create type public.burs_run_status as enum ('baslamadi', 'devam', 'tamam');
create type public.burs_payment_status as enum ('bekliyor', 'odendi', 'atlandi');

-- TR IBAN doğrulaması: TR + 24 rakam, mod-97 = 1.
create or replace function app.iban_valid(p_iban text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := upper(regexp_replace(coalesce(p_iban, ''), '\s', '', 'g'));
  r text;
  rem int := 0;
  ch text;
  i int;
begin
  if v !~ '^TR[0-9]{24}$' then
    return false;
  end if;
  -- İlk 4 karakter sona alınır, harfler sayıya çevrilir (T=29, R=27).
  r := substr(v, 5) || '2927' || substr(v, 3, 2);
  for i in 1..length(r) loop
    ch := substr(r, i, 1);
    rem := (rem * 10 + ch::int) % 97;
  end loop;
  return rem = 1;
end;
$$;

grant execute on function app.iban_valid(text) to authenticated;

-- ---------------------------------------------------------------------
-- scholarship_terms: dönem
-- ---------------------------------------------------------------------
create table public.scholarship_terms (
  id              uuid primary key default gen_random_uuid(),
  ad              text not null,
  baslangic_yili  int not null check (baslangic_yili between 2020 and 2100),
  aylik_tutar     numeric(12, 2) not null check (aylik_tutar > 0),
  karar_no        text not null,
  karar_tarihi    date not null,
  odeme_aylari    int[] not null default '{10,11,12,1,3,4,5,6}',
  odeme_gunu      int not null default 10 check (odeme_gunu between 1 and 28),
  durum           public.burs_term_status not null default 'aktif',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid,
  constraint scholarship_terms_aylar check (
    cardinality(odeme_aylari) between 1 and 12
    and odeme_aylari <@ '{1,2,3,4,5,6,7,8,9,10,11,12}'::int[]
  ),
  unique (baslangic_yili)
);

create trigger scholarship_terms_timestamps before insert or update on public.scholarship_terms
  for each row execute function app.set_timestamps();

-- Dönemin ödeme tarihleri: ay >= 9 ise başlangıç yılı, değilse ertesi yıl.
create or replace function public.burs_term_dates(p_term_id uuid)
returns table (donem date, planlanan_tarih date)
language sql
stable
set search_path = ''
as $$
  select
    make_date(case when m >= 9 then t.baslangic_yili else t.baslangic_yili + 1 end, m, 1) as donem,
    make_date(case when m >= 9 then t.baslangic_yili else t.baslangic_yili + 1 end, m, t.odeme_gunu) as planlanan_tarih
  from public.scholarship_terms t, unnest(t.odeme_aylari) as m
  where t.id = p_term_id
  order by 1
$$;

-- ---------------------------------------------------------------------
-- scholars: bursiyerler (sadece ad soyad + IBAN)
-- ---------------------------------------------------------------------
create table public.scholars (
  id          uuid primary key default gen_random_uuid(),
  term_id     uuid not null references public.scholarship_terms (id) on delete cascade,
  ad_soyad    text not null check (length(trim(ad_soyad)) >= 3),
  iban        text not null,
  sira_no     int not null,
  aktif       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid,
  constraint scholars_iban_format check (iban ~ '^TR[0-9]{24}$'),
  constraint scholars_iban_valid check (app.iban_valid(iban)),
  unique (term_id, iban)
);

create index scholars_term_idx on public.scholars (term_id, sira_no);

-- IBAN boşluksuz ve büyük harfle saklanır; sıra no verilmezse sona eklenir.
create or replace function app.scholars_normalize()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.iban := upper(regexp_replace(new.iban, '\s', '', 'g'));
  new.ad_soyad := regexp_replace(trim(new.ad_soyad), '\s+', ' ', 'g');
  if new.sira_no is null then
    select coalesce(max(sira_no), 0) + 1 into new.sira_no
    from public.scholars where term_id = new.term_id;
  end if;
  return new;
end;
$$;

create trigger scholars_normalize before insert or update on public.scholars
  for each row execute function app.scholars_normalize();
create trigger scholars_timestamps before insert or update on public.scholars
  for each row execute function app.set_timestamps();

-- ---------------------------------------------------------------------
-- scholarship_runs: bir ayın ödeme oturumu
-- ---------------------------------------------------------------------
create table public.scholarship_runs (
  id               uuid primary key default gen_random_uuid(),
  term_id          uuid not null references public.scholarship_terms (id) on delete cascade,
  donem            date not null check (extract(day from donem) = 1),
  planlanan_tarih  date not null,
  durum            public.burs_run_status not null default 'baslamadi',
  tamamlandi_at    timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       uuid,
  unique (term_id, donem)
);

create trigger scholarship_runs_timestamps before insert or update on public.scholarship_runs
  for each row execute function app.set_timestamps();

-- ---------------------------------------------------------------------
-- scholarship_payments: tek bir öğrencinin o ayki ödemesi
-- ---------------------------------------------------------------------
create table public.scholarship_payments (
  id          uuid primary key default gen_random_uuid(),
  run_id      uuid not null references public.scholarship_runs (id) on delete cascade,
  scholar_id  uuid not null references public.scholars (id) on delete restrict,
  tutar       numeric(12, 2) not null check (tutar > 0),
  durum       public.burs_payment_status not null default 'bekliyor',
  odendi_at   timestamptz,
  isleyen     uuid,
  not_metni   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid,
  unique (run_id, scholar_id)
);

create index scholarship_payments_run_idx on public.scholarship_payments (run_id, durum);

create or replace function app.scholarship_payment_mark()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.durum is distinct from old.durum then
    new.isleyen := auth.uid();
    new.odendi_at := case when new.durum = 'odendi' then now() else null end;
  end if;
  return new;
end;
$$;

create trigger scholarship_payments_mark before update on public.scholarship_payments
  for each row execute function app.scholarship_payment_mark();
create trigger scholarship_payments_timestamps before insert or update on public.scholarship_payments
  for each row execute function app.set_timestamps();

-- Ödeme durumları değişince oturum durumu güncellenir.
create or replace function app.scholarship_run_refresh()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run uuid := coalesce(new.run_id, old.run_id);
  v_bekleyen int;
  v_islenen int;
begin
  select count(*) filter (where durum = 'bekliyor'), count(*) filter (where durum <> 'bekliyor')
    into v_bekleyen, v_islenen
  from public.scholarship_payments where run_id = v_run;
  update public.scholarship_runs
     set durum = case when v_bekleyen = 0 and v_islenen > 0 then 'tamam'::public.burs_run_status
                      when v_islenen > 0 then 'devam'::public.burs_run_status
                      else 'baslamadi'::public.burs_run_status end,
         tamamlandi_at = case when v_bekleyen = 0 and v_islenen > 0 then coalesce(tamamlandi_at, now()) else null end
   where id = v_run;
  return null;
end;
$$;

create trigger scholarship_payments_refresh after insert or update or delete on public.scholarship_payments
  for each row execute function app.scholarship_run_refresh();

-- Ödeme gününü başlatır (veya devam eder): oturum yoksa açar, aktif
-- bursiyerlerden eksik olanların ödeme satırlarını ekler. Tekrar çağrılabilir.
create or replace function public.burs_start_run(p_term_id uuid, p_donem date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_term public.scholarship_terms;
  v_run uuid;
  v_tarih date;
begin
  if not app.has_module('burs', true) then
    raise exception 'Burs modülünde yazma yetkiniz yok.' using errcode = '42501';
  end if;
  select * into v_term from public.scholarship_terms where id = p_term_id;
  if v_term.id is null then
    raise exception 'Dönem bulunamadı.';
  end if;
  select d.planlanan_tarih into v_tarih from public.burs_term_dates(p_term_id) d where d.donem = p_donem;
  if v_tarih is null then
    raise exception 'Bu ay dönemin ödeme ayları arasında değil.';
  end if;

  insert into public.scholarship_runs (term_id, donem, planlanan_tarih)
  values (p_term_id, p_donem, v_tarih)
  on conflict (term_id, donem) do nothing;
  select id into v_run from public.scholarship_runs where term_id = p_term_id and donem = p_donem;

  insert into public.scholarship_payments (run_id, scholar_id, tutar)
  select v_run, s.id, v_term.aylik_tutar
  from public.scholars s
  where s.term_id = p_term_id and s.aktif
  on conflict (run_id, scholar_id) do nothing;

  return v_run;
end;
$$;

grant execute on function public.burs_start_run(uuid, date) to authenticated;
grant execute on function public.burs_term_dates(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Denetim kaydı
-- ---------------------------------------------------------------------
create trigger scholarship_terms_audit after insert or update or delete on public.scholarship_terms
  for each row execute function app.audit_trigger();
create trigger scholars_audit after insert or update or delete on public.scholars
  for each row execute function app.audit_trigger();
create trigger scholarship_payments_audit after update or delete on public.scholarship_payments
  for each row execute function app.audit_trigger();

-- ---------------------------------------------------------------------
-- RLS: sadece burs yetkisi olanlar. Personel has_module ile her zaman reddedilir.
-- ---------------------------------------------------------------------
alter table public.scholarship_terms    enable row level security;
alter table public.scholars             enable row level security;
alter table public.scholarship_runs     enable row level security;
alter table public.scholarship_payments enable row level security;

create policy scholarship_terms_select on public.scholarship_terms for select to authenticated using (app.has_module('burs'));
create policy scholarship_terms_write on public.scholarship_terms for all to authenticated
  using (app.has_module('burs', true)) with check (app.has_module('burs', true));

create policy scholars_select on public.scholars for select to authenticated using (app.has_module('burs'));
create policy scholars_write on public.scholars for all to authenticated
  using (app.has_module('burs', true)) with check (app.has_module('burs', true));

create policy scholarship_runs_select on public.scholarship_runs for select to authenticated using (app.has_module('burs'));
create policy scholarship_runs_write on public.scholarship_runs for all to authenticated
  using (app.has_module('burs', true)) with check (app.has_module('burs', true));

create policy scholarship_payments_select on public.scholarship_payments for select to authenticated using (app.has_module('burs'));
create policy scholarship_payments_write on public.scholarship_payments for all to authenticated
  using (app.has_module('burs', true)) with check (app.has_module('burs', true));

revoke all on public.scholarship_terms, public.scholars, public.scholarship_runs, public.scholarship_payments from anon;
grant select, insert, update, delete on public.scholarship_terms, public.scholars, public.scholarship_runs, public.scholarship_payments to authenticated;
