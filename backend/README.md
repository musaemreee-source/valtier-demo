# NEVISTA · Ortak Salon Altyapısı (Hazırlık Paketi)

Bu klasör, mevcut **GitHub Pages üzerinde çalışan yerel NEVISTA demosunu değiştirmeden**, gerçek çoklu cihazlı salon sistemine geçiş için hazırlanmıştır.

**Durum:** Kaynak dosyalar GitHub'dadır. Henüz Supabase projesine uygulanmadı; canlı giriş, randevu eşitlemesi, POS veya WhatsApp entegrasyonu **yoktur**.

## Dosyalar

- `supabase/migrations/001_salon_core.sql`: PostgreSQL veritabanı, 7 koltuk, kimliği doğrulanan personel üyelikleri, salon izolasyonu (RLS), aynı saatte çift rezervasyonu engelleyen veritabanı kısıtları, kayıt ve durum değiştirme fonksiyonları, olay günlüğü.
- `supabase/migrations/002_operations_payment.sql`: resepsiyon için randevu taşıma, owner/kasa için tahsilat ve tam iade RPC'leri. İkinci ödeme veya iade engeli, olay kaydı.
- `supabase/migrations/003_reception_barber_directory.sql`: sadece sahibi ve resepsiyonun aktif ustaları görebilmesi için sınırlı SQL fonksiyonu.
- `supabase/migrations/004_service_catalog.sql`: işletme sahibi için hizmet/fiyat/süre kataloğu, değişiklik geçmişi ve fiyatı sunucuda belirlenen yeni randevu RPC'si.
- `supabase/migrations/005_realtime_publication.sql`: test projesinin `supabase_realtime` yayınında yalnız `nv_appointments` ve `nv_services` tabloları için RLS'ye bağlı değişiklik bildirimlerini etkinleştirir.
- `supabase/migrations/006_staging_health.sql`: yalnız işletme sahibinin çalıştırabildiği, salt okunur yapılandırma denetim RPC'si (salon, koltuk, aktif ustalar/hizmetler, RLS ve Realtime yayını).
- `INTEGRATION-TEST-PLAN.md`: gerçek PostgreSQL/Supabase test ortamı için kullanıcı rolleri, eşzamanlı randevu, ödeme ve iade senaryoları.
- `SECURITY-CHECKLIST.md`: kurulum ve yayına alma kontrolleri.

## Bulut pilot arayüzü (bağımsız)

Proje köküne `cloud.html`, `cloud.css`, `cloud.js` ve **boş** `cloud-config.js` eklendi. Mevcut `admin.html` yerel demosu değiştirilmedi.

- Pilot bağlantı: `https://musaemreee-source.github.io/valtier-demo/cloud.html`
- `cloud-config.js` içindeki `supabaseUrl` ile `publishableKey` sadece **test projesinin herkese açık** değerleriyle doldurulabilir.
- `service_role`, `sb_secret_...`, veritabanı bağlantı parolası, kullanıcı şifresi veya JWT **asla** GitHub'a ya da tarayıcı dosyasına yazılmamalı.
- Önce migrasyonlar test Supabase projesinde uygulanmalı; Auth kullanıcıları ve `nv_memberships` kayıtları sunucu tarafından oluşturulmalı.
- Test rollerinin doğrulamasından önce gerçek müşteri kaydı kullanmayın.
- Bulut pilot, usta/rol izinli randevuları Supabase RLS üzerinden okur; rolüne göre durum değiştirmeyi, kasa için **demo** tahsilat/tam iade kaydını sunucudaki RPC'lerle dener.
- Pilot resepsiyon formu test müşterisi oluşturur (müşteri tablosunun RLS politikasıyla), `nv_list_active_barbers` fonksiyonundan aktif ustaları listeler, `nv_create_appointment` ve `nv_reschedule_appointment` RPC'lerini kullanır. Çakışma kontrolü istemcide değil veritabanında yürütülür.
- **004 ile:** işletme sahibi hizmet/fiyat/süre ekler ve günceller. Değişiklik nedeni ve önceki fiyat kaydedilir. Resepsiyon yalnız aktif katalog hizmeti seçer; `nv_book_service` fiyat ve süreyi sunucudan alır. Önceki elle fiyat gönderilen `nv_create_appointment` fonksiyonunun `authenticated` çalıştırma yetkisi 004'te kaldırılır.
- **Henüz eksik:** değişiklikleri ve rezervasyonları canlı test veritabanına uygulamadık; resmi mali belge, fiyat değişikliğinde bildirim, kapalı günler ve personel izinleri tamamlanmadı.
- Henüz gerçek ödeme, canlı anlık abonelik, müşteri silme/anonimleştirme veya mevcut localStorage kayıtlarını aktarma yok.
- Supabase JS v2 tarayıcı UMD paketi yüklenemezse giriş yerine bağlantı uyarısı görülür. Üretim öncesi bağımlılık sürümü sabitlenmeli, saldırı/CSP ve gerçek tarayıcı testleri tamamlanmalıdır.

**Kurulum yoksa:** Ekran "Bağlantı henüz kurulmadı" mesajını gösterir; sahte bir oturum oluşturmaz.

## Canlı randevu güncellemeleri (005)

- `cloud.html` üzerinde bağlantı göstergesi ve son sunucu okuma zamanı görünür.
- Kullanıcı giriş yaptıktan sonra yalnızca **seçili salonun** randevuları ve hizmetleri için Supabase Realtime dinleyicisi açılır. Veriler doğrudan bildirim içeriğinden işlenmez; RLS kapsamındaki randevular sunucudan tekrar sorgulanır.
- Salon seçimi veya çıkışta eski kanallar ve zamanlayıcılar kaldırılır.
- Realtime yoksa/bağlantı kesilirse, **sayfa görünürken 60 saniyelik otomatik yenileme** sürer. Yenile düğmesi kullanılabilir. Bu, garantili anlık senkronizasyon veya çevrimdışı kayıt birleştirmesi değildir.
- Üretim öncesinde Realtime proje kotaları, RLS politikaları, iki ayrı oturumla güncelleme gecikmesi, yetki iptalinde kanalın davranışı ve kopma/yeniden bağlanma test edilmeli.
- `cloud-config.js` hâlâ **boş**; test projesi tanımlanıp SQL migrasyonu uygulanmadığı için canlı bağlantı kurulmuş değildir.

## Sistem Sağlığı Merkezi (006)

Bulut pilotuna giriş yapmış **salon sahibi** için ayrı bir denetim paneli vardır. `Bağlantıyı denetle` düğmesi `nv_staging_health` RPC'sini çağırır.

- Kullanıcı oturumu doğrulanır; salon rolü RPC içinde **yeniden** kontrol edilir.
- Salon koltuk sayısı, aktif usta/hizmet sayısı, iki tabloda RLS etkinliği ve Realtime yayın üyeliği **gerçek SQL yanıtından** gösterilir.
- Diğer rollerin çalıştırması `42501` yetki hatasıyla reddedilir; bu kontrol anonim ziyaretçiye açık değildir.
- Başarılı yapısal sonuç **üretime hazır** veya güvenli olduğu anlamına gelmez. Testlerin tamamı `INTEGRATION-TEST-PLAN.md` içinde ayrıca ele alınır.
- `cloud-config.js` boşsa sunucuyla iletişim kurulamaz; sistem sağlık raporu uydurulmaz.
- RPC müşteri/finans kişisel verilerini döndürmez; herhangi bir kayıt oluşturmaz veya değiştirmez.

## Stok ve Depo Yönetimi (yerel demo)

- `admin-stock-core.js` kayıtlı **ürün kartları**, **depolar**, cariye işlenmiş iç alış/satış belgeleri ve ayrı **sayım / depo aktarım hareketlerinden** SKU ve depo bazlı net miktar projeksiyonu üretir.
- `admin-stock.js` Muhasebe Merkezi > **Stok & Depo** sekmesini sunar. Ürün adı, stok kodu, isteğe bağlı barkod ve asgari seviye uyarısı; depo tanımlama; fiili sayım farkı; depolar arası virman ve CSV rapor içerir.
- `admin-invoices.js` iç belge kalemi yazarken kayıtlı **ürün kartından seçim** yapabilir; ürün adı ve stok kodunu alır. Sonraki alış/satış tutarları yine kullanıcı tarafından girilir.
- Depolar arası aktarım iki ayrı ve ilişkili hareket saklar, **toplam miktarı artırmaz**. Sayım farkı eski alış/satış belgelerini değiştirmez. Yeterli kayıtlı net miktar yoksa aktarım ve miktarı eksiye indirecek düzeltme reddedilir.
- Eskiden cariye işlenmiş stok belgeleri ürün kartı sonradan açıldıysa görüntülenebilir. Kartsız SKU hareketi hesaba katılmaz, açık **kontrol uyarısı** üretilir. Eskiden seçilmeyen depo `main` / Ana Depo olarak gösterilir.
- Alış fiyatlarından gözlenen ortalama **KDV hariç** birim bedel gösterilir; fiziki stok değerleme, FIFO, ağırlıklı ortalama maliyet muhasebesi, iskontolar, fire yönetimi, dönem açılışı ve resmî finans kaydı **değildir**. Depo sayımında ve depolar arası transferde gerçek tedarik maliyeti hesaplanmaz.
- Tüm bilgiler `db.accounting.stockProducts`, `stockWarehouses` ve `stockMovements` yerel tarayıcı alanında kalır. Gerçek veri yüklemeyin. `tests/stock.test.cjs` alım/satım, kart doğrulama, eksi miktar, sayım ve transfer denetimlerini kontrol eder.

## Alış / Satış Belgeleri ve Cari Tahakkuk (yerel demo)

- `admin-invoice-core.js`: yalnız **iç belge taslağı** olarak alış/satış kalemleri, miktar, birim fiyat, örnek KDV oranı ve vade tarihi doğrular. Kuruş bazında hesaplanır; KDV her satırda yuvarlanıp toplanır. Oran seçimi güncel mevzuata uygunluğu garantilemez.
- `admin-invoices.js`: Muhasebe Merkezi'ne **Alış & Satış Belgeleri** sekmesi ekler. Belgeyi önce **taslak** olarak saklar; bu aşamada cari veya yevmiye değişmez. Kullanıcı açık onayla **Cari hesaba işle** dediğinde tek bir alacak/borç tahakkuku açılır. Aynı belgenin ikinci kez işlenmesi engellenir.
- Kayıtlara iç kullanım amaçlı `NV-IC-......` belge referansı atanır. Bu referans **resmî fatura numarası değildir**. Resmî e-Fatura, e-Arşiv, fatura kesme, vergi kaydı veya kamu kurumuna gönderim yapılmaz.
- Cari hesap üzerinden kısmi tahsilat/ödeme eski akışla devam eder. `admin-ledger-core.js` fatura kaynaklı cari tahakkuku gelir/gider net tutarı ve **191/391 KDV taslak hesaplarına** ayrı yazar; aynı brüt toplam ikinci kez gelir/gider olmaz.
- `admin-invoice-stock.js` sadece **cariye işlenmiş** stok kalemlerini stok kodu bazında adet alış/satış hareketleri olarak özetler. Negatif hareketi işaretler. **Fiziki stok, açılış miktarı, depo, maliyet muhasebesi veya değerleme yerine geçmez; stok mevcudu doğrulanmaz.**
- Belgeler `db.accounting.invoiceDrafts` altında yerel demo depolamasına kaydedilir; bu yüzden başka cihazlarla senkronize değildir ve mali/kişisel gerçek kayıtlar girilmemelidir.
- `tests/invoices.test.cjs` geçersiz tarih/ölçü/tutar, satır bazında KDV, satış ve alış yevmiye ayrımı, taslakların finansal etki oluşturmaması ve belge bazlı stok hareketlerini sınar.
- Gerçek sistem için **sunucu işlem bütünlüğü**, güvenli hesap yetkileri, e-belge sağlayıcısı, resmî belge numaralama, KDV/tevkifat/istisna mevzuatı, stok değerleme ve KVKK gereksinimleri ayrıca uygulanmalıdır.

## Kasa / Banka Mutabakatı (yerel demo)

- `admin-reconciliation-core.js` satırlarını `Tarih;Tutar;Açıklama` formatında okuyan, tarih ve kuruş doğrulaması yapan, yalnızca **karşılaştırma** gerçekleştiren modüldür.
- `admin-reconciliation.js` Muhasebe Merkezi > **Banka Mutabakatı** sekmesine eklendi. Banka, POS ve kasa kanallarındaki mevcut finans hareketleriyle CSV ekstreleri karşılaştırır; eşleşen, bankada olup sistemde olmayan ve sistemde olup bankada olmayan hareketleri ayrı gösterir.
- Eşleşme **aynı kuruş tutarı, aynı yön (+/-)** ve seçilen tarih toleransına göre yapılır. Aynı tutarda birden çok işlem varsa sistem kendiliğinden birisini seçmez. CSV'deki hareketler otomatik gelir, gider, tahsilat veya muhasebe fişine dönüşmez.
- Beklenen CSV: `Tarih;Tutar;Açıklama`, ör. `2026-12-03;-125,00;Gider açıklaması`. Birden fazla satırlı gerçek banka dışa aktarımlarının kolonları değişiyorsa önce uygun formatta dönüştürülmelidir.
- **Bu ekran bankaya veya hesaplarına bağlanmaz.** Resmî banka mutabakatı ya da denetlenmiş muhasebe raporu değildir. Kişisel bankacılık bilgilerini yüklemeyin.
- `tests/reconciliation.test.cjs` Türkçe tutar ayrıştırma, tekil eşleşme, belirsiz eşleşme ve mevcut kayıtları değiştirmeme sınırlarını test eder.

## Cari alt hesaplar ve kısmi tahsilat (Mikro benzeri pilot)

- `admin-accounting.js` > **Alacak & Borç** ekranında artık kısmi tahsilat/ödeme desteklenir. Tutar kalan bakiyeyi aşamaz; her ödeme ayrı hareket ve `dueId` ilişkisiyle kaydedilir, cari yalnız son taksit ödendiğinde kapanır.
- `admin-ledger-core.js` içindeki `dueSettlement` kuruş bazında kalan tutarı hesaplar. Fazla ödeme, yanlış işlem türü ve eski kapatılmış ancak ödeme tarihi eksik kayıtlar uyarı olarak işaretlenir. Bu kayıtlar otomatik düzeltilmez.
- `admin-cari-ekstre.js` mevcut **Cari Hesaplar** ekranına tarih filtreli müşteri / tedarikçi ekstresi, hareket sonrası bakiye ve CSV dışa aktarma ekler. **Pozitif bakiye alacak, negatif bakiye borç** gösterir.
- Kısmi ödeme sonucu oluşan gelir/gider hareketleri yevmiye projeksiyonunda **120 Alıcılar** veya **320 Satıcılar** hesabını kapatır; tahakkukta yazılan gelir/gider ikinci kez yazılmaz.
- Mevcut `db.accounting` ve `valtier_demo_v2` anahtarı korunur; eski kayıtlar silinmez. Tarayıcı depolaması sunucu temelli, yetkili finans kaydı değildir; gerçek finans verileriyle kullanılmamalıdır.
- `009_financial_ledger.sql` sunucu tarafında dengeli fiş, ters fiş, salon kapsamlı hesap planı ve mizan RPC altyapısını içerir. `tests/postgres/smoke.sql` şimdi bu fonksiyonları **gerçek PostgreSQL üzerinde çağırıp** kontrol eder. Bu, gerçek Supabase bağlantısı ve güvenlik/entegrasyon testi yerine geçmez.

## Yerel Demo: Yevmiye ve Mizan (Mikro tarzı finans takibi)

- `admin-ledger-core.js`: diğer verileri değiştirmeyen, kuruş bazında çift taraflı yevmiye hesaplama motoru. 100 Kasa, 102 Banka, 108 POS, 120 Alıcılar, 320 Satıcılar, 600 Gelir, 610 İadeler, 770 Gider ve 799 Geçici Kontrol hesabını kullanır.
- `admin-ledger.js`: mevcut `admin-accounting.js` ekranındaki **Yevmiye & Mizan** sekmesi. Hesap planı, tüm kayıtlar üzerinden denge kontrolü, manuel mahsup fişi, silmeden ters fiş ve yevmiye/mizan CSV çıktısı sağlar.
- Eski `valtier_demo_v2` kayıt anahtarı korunur. Manuel yevmiye `db.accounting.manualJournals` dizisine eklenir; önceki kasa/cari/vade hareketleri yeniden yazılmaz.
- Cari alacak ve borç tahakkuku ile kapatma hareketleri ayrıştırılır. Cari kapanışı yeni gelir veya gider olarak **ikinci kez** sayılmaz. Banka/kasa hesabı bilinmeyen geçmiş giderler 799 kontrol hesabında gösterilir ve ayrıca uyarı üretilir.
- Yevmiye kayıtları eski işlem listelerinden **türetilmiş** olduğundan bağımsız, değiştirilemez bir resmî yevmiye defteri yerine geçmez. Kullanıcı yerel tarayıcı depolamasını değiştirebilir; demo PIN güvenlik sağlamaz.
- Yazılım **yasal muhasebe/vergilendirme, e-Fatura/e-Arşiv/e-Defter, KDV beyannamesi, banka/POS entegrasyonu, bordro veya mali müşavir onayı sunmaz**. Gerçek finans ve kişisel verilerle kullanılmamalıdır.
- `tests/ledger.test.cjs` gelir/gider/virman, alacak-borç tahakkuku, kapama, iade, ters kayıt, belirsiz kaynak ve kuruş hassasiyetini otomatik denetler.

## Saatlik 7 koltuk çizelgesi

- `cloud.html` içinde yeni **Koltuk Zaman Çizelgesi** ekranı bulunur. Tarih seçilerek salonun açılış ve kapanış saatleri arasında, saatlik sütunlar ve koltuk satırları gösterilir.
- `cloud-timeline.js` İstanbul saatine göre gün başlangıcı/bitişini ve kısmi saat çakışmalarını hesaplar. İptal/gelmedi kayıtları doluluk olarak işaretlenmez.
- Seçilen tarih için yeni veriler **Supabase RLS kapsamındaki salon kimliğiyle** sorgulanır; başka salon veya kullanıcının verisini görme yetkisi verilmez. Gönderilen veri sayısı 500 sınıra ulaşırsa eksik görüntüleme uyarısı gösterilir.
- Zaman kutusundaki randevuya basıldığında **tam o randevu** alt listede açılır; seçilen tarih ana listenin son 24 saat/150 kayıt aralığı dışında olsa da çalışır.
- Bu sürüm görsel inceleme ve randevuya geçiş sağlar. Sürükle-bırak ile kayıt taşıma **yoktur**; saat veya koltuk değiştirme işlemi mevcut, sunucu doğrulamalı düzenleme butonundan yapılır.
- Boş hücre **kesin müsaitlik** demek değildir; izin, mola, mesai ve veritabanı çakışması yine sunucu tarafında geçerlidir.

## Haftalık görsel takvim ve mola kontrolü (008)

- `supabase/migrations/008_barber_breaks.sql` bir usta için haftanın her gününe ayrı **tek mola aralığı** kaydetmeye izin verir. Randevu ekleme ve taşıma, `nv_assert_barber_available` üzerinden mola çakışmasını reddeder.
- İşletme sahibi, bulut panelindeki **Haftalık Çalışma Planı** matrisiyle her ustanın kayıtlı mesaisini ve molasını görür. **Günlük Usta Molası** formundan mola açıp kapatabilir; resepsiyonun tabloyu doğrudan değiştirme yetkisi yoktur.
- Mola mevcut gelecek randevuyla çakışıyorsa veya mesai sınırının dışındaysa işlem **sunucuda** reddedilir. Mesai daraltılırsa önce çakışan molanın taşınması gerekir; mesai tamamen kapatılırsa ilgili mola temizlenir.
- Saat bazlı ekranda yalnız **haftalık şablon** gösterilir. Tarih bazlı izinler ayrı listelenir. Gün bazlı gerçek uygunluk garantisi için izin, salon saatleri, kapasite ve gerçek randevu verisi birlikte kontrol edilmelidir.
- `tests/postgres/smoke.sql` mola çakışması, sınır saati ve var olan rezervasyonla çatışan mola değişikliğini otomatik dener.
- Bu sistem hâlâ **Supabase test projesine bağlı değil**. RLS ve Realtime'ı gerçek Supabase üzerinde ayrıca doğrulayın.

## Usta mesai ve izin takvimi (007)

- `supabase/migrations/007_barber_schedules.sql` haftanın 7 günü için usta bazında mesai aralıklarını ve tarih bazlı izin kayıtlarını oluşturur.
- **Yeni rezervasyonlar mesai girilmeden reddedilir:** Ustanın haftalık gün/saat kaydı yoksa `nv_book_service` çalışmaz. Aynı kural randevu taşıma işlemi için de tablo tetikleyicisinde uygulanır.
- İşletme sahibi `cloud.html` içindeki **Usta Mesai ve İzin Yönetimi** bölümünden `nv_set_barber_shift` ile çalışma günlerini, `nv_add_barber_time_off` ile izin tarihlerini yönetir.
- Mevcut gelecek randevuları geçersiz kılacak mesai değişiklikleri ve izin ekleme girişimleri reddedilir.
- Randevu kaydı, vardiya değişikliği ve izin ekleme aynı usta için ortak işlem kilidi alır. Bu, eşzamanlı değişiklik yarışını azaltmak için tasarlandı.
- Bu sürüm **tek sürekli mesai aralığı** destekler; öğle arası, vardiya bölme, otomatik tekrar eden izinler ve mevcut izin kaydını silme ekranı sonraki geliştirmedir.
- Daha önce kaydedilmiş randevuları kendiliğinden değiştirmez. **Gerçek test Supabase projesinde ilk randevudan önce personel mesaileri tanımlanmalıdır.**
- `tests/postgres/smoke.sql` örnek haftalık vardiyaları oluşturarak çalışma saatleri dışı ve izinli randevu retlerini PostgreSQL üzerinde sınar.

## Resepsiyon: İptal / Gelmedi ve eşzamanlı koltuk testi

- `cloud.html` üzerinden owner/reception rolleri `booked` veya `arrived` randevusunu gerekçe girerek **iptal edebilir**. `Gelmedi` işlemi yalnız `booked` durumunda sunulur.
- Her iki işlem de doğrudan tablo güncellemesi yapmaz; `nv_set_appointment_status` RPC'si üzerinden sunucu tarafı yetki ve durum geçişi kurallarını kullanır. İptal gerekçesi işlem kaydında tutulur.
- `tests/postgres/concurrent-bookings.sh` aynı koltuğa **iki ayrı bağlantıdan eşzamanlı** randevu açar; yalnız birinin başarılı olmasını ve PostgreSQL `EXCLUDE` kısıtının diğerini reddetmesini bekler.
- Bu eşzamanlı veritabanı testi **gerçek Supabase Auth/Realtime testinin yerini tutmaz**. `Gelmedi` durumunun yalnız randevu başlangıcından sonra kullanılmasını zorunlu kılan iş kuralı henüz sunucu tarafından uygulanmıyor; üretime geçmeden önce eklenmeli.

## PostgreSQL 16 entegrasyon kapısı

- `.github/workflows/nevista-quality.yml` artık iki CI işi çalıştırır: JavaScript sözleşme testleri ve PostgreSQL 16 migrasyon/rol testleri.
- `tests/postgres/bootstrap.sql` CI ortamında yalnızca taklit `auth.users`, `auth.uid()` ve `supabase_realtime` yayını oluşturur. **Gerçek Supabase projesinde çalıştırılmamalıdır.**
- `tests/postgres/smoke.sql` sentetik salon/personel kayıtlarıyla onaylı fiyatlı rezervasyon, çakışan koltuk engeli, rol izolasyonu, ödeme ve iade akışlarını dener.
- CI testi, altı SQL migrasyonunun **gerçek PostgreSQL üzerinde** uygulanabildiğini gösterebilir; Supabase Auth/JWT, Supabase Realtime servis bağlantısı, mobil tarayıcı ve gerçek personel hesaplarının tamamen test edildiği anlamına gelmez.
- İlk çalıştırma başarısı ve sonraki sonuçlar GitHub Actions sayfasından kontrol edilmelidir. Hata varsa üretim kurulumuna geçmeyin.

## Otomatik kalite kontrolleri (GitHub Actions)

- `.github/workflows/nevista-quality.yml` her `main` güncellemesinde ve pull request üzerinde çalışır.
- `tests/cloud.test.cjs` Node.js'in yerleşik test altyapısıyla İstanbul saatine göre randevu tarih/süre kontrolünü, bozuk takvim tarihlerini, bulut sayfası alanlarını, JavaScript sözdizimini ve kritik SQL koruma kurallarının dosyalarda bulunmasını denetler.
- `cloud-domain.js` saf tarih dönüştürme modülüdür; yerel demo verilerini veya Supabase sunucusunu değiştirmez.
- **Önemli:** Bu testler SQL dosyalarını PostgreSQL üzerinde uygulamaz. Gerçek rol/RLS, iki cihaz, çakışma, Realtime ve ödeme testleri hâlâ ayrıca tamamlanmalıdır.

## Öngörülen işleyiş

1. **İşletme sahibi** personele uygun yetki verir.
2. **Resepsiyon**, müşteriyi oluşturur ve mevcut saat/usta/koltuk için randevu isteğini veritabanına gönderir.
3. PostgreSQL `EXCLUDE` kısıtları, iki telefondan aynı anda gelen çakışan randevu girişlerini de reddeder.
4. **Usta** yalnız kendisine atanmış randevuları görür; müşteri notlarını veya finans kayıtlarını görmez.
5. **Kasa** yalnız tamamlanmış randevular için demo tahsilat/iade RPC'sini kullanabilir; bu fonksiyonlar gerçek ödeme almaz.
6. Yetkili durum değişiklikleri `nv_events` tablosuna zaman ve kimlik bilgisiyle kaydedilir.

## Kurulum sırası (canlıya almak için)

1. Ayrı bir Supabase **test projesi** oluşturun.
2. `001_salon_core.sql`, ardından `002_operations_payment.sql`, `003_reception_barber_directory.sql`, `004_service_catalog.sql`, `005_realtime_publication.sql` ve son olarak `006_staging_health.sql` migrasyonlarını **yalnızca test veritabanına** uygulayın.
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
- POS ve banka ile gerçek para aktarımı, resmi muhasebe, stok ve mali belge işlemleri. `002` yalnız iç kayıt/tam iade akışı sağlar.
- Kısmi ödeme, kısmi iade, ücretsiz işlemler, vade, resmi tahsilat fişi veya ödeme sağlayıcısı mutabakatı.
- WhatsApp gelen kutusu entegrasyonu.
- Çoklu cihazda **anlık** değişim aboneliği ve çevrimdışı mutabakat.
- Üretim kalitesinde entegrasyon ve saldırı testleri.

**Not:** Eski PIN ekranı gerçek kimlik doğrulama değildir. Sadece yeni altyapı hazır olmakla bu demo güvenli bir üretim sistemi hâline gelmez. Müşteri kişisel verilerini ve gerçek finans kayıtlarını hâlâ demo ekranlarında tutmayın.
