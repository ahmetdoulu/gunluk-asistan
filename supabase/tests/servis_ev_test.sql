\set ON_ERROR_STOP on
-- Personel ev konumu (personel_test.sql verisini kullanır).
set role authenticated;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002'; -- Personel 1
do $$ begin
  perform public.personel_ev_kaydet(37.11, 37.39);
  assert (select ev_lat from public.staff where id = '30000000-0000-0000-0000-000000000001') = 37.11, 'kendi ev konumu';
  assert (select count(*) from public.staff where ev_lat is not null) = 1, 'başkasının ev konumu görünmez';
  begin
    update public.staff set ev_lat = 1 where id = '30000000-0000-0000-0000-000000000001';
    -- RLS: güncelleme hiçbir satırı etkilememeli
  end;
  assert (select ev_lat from public.staff where id = '30000000-0000-0000-0000-000000000001') = 37.11, 'personel staff tablosuna doğrudan yazamaz';
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003'; -- servis yetkisiz yetkili
do $$ begin
  begin
    perform public.personel_ev_kaydet(1, 1);
    raise exception 'BEKLENMEYEN: personel olmayan ev konumu kaydetti';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001'; -- sahip
do $$ begin
  update public.staff set ev_lat = 37.2, ev_lng = 37.3, ev_guncellendi_at = null where id = '30000000-0000-0000-0000-000000000002';
  assert (select ev_guncellendi_at from public.staff where id = '30000000-0000-0000-0000-000000000002') is not null, 'zaman damgası';
end $$;
reset role;

\echo 'servis_ev_test: TÜM TESTLER GEÇTİ'
