-- Kullanıcı kararı (19 Aralık): personel yine evinin önünden alınıp evine bırakılır.
-- yurume_m = 0 → otomatik alış noktası önerilmez; önerilmiş noktalar kaldırılır.
-- (Personelin kendi seçtiği noktalar korunur.)
update public.app_settings set deger = '0' where anahtar = 'yurume_m';
delete from public.staff_pickups where otomatik;
