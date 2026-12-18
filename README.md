# Günlük Asistan

Kişisel günlük asistan: personel ve öğrenci servisi, dernek aile yardımları, üniversite bursu ve haftalık rapor.
Tek kod tabanı: **Expo (React Native, Expo Router)** ile Android APK + web sürümü, arka uç **Supabase**.

Plan dokümanı: https://claude.ai/artifact/8gvjeks2Z3edfhXPRuztcV

## Klasörler

| Klasör | İçerik |
| --- | --- |
| `src/app/` | Ekranlar (Expo Router). `(app)` yönetim tarafı, `(personel)` personelin tek ekranı, `login` giriş |
| `src/lib/` | Supabase istemcisi, oturum, uygulama kilidi, modül listesi, tarih yardımcıları, push |
| `src/components/` | Ortak arayüz parçaları |
| `supabase/migrations/` | Veritabanı şeması ve RLS kuralları |
| `supabase/tests/` | RLS testleri (yerel PostgreSQL ile) |
| `tests/` | Birim testleri |

## Yeni modül eklemek

1. `supabase/migrations/` altına modülün tablolarını ekleyen yeni bir dosya; yetki için `app.has_module('<modül>')` kullanılır, personelin göreceği satırlar ayrıca açıkça tanımlanır.
2. `supabase/tests/<modül>_test.sql` ile personelin ve yetkisiz kullanıcının erişemediğini doğrulayan test.
3. `src/app/(app)/<modül>/` altına ekranlar, `src/lib/modules.ts` içindeki kayda `href`.

## Geliştirme

```bash
npm install
cp .env.example .env        # Supabase adresi ve publishable key
npm run web                 # web sürümü
npm run typecheck && npm test && npm run test:db
```

`npm run test:db` için makinede PostgreSQL 15+ kurulu olmalı.

## Kurulum adımları (bir kez)

1. **Supabase projesi:** `Kisisel-Asistan` (Transcript organizasyonu, Frankfurt). Şema `supabase/migrations` ile kuruldu.
2. **Kayıtları kapatın:** Supabase panelinde Authentication > Sign In / Providers > "Allow new users to sign up" kapalı olsun. Kullanıcılar sadece panelden eklenir.
3. **İlk hesap:** Authentication > Users > Add user ile kendi e-postanızı ekleyin. İlk eklenen hesap otomatik **sahip** olur.
4. **EAS:** `npx eas-cli@latest login` ve `npx eas-cli@latest init`; çıkan proje kimliğini EAS ortam değişkeni `EAS_PROJECT_ID` olarak ekleyin (push bildirimleri ve EAS Update için gerekli).
5. **APK:** `npx eas-cli@latest build -p android --profile production` ile APK üretilir, tablete kurulur.

## Güncellemeler

- Ekran ve iş mantığı değişiklikleri: `npx eas-cli@latest update --channel production` (yeni APK gerekmez).
- `runtimeVersion` politikası `fingerprint`: yerel modül veya izin değişirse parmak izi değişir ve yeni APK gerekir. Bu durumda önceden haber verilir.

## Güvenlik notları (KVKK)

- Tüm tablolarda RLS açık; anonim erişim yok.
- Personel rolü `app.has_module(...)` ile hiçbir modüle erişemez; sadece servis tablolarındaki kendi satırları açılır.
- Rol ve yetki değişiklikleri `audit_log` tablosuna yazılır (veri kopyası tutulmaz, sadece değişen alan adları).
- Tablette uygulama kilidi: açılışta ve 2 dakikadan uzun arka planda kaldıktan sonra parmak izi / cihaz şifresi.
- Google sunucu anahtarı uygulamada yer almaz; sadece Supabase Edge Function gizli değişkeninde durur.
