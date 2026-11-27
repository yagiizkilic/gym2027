# GYM 2027 · V2.0

iPhone ve Android için Türkçe antrenman günlüğü ve çevrimdışı PWA.

[Canlı uygulama](https://yagiizkilic.github.io/gym2027/)

- A–B–C–D programını kullan, önceki setleri gör veya boş alanlara kopyala. Seti tamamlayınca dinlenme otomatik başlar.
- Hareket kartlarında teknik açıklamalar ve aynı kas grubuna uygun alternatifler bulunur. Son iki antrenmanda tüm hedef setler aynı ağırlıkla tekrar aralığının üst ucuna ulaştıysa uygulama küçük bir artış önerir. Uygun ekipman ve form varsa değerlendir. [ACSM direnç antrenmanı rehberi](https://acsm.org/resistance-training-guidelines-update-2026/)
- Hareket rekorlarını, haftalık hacmi, kas grubu setlerini, antrenman serisini, vücut ölçümlerini ve aylık raporu Gelişim ekranında izle. Hacim, kaydedilen ağırlık × tekrar toplamıdır. Seri, en az bir antrenman yapılan art arda haftaları sayar.
- Ayarlar’da açık, koyu veya cihaz teması seç. İlk açılıştan sonra iPhone’da Safari paylaşım menüsünden, Android’de tarayıcı menüsünden uygulamayı ana ekrana ekle.
- V2, aynı tarayıcıdaki V1 geçmişini ve taslakları okuyarak devam eder. V1 depolama anahtarı yerinde kalır. Ayarlar’da JSON yedeği indirilebilir ve bir başka cihazda mevcut kayıtlarla birleştirilebilir. Son tamamlanan antrenman veya ölçüm sonrasında cihaz içi yedek alınır. Tarayıcı verileri silindiğinde cihaz içi yedek de silinir.
- Arkadaş sistemi, gerçek Supabase projesi bağlandıktan sonra çalışır. [Backend kurulumu](SUPABASE.md)

## Yerel geliştirme

`python3 -m http.server 8000 --directory docs` ile başlat. Testleri `node --test` ile çalıştır. GitHub Pages yayın kaynağı `main` dalındaki `/docs` klasörüdür. Önbelleğe alınan dosyaları güncellerken `docs/sw.js` içindeki sürümü artır.

Supabase istemcisi `docs/vendor` altında sabitlenmiştir. Yalnızca bağlantı yapılandırıldığında yüklenir. Sürüm yükseltirken npm paketinin `dist/umd/supabase.js` dosyasını ve lisansını kullanıp `docs/social.js` içindeki dosya adını güncelle.
