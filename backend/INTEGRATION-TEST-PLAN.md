# NEVISTA · Supabase Entegrasyon Test Planı

**Durum:** Test senaryoları yazıldı, **henüz çalıştırılmadı**. GitHub Pages yerel demosu yeni API'lere bağlı değildir.

## Kurulum

- Sadece ayrı bir **Supabase test projesinde** `001_salon_core.sql` ve ardından `002_operations_payment.sql` migrasyonunu çalıştırın.
- Auth ile 6 test hesabı hazırlayın: `owner_A`, `reception_A`, `barber_A`, `barber_B`, `cashier_A`, `owner_B`.
- Veritabanına sunucu yetkisiyle iki farklı salon, üyelikler ve kurgu müşteri kayıtları ekleyin. Salon A'da iki aktif usta ve en az iki koltuk olsun. Gerçek müşteri verisi kullanmayın.
- İstekleri **her bir test kullanıcısının normal JWT'siyle** (anon anahtarı + Bearer kullanıcı JWT'si) çağırın; testleri `service_role` ile yaptığınızda rol/RLS etkisini ölçemezsiniz.
- Her testten önce durumu bilinen bir randevu oluşturun; testlerde gelecek bir iş günü kullanın.

## 1. Rol ve gizlilik kontrolleri

| Test | Oturum / işlem | Beklenen |
| --- | --- | --- |
| A1 | Salon B sahibi, Salon A randevularını SELECT ile okur | Sıfır satır |
| A2 | Salon B sahibi, Salon A müşteri kartlarını SELECT ile okur | Sıfır satır |
| A3 | Barber A, Barber B randevularını SELECT ile okur | Sıfır satır |
| A4 | Barber A, Salon A müşteri kartlarını SELECT ile okur | Sıfır satır |
| A5 | Cashier A, `nv_create_appointment` çağırır | Yetki reddi |
| A6 | Barber A, `nv_record_payment` çağırır | Yetki reddi |
| A7 | Reception A, `nv_refund_payment` çağırır | Yetki reddi |
| A8 | Pasif üyelik üzerinden salon kayıtları okunmaya çalışılır | Erişim reddi |
| A9 | Anon oturumda herhangi bir NV tablo sorgulanır veya NV RPC çağrılır | Erişim reddi |
| A10 | Barber A, başka ustanın randevusunu `active` yapar | Yetki reddi |

## 2. Randevu çakışması ve saat kontrolü

| Test | İşlem | Beklenen |
| --- | --- | --- |
| B1 | Resepsiyon Koltuk 1 / Usta A / 14.00–14.30 için ilk kayıt | Kabul |
| B2 | Aynı koltuk / 14.15–14.45 / farklı usta ile ikinci kayıt | EXCLUDE ihlali, işlem geri alınır |
| B3 | Aynı usta / farklı koltuk / 14.15–14.45 | EXCLUDE ihlali |
| B4 | Koltuk 2 / Usta B / 14.30–15.00 | Kabul; sınırda bitiş-başlangıç çakışmaz |
| B5 | Aynı an için iki eşzamanlı farklı kullanıcı isteği | Sadece biri başarılı |
| B6 | İptal edilmiş randevunun yerine aynı saat | Kabul |
| B7 | Koltuk numarası salon sınırını aşıyor | Reddedilir |
| B8 | Başka salona bağlı müşteriyle rezervasyon | Reddedilir |
| B9 | Pasif veya barber rolü olmayan kişiyi atama | Reddedilir |
| B10 | Geçmişe tarih / salon kapanışı sonrası bitiş | Reddedilir |
| B11 | Owner/Reception dışında randevu taşıma | Reddedilir |
| B12 | Reception uygun saat ve koltuğa taşıma | Kabul; `nv_events` kaydı eklenir |
| B13 | Reception dolu koltuğa taşıma | Reddedilir; eski randevu aynı kalır |

## 3. Tahsilat ve iade

| Test | İşlem | Beklenen |
| --- | --- | --- |
| C1 | `booked` randevuya ödeme | Reddedilir |
| C2 | `finished` randevu + cashier `nv_record_payment(id,'cash',0)` | Tek ödeme kaydı ve `paid` durum |
| C3 | Aynı randevuya ikinci ödeme | Reddedilir, ikinci satır oluşmaz |
| C4 | Pozitif olmayan tutara yol açan indirim | Reddedilir |
| C5 | Negatif veya ikiden fazla kuruşlu indirim | Reddedilir |
| C6 | Sahip tarafından geçerli tam iade | `refunded` durum, aynı ödeme kaydında iade zamanı |
| C7 | İkinci tam iade isteği | Reddedilir |
| C8 | İade nedeni olmadan istek | Reddedilir |
| C9 | Aynı randevuya eşzamanlı iki ödeme | Bir kayıt oluşur |
| C10 | Tahsilat ve iade olayları | `nv_events` tablosunda aktör ve işlem zamanı görülür |

## Örnek RPC çağrıları (test kullanıcısının JWT'siyle)

```http
POST /rest/v1/rpc/nv_record_payment
Authorization: Bearer <TEST_USER_ACCESS_TOKEN>
apikey: <PROJECT_PUBLISHABLE_KEY>
Content-Type: application/json

{"p_appointment":"<TEST_APPOINTMENT_UUID>","p_method":"cash","p_discount":0}
```

```http
POST /rest/v1/rpc/nv_reschedule_appointment
Authorization: Bearer <TEST_RECEPTION_ACCESS_TOKEN>
apikey: <PROJECT_PUBLISHABLE_KEY>
Content-Type: application/json

{"p_appointment":"<UUID>","p_new_barber":"<BARBER_UUID>","p_new_chair":2,"p_new_start":"2027-01-13T14:00:00+03:00","p_new_end":"2027-01-13T14:30:00+03:00"}
```

## 4. Bulut resepsiyon pilotu (003 migrasyonu)

| Test | İşlem | Beklenen |
| --- | --- | --- |
| D1 | Resepsiyon `nv_list_active_barbers` çağırır | Yalnız kendi salonundaki aktif ustalar döner |
| D2 | Kasa veya usta `nv_list_active_barbers` çağırır | Boş liste |
| D3 | Başka salondaki resepsiyon Salon A usta listesini ister | Boş liste |
| D4 | Resepsiyon RLS üzerinden aynı salona test müşterisi ekler | Kayıt kabul |
| D5 | Usta veya kasa müşteri oluşturmaya çalışır | RLS engeller |
| D6 | Resepsiyon yetkili müşteri / usta / saat / koltukla randevu açar | Sunucu onaylar; kayıt görünür |
| D7 | İki farklı tarayıcı aynı koltuğa aynı anda kayıt açar | Veritabanı yalnız birini kabul eder |
| D8 | Resepsiyon dolu koltuğa randevu taşır | PostgreSQL çakışma hatası; eski saat korunur |
| D9 | Başka salondan müşteri kimliği kullanır | RPC reddeder |
| D10 | Resepsiyon yerel cihaz saat dilimi İstanbul dışında iken randevu açar | Tarih/saat İstanbul saati olarak doğru kaydedilir |
| D11 | Bulut yapılandırması boş | Giriş açılmaz; kurulum uyarısı çıkar |
| D12 | Eski `admin.html` ekranına dönülür | Önceki `localStorage` demo kayıtları değişmemiştir |

**Yayın engeli:** Resepsiyon pilotunda planlanan hizmet ücreti hâlâ istemci girdisidir. Gerçek işletmeye geçmeden önce sunucuda yetkili hizmet/fiyat kataloğu uygulanmalı.

## 5. Merkezi hizmet ve fiyat kataloğu (004 migrasyonu)

| Test | İşlem | Beklenen |
| --- | --- | --- |
| E1 | Salon A sahibi, hizmet / ücret / süre ekler | Hizmet ve ilk fiyat geçmişi oluşur |
| E2 | Resepsiyon, `nv_add_service` çağırır | Reddedilir |
| E3 | Başka salon sahibi, Salon A hizmetini değiştirir | Reddedilir |
| E4 | Salon A sahibi hizmet fiyatını değiştirir, neden belirtir | Önceki ve yeni fiyat geçmişe eklenir, sürüm artar |
| E5 | Fiyatı neden belirtmeden değiştirme | Reddedilir |
| E6 | Resepsiyon aktif hizmetle `nv_book_service` çağırır | Randevu fiyatı ve süresi hizmet kaydından alınır |
| E7 | İstemci `nv_book_service` çağrısına sahte fiyat alanı ekler | Bu RPC fiyat parametresi kabul etmez |
| E8 | `authenticated` kullanıcısı eski `nv_create_appointment` çağırır | EXECUTE izni yok |
| E9 | Pasif hizmetle `nv_book_service` çağırır | Reddedilir |
| E10 | Katalog fiyatı değiştikten sonra mevcut randevu incelenir | Randevunun önceden kaydedilmiş fiyatı değişmez |
| E11 | Eşzamanlı fiyat güncellemesi ve rezervasyon | Hizmet satır kilidi sonucu tutarlı fiyat kullanılır |
| E12 | Başka salonun hizmet kimliğiyle rezervasyon | Reddedilir |
| E13 | Usta veya kasa tüm hizmet geçmişini SELECT ile okur | RLS engeller |
| E14 | İki ayrı resepsiyon aynı koltuğu aynı saatte rezerve eder | Yalnız biri kabul edilir |

**Önemli:** Bunlar henüz otomatik olarak çalıştırılmış testler değil; test ortamında gerçek PostgreSQL ve kullanıcı JWT'leriyle doğrulanmalıdır.

## 6. Canlı randevu eşitlemesi (005 migrasyonu)

| Test | İşlem | Beklenen |
| --- | --- | --- |
| F1 | Test projesinde 005 migrasyonu çalıştırılır | İlgili iki tablo `supabase_realtime` yayınında görünür |
| F2 | Aynı salonun iki yetkili tarayıcısı açılır | Randevu eklenince ikinci ekran veri çekerek güncellenir |
| F3 | Usta A ve Usta B farklı kullanıcılarla giriş yapar | Usta A, başka ustanın randevusunu sorgulayarak göremez |
| F4 | Salon A ve Salon B aynı anda kullanılır | Bildirimler yalnız seçili salon kanalına aittir |
| F5 | Salon seçimi değişir | Eski salonun Realtime kanalı kapanır; yeni salon verisi okunur |
| F6 | Kullanıcı çıkış yapar | Kanal, bekleyen güncelleme ve 60 saniyelik zamanlayıcı temizlenir |
| F7 | Realtime bağlantısı kopar | Uyarı görünür; sayfa aktifken 60 saniyelik yeniden okuma sürer |
| F8 | Ağ kesilip geri gelir | Yeniden bağlantı denenir ve sunucu verisi yenilenir |
| F9 | Sekme arka plandan öne alınır | Görünen sayfada sunucu verisi yeniden okunur |
| F10 | Kullanıcının salon üyeliği devre dışı bırakılır | RLS veriyi göstermemeli; yetkiler tekrar kontrol edilmeli |
| F11 | Randevu için eşzamanlı iki istek gönderilir | 001 veritabanı kısıtları aynı koltuğa iki kayıt eklemez |
| F12 | Proje Realtime yayını etkin değil | Hata bağlantı göstergesinde anlaşılır, manuel Yenile çalışır |

**Önemli:** Olay bildirimleri güvenlik sınırı değildir; RLS ve RPC yetkileri zorunludur. Testler henüz canlı Supabase test projesinde yürütülmedi.

## 7. Sistem Sağlığı Merkezi (006 migrasyonu)

| Test | İşlem | Beklenen |
| --- | --- | --- |
| G1 | 001–006 migrasyonları test veritabanında uygulanır | `nv_staging_health` RPC bulunur |
| G2 | Salon A sahibi, kendi salonu için RPC çağırır | Rapor, gerçek salon kimliği ve yapılandırma bilgilerini döndürür |
| G3 | Resepsiyon, usta veya kasa RPC çağırır | 42501 yetki reddi |
| G4 | Salon B sahibi, Salon A için RPC çağırır | 42501 yetki reddi |
| G5 | Anon istemci RPC çağırır | EXECUTE izni yok |
| G6 | Realtime tablolardan biri yayında değil | İlgili alan false; "üretime hazır" mesajı yok |
| G7 | RLS devre dışı bırakılmış bir test tablosu | İlgili alan false; durum uyarısı gösterilir |
| G8 | Aktif hizmet veya usta yok | Sayı 0; eksik hazırlık olarak gösterilir |
| G9 | Kullanıcı salon değiştirirken RPC yanıtı gecikir | Eski salon raporu yeni salon ekranına yazılmaz |
| G10 | Supabase bağlantı bilgileri boş | Kurulum uyarısı gösterilir, sahte rapor oluşmaz |
| G11 | Personel çıkış yapar | Önceki denetim ekranı temizlenir |
| G12 | Denetim başarılı | Uygulama hâlâ gerçek güvenlik/cihaz/çakışma testlerinin gerekli olduğunu söyler |

**Gerçek testler henüz çalıştırılmadı.** Bu RPC, RLS kurallarının içerik bakımından doğru olduğunu doğrulamaz; yalnız belirli tablolarda etkin olup olmadığını kontrol eder.

## Yayın öncesi engeller

- Bu testleri **gerçek PostgreSQL üzerinde çalıştırıp** sonuçlarını belgeleyin.
- SQL'de salon kapalı günleri, usta izinleri ve kasa muhasebe mutabakatı henüz eklenmedi.
- RPC çağrısının başarılı olması karttan para çekildiği veya resmi belge düzenlendiği anlamına gelmez.
- Güvenli test ortamı tamamlanmadan PIN'li statik admin panelini gerçek personel verilerine bağlamayın.
