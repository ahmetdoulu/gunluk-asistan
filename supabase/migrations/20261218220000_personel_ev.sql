-- Personel ev konumları: rota, personellerin evlerinden geçen en hızlı sıra ile çıkarılır.
-- Ev konumu hassas veridir: sadece servis yönetimi ve personelin kendisi görür.
alter table public.staff
  add column if not exists ev_lat double precision check (ev_lat between -90 and 90),
  add column if not exists ev_lng double precision check (ev_lng between -180 and 180),
  add column if not exists ev_guncellendi_at timestamptz;

alter table public.routes
  add column if not exists durak_sirasi uuid[] not null default '{}';

-- Personel kendi ev konumunu kaydeder (staff tablosuna yazma yetkisi yok, sadece bu iki alan).
create or replace function public.personel_ev_kaydet(p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff uuid := app.my_staff_id();
begin
  if v_staff is null then
    raise exception 'Personel kartı bulunamadı.' using errcode = '42501';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Geçersiz konum.' using errcode = '22023';
  end if;
  update public.staff set ev_lat = p_lat, ev_lng = p_lng, ev_guncellendi_at = now() where id = v_staff;
end;
$$;
revoke all on function public.personel_ev_kaydet(double precision, double precision) from public, anon;
grant execute on function public.personel_ev_kaydet(double precision, double precision) to authenticated;

-- Yönetim ev konumunu değiştirince zaman damgası da güncellensin.
create or replace function app.staff_ev_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.ev_lat, new.ev_lng) is distinct from (old.ev_lat, old.ev_lng) then
    new.ev_guncellendi_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists staff_ev_stamp on public.staff;
create trigger staff_ev_stamp before update on public.staff
  for each row execute function app.staff_ev_stamp();
