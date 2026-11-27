# Kan Ürünü OCR — Tarayıcı Sürümü

Bu paket, kan ürünü teslim/onay belgelerini tarayıcıda OCR ile okuyup doğrulandıktan sonra Excel'e aktarmak için hazırlanmıştır.

## Özellikler

- JPG, PNG, WEBP ve çok sayfalı PDF dosyası yükleme
- Türkçe + İngilizce OCR
- Birden fazla dosyayı sırayla işleme
- OCR alanlarını elle düzeltme
- Üstteki hastaneyi **1. hastane**, alttakini **2. hastane** olarak etiketleme
- Gönderilen / alınan kan ürünlerini ayırma
- ISBT/Ünite No biçim kontrolü: `T00` + 10 rakam
- Bileşen No biçim kontrolü: `E` + 7 rakam
- SKT ve teslim tarihi kontrolü: `GG.AA.YYYY`
- Talepte bulunan kurum kontrolü
- Her kayıt için kaynak belgeyle karşılaştırma onayı
- Örnekteki düzene uygun iki bölümlü Excel çıktısı
- Ayrı bir `Belge Kontrol` sayfasında dosya ve hastane eşleştirme özeti
- Brave ve Chrome desteği

## Kurulum / yayınlama

Bu sürümde hastane bilgisayarına Node.js, Python, eklenti veya masaüstü programı kurulmaz.

### Vercel

1. Bu klasörün içindeki dosyaları GitHub deposunun kök dizinine yükleyin.
2. Eski sürümden kalan `api/`, `lib/` ve `package.json` dosyalarını kaldırın. Bu sürüm sunucu API'si kullanmaz.
3. Vercel'de projeyi açın veya GitHub deposunu yeniden dağıtın.
4. Framework Preset: **Other**
5. Build Command: boş
6. Install Command: boş
7. Output Directory: `.`
8. Deploy / Redeploy seçin.

`vercel.json` statik dağıtım için eklenmiştir. Uygulama `/` kökünden `index.html` dosyasını sunar. Önceki sürümde eklenmiş `APP_ACCESS_PASSWORD` ve `APP_SESSION_SECRET` değişkenleri bu statik sürüm tarafından okunmaz; isterseniz Vercel Project Settings → Environment Variables bölümünden kaldırabilirsiniz.

### GitHub Pages

Depo ayarlarında Pages bölümünü açıp `main` dalının kök dizinini yayın kaynağı seçebilirsiniz. Private depo için GitHub planınızın private Pages yayınını desteklemesi gerekir.

## Kullanım

1. Uygulamanın HTTPS adresini Brave veya Chrome'da açın.
2. JPG/PNG/WEBP/PDF belgeleri ekleyin.
3. `OCR'yi başlat` düğmesine basın.
4. OCR'nin doldurduğu alanları orijinal belgeyle tek tek karşılaştırın.
5. Üstteki hastane adını 1. hastane, alttakini 2. hastane olarak kontrol edin.
6. İşlem yönünü (Gönderilen/Alınan) ve ilgili hastane etiketini seçin.
7. Her kayıtta `Belgeyle karşılaştırdım` kutusunu işaretleyin.
8. Tüm kayıtlar geçerli olduğunda `Doğrulanmış Excel'i indir` düğmesi etkinleşir.

## Excel düzeni

Ana sayfa, gönderilen ve alınan ürünleri yan yana gösterir:

- MARDİN EĞİTİM VE ARAŞTIRMA HASTANESİ
- TRANSFÜZYON MERKEZİ
- Seçilen ay/yıl + DIŞ KURUMA ÇIKILAN KANLAR
- Gönderilen Kan ürünleri
- Alınan Kan ürünleri
- Ürün, Kan Grubu, ISBT No, Bileşen No, SKT, Teslim Tarihi, Hastane

Her iki bölümde başlangıçta 12 satır bulunur; daha fazla kayıt varsa satırlar otomatik uzar.

## Gizlilik ve güvenlik

- Belge görselleri uygulama sunucusuna gönderilmez; tarayıcı belleğinde işlenir.
- OCR motoru, PDF okuyucu, Excel oluşturucu ve Türkçe dil dosyaları ilk kullanımda CDN üzerinden indirilir. Bu nedenle ilk kullanım için internet erişimi gerekir. Brave Shields CDN dosyalarını engellerse ilgili site için Shields'ı geçici olarak gevşetin veya `cdn.jsdelivr.net` ve `cdnjs.cloudflare.com` alanlarına izin verin.
- Kayıtlar sunucuya veya kalıcı tarayıcı depolamasına yazılmaz. Sayfa kapatılır/yenilenirse sayfadaki kayıtlar silinir; Excel'i işlem bitince indirin.
- OCR metni otomatik doğrulanmış kabul edilmez. ISBT/Ünite No, Bileşen No, ürün, kan grubu ve tarihler kaynak belgeyle karşılaştırılmalıdır.
- Gerçek hasta/kan ürünü belgelerinde kurumunuzun bilgi güvenliği ve veri işleme kurallarına uyun. Bu araç kurumsal onaylı bir kan bankası/LIS sisteminin yerine geçmez.

## Teknik not

Uygulama statik HTML/CSS/JavaScript'tir. Sunucu tarafında Node.js API'si, Azure aboneliği, Document Intelligence kaynağı, erişim parolası veya ortam değişkeni gerektirmez.


Ayrıntılı GitHub/Vercel yükleme adımları için `GITHUB_VERCEL_KURULUM.md`, çalıştırılan kontroller için `TEST_RAPORU.md` dosyasına bakın.
