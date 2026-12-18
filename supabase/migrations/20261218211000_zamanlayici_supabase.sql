-- Sadece Supabase'te çalışır: pg_net + pg_cron ile
--  * bildirim kuyruğunun gönderimi (bildirim-gonder),
--  * hafta içi 05:00-19:00 (TR) arası 10 dakikada bir çıkış saati kontrolü (rota-hesapla).
-- Eklentiler yoksa (yerel test) hiçbir şey yapmaz. Google'a çağrıyı fonksiyon
-- sadece gerektiğinde yapar (sabah ~5, akşam ~3 çağrı/gün).
do $$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron')
     or not exists (select 1 from pg_available_extensions where name = 'pg_net') then
    raise notice 'pg_cron/pg_net yok; zamanlayıcı kurulmadı.';
    return;
  end if;

  create extension if not exists pg_net;
  create extension if not exists pg_cron;

  insert into app.internal_secrets (ad, deger)
  values ('functions_url', 'https://kxixepnuxcgxgxsbneok.supabase.co/functions/v1')
  on conflict (ad) do update set deger = excluded.deger;

  create or replace function app.cron_rota_hesapla()
  returns void
  language plpgsql
  security definer
  set search_path = ''
  as $f$
  declare
    v_url text;
    v_secret text;
  begin
    select deger into v_url from app.internal_secrets where ad = 'functions_url';
    select deger into v_secret from app.internal_secrets where ad = 'zamanlayici';
    perform net.http_post(
      url := v_url || '/rota-hesapla',
      body := '{"islem":"zamanlayici"}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-zamanlayici', v_secret),
      timeout_milliseconds := 20000
    );
  end;
  $f$;
  revoke all on function app.cron_rota_hesapla() from public;

  -- UTC: 02:00-16:50 = TR 05:00-19:50, Pazartesi-Cuma
  perform cron.unschedule(jobid) from cron.job where jobname = 'personel-cikis-saati';
  perform cron.schedule('personel-cikis-saati', '*/10 2-16 * * 1-5', 'select app.cron_rota_hesapla()');
end $$;
