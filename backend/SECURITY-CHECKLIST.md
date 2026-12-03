# NEVISTA · Güvenlik ve Yayına Alma Kontrol Listesi

Bu liste canlıya geçişten önce uygulanması gereken testleri açıklar. İşaretlenmemiş maddeler **tamamlandı** anlamına gelmez.

## Kimlik / erişim

- [ ] Supabase Auth hesapları tanımlandı; test hesapları gerçek müşteri bilgisi içermiyor.
- [ ] Sahip, resepsiyon, usta ve kasa rollerinin erişimi ayrı oturumlarla denendi.
- [ ] Devre dışı personelin erişimi tamamen kesildi.
- [ ] Başka salonun randevusu/müşterisi/olay geçmişi hiçbir sorgudan görülemiyor.
- [ ] Ustanın yalnız kendi randevularını görebildiği doğrulandı.
- [ ] Tarayıcıda service_role anahtarı ve sunucu sırrı yok.
- [ ] Mevcut demo PIN ekranı üretim yetkilendirmesi olarak kullanılmıyor.

## Veri bütünlüğü

- [ ] Eş zamanlı iki rezervasyonda aynı koltuğa çift kayıt oluşmuyor.
- [ ] Aynı usta farklı koltuklarda çakışan randevu alamıyor.
- [ ] İptal / gelmedi randevusu kurallara göre boş zaman aralığını serbest bırakıyor.
- [ ] Koltuk numarası salonun chair_count değerini aşamıyor.
- [ ] Başka salondan müşteri veya çalışan kimliği kullanılamıyor.
- [ ] İstanbul saat diliminde gece yarısı ve yaz saati örnekleri test edildi.
- [ ] Kapalı günler ve personel izinleri için ek kurallar geliştirilip sınandı.
- [ ] Dış sistem veya ödeme kaydı olmadan tahsil edilmiş statüsüne geçilemiyor.
- [ ] `002_operations_payment.sql` migrasyonu test ortamında hatasız uygulandı.
- [ ] Randevu taşıma sadece sahibi/resepsiyonu kabul ediyor, çift koltuk ve usta çakışması oluşmuyor.
- [ ] Kasa ve sahip dışındaki roller tahsilat/iade RPC'lerini kullanamıyor.
- [ ] İkinci tahsilat ve ikinci tam iade, eşzamanlı isteklerde dahi engelleniyor.
- [ ] Gerçek ödeme yapılmadan veritabanına demo tahsilat girildiği kullanıcı arayüzünde açıkça belirtiliyor.
- [ ] `INTEGRATION-TEST-PLAN.md` içindeki A/B/C senaryoları gerçek PostgreSQL üzerinde çalıştırıldı ve sonuçlar belgelendi.
- [ ] `003_reception_barber_directory.sql` uygulandı; aktif personel listesi farklı salonlara sızmıyor.
- [ ] Resepsiyonun müşteri oluşturma, randevu açma ve taşıma formları iPhone/Safari üzerinde test edildi.
- [ ] İstemciden gönderilen hizmet fiyatı sunucu kontrollü fiyat kataloğuyla doğrulanıyor (henüz yok).
- [ ] `INTEGRATION-TEST-PLAN.md` D1–D12 resepsiyon testleri tamamlandı.
- [ ] `005_realtime_publication.sql` yalnız test Supabase projesinde uygulandı.
- [ ] İki cihaz aynı salonun randevularını yalnız yetkileri dahilinde senkronize ediyor.
- [ ] Salon değiştirme, çıkış, yeniden giriş ve bağlantı kopması durumlarında eski kanallar kapanıyor.
- [ ] Eşitleme arızasında manuel Yenile ve otomatik tekrar okuma çalışıyor.
- [ ] `INTEGRATION-TEST-PLAN.md` F1–F12 senaryoları gerçek cihazlarda uygulandı.
- [ ] `006_staging_health.sql` test veritabanına uygulandı; yalnız işletme sahibi tanı ekranına erişebiliyor.
- [ ] Başka salon ve yetkisiz kullanıcılar, sunucu sağlık bilgilerini okuyamıyor.
- [ ] Sağlık paneli gerçek RLS/Realtime ayarlarını doğru gösteriyor, **üretime hazır** iddiasında bulunmuyor.
- [ ] `INTEGRATION-TEST-PLAN.md` G1–G12 testleri gerçek PostgreSQL ve personel JWT'leriyle yürütüldü.

## Operasyon / uyumluluk

- [ ] Şifreli günlük yedek ve geri yükleme tatbikatı yapıldı.
- [ ] Hata, performans ve denetim izleri merkezi ortamda izleniyor.
- [ ] Kimlik/RLS/RPC için otomatik entegrasyon testleri mevcut.
- [ ] Müşteri rızası, saklama süresi, veri erişim ve silme talepleri değerlendirildi (KVKK).
- [ ] Resmî muhasebe, mali fiş ve e-belge gereklilikleri yetkili uzmanla ayrıca doğrulandı.
- [ ] Gerçek iPhone/Safari, Android ve masaüstü testleri tamamlandı.
- [ ] Eski yerel demo verileri kontrollü ve geri alınabilir şekilde taşındı.

**Açıklama:** Bu belge hukuki uygunluk veya güvenlik sertifikası değildir.