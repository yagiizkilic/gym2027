# GYM 2027

A–B–C–D antrenman programı, set günlüğü, kardiyo takibi, dinlenme sayacı, antrenman geçmişi ve hareket bazında gelişim grafikleri sunan Türkçe PWA.

## Kullanım

Uygulamayı ilk kez internet bağlantısıyla aç. iPhone’da Safari’nin paylaş menüsünden **Ana Ekrana Ekle** seçeneğini kullan. İlk açılıştan sonra uygulama çevrimdışı çalışır. Kayıtlar cihazdaki web uygulaması depolamasında tutulur. Site verileri silinirse kayıtlar da silinir.

Bir seti tamamladığında 90 saniyelik sayaç başlar. Antrenmanı kaydettiğinde işaretlenen setler ve kardiyo geçmişe eklenir. Gelişim ekranı, seçili hareket için son 12 ölçümdeki en yüksek ağırlığı veya toplam set hacmini gösterir.

## Geliştirme

`python3 -m http.server 8000 --directory docs` komutunu çalıştır ve `http://localhost:8000/` adresini aç. GitHub Pages yayın kaynağı `main` dalındaki `/docs` klasörüdür. Önbelleğe alınan dosyaları güncellerken `docs/sw.js` içindeki önbellek sürümünü artır.
