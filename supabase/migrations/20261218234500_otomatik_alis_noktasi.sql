-- Alış noktası otomatik önerilebilir: ana yol üstünde, personelin evine yürüme mesafesinde.
-- Personel kendi noktasını seçerse otomatik=false olur ve rota hesaplaması onu değiştirmez.
alter table public.staff_pickups add column if not exists otomatik boolean not null default false;

insert into public.app_settings (anahtar, deger, aciklama, personel_gorebilir) values
  ('yurume_m', '400', 'Personel servisi: evden alış noktasına en fazla yürüme (metre, ~5 dk)', false)
on conflict (anahtar) do nothing;
