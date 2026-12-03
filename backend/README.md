# NEVISTA · Ortak Salon Altyapısı (Hazırlık Paketi)

Bu klasör, mevcut **GitHub Pages üzerinde çalışan yerel NEVISTA demosunu değiştirmeden**, gerçek çoklu cihazlı salon sistemine geçiş için hazırlanmıştır.

**Durum:** Kaynak dosyalar GitHub'dadır. Henüz Supabase projesine uygulanmadı; canlı giriş, randevu eşitlemesi, POS veya WhatsApp entegrasyonu **yoktur**.

## Dosyalar

- `supabase/migrations/001_salon_core.sql`: PostgreSQL veritabanı, 7 koltuk, kimliği doğrulanan personel üyelikleri, salon izolasyonu (RLS), aynı saatte çift rezervasyonu engelleyen veritabanı kısıtları, kayıt ve durum değiştirme fonksiyonları, olay günlüğü.
- `SECURITY-CHECKLIST.md`: kurulum ve yayına alma kontrolleri.

## Öngörülen işleyiş

1. **İşletme sahibi** personele uygun yetki verir.
2. **Resepsiyon**, müşteriyi oluşturur ve mevcut saat/usta/koltuk için randevu isteğini veritabanına gönderir.
3. PostgreSQL `EXCLUDE` kısıtları, iki telefondan aynı anda gelen çakışan randevu girişlerini de reddeder.
4. **Usta** yalnız kendisine atanmış randevuları görür; müşteri notlarını veya finans kayıtlarını görmez.
5. **Kasa** salon randevularının durumunu okuyabilir; tahsilat API'si henüz hazırlanmadığı için `paid` durumuna geçemez.
6. Yetkili durum değişiklikleri `nv_events` tablosuna zaman ve kimlik bilgisiyle kaydedilir.

## Kurulum sırası (canlıya almak için)

1. Ayrı bir Supabase **test projesi** oluşturun.
2. `001_salon_core.sql` migrasyonunu test veritabanına uygulayın.
3. Supabase Auth üzerinden çalışanların hesaplarını açın. Güçlü parola/MFA politikalarını uygulayın.
4. Sunucu tarafında **service_role** yetkisiyle salon kaydı ve rol üyeliklerini oluşturun. Bu anahtarı **asla** GitHub'a, `admin.html` veya tarayıcı koduna koymayın.
5. İki ayrı oturumdan aynı koltuğa çakışan randevu göndererek test edin: **yalnız biri kabul edilmelidir**.
6. Usta, resepsiyon, kasa ve başka salon kullanıcısıyla yetki/RLS testlerini gerçekleştirin.
7. Günlük şifreli yedekleri, geri yükleme tatbikatını, erişim kayıtlarını ve kişisel veri saklama politikasını tamamlayın.
8. Ancak bundan sonra mevcut demo ekranlarını **ayrı bir sürümde** bu API'lere bağlayın. Yerel `valtier_demo_v2` kayıtlarını taşımak için ayrı, kontrollü bir içe aktarma aracı gereklidir.

## Özellikle henüz yok

- Gerçek sistemin çalıştığı Supabase projesi, kurulu ortam değişkenleri veya Auth kullanıcıları.
- Personel davet / rol atama arayüzü.
- Randevu yeniden planlama RPC'si.
- Tahsilat / iade / muhasebe / stok / mali belge işlemleri.
- WhatsApp gelen kutusu entegrasyonu.
- Çoklu cihazda **anlık** değişim aboneliği ve çevrimdışı mutabakat.
- Üretim kalitesinde entegrasyon ve saldırı testleri.

**Not:** Eski PIN ekranı gerçek kimlik doğrulama değildir. Sadece yeni altyapı hazır olmakla bu demo güvenli bir üretim sistemi hâline gelmez. Müşteri kişisel verilerini ve gerçek finans kayıtlarını hâlâ demo ekranlarında tutmayın.
