\set ON_ERROR_STOP on
-- Öğrenci servisi testleri (altyapi_test.sql'den sonra).
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001'; -- sahip

insert into public.students (id, takma_ad, ev_lat, ev_lng, aile_whatsapp)
values ('20000000-0000-0000-0000-000000000001', 'Elif', 37.06, 37.38, '905321234567');
insert into public.student_days (student_id, tarih, sabah, aksam) values ('20000000-0000-0000-0000-000000000001', '2026-12-21', 'ben', 'baska');

do $$ declare t1 uuid; t2 uuid; begin
  t1 := public.ogrenci_event('20000000-0000-0000-0000-000000000001', '2026-12-21', 'ogrenci_sabah', 'alindi');
  assert (select durum from public.trips where id = t1) = 'suruyor', 'aldım -> sürüyor';
  t2 := public.ogrenci_event('20000000-0000-0000-0000-000000000001', '2026-12-21', 'ogrenci_sabah', 'birakildi');
  assert t1 = t2, 'aynı sabah tek yolculuk';
  assert (select durum from public.trips where id = t1) = 'bitti', 'bıraktım -> bitti';
  assert (select count(*) from public.trip_events where trip_id = t1) = 2, 'iki olay';
  begin
    insert into public.students (takma_ad, aile_whatsapp) values ('X', '05321234567');
    raise exception 'BEKLENMEYEN: hatalı telefon kaydedildi';
  exception when check_violation then null;
  end;
end $$;

-- Personel: öğrenci verisine ve öğrenci yolculuklarına erişemez.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from public.students) = 0, 'personel öğrenciyi görmemeli';
  assert (select count(*) from public.student_days) = 0, 'personel takvimi görmemeli';
  assert (select count(*) from public.trips) = 0, 'personel öğrenci yolculuğunu görmemeli';
  assert (select count(*) from public.trip_events) = 0, 'personel olayları görmemeli';
  begin
    perform public.ogrenci_event('20000000-0000-0000-0000-000000000001', '2026-12-22', 'ogrenci_sabah', 'alindi');
    raise exception 'BEKLENMEYEN: personel olay ekledi';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Burs yetkisi olan yetkili öğrenciyi göremez (modüller ayrı).
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$ begin
  assert (select count(*) from public.students) = 0, 'öğrenci yetkisi olmayan görmemeli';
end $$;
reset role;

\echo 'ogrenci_test: TÜM TESTLER GEÇTİ'
