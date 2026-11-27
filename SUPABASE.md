# Arkadaş senkronizasyonunu etkinleştirme

GitHub Pages statik PWA’yı sunar. Supabase ise e-posta ile oturum açmayı, davetleri, arkadaş ilişkilerini, izinli antrenman verilerini ve gerçek zamanlı güncelleme sinyallerini yönetir.

1. Bir [Supabase](https://supabase.com/dashboard) projesi oluştur. Free plan Auth, Postgres ve Realtime içerir. Kota ve bekleme koşulları için [fiyatlandırmaya](https://supabase.com/pricing) bak.
2. Supabase SQL Editor’da [migration dosyasını](supabase/migrations/202611270001_gym_2027.sql) bir kez çalıştır. Bu kurulum `gym_friend_events` tablosunu `supabase_realtime` yayınına ekler. Projede Database Changes kullanımının açık olduğunu kontrol et.
3. Authentication bölümünde Email sağlayıcısını ve yeni kayıtları etkinleştir. Site URL’yi `https://yagiizkilic.github.io/gym2027/` yap. **Confirm signup** ve **Magic link** şablonlarına `{{ .Token }}` ekle. Uygulama e-postadan alınan sayısal kodu doğrular. [E-posta şablonları](https://supabase.com/docs/guides/auth/auth-email-templates)
4. Proje ekibi dışındaki adreslerin kod alması için **Authentication → SMTP Settings** üzerinden kendi SMTP sağlayıcını bağla. SMTP parolalarını yalnızca Supabase ayarlarına gir. [SMTP kurulum belgesi](https://supabase.com/docs/guides/auth/auth-smtp)
5. [docs/backend.js](docs/backend.js) dosyasına `https://<proje-ref>.supabase.co` adresini ve Connect panelindeki `sb_publishable_...` anahtarını gir. Publishable anahtar tarayıcı kullanımı için tasarlanmıştır. Proje erişim token’ını, SMTP parolasını ve `service_role` veya `sb_secret_...` anahtarlarını GitHub’a koyma.
6. `docs/sw.js` önbellek sürümünü artır, değişikliği `main` dalına gönder ve Pages yayını tamamlandıktan sonra uygulamayı yeniden aç. İki ayrı hesapla e-posta kodu, davet, paylaşımı açma, kayıt aktarımı ve paylaşımı kapatma akışlarını dene.

## Veri erişimi

- Arkadaş listesine erişim oturum ve davetle kurulan ilişki gerektirir. Davet kodu bir kez kullanılır ve 24 saatte dolar. Yeni kod önceki kullanılmamış kodu geçersiz kılar.
- Antrenman paylaşımı hesapta kapalı başlar. Her cihaz kendi geçmişini gönderme iznini ayrı verir. Açıldığında bu cihazdaki son 12 haftalık tamamlanmış antrenmanlar ve yeni kayıtlar gönderilir. Taslaklar, vücut ölçümleri ve yedek dosyaları cihazda kalır.
- Paylaşımı kapatmak sunucudaki paylaşılan antrenmanları siler. Arkadaş kaldırıldığında iki hesap arasındaki veri erişimi biter. Cihazdaki antrenman geçmişi korunur.
- Veriler yalnızca yetkilendirme yapan SQL işlevleriyle sunulur. Realtime olayı yalnızca sahibine görünen rastgele bir güncelleme sinyali taşır. İçerik yetki kontrolüyle tekrar alınır. Realtime bağlantısı kesildiğinde ekran açıksa periyodik yenileme de çalışır.
- Supabase’den çıkış, cihazın ileriye dönük gönderimini durdurur. Önceden paylaşılan kayıtları kaldırmak için önce paylaşımı kapat.
