\set ON_ERROR_STOP on
-- Rota kayıtları: sadece servis yazma yetkisi olanlar (sahip) görür/yazar; personel hiç göremez.
set role authenticated;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001'; -- sahip
insert into public.route_recordings (yon, baslangic, bitis, polyline, mesafe_m, sure_sn)
  values ('sabah', now() - interval '30 min', now(), 'abc', 15000, 1800);
do $$ begin
  assert (select count(*) from public.route_recordings) = 1, 'sahip kendi kaydını görür';
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002'; -- personel
do $$ begin
  assert (select count(*) from public.route_recordings) = 0, 'personel rota kaydını göremez';
  begin
    insert into public.route_recordings (yon, baslangic, bitis, polyline, mesafe_m, sure_sn) values ('sabah', now(), now(), 'x', 1, 1);
    raise exception 'BEKLENMEYEN: personel rota kaydı ekledi';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003'; -- servis yetkisiz yetkili
do $$ begin
  assert (select count(*) from public.route_recordings) = 0, 'yetkisiz göremez';
end $$;

reset role;
\echo 'servis_kayit_test: TÜM TESTLER GEÇTİ'
