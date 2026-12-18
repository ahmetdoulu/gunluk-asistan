\set ON_ERROR_STOP on
-- Burs modülü testleri (altyapi_test.sql'den sonra çalışır; kullanıcılar oradan).

do $$ begin
  assert app.iban_valid('TR33 0006 1005 1978 6457 8413 26'), 'geçerli IBAN kabul edilmeli';
  assert not app.iban_valid('TR330006100519786457841327'), 'kontrol hanesi yanlış IBAN reddedilmeli';
  assert not app.iban_valid('DE89370400440532013000'), 'yabancı IBAN reddedilmeli';
end $$;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001'; -- sahip

insert into public.scholarship_terms (id, ad, baslangic_yili, aylik_tutar, karar_no, karar_tarihi)
values ('10000000-0000-0000-0000-000000000001', '2026-2027 Dönemi', 2026, 2500, '2026/14', '2026-09-20');

insert into public.scholars (term_id, ad_soyad, iban) values
  ('10000000-0000-0000-0000-000000000001', '  Ayşe   Yılmaz ', 'tr33 0006 1005 1978 6457 8413 26'),
  ('10000000-0000-0000-0000-000000000001', 'Mehmet Kaya', 'TR320010009999901234567890');

do $$ begin
  assert (select iban from public.scholars where sira_no = 1) = 'TR330006100519786457841326', 'IBAN normalize edilmeli';
  assert (select ad_soyad from public.scholars where sira_no = 1) = 'Ayşe Yılmaz', 'ad normalize edilmeli';
  assert (select count(*) from public.burs_term_dates('10000000-0000-0000-0000-000000000001')) = 8, '8 ödeme ayı';
  assert (select min(planlanan_tarih) from public.burs_term_dates('10000000-0000-0000-0000-000000000001')) = '2026-10-10', 'ilk ödeme 10 Ekim';
  assert (select max(planlanan_tarih) from public.burs_term_dates('10000000-0000-0000-0000-000000000001')) = '2027-06-10', 'son ödeme 10 Haziran';
  begin
    insert into public.scholars (term_id, ad_soyad, iban) values ('10000000-0000-0000-0000-000000000001', 'Hatalı', 'TR330006100519786457841327');
    raise exception 'BEKLENMEYEN: geçersiz IBAN kaydedildi';
  exception when check_violation then null;
  end;
end $$;

-- Ödeme günü: başlat, tekrar başlat (idempotent), öde, tamamla.
do $$ declare r uuid; r2 uuid; begin
  r := public.burs_start_run('10000000-0000-0000-0000-000000000001', '2027-01-01');
  r2 := public.burs_start_run('10000000-0000-0000-0000-000000000001', '2027-01-01');
  assert r = r2, 'aynı ay için tek oturum';
  assert (select count(*) from public.scholarship_payments where run_id = r) = 2, 'her aktif bursiyer için bir ödeme';
  assert (select planlanan_tarih from public.scholarship_runs where id = r) = '2027-01-10', 'planlanan tarih 10 Ocak';
  update public.scholarship_payments set durum = 'odendi' where run_id = r and scholar_id = (select id from public.scholars where sira_no = 1);
  assert (select durum from public.scholarship_runs where id = r) = 'devam', 'yarıda devam';
  assert (select odendi_at from public.scholarship_payments where run_id = r and durum = 'odendi') is not null, 'ödeme zamanı yazılmalı';
  update public.scholarship_payments set durum = 'odendi' where run_id = r;
  assert (select durum from public.scholarship_runs where id = r) = 'tamam', 'hepsi ödenince tamam';
  begin
    perform public.burs_start_run('10000000-0000-0000-0000-000000000001', '2027-02-01');
    raise exception 'BEKLENMEYEN: şubat oturumu açıldı';
  exception when others then
    if sqlerrm like 'BEKLENMEYEN%' then raise; end if;
  end;
end $$;

-- Personel: burs verisine hiç erişemez.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ declare n int; begin
  assert (select count(*) from public.scholarship_terms) = 0, 'personel dönem görmemeli';
  assert (select count(*) from public.scholars) = 0, 'personel bursiyer/IBAN görmemeli';
  assert (select count(*) from public.scholarship_runs) = 0, 'personel oturum görmemeli';
  assert (select count(*) from public.scholarship_payments) = 0, 'personel ödeme görmemeli';
  update public.scholarship_payments set durum = 'bekliyor';
  get diagnostics n = row_count;
  assert n = 0, 'personel ödeme değiştirememeli';
  begin
    perform public.burs_start_run('10000000-0000-0000-0000-000000000001', '2027-03-01');
    raise exception 'BEKLENMEYEN: personel oturum başlattı';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Yetkili (burs: oku): görür ama değiştiremez.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into public.module_permissions (user_id, modul, yetki) values ('00000000-0000-0000-0000-000000000003', 'burs', 'oku');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$ declare n int; begin
  assert (select count(*) from public.scholars) = 2, 'okuma yetkili bursiyerleri görmeli';
  update public.scholars set aktif = false;
  get diagnostics n = row_count;
  assert n = 0, 'okuma yetkili değiştirememeli';
end $$;
reset role;

\echo 'burs_test: TÜM TESTLER GEÇTİ'
