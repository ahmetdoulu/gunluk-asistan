-- Sabah planı: canlı trafiğe göre bugünkü en hızlı sıra ve her personelin tahmini alınma süresi.
alter table public.departure_plans
  add column if not exists polyline  text,
  add column if not exists alinma_sn jsonb not null default '{}'::jsonb;

comment on column public.departure_plans.polyline  is 'Bugünkü canlı trafikli rota (evin ilk 300 m''si kırpılmış)';
comment on column public.departure_plans.alinma_sn is 'staff_id → çıkıştan sonra alınma süresi (sn)';
