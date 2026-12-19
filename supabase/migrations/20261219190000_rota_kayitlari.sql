-- Sahibin kendi sürdüğü rotanın kaydı (hesaplanan rotayla karşılaştırmak için).
-- Konum izi cihazda toplanır, kayıt bitince tek satır olarak (encoded polyline) yazılır.
-- Personel bu tabloyu HİÇ göremez.
create table public.route_recordings (
  id          uuid primary key default gen_random_uuid(),
  yon         public.route_dir not null,
  baslangic   timestamptz not null,
  bitis       timestamptz not null,
  polyline    text not null,
  mesafe_m    integer not null check (mesafe_m >= 0),
  sure_sn     integer not null check (sure_sn >= 0),
  nokta_sayisi integer not null default 0,
  ad          text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

create trigger route_recordings_timestamps before insert or update on public.route_recordings
  for each row execute function app.set_timestamps();

alter table public.route_recordings enable row level security;
create policy route_recordings_all on public.route_recordings for all to authenticated
  using (app.has_module('servis', true)) with check (app.has_module('servis', true));
revoke all on public.route_recordings from anon;
grant select, insert, update, delete on public.route_recordings to authenticated;
