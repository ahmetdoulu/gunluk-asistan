\set ON_ERROR_STOP on
-- Personel servisi bildirimleri (personel_test.sql'den sonra çalışır, onun verisini kullanır).
set role authenticated;

-- Personel ve yetkisiz kullanıcı iç sırları okuyamaz, doğrulama fonksiyonunu çağıramaz.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin
  begin
    perform count(*) from app.internal_secrets;
    raise exception 'BEKLENMEYEN: personel iç sırları okudu';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.internal_secret_ok('zamanlayici', 'x');
    raise exception 'BEKLENMEYEN: personel sır doğrulamasını çağırdı';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.personel_yaklasiyor(gen_random_uuid(), '30000000-0000-0000-0000-000000000001');
    raise exception 'BEKLENMEYEN: personel yaklaşıyor bildirimi gönderdi';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Sahip: akşam yolculuğu, "yaklaşıyor" her personele bir kez.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ declare t uuid; begin
  assert (select deger from public.app_settings where anahtar = 'is_cikis_saati') = '"18:00"'::jsonb, 'çıkış saati ayarı';
  t := public.personel_trip_start('aksam');
  assert public.personel_yaklasiyor(t, '30000000-0000-0000-0000-000000000001') = true, 'ilk bildirim';
  assert public.personel_yaklasiyor(t, '30000000-0000-0000-0000-000000000001') = false, 'ikinci kez gönderilmez';
  perform public.personel_trip_end(t);
  assert public.personel_yaklasiyor(t, '30000000-0000-0000-0000-000000000002') = false, 'bitmiş yolculukta gönderilmez';
end $$;

-- Personel 1 bildirimini görür, Personel 2 görmez.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from public.notifications where tur = 'personel_yaklasiyor') = 1, 'personel kendi bildirimini görür';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
do $$ begin
  assert (select count(*) from public.notifications) = 0, 'başkasının bildirimi görünmez';
end $$;
reset role;

-- service_role sırrı doğrulayabilir.
set role service_role;
do $$ begin
  assert public.internal_secret_ok('zamanlayici', 'yanlis') = false, 'yanlış sır';
end $$;
reset role;

\echo 'servis_bildirim_test: TÜM TESTLER GEÇTİ'
