-- Rota denemesi için üretim veritabanına eklenen iki sahte personel kaydını siler
-- (kullanıcı onayı: 18 Aralık 2026 22:36). Yerel testte bu kayıtlar yoktur; etkisizdir.
delete from public.staff where id in ('99999999-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000002')
  and telefon in ('900000000001', '900000000002');
