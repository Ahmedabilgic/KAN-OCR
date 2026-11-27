# Test raporu

Oluşturulan pakette şu kontroller çalıştırıldı:

- `node --check parser.js` — başarılı
- `node --check app.js` — başarılı
- `node tests/parser.test.js` — başarılı
- Örnek OCR metninde hastane adlarının üst/alt sıraya göre ayrılması — başarılı
- Ünite No `T00` + 10 rakam doğrulaması — başarılı
- Bileşen No `E` + 7 rakam doğrulaması — başarılı
- Geçerli/geçersiz takvim tarihi kontrolü — başarılı
- Çoklu ünite kodu bulunan metinde satır üretimi — başarılı
- Excel şablonunda başlık birleştirmeleri, iki tablo başlığı, sütun sırası ve 12 boş satır — dosya yapısı kontrol edildi

Sınır: Gerçek hastane formlarından örnek görüntüler bu çalışma oturumunda bulunmadığından OCR'nin gerçek belge üzerindeki alan yakalama başarısı uçtan uca doğrulanmış değildir. Bu nedenle uygulama OCR verisini otomatik onaylamaz; her kayıt belgeyle karşılaştırılmadan Excel indirme düğmesi açılmaz. Operasyonel kullanımdan önce kurumun onayladığı, kişisel veri içermeyen test örnekleriyle kabul testi yapılmalıdır.
