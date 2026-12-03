# NEVISTA | Alan Adı, Gerçek Site ve SEO Yayın Planı

Bu belge özellikle **alan adı henüz satın alınmamışken** hazırlandı. Domain değeri, DNS kayıtları ve `CNAME` uydurulmamalı. Yeni domain alındıktan sonra adresin tek bir kanonik `https://` sürümü seçilmeli.

## Site bölümleri — 2026-12-03

- **Kamuya açık marka sitesi:** `index.html`. Gerçek servisler, telefon ve randevu talep bağlantıları için.
- **Randevu talebi:** `booking.html`. WhatsApp üzerinden **talep**; sunucu onaylı gerçek rezervasyon değildir.
- **Yerel demo yönetimi:** `admin.html`. Tarayıcı `localStorage` ile çalışır; istemcideki PIN güvenlik sağlamaz. **Gerçek müşteri / finans verileri girilmemeli** ve gerçek personel portalı gibi kullanılmamalıdır.
- **Bulut personel pilotu:** `cloud.html`. RLS ve RPC altyapısı için Supabase test projesi gerektirir; boş yapılandırmayla canlı operasyon olmaz.
- **SEO Operasyon Merkezi:** `admin.html` > SEO Operasyon Merkezi. Domain, title, meta açıklaması, gerçek adres ve Search Console durumu için yerel taslak alanı; canlı Google trafik aracı değildir.

## Alan adı satın alındığında uygulanacaklar

1. GitHub **Settings > Pages > Custom domain** bölümünde gerçek alan adını girin. GitHub, domaini önceden doğrulamayı ve DNS'i ayarlamadan önce Pages özel domain alanını kaydetmeyi tavsiye eder. Wildcard DNS (`*.domain`) kullanmayın.
2. Alan adı sağlayıcısında, seçtiğiniz domaine göre resmî GitHub Pages DNS kaydı oluşturun. Apex alan adı için `A` / `ALIAS` / `ANAME`, `www` için uygun `CNAME` kullanılır. `www` CNAME'i `musaemreee-source.github.io` adresine işaret eder; repository alt yolunu (`/valtier-demo`) CNAME hedefine eklemeyin.
3. DNS çözümlemesini ve GitHub Pages sertifikasını doğrulayın. **Enforce HTTPS** etkinleştirin. SSL hazır olmadan gerçek kişisel veri toplamaya başlamayın.
4. DNS ve sayfa açılışı doğruysa kamuya açık sayfaların `canonical` linklerini, Open Graph URL'lerini, LocalBusiness schema URL'sini ve site içi mutlak linklerini seçilen yeni domaine güncelleyin. Halihazırdaki GitHub Pages URL'sini canonical bırakmayın.
5. SEO panelindeki `sitemap.xml`, `robots.txt`, canonical ve JSON-LD taslaklarını **doğruladıktan sonra** depoya yayımlayın. Sitemap'e sadece indekslenmesi istenen kamuya açık sayfalar eklenir. `admin.html`, `cloud.html`, özel arşiv gibi sayfalarda `noindex` korunur. `robots.txt` üzerinden bot erişimini bloke etmek `noindex` etiketinin okunmasını engelleyebilir.
6. Google Search Console'da domain mülkiyetini doğrulayın ve `https://DOMAIN/sitemap.xml` adresini gönderin. Sitemap gönderimi Google indekslenmesini veya sıralama konumunu **garanti etmez**.
7. Salonun gerçek adresi doğrulanmadan konum/posta adresi, puan veya müşteri değerlendirmesi uydurmayın. Google İşletme Profili, açılış saatleri ve telefon bilgilerini tutarlı tutun.

## Gerçek işletme yazılımı için ayrı geçiş kapısı

SEO / domain işlemlerinin tamamlanması **sunucu tabanlı rezervasyon veya muhasebe sisteminin hazır olduğu anlamına gelmez**.

- Supabase test projesi, `001`–`009` migrasyonları, personel Auth hesapları, salon RLS izolasyonu ve gerçek cihaz testleri tamamlanmalı.
- Ticari kullanımda güvenli sunucu, kullanıcı yetkileri, veri saklama ve silme süreçleri, KVKK bilgilendirmesi, güvenli yedekleme ve erişim kayıtları gerekir.
- Muhasebe yerel demo ve SQL altyapısı; yasal e-Fatura/e-Arşiv/e-Defter, KDV, resmî defter veya banka mutabakatı hizmeti **değildir**.

## Kaynaklar

- GitHub Pages özel alan adı: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site
- Google SEO başlangıç: https://developers.google.com/search/docs/fundamentals/seo-starter-guide
- Google Sitemap: https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap
- Google LocalBusiness: https://developers.google.com/search/docs/appearance/structured-data/local-business
