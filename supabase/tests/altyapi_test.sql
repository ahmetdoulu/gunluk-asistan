-- Altyapı RLS testleri. Her blok bir kullanıcı olarak çalışır ve beklentiyi doğrular.
\set ON_ERROR_STOP on

-- Kullanıcılar: ilk kayıt sahip olur.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'sahip@test', '{"ad_soyad":"Sahip"}'),
  ('00000000-0000-0000-0000-000000000002', 'personel@test', '{"ad_soyad":"Personel"}'),
  ('00000000-0000-0000-0000-000000000003', 'yetkili@test', '{"ad_soyad":"Yetkili"}');

do $$ begin
  assert (select rol from public.profiles where id = '00000000-0000-0000-0000-000000000001') = 'sahip', 'ilk kullanıcı sahip olmalı';
  assert (select rol from public.profiles where id = '00000000-0000-0000-0000-000000000002') = 'izleyici', 'sonraki kullanıcı izleyici başlamalı';
end $$;

insert into public.places (ad, tur, lat, lng) values ('Ev', 'ev', 37.06, 37.38), ('İş yeri', 'is_yeri', 37.07, 37.39);

-- Sahip olarak: rolleri ve yetkileri ver.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
update public.profiles set rol = 'personel' where id = '00000000-0000-0000-0000-000000000002';
update public.profiles set rol = 'yetkili' where id = '00000000-0000-0000-0000-000000000003';
insert into public.module_permissions (user_id, modul, yetki) values
  ('00000000-0000-0000-0000-000000000003', 'ayarlar', 'oku');
do $$ begin
  assert (select count(*) from public.profiles) = 3, 'sahip tüm profilleri görmeli';
  assert (select count(*) from public.places) = 2, 'sahip tüm yerleri görmeli';
  assert (select count(*) from public.audit_log) > 0, 'sahip denetim kaydını görmeli';
end $$;

-- Sahip kendi rolünü düşüremez.
do $$ begin
  begin
    update public.profiles set rol = 'izleyici' where id = '00000000-0000-0000-0000-000000000001';
    raise exception 'BEKLENMEYEN: son sahip düşürüldü';
  exception when others then
    if sqlerrm like 'BEKLENMEYEN%' then raise; end if;
  end;
end $$;

-- Personel olarak.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from public.profiles) = 1, 'personel sadece kendi profilini görmeli';
  assert (select count(*) from public.places) = 1, 'personel sadece iş yerini görmeli';
  assert (select tur from public.places) = 'is_yeri', 'personel evin konumunu görmemeli';
  assert (select count(*) from public.audit_log) = 0, 'personel denetim kaydını görmemeli';
  assert not exists (select 1 from public.app_settings where not personel_gorebilir), 'personel gizli ayarları görmemeli';
  assert (select count(*) from public.module_permissions) = 0, 'personelin modül yetkisi olmamalı';
  assert not app.has_module('ayarlar'), 'personel has_module her zaman false';
end $$;

-- Personel kendine rol veremez, yetki ekleyemez.
do $$ declare n int; begin
  update public.profiles set rol = 'sahip' where id = '00000000-0000-0000-0000-000000000002';
  get diagnostics n = row_count;
  assert n = 0, 'personel kendi rolünü değiştirememeli';
  begin
    insert into public.module_permissions (user_id, modul, yetki) values ('00000000-0000-0000-0000-000000000002', 'burs', 'yaz');
    raise exception 'BEKLENMEYEN: personel yetki ekledi';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.places (ad, tur) values ('x', 'diger');
    raise exception 'BEKLENMEYEN: personel yer ekledi';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Personel kendi push aboneliğini ekler, başkası adına ekleyemez.
insert into public.push_subscriptions (tur, endpoint, p256dh, auth_key) values ('web_push', 'https://push/1', 'k', 'a');
do $$ begin
  begin
    insert into public.push_subscriptions (user_id, tur, expo_token) values ('00000000-0000-0000-0000-000000000001', 'expo', 'ExponentPushToken[x]');
    raise exception 'BEKLENMEYEN: başkası adına abonelik';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Yetkili (ayarlar: oku): okur ama yazamaz.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$ begin
  assert (select count(*) from public.places) = 2, 'yetkili yerleri görmeli';
  assert app.has_module('ayarlar') and not app.has_module('ayarlar', true), 'yetkili sadece okuyabilmeli';
  assert (select count(*) from public.push_subscriptions) = 0, 'başkasının aboneliği görünmemeli';
  begin
    insert into public.holidays (tarih, ad) values ('2027-01-01', 'Yılbaşı');
    raise exception 'BEKLENMEYEN: okuma yetkili tatil ekledi';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Anonim kullanıcı hiçbir şey göremez.
reset request.jwt.claim.sub;
set role anon;
do $$ begin
  begin
    perform 1 from public.profiles;
    raise exception 'BEKLENMEYEN: anonim profiles okudu';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Genel kural: public şemadaki her tabloda RLS açık olmalı.
do $$ declare t text; begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity loop
    raise exception 'RLS kapalı tablo: %', t;
  end loop;
end $$;

\echo 'altyapi_test: TÜM TESTLER GEÇTİ'
