# GitHub + Vercel yükleme rehberi

Bu paket statik web uygulamasıdır. Hastane bilgisayarına Node.js kurulmaz; uygulama Brave veya Chrome'da HTTPS adresinden açılır.

## 1. GitHub deposunu güncelleme

1. `Kan_Formu_OCR_Tam_Paket.zip` dosyasını bilgisayara indirin ve bir klasöre çıkarın.
2. GitHub'da `kan-formu-ocr` deposunu açın.
3. Depo kökünde `Add file → Upload files` seçin.
4. ZIP'ten çıkan dosyaları ve `tests` klasörünü depo köküne sürükleyin.
5. Aynı isimli dosyalar için GitHub'ın güncelleme yapmasına izin verin.
6. Eski sürümden kalan şu öğeleri kaldırın: `api/` klasörü, `lib/` klasörü ve `package.json`. Bunlar önceki sunucu/API sürümüne aittir; yeni sürüm bunları kullanmaz.
7. `Commit changes` ile kaydedin.

Depo kökünde en az şu dosyalar bulunmalı:
- `index.html`
- `styles.css`
- `app.js`
- `parser.js`
- `vercel.json`
- `README.md`
- `tests/`

## 2. Vercel ayarları

Vercel projesinde **Settings → Build and Deployment** bölümünü açın:

- Framework Preset: `Other`
- Root Directory: `./`
- Build Command: boş
- Install Command: boş
- Output Directory: `.`

Ardından **Deployments → Redeploy** ile yeniden dağıtın. Yeni commit geldiğinde otomatik dağıtım da yapılabilir.

Önceki sürümden kalmış `APP_ACCESS_PASSWORD` ve `APP_SESSION_SECRET` ortam değişkenleri bu statik uygulama tarafından kullanılmaz. İsterseniz Vercel → Settings → Environment Variables bölümünden kaldırabilirsiniz.

## 3. Brave ve Chrome

1. Vercel'in verdiği HTTPS adresini Brave veya Chrome'da açın.
2. İlk kullanımda OCR motoru, Türkçe/İngilizce dil verisi, PDF okuyucu ve Excel kütüphanesi CDN üzerinden indirilir. İlk açılışta beklemek gerekebilir.
3. Brave Shields bu dosyaları engellerse yalnızca uygulama alan adı için Shields ayarını gevşetin veya `cdn.jsdelivr.net` ve `cdnjs.cloudflare.com` alanlarına izin verin.
4. Dosya seçme, OCR, manuel düzeltme ve Excel indirme adımlarını deneyin.

## Erişim notu

Bu sürümde parola ekranı yoktur. Vercel dağıtım adresi, bağlantıya sahip kişilerce açılabilir. GitHub deposunun Private olması, Vercel web adresini otomatik olarak Private yapmaz. Belgeler tarayıcıda işlenir ve uygulama sunucusuna yüklenmez; yine de kurumunuzun bilgi güvenliği kurallarına göre yayın adresini ve kullanımı onaylatın.
