## 2.4.5 · 2 Ocak 2027

- M3U film listelerinde aynı ad ve yıla sahip kayıtlar tek kartta toplanır; alternatif kaynaklar içeride seçilebilir.
- Desteklenen TinyURL ve Dropbox liste adresleri çözülür; Dropbox dosyaları küçük parçalarla indirilir.
- Liste adresi menüsüne ve CANLI bölümüne indirme, okuma ve kaydetme ilerleme çubukları eklendi.
- Bilinen toplamda MiB ve yüzde, bilinmeyen toplamda hareketli gösterge; tamamlanma, hata ve iptal durumları gösterilir.
- Kayıtlı listelerin arka planda yüklenmesi, daha yeni bir liste işleminin sonucunu değiştirmez.

WGT 3.0.0 ile uyumludur; WGT ve eklenti sürümleri değişmedi. M3U film birleştirmesi yalnız açık ad/yıl eşleşmelerine uygulanır; site ve Xtream katalogları birleştirilmez. Tizen 3 emülatöründe kaynak seçimi/oynatma ve kontrollü ilerleme testleri doğrulandı. Kullanıcı kısa adresten indirmeyi ayrıca doğruladı; geliştirme testlerinde Dropbox indirmesinde aralıklı native ağ ayrıştırma hatası da görüldü. Vidrame/OK.ru örnekleri ve bu ağ hatası çözüldü olarak sunulmaz; sonraki incelemeye bırakıldı.

## 2.4.4 · 31 Aralık 2026

- M3U listeleri liste başına 64 MiB ve 200.000 kayıt destekler; büyük USB dosyaları parça parça okunur ve kaydedilir.
- Telefondan dosya aktarımı 64 MiB oldu; dosyalar küçük parçalarla gönderilir.
- Liste eklerken Otomatik/Karma, Canlı TV, Filmler veya Diziler seçilebilir; mevcut listenin türü yeniden indirmeden değiştirilebilir.
- Kayda özel User-Agent ve Referer bilgileri desteklenir; uygun HLS kaynaklarına aktarılır.
- Uzantısız MP4 ve MKV kaynakları algılanarak uygun oynatıcıya yönlendirilir. Yanlış MIME ile sunulan gerçek TS parçalarının oynatımı düzeltildi.

WGT 3.0.0 ile uyumludur. Tizen 3 emülatöründe 64 MiB / 200.000 kayıt, telefondan 64 MiB aktarım ve MP4/MKV/HLS örnekleri doğrulandı. WGT ve eklenti sürümleri değişmedi. Adresten indirmede native yol 32 MiB ile sınırlıdır; daha büyük listeler sunucu CORS desteğiyle veya USB/telefon üzerinden eklenebilir. Referer isteyen doğrudan MP4 desteği ve tüm codec/kaynak uyumluluğu garanti edilmez.

## 2.4.3 · 27 Aralık 2026

- Ana sayfa taraması ve arama, arka plandaki eklenti güncelleme kontrolü nedeniyle durmaz.
- Yayından kaldırılan eklentilerin otomatik pasifleştirilmesi ve kullanıcı tercihleri korunur.

WGT 3.0.0 ile uyumludur. Tizen 3 emülatöründe depo kontrolü sürerken ana sayfa taraması ve arama 17/17 siteyle kesilmeden tamamlandı. WGT ve eklenti sürümleri değişmedi.

## 2.4.2 · 26 Aralık 2026

- Yayından kaldırılan kurulu eklentiler otomatik pasifleştirilir; dosyalar ve izleme kayıtları korunur.
- Yeniden yayımlanan uyumlu eklentiler önceki tercihinize göre açılır; kendi kapattıklarınız kapalı kalır.
- Eklenti ayrıntılarında kaldırılma nedeni ve yeniden yayımlansa da kapalı tut seçeneği gösterilir.

WGT 3.0.0 ile uyumludur. Tizen 3 emülatöründe pasifleştirme, yeniden yayımlama, kullanıcı tercihi ve yeniden açılış doğrulandı. WGT ve eklenti paket sürümleri değişmedi.

## 2.4.1 · 26 Aralık 2026

- Kaynakların User-Agent bilgisi oynatmada korunarak bazı HTTP 403 hataları düzeltildi.
- YouTube ara sayfalarının yanlışlıkla doğrulama engeli sayılması düzeltildi.
- Güncel P008, P011 ve P020 kaynak düzeltmeleriyle uyum iyileştirildi.

WGT 3.0.0 ile uyumludur. Bu tur Tizen 3 ve ilgili Tizen 10 emülatörlerinde kısa oynatma doğrulandı. Fiziksel TV sesi/senkronu test edilmedi. WGT değişmedi.

## 2.4.0 · 21 Aralık 2026

- IPTV listelerini QR veya kısa kodla telefondan TV’ye gönderin; eklemeden önce TV’de onaylayın.
- USB ve dosyadan liste seçimi iyileştirildi. M3U listeleri artık 30.000 kayıt ve 10 MiB destekler.
- IPTV film ve dizileri canlı yayınlardan ayrıldı; uygun videolarda ileri/geri sarma kullanılabilir.
- İzlemeye devam et, takip edilen diziler ve geçmişe Düzenle, kaldırma ve Geri al eklendi.
- Türkçe Dublaj filtresi eklendi; destekleyen sitelerde gerçek dublaj kategorileri kullanılır.
- Geçmiş ekranında Düzenle düğmesi başlığın yanına taşındı.

WGT 3.0.0 ile uyumludur. USB ve QR aktarımı kullanıcı tarafından fiziksel TV’de doğrulandı. WGT değişmedi.

## 2.3.3 · 17 Aralık 2026

- CANLI bölümünde aynı kanalın farklı kalite ve kaynakları tek satırda toplandı.
- Kaynak seçimi, alternatif kaynağa geçiş, favoriler ve kumanda kullanımı iyileştirildi.
- Canlı yayınlarda yanlış süre uyarısı ve menüye geçiş sorunları düzeltildi.
- Yeni C002 canlı yayın eklentisi için destek eklendi.

WGT 3.0.0 ile uyumludur. Yeni C002/L002 3.0.0 paketleri bu çekirdeği gerektirir. Diğer eklentiler, WGT ve SDK değişmedi. Tizen 3 emülatöründe hedefli kontroller ve kısa oynatma kabulü yapıldı; fiziksel TV kabulü değildir.

## Çekirdek 2.3.2 · 17 Aralık 2026

- Kaynak açılışı, alternatif kaynağa geçiş ve sarma sorunları düzeltildi.
- Yavaş bağlantıda oynatıcı bekleme ve toparlanma davranışı iyileştirildi.
- Siteler dörderli taranır; sırada bekleyen sitenin yanıt süresi tüketilmez.
- Eklenti kurulum hazırlığı hızlandırıldı; doğrulanan paket bilgileri yeniden kullanılır.
- Bazı katalog filtreleri ve yükleme bildirimleri düzeltildi.
- Destek QR kodu ve destek bağlantısı yenilendi.

Mevcut **WGT 3.0.0** ile güncellenebilir. WGT, eklentiler ve SDK değişmedi. Tizen 3 emülatöründe oynatma ve ilgili arayüz kontrolleri geçti; bu tur fiziksel TV kabulü değildir. Native indirmelerin 30 saniyelik WGT sınırı devam eder.

## Çekirdek 2.3.1 · 16.12.2026

- P004 filtre bilgisi hatası ve boş seçenek yanıtları düzeltildi.
- Tek filtre seçimi doğrudan uygulanır; Uygula düğmesi kaldırıldı.
- Site yanıtları sürekli görünür; işlem sürerken açılır ve kumandayla kaydırılır.
- Eklentiler toplu indirilir; kurulum bütün dosyalar hazırlandıktan sonra yapılır.
- Canlı kanal değiştirme, kumanda geçişleri ve C/L paket kimliği desteği iyileştirildi.

WGT 3.0.0 değişmedi. Tizen 3 WSL ve hedefli regresyon kontrolleri kullanıldı; fiziksel TV kabulü ayrıca yapılabilir.

## Çekirdek 2.3.0 · 14 Aralık 2026

- Kataloglar ve filtreler yenilendi; Yerli/Yabancı ve tür seçimleri birlikte kullanılabilir.
- Yeni eklenenler sıralaması ilk açılışta da uygulanır.
- Koleksiyonlar eklendi; aynı adlı koleksiyonlar tek kartta toplanır.
- İçerik sayfası, Listem ve kumanda geçişleri düzeltildi.
- Katalog başlıkları ve bilgi satırları sadeleştirildi; vitrin kaldırıldı.
- Diğer sitelerde bul, İzle yanında; kataloglarda içerik sayısı, Site yanıtları ve Yenile ortak düzende.
- Drama/Short içerikleri Diziler alanına alındı. Ana sayfaya Çizgi Film/Anime ve Koleksiyonlar eklendi.

WGT 3.0.0 değişmedi. Eski WGT 2.0.3 uyumlu çekirdek 2.1.27 ile devam eder. Tizen 3 emülatöründe katalog ve kumanda kontrolleri yapıldı; bu tur için fiziksel TV kabulü kaydedilmedi.

# Film Merkezi TV 3.0.0 · Çekirdek 2.2.0

- CANLI/IPTV: ayrı canlı yayın, film ve dizi alanları; Xtream ve M3U kaynak yönetimi, kategori ağacı ve önizleme.
- Liste önbelleği, kategori taraması ve kumanda odağı iyileştirildi.
- Güncelleme başlangıcı, kurtarma ve sürüm uyumluluğu geliştirildi.
- Yeni CDN desenleri ve çekirdekten ağ yönetimi altyapısı eklendi; TLS ve imzalar korunuyor.

**Yeni çekirdek WGT 3.0.0 gerektirir.** WGT 2.0.3 uyumlu son çekirdek 2.1.27 ile devam eder ve yeni uygulama gerektiğini bildirir. Uygulama kimliği değişmedi; mevcut kayıtlar korunacak şekilde tasarlanmıştır. Bu turda fiziksel TV kabulü temiz kurulumla yapıldı; veri koruyan yerinde yükseltme ayrıca doğrulanmadı.

WGT hazır site veya önceden seçili depo içermez. Eklenti paketleri bu yayında değişmedi.

[TV’ye kurulum](https://github.com/enesk4yh4n-lab/TizenTV-Film-Merkezi/blob/main/docs/KURULUM.md) · [Depo ekleme](https://github.com/enesk4yh4n-lab/TizenTV-Film-Merkezi/blob/main/docs/DEPO_EKLEME.md)

Tizen 3 fiziksel TV’de HTML5 ve AVPlay önizleme görüntü/ses kontrolleri geçti; diğer platformlarda ilgili emülatör kontrolleri yapıldı. Her içerik ve TV modeli için çalışma garantisi değildir. Bir uzak HTTPS MP4 örneğinin açılmama nedeni kesinleşmedi.

---

## Çekirdek 2.1.27 · 13 Aralık 2026

- **Beğendiysen Destek ol** penceresi ve telefonla okutulabilen QR kod eklendi. Üst düğme, Seçenekler ve Hakkında bölümünden açılabilir.
- Uygulama ve film/dizi çıkışında küçük destek alanı gösterilir; mevcut çıkış seçenekleri korunur. Canlı yayınlara çıkış penceresi eklenmedi.
- Yeni çekirdek daha yeni WGT gerektiriyorsa gerekli uygulama sürümü ve **Kurulum bilgisi / Şimdi değil** bildirimi gösterilir. Mevcut uyumlu çekirdek çalışmaya devam eder.
- Aynı gerekli WGT sürümü için tekrar bildirim gösterilmez; daha yeni bir gerekli sürümde yeniden bildirilir.

Mevcut **WGT 2.0.3** ile güncellenebilir. WGT ve eklentiler değişmedi. İlgili kontroller ve Tizen 3 emülatör kabulü geçti; fiziksel TV kabulü bu turda yapılmadı.

## Çekirdek 2.1.26 · 11 Aralık 2026

- CANLI arama alanında klavye yalnız **OK** ile açılır; yön tuşuyla üzerine gelmek klavyeyi açmaz.
- Klavyede Tamam veya Geri sonrası odak aramada kalır. Yukarı ile üst sekmelere, aşağı ile kanallara, sağ ile kategori seçeneklerine geçilebilir.
- Gizli yazı alanının menü geçişlerini engellemesi düzeltildi.

Mevcut **WGT 2.0.3** ile güncellenebilir. Eklenti ve WGT değişmedi. Tizen 3 emülatöründe ilgili kumanda/klavye akışı doğrulandı.

## Çekirdek 2.1.25 · 11 Aralık 2026

- **CANLI** ekranı kanal satırları, yayın bilgisi ve küçük oynatma ekranıyla yenilendi.
- **Ayarlar → IPTV** üzerinden M3U/M3U8 listesi ve isteğe bağlı XMLTV program rehberi eklenebilir. Kanal arama, kategori, kaynak, favoriler ve liste yenileme kullanılabilir.
- Küçük oynatma ekranında kumanda odağının kaybolması ve Geri ile çıkılamaması düzeltildi. Tam ekrandan Geri önizlemeye döner; önizlemede Geri yayını kapatır.
- Canlı yayınlarda film ilerlemesini kaydetme/çıkış penceresi kaldırıldı; film ve dizilerin çıkış seçenekleri korundu.
- Liste yenileme başarısızsa önceki kanallar korunur. Yeni WGT/çekirdek isteyen eklentiler için uyumluluk açıklamaları geliştirildi.

Mevcut **WGT 2.0.3** ile güncellenebilir; WGT değişmedi. Hazır IPTV listesi, site veya seçili depo eklenmedi. Tizen 3 emülatöründe örnek yayınlar ve kumanda akışı sınandı; fiziksel TV sesi/senkronu bu turda doğrulanmadı. [IPTV kullanım bilgisi](docs/IPTV.md).

## Çekirdek 2.1.24 · 11 Aralık 2026

- **CANLI** bölümü eklendi. Destekleyen eklentilerin yayınları film ve dizilere karışmadan gösterilir.
- Katalog güncellenirken kart ve afişlerin göz kırpması giderildi; yüklenen afişler ve kumanda odağı korunur.
- Canlı yayınlarda eski izleme konumu, bitiş saati ve sarma kontrolleri gösterilmez.

Mevcut **WGT 2.0.3** ile yüklenebilir. Önce çekirdeği, ardından canlı destekleyen eklentileri güncelleyin. Hazır site veya önceden seçili depo eklenmedi. Tizen 3 emülatöründe sınandı; yeni fiziksel TV sesi/senkronu kabulü yapılmadı.

## Çekirdek 2.1.23 · 6 Aralık 2026

- Tizen 7’de uygun video kaynaklarına Samsung AVPlay önceliği verildi. Özel yükleyici gereken kaynaklar HTML5 yolunda kalır.
- AAC ses uyumu, ayrı ses listeleri ve oynatma başlangıcındaki hatalar düzeltildi.
- Video zamanındaki sıçramalarda ses bekleme kontrolünün erken hata vermesi giderildi.
- Tizen 3–6 oynatma profilleri korundu; ilgili emülatör kontrolleri yapıldı.

Mevcut **WGT 2.0.3** ile yüklenebilir. Eklenti düzeltmeleri için [eklenti sürüm notlarına](https://github.com/enesk4yh4n-lab/Film-Merkezi-Eklentiler/blob/main/CHANGELOG.md) bakın. Yeni fiziksel TV sesi/senkronu kabulü yapılmadı.

## Çekirdek 2.1.22 · 4 Aralık 2026

- Aynı filmin kaynakları daha sık tek kartta toplanır. Arama sırasında eski, eksik kartların listede kalması düzeltildi.
- Arama yenilendiğinde sitelerden güncel sonuçlar alınır. Aynı aramaya art arda basmak çift istek başlatmaz.
- Oynatıcıda tahmini bitiş saatinin İstanbul için bir saat geri görünmesi düzeltildi.
- Bir site eseri Türkçe ve özgün adıyla birlikte verdiğinde ayrı oluşmuş kartlar birleşebilir. Aynı adlı farklı yıllardaki yapımlar ayrı tutulur. Ortak kartın başlığı ve yılı birden fazla kaynağın verdiği bilgiyle gösterilir.

Mevcut **WGT 2.0.3** üzerinden Güncelleme Merkezi’nden yüklenebilir. Tizen 3 emülatöründe doğrulandı.

## Çekirdek 2.1.21 · 4 Aralık 2026

- Ana Sayfa ve katalogların ilk sayfaları uygulama kapatılıp açıldığında korunuyor. Geçerli 3 saatlik önbellek yeniden taramayı azaltıyor.
- Ana Sayfa’da Site yanıtları yanına, kataloglarda Sırala ve Filtrele şeridine **Yenile** eklendi. Yalnız açık bölüm yenileniyor.
- Yenileme sırasında kartlar görünür kalıyor; çift basış ikinci işlem başlatmıyor ve kumanda odağı korunuyor.
- Bağlantı hatasında eski kartlar korunuyor. Tamamlanma, kısmi yenileme ve tekrar deneme durumları açıkça gösteriliyor.

Mevcut **WGT 2.0.3** ile Güncelleme Merkezi’nden yüklenebilir. WGT ve eklenti paketleri değişmedi. Tizen 3 emülatöründe sınandı; fiziksel TV kabulü ayrıca yapılmadı.

## Çekirdek 2.1.20 · 3 Aralık 2026

- Kataloglar 3 saat saklanıyor, aynı bölüme dönüşlerde tekrar tarama azalıyor.
- Ana sayfa hazır olunca diğer katalogların ilk sayfaları arka planda hazırlanıyor.
- Afişi eksik veya yüklenmekte olan içeriklerde Film Merkezi logosu görünüyor.
- Üst menüdeki sarı çerçeve seçilen sekmede kalıyor.
- Sırala, Filtrele, Site yanıtları ve detaydan dönüş odağı düzeltildi. Geç gelen sonuçlar başka düğmeye taşınan odağı koruyor.

## Çekirdek 2.1.19 · 26 Kasım 2026

- Yetişkin filtresi, eser açıklamasındaki açık erotik veya yetişkin içerik sınıflandırmasını da kullanır.
- Konuyu anlatan genel ifadeler ayrı değerlendirilir. Filtre ek ağ isteği açmaz.

## Çekirdek 2.1.18 · 26 Kasım 2026

- Yetişkin içerik filtresi varsayılan açık. Ayarlar → Katalog ve siteler bölümünden PIN ile yönetilir. Başlangıç PIN’i 0000 ve değiştirilebilir.
- İlk kurulumda **Kendim seçeyim** ekranı kapasite ön taramasını beklemeden açılır.

**WGT 2.0.3** ile önce çekirdeği, ardından ilgili eklentileri Güncelleme Merkezi’nden güncelleyin.

## Çekirdek 2.1.17 — 25 Kasım 2026

- Güncelleme Merkezi’nde yeni eklentilerin pasif görünmesine neden olan kapasite ön kontrolü kaldırıldı.
- Seçilen paketlerin imza ve bağımlılık doğrulaması kurulum sırasında yapılıyor.

Güncellemeyi mevcut **WGT 2.0.3** ile Güncelleme Merkezi’nden alabilirsiniz.

## Çekirdek 2.1.16 — 24 Kasım 2026

- Film ve dizilerde uygun yedek kaynak, aynı kaynağı yeniden denemeden veya motor değiştirmeden önce açılıyor. İzleme konumu ve duraklatma durumu korunuyor.
- Tizen 3.0–10.0 için ağ ve oynatma yetenekleri ortak profilden denetleniyor.
- Yavaş HLS kaynaklarında ilk görüntünün hazırlanmasına kısa bir ek süre tanınıyor. Erişim doğrulaması isteyen kaynaklar anlaşılır hata gösteriyor.
- Eski ayar ekranları ve yinelenen kurulum onayı kaldırıldı. Güncelleme düğmeleri aynı akışı kullanıyor. Arama önerilerinin açıklaması güncellendi.

**WGT 2.0.3** kullananlar çekirdeği Güncelleme Merkezi’nden yükleyebilir.

## Çekirdek 2.1.15 — 20 Kasım 2026

- İlk kurulumda **Tümünü yükle** seçilince eklentiler toplu ön taramayı beklemeden sırayla işleniyor. Hazır eklentilerle devam edebilir ve kalanları daha sonra deneyebilirsiniz.
- Tizen 6.5’te imzalı eklentilerin ağ bağlantısı iyileştirildi.
- HTML5 oynatıcı ilk kare hazır olana kadar bekliyor. Video açıldıktan sonra ağdaki bekleme, bazı ileri ve geri sarma işlemlerini erken kesmiyor.
- Tizen 7’de bazı yayınlarda görüntü ve ayrı ses izleri eşzamanlı oynatılıyor.

**WGT 2.0.3** ile önce uygulama içinden çekirdeği, ardından eklentileri güncelleyin. [Eklenti sürüm notları](https://github.com/enesk4yh4n-lab/Film-Merkezi-Eklentiler/blob/main/CHANGELOG.md).

## Film Merkezi TV 2.0.3 / Çekirdek 2.1.14 — 18 Kasım 2026

### TV uyumluluğu ve daha kolay güncelleme

- Tizen **7, 8, 9 ve 10** için video kaynaklarına güvenli bağlantı desteği genişletildi.
- İlk açılışta çekirdek indirmesinin ilerlemesi gösteriliyor. Güncelleme hazır olduğunda yenilikleri okuyup **Yeniden başlat** düğmesiyle devam edebilirsiniz.
- Eklenti indirmesi yarıda kalırsa, **Yalnız kalanları tekrar dene** ile doğrulanmış dosyaları tekrar indirmeden devam edebilirsiniz.
- Depolar daha hızlı listeleniyor. Eklenti sayıları doğrulandıkça görünüyor. Kurulumdan önce boş alan ve sürüm uyumluluğu kontrol ediliyor. Gerekirse hangi TV paketini kurmanız gerektiği gösteriliyor.
- Büyük video parçaları için varsayılan sınır **16 MiB** oldu. Gereken kaynaklar **32 MiB**’a kadar izin isteyebiliyor.

**Kurulum:** Release’teki **Film-Merkezi-TV-2.0.3-public.wgt** dosyasını kullanın. Gerçek Tizen 3 TV’de kurulum, menü geçişi ve kısa oynatma kontrolü yapıldı.

[TV’ye kurulum](docs/KURULUM.md) · [Depo ve eklenti ekleme](docs/DEPO_EKLEME.md)

## Çekirdek 2.1.9 — 16 Kasım 2026

WGT **2.0.1** değişmedi. Güncelleme uygulama içinden alınır; yerel ara denemeler tek genel sürümde toplandı.

- **Güncelleme Merkezi sadeleşti:** Güncelleme denetimi, Eklentilerim, Eklenti ekle ve Depolarım aynı panelde; teknik işlemler ayrıntılara taşındı. Eski ara ekranlar güncel arayüze bağlandı.
- **Kurulum kolaylaştı:** Birleştirme ve arama önerileri aynı sihirbaz ekranında. Depo bilgileri/sayıları hazır olduğunda birlikte gösterilir; ekleme ve seçilmiş paketler için yinelenen onaylar kaldırıldı. Boş depo ile devam açıklaması ve kurulum sonu yeniden açma işlemi netleştirildi.
- **İlerleme ve kapasite:** İndirme, doğrulama ve gerçek kurulum aşamaları ayrıldı; indirme sırasında kurulum sayacı ilerlemez. Hazırlık durumu, seçim tikleri ve kapasiteye sığmayan paketlerin açıklaması düzenlendi. Değişmeyen paketler için kapasite hesabı tekrar tekrar çalıştırılmaz; son kurulum denetimi korunur.
- **Kararlılık ve kumanda:** Eklenti kaldırma/yeniden kurma sonrasında eski katalog/görsel işleri ve arayüz dinleyicileri temizlenir. Menü, araç çubuğu, vitrin, ayarlar, kaynaklar ve bölüm listelerinde odak/geçiş/kaydırma düzeltildi; içerikten dönüş odağı korunur.
- **Dizi bölümleri:** Sezon içi ve toplam bölüm numaraları tek gösterimde eşleştirilir; siteye ait gerçek bağlantı ve ham numara çözümleyiciye korunarak verilir. Tahmini eşleşmeler belirtilir. TMDB içerik/bölüm doğrulaması, arama önerilerinden bağımsız açılıp kapatılabilir.
- **Katalog ve birleştirme:** Tür filtrelerinde film/dizi ayrımı korunur. Ortak güçlü kimliği olmayan tek kelimelik film adlarının yanlış birleşmesi sınırlandırıldı; eski zayıf kimlikler yeniden değerlendirilir.

İlgili otomatik kontroller ile Tizen 3 emülatöründe kurulum, kumanda, dizi ve kısa oynatma kontrolleri yapıldı; önceki başarılı turlar gereksiz yere tekrarlanmadı. Bu sürüm için yeni fiziksel TV/ses/kumanda kabulü yapılmadı. Bölüm tahminleri kusursuz eşleşme garantisi değildir.

Hazır depo/site eklenmez. TLS ve imza doğrulaması, 128 toplam ağ kökeni ve 60 kartlık DOM sınırı korunur. Eski WGT 2.0.0 kanalı değişmez. R001/R008 düzeltmeleri kullanıcı tarafından eklenen eklenti deposundan ayrıca alınır; diğer site paketleri bu yayında değişmez.

## WGT 2.0.1 / Çekirdek 2.1.8 — 14 Kasım 2026

- Ana menüye **ÇizgiFilm/Anime** ve **Drama/Short** eklendi; Keşfet kaldırıldı. Drama/Short, Kore/Asya ve kısa bölümlü diziler içindir.
- Yeni bölümleri destekleyen P001 **2.0.7**, P004 **1.0.3**, P007 **1.0.2** hazırlandı. R paketleri değişmedi.
- Kumanda odağı, menü geçişleri ve kaydırılmış listeden araçlara dönüş düzenlendi.
- İlk kurulum öncesi çekirdek denetimi WGT'ye bağlandı; güncelleme yoksa kurulum normal devam eder.
- Native taşımanın tavanı **24 MiB** oldu. Varsayılan 8 MiB ve daha küçük istek sınırları korunur; kullanılacak miktarı çekirdek belirler.
- Paket temizliği bitmeden yeni iş başlamasına izin veren işlem kilidi hatası düzeltildi.
- Yeni çekirdek kanalı **github-eklenti/201/update.json**, yeni eklenti listesi **filmmerkezi201-repository.json**. Eski WGT 2.0.0'ın kanalı, imzalı listeleri ve uyumlu paketleri korunur.
- SDK **2.0.1**, yeni listeyi üretir; mevcut yayıncı anahtarını ve eski listeyi korur.

**Kurulum:** Yeni çekirdek ve kategori özellikleri için WGT 2.0.1 kurulmalıdır. Eski WGT'ye uyumsuz paket sunulmaz. Hazır depo veya site eklenmez; TLS ve imza doğrulaması açık kalır.

Tizen 3 emülatörü ve gerçek TV'de ilgili kısa kurulum/güncelleme/menü kontrolleri yapıldı. Bu yayın için yeni kapsamlı oynatma/ses testi yapılmadı.


# Sürüm notları

## Çekirdek 2.1.6 — 14 Kasım 2026

WGT **2.0.0** değişmedi. Güncelleme uygulama içinden alınır; site ve çözümleyici paketleri değişmedi.

- Güncelleme Merkezi ayarların sağ paneline entegre edildi. Depolar, paketler ve çekirdek aynı alanda yönetilir; gereksiz ara menüler kaldırıldı.
- Depo bazında tüm eklentileri yükleme ve güncelleme, genel Kontrol et/Güncelle ve eklenmiş depolar için Sil işlemleri düzenlendi. Depo arama aynı arayüzde açılır.
- Depo başlıklarında güncel, imzası doğrulanmış site eklentisi sayısı gösterilir. Çözümleyiciler sayıyı artırmaz. Depolar çoktan aza sıralanır; sonuçlar gelirken seçili depo odağı korunur.
- Paket yüklerken etkin paket yüzdesi ve boyutu, toplam hazırlık, indirme/önbellek ayrımı ve doğrulama aşamaları gösterilir. Çekirdekte ölçülemeyen ilerleme için tahmini yüzde verilmez.
- İlk açılış altı anlaşılır adıma ayrıldı: Dil → Bilgilendirme → Depo → Birleştirme → Arama → Yükleme. Birleştirme Aktif (Varsayılan), arama önerileri Pasif (Varsayılan) olarak sunulur; mevcut tercihler korunur.
- Kurulumda Devam et ve depo satırındaki Ekle odağı düzenlendi. Fazladan alt Ekle kaldırıldı; Geri dönüşleri, klavye ve geç yanıtların odağı değiştirmesi düzeltildi.
- İlk kurulumda depo seçildikten sonra eklenti yüklemeye geçilir. Yeni eklenti bildirimine Yükle, boş ana sayfaya Eklentileri yükle işlemi eklendi; son kurulum özeti kullanıcı onayıyla uygulanır.
- Çekirdeği koruyarak diğer uygulama ayarlarını sıfırlama seçeneği eklendi.

İlgili TR/EN, 1080p/720p ve Tizen 3 emülatör kontrolleri yapıldı. Hazır depo veya site otomatik eklenmez. Bu yayın için yeni kapsamlı fiziksel TV testi yapılmadı.


## Çekirdek 2.1.5 — 14 Kasım 2026

WGT **2.0.0** değişmedi. Güncelleme uygulama içinden alınır.

- Güncelleme Merkezi'ne Güncellemeler, Kurulu ve Yeni görünümleri, paket arama ve toplu seçim eklendi. Site ile çözümleyicisi aynı satırda gösterilir.
- Seçilen paketlerin ortak bağımlılıkları birlikte planlanır. Gerekli çekirdek geçişinden sonra onaylı paketlerle devam edilir; yeni siteler kendiliğinden kurulmaz.
- GitHub'da depo ara açılınca uyumlu depolar arka planda listelenir. Arama kutusuna hazır metin yazılmaz; hazır depo eklenmez.
- Filmler, Diziler, Keşfet, Listem, Geçmiş ve arama listelerinde Sırala/Filtrele düzenlendi. Site yanıtları korundu; arama alanından sağa geçiş doğrudan Ara'ya gider.
- Eklentilerin bildirebildiği hazır tür/popülerlik filtreleri için altyapı eklendi. P001 2.0.6 bu desteği kullanır; diğer paketler güncellendikçe seçenekler gelir.
- Ortak dizi detayında doğrulanmış farklı site varyantlarının sezon/bölümleri birlikte gösterilir. Bir sitede bulunmayan bölüm için o site oynatma seçeneğine eklenmez.
- Araç şeridindeki odak hareketi katalog çizimi veya afiş/dil işi başlatmaz. Liste dönüşünde filtre, sıralama ve odak korunur.

Önce çekirdek **2.1.5**, ardından **P001 2.0.6** güncellenmelidir. R paketleri ve SDK araç sürümü değişmedi. SDK belgesine isteğe bağlı hazır filtre sözleşmesi eklendi. README'deki yeni dört tanıtım görüntüsü gerçek Tizen 3 emülatöründen alınmıştır.

## Çekirdek 2.1.4 — 13 Kasım 2026

WGT sürümü **2.0.0** olarak kalır. Bu sürüm, 2.1.3'ten sonraki yerel düzeltmeleri tek genel güncellemede toplar.

- Ana sayfada kartlar arasında gezinirken tüm satırın yeniden çizilmesi ve afişlerin göz kırpması giderildi.
- Katalog ayrıştırmasının geçici HTML ağaçları ve ekrandan çıkan afiş işleri bırakılarak afişler açıkken bellek yükü azaltıldı. **Genel ve görünüm → Afişleri göster** ayarı eklendi.
- Küçük liste afişi ve daha büyük detay/vitrin afişi ayrı destekleniyor. P002 2.0.2 ile listede 360×540, büyük görünümde 720×1080 sınırlarına sığan görseller indirilir; oran korunur.
- Arama önerileri yeni veya tercihi olmayan kayıtlarda **Kapalı** başlar; mevcut seçimler değişmez. Açıldığında klavye kapanışından **50 ms** sonra istek başlar; yanıt süresi bağlantıya ve kaynağa bağlıdır. Tamam otomatik katalog araması yapmaz.
- Sonuçlar geldikçe birleştirilir. Son aşama yeni/eksik bilgili kayıtları doğrular; aynı sayfa ve aynı kanıt tekrar işlenmez. Durum yazısı **Eksik bilgiler doğrulanıyor…** olarak sadeleştirildi.
- Mevcut 30 saniye, iki eşzamanlı katalog isteği ve doğrulama sınırları korunur. Yeni varsayılan depo veya site eklenmez.

Bu sürümde değişen site paketi **P002 2.0.2**'dir; diğer P ve R paketleri önceki yayımlanmış sürümlerinde kalır. Önce çekirdeği, ardından P002'yi güncelleyin. WGT kurulumu gerekmez.

Genel sürüm numarası yayımlanan güncellemelerde ilerler; yerel denemeler iç revizyonla izlenir. Bu nedenle 2.1.3'ten sonraki genel sürüm 2.1.4'tür. SDK araç sürümü değişmedi; SDK belgesine isteğe bağlı küçük/büyük afiş alanı eklendi.

## Çekirdek 2.1.3 — 13 Kasım 2026

Bu güncelleme, önceki çekirdek yayını 2.0.1'den sonra hazırlanan yenilik ve düzeltmeleri birlikte içerir. Uygulama/WGT sürümü **2.0.0** olarak kalır; çekirdek Güncelleme Merkezi üzerinden yüklenir.

### Yenilikler

- **Arama önerileri:** TMDB veya destekleyen bir site eklentisi öneri kaynağı olarak seçilebilir. En az üç karakter yazıp bir saniye beklediğinizde öneriler görünür. Özellik ayarlardan kapatılabilir.
- **P001 önerileri:** Yeni kurulumlarda öneriler açık ve kaynak P001 olarak ayarlıdır. P001'in kurulu ve aktif olması gerekir; otomatik depo veya eklenti kurulmaz. Mevcut kullanıcı tercihleri korunur.
- **Birleştirme yöntemleri:** Net, Akıllı ve Esnek seçenekleri eklendi. IMDb/TMDB kimlikleri ve doğrulanmış eser bilgileri eşleştirmede kullanılır; Esnek yöntemde yanlış eşleşme olasılığı daha yüksektir.
- **Geçici site bekletmesi:** Bir site art arda iki gerçek erişim hatası verirse katalog istekleri 30 dakika bekletilir. Sonraki istekte tek kontrol yapılır. Site yanıtlarındaki **Şimdi tekrar dene** düğmesiyle erken deneme yapılabilir. Boş arama sonuçları ve kullanıcı iptalleri hata sayılmaz.

### Düzeltmeler

- Öneri seçildiğinde aramanın yanlış başlıkla başlaması ve seçilen kaydın sonuçlardan kaybolması düzeltildi.
- TV'nin sanal klavyesi açıldığında uygulamanın tamamının küçülmesi giderildi.
- Ortak aramada gereksiz bölüm bilgisi indirilmesi azaltıldı; sağlayıcılar ortak istek ve iptal düzenine bağlandı.
- Bazı birleşik kartların kaybolmasına yol açan kimlik çakışması düzeltildi.
- Türkçe ve özgün adlarla arama, eser türü doğrulaması ve öğrenilmiş kimlik bilgilerinin yeniden kullanılması geliştirildi.
- Sonradan gelen yanıtların eski ekranı değiştirmesine karşı korumalar ve katalog zaman aşımı işlemleri iyileştirildi.

### Bilmeniz gerekenler

- Birleştirme, sitelerin sunduğu bilgilerle sınırlıdır; belirsiz kayıtlar ayrı kalabilir.
- Geçici site bekletmesi uygulama oturumu boyunca tutulur. Süre dolduğunda kontrol, sonraki katalog isteğinde yapılır.
- Bu yayın yeni WGT kurulumu gerektirmez. SDK ve çözümleyici paketleri değişmemiştir.
