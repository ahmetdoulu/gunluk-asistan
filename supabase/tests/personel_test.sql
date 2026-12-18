\set ON_ERROR_STOP on
-- Personel servisi testleri (altyapi_test.sql'den sonra).
-- 01 sahip, 02 personel (kartı bağlı), 03 yetkili (servis yetkisi yok), 04 ikinci personel.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000004', '905550000004@personel.local', '{"ad_soyad":"Personel 2"}');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001'; -- sahip
update public.profiles set rol = 'personel' where id = '00000000-0000-0000-0000-000000000004';

insert into public.staff (id, user_id, ad_soyad, telefon) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'Ayşe Yılmaz', '905550000002'),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000004', 'Mehmet Kaya', '905550000004');
insert into public.routes (yon, polyline, mesafe_m, sure_sn) values ('sabah', 'abc', 12000, 1200), ('aksam', 'def', 12500, 1300);
insert into public.staff_pickups (staff_id, yon, lat, lng, rota_mesafe_m) values
  ('30000000-0000-0000-0000-000000000002', 'sabah', 37.10, 37.38, 5000);

do $$ declare t uuid; t2 uuid; begin
  begin
    insert into public.staff (ad_soyad, telefon) values ('Hatalı', '05550000000');
    raise exception 'BEKLENMEYEN: hatalı telefon';
  exception when check_violation then null;
  end;
  t := public.personel_trip_start('sabah');
  t2 := public.personel_trip_start('sabah');
  assert t = t2, 'aynı sabah tek yolculuk';
  assert (select route_id from public.trips where id = t) is not null, 'yolculuk aktif rotaya bağlı';
  insert into public.live_locations (trip_id, lat, lng, alinan_at) values (t, 37.14, 37.40, now());
end $$;

-- Personel 1
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ declare t uuid; begin
  assert app.my_staff_id() = '30000000-0000-0000-0000-000000000001', 'personel kendi kartını bulmalı';
  assert (select count(*) from public.staff) = 1, 'personel sadece kendi kartını görmeli';
  assert (select count(*) from public.routes) = 2, 'personel aktif rotaları görmeli';
  assert (select count(*) from public.staff_pickups) = 0, 'personel başkasının noktasını görmemeli';
  insert into public.staff_pickups (staff_id, yon, lat, lng, rota_mesafe_m) values ('30000000-0000-0000-0000-000000000001', 'sabah', 37.12, 37.39, 3000);
  update public.staff_pickups set lat = 37.121 where staff_id = '30000000-0000-0000-0000-000000000001';
  assert (select count(*) from public.staff_pickups) = 1, 'kendi noktası';
  begin
    insert into public.staff_pickups (staff_id, yon, lat, lng, rota_mesafe_m) values ('30000000-0000-0000-0000-000000000002', 'aksam', 37.1, 37.3, 10);
    raise exception 'BEKLENMEYEN: başkası adına nokta';
  exception when insufficient_privilege then null;
  end;
  update public.staff_pickups set lat = 1 where staff_id = '30000000-0000-0000-0000-000000000002';
  -- gelmiyorum
  insert into public.staff_absences (staff_id, tarih, kisim) values ('30000000-0000-0000-0000-000000000001', app.today_tr(), 'sabah');
  begin
    insert into public.staff_absences (staff_id, tarih) values ('30000000-0000-0000-0000-000000000001', app.today_tr() - 3);
    raise exception 'BEKLENMEYEN: geçmiş güne kayıt';
  exception when insufficient_privilege then null;
  end;
  -- canlı konum: süren yolculukta görür
  select id into t from public.trips where tur = 'personel_sabah';
  assert t is not null, 'personel bugünkü yolculuğu görmeli';
  assert (select count(*) from public.live_locations) = 1, 'süren yolculukta konumu görmeli';
  begin
    insert into public.live_locations (trip_id, lat, lng, alinan_at) values (t, 1, 1, now());
    raise exception 'BEKLENMEYEN: personel konum yazdı';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.personel_trip_start('aksam');
    raise exception 'BEKLENMEYEN: personel yolculuk başlattı';
  exception when insufficient_privilege then null;
  end;
  -- diğer modüller kapalı
  assert (select count(*) from public.students) = 0, 'öğrenci yok';
  assert (select count(*) from public.scholars) = 0, 'burs yok';
  assert (select count(*) from public.notifications) = 0, 'sahibin bildirimini görmemeli';
end $$;

-- Sahip: gelmiyorum bildirimi geldi, yolculuğu bitirir.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ declare t uuid; begin
  assert (select count(*) from public.notifications where tur = 'personel_gelmiyor') = 1, 'sahibe gelmiyorum bildirimi';
  assert (select lat from public.staff_pickups where staff_id = '30000000-0000-0000-0000-000000000002') = 37.10, 'personel başkasının noktasını değiştirememeli';
  select id into t from public.trips where tur = 'personel_sabah';
  perform public.personel_trip_end(t);
  assert (select durum from public.trips where id = t) = 'bitti', 'bitti';
end $$;

-- Yolculuk bitince personel konumu göremez.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from public.live_locations) = 0, 'bitmiş yolculuğun konumu gizli';
end $$;

-- Servis yetkisi olmayan yetkili hiçbir şey görmez.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$ begin
  assert (select count(*) from public.staff) = 0, 'yetkisiz personel listesi görmemeli';
  assert (select count(*) from public.live_locations) = 0, 'yetkisiz konum görmemeli';
  assert (select count(*) from public.routes) = 0, 'yetkisiz rota görmemeli';
end $$;
reset role;

\echo 'personel_test: TÜM TESTLER GEÇTİ'
