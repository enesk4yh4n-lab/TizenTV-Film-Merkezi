# CANLI ve IPTV

## Telefondan liste ekleme (çekirdek 2.4.0)

**Seçenekler → IPTV → Telefondan ekle** ile QR kodu açın. Telefonla okutun; liste adını ve adresini yazın veya M3U/M3U8 dosyasını seçin. Telefonun TV ile aynı Wi-Fi ağında olması gerekmez; ikisinin de internet bağlantısı gerekir. Gönderimden sonra TV'de **Ekle** ile onaylayın. Geri/Vazgeç aktarımı iptal eder.

Kod beş dakika ve tek gönderim için geçerlidir. Dosya sınırı **10 MiB**, içe aktarma sınırı **30.000 kayıt** olarak mevcut IPTV kurallarını izler. Film/dizi sınıflandırması korunur; yayın kendiliğinden başlamaz. Adres TV'den indirilir; telefon üzerinden çalışması TV'de erişilebileceği anlamına gelmez. TV onayından önce liste eklenmez. Geçici Cloudflare aktarım verisi tamamlanınca, iptal edilince veya süre dolunca temizlenir. Liste eklenince mevcut cihaz depolamasında kalır.

Telefon sayfası: https://film-merkezi-iptv-pairing.kaynakkod.workers.dev — elle TV koduyla da kullanılabilir. Çekirdek 2.4.0 ile kullanılabilir. Bu özellik WGT değişikliği gerektirmez.

CANLI ekranında site eklentilerinin canlı yayınları ile kullanıcının eklediği M3U/M3U8 kanal listeleri ve Xtream hesaplarının yüklenen canlı kategorileri birlikte görünür. Hazır liste veya hesap dağıtılmaz. IPTV film/dizileri aynı ekranın Filmler/Diziler bölümlerinde ayrı gösterilir; uygulamanın site kataloglarına karıştırılmaz.

- **Seçenekler/Ayarlar → IPTV → Xtream hesapları veya M3U/M3U8 listeleri:** M3U/M3U8 veya Xtream hesabı seçin. CANLI ekranındaki IPTV ayarları düğmesi de bu mevcut ayar kategorisine gider; ayrı pencere açmaz. Kaynak ekle ara ekranı yoktur; Xtream hesapları, M3U listeleri ve GitHub’dan liste bul doğrudan açılır. Dosyadan ekle, TV'nin izin verdiği USB/depolama köklerini ve alt klasörlerini gösterir. Bilgisayarın dosya yolu TV'de kullanılamaz. Liste sınırı 30.000 kayıt ve 10 MiB'dır. Xtream sunucu/port/kullanıcı adı/şifreyle eklenir. Eklemeden önce bağlantı testi ve kaydetmeden kanal önizlemesi yapılabilir.
- Kanal satırlarında yön tuşlarıyla gezinilir. **OK** seçili kanalı sağ altta açar; aynı kanalda tekrar **OK** tam ekran yapar. **Geri** tam ekrandan önizlemeye döner; önizlemede Geri yayını durdurup kanal listesine döner. CANLI'dan çıkış da yayını durdurur. Canlı yayında ilerlemeyi kaydetme/çıkış penceresi gösterilmez.
- Kanal arama, kategori, kaynak, kaynak sırası/A–Z/kullanıcı sırası ve favoriler kullanılabilir. Kategori gizleme ve seçili IPTV kanalını yukarı/aşağı taşıma ayarlardadır. **CH+/CH−** kanal değiştirir, **PRE-CH** önceki kanala döner. Son izlenenler ayrı sekmededir. Açılışta son kanalı oynatma isteğe bağlıdır ve varsayılan **kapalıdır**; normal açılışta yayın başlamaz.
- Adresli listeler ve kataloglar varsayılan 72 saat / 3 günde yenilenir. Önbellek ve yenileme alanından 24/72/168 saat seçilebilir. Elle yenileme de mümkündür. Yenileme başarısızsa önceki kayıt korunur; kaynak satırında son yenileme, açık/kapalı, yüklenen kanal sayısı ve hata görünür. Dosyadan eklenen listeyi değiştirmek için dosyayı yeniden içeri aktarın.
- XMLTV isteğe bağlıdır. **Yayın rehberi** altında her kaynak için adres, Otomatik/Elle saat farkı, yenileme, eşleşmeyenler ve son başarılı yenileme bulunur. Otomatik, XMLTV'nin saat dilimini veya Xtream'in epoch zamanlarını kullanır; elle düzeltme yalnız o kaynağı etkiler. Henüz sorgulanmamış Xtream rehberleri eşleşme hatası sayılmaz. Rehber olmasa da kanal izlenebilir.
- CANLI alanının içindeki **Canlı TV / Filmler / Diziler** sekmeleri IPTV hesabını ayrı tutar; içerikler uygulamanın ana film/dizi kataloglarına veya birleştirmesine eklenmez. Kaynak seçiminde henüz kanalı yüklenmemiş hesaplar da görünür.
- Sol kategori listesi, yüklenmiş kanallardan türetilmek yerine hesabın sağlayıcı kategorilerini gösterir. Sağlayıcının gerçek `parent_id` ilişkisi varsa **+/−** ile ağaç açılır/kapanır: Sağ açar veya içerik listesine geçer; Sol üst kategoriye döner/kapatır; OK seçilen kategoriyi yükler. Düz kategorilerden hayalî alt klasör oluşturulmaz. Eski kayıtta parent bilgisi yoksa bir kez metadata yenilemesi denenir; hata halinde kayıt korunur.
- Kategoriler kaynak sırasını izler. Uzun kategori listesi 80 düğmelik parçalarla genişler; içerik listesinde en fazla dokuz satır tutulur. Gösterilen kanal sayısı hesabın toplamı değil, **yüklü kanal** veya **bu kategorideki kanal** olarak etiketlenir. Arama seçilen IPTV kategorisinde; Tüm kategoriler alanında ise seçili bölümün taranmış kayıtlarında yapılır. Tüm kategoriler sağlayıcı sırasıyla okunur, sonuçlar geldikçe gösterilir; ekran değişince veya oynatma başlayınca duraklar. Taraması tamamlanmayan hesap toplamı tamamlanmış sayılmaz. Bölümler sağlayıcının gerçek sezon/bölüm bilgileriyle 30'luk sayfalarda açılır. Film ve bölüm oynatma normal VOD olarak açılır; canlı yayın bayrağı eklenmez.
- Xtream yayın biçimi seçenekleri yalnız hesabın `allowed_output_formats` yanıtından gelir. TS, AVPlay önceliğiyle doğrudan oynatılır; HLS sağlayıcı tarafından sunuluyorsa seçilebilir. RTMP bildirilen bir hesapta desteklenmediği açıkça gösterilir; HLS varmış gibi davranılmaz. Filmlerde/bölümlerde sağlayıcının bildirdiği dosya uzantısı kullanılır.
- Ses, kalite ve mevcut altyazılar ortak player tercihlerini kullanır. IPTV canlı bağlantı kaybında en fazla iki yeniden deneme yapılır; kullanıcı çıkışı/kaynak değişimi eski denemeyi iptal eder. Önizleme yine yalnız OK ile başlar.

Kayıt, geçmiş yayın izleme, DRM ve yeni codec eklenmemiştir. Oynatma mevcut WGT ve cihaz desteğiyle sınırlıdır; web sayfası bağlantıları ve özel başlık isteyen liste öğeleri desteklenmez. Her sağlayıcı dosyasının/kanalının çalışacağı garanti edilmez. Kullanılan API uçları [Xtream uyumlu API belgelerindeki](https://github.com/worldofiptvcom/xtream-codes-api/tree/master/docs/player-api) standart giriş, kategori, akış, film/dizi detayı ve kısa rehber uçlarıdır; kabul gerçek sağlayıcı yanıtıyla yapılır.

Liste adresleri ve Xtream giriş bilgileri cihazda saklanır; WGT'ye, SDK'ya veya yayımlanan çekirdeğe gömülmez. Yerel JS depolaması şifre kasası değildir. IPTV hata raporu gönderilmez. TLS ve eklenti imzaları korunur. Bu Xtream çalışması yeni WGT kaynağı veya yetenek gereksinimi eklememiştir; önceki yerel WGT/CDN çalışmasının uyumluluk gereksinimleri ayrı kalır.

## Geliştirme dosyaları

| Dosya | Görev |
|---|---|
| `Cekirdek/ortak/iptv/iptv-service.js` | Liste/rehber ayrıştırma, kayıt, yenileme, iptal, favori/gizleme |
| `Cekirdek/ortak/iptv/xtream-service.js` | Xtream API, hesap, kategori önbelleği, VOD/bölüm, kısa EPG, sıralama ve son kanallar |
| `Cekirdek/ortak/iptv/iptv-settings.js` | Kaynaklar, hesap testi/önizleme, rehber, kumanda ve gelişmiş ayar görünümleri |
| `Cekirdek/ortak/iptv/live-ui.js` | CANLI ekranı, IPTV ayarları, kumanda ve tek player ile önizleme |
| `Cekirdek/ortak/iptv/iptv-browser.js` | IPTV içi Canlı TV/Filmler/Diziler, sağlayıcı kategori ağacı, kategoriye özel arama ve detaylar |
| `Cekirdek/ortak/iptv/iptv-cache.js` | Özel dosya alanı/IndexedDB, süreli disk önbelleği, atomik indeks ve temizleme |
| `Cekirdek/ortak/iptv/iptv-library.js` | Sıralı toplu kategori taraması, duraklatma, sınırlı içerik sayfaları |
| `Cekirdek/ortak/iptv/iptv-discovery.js` | Kullanıcının belirttiği üç GitHub deposundan liste keşfi |
| `Cekirdek/ortak/iptv/live.css` | TV görünümü |
| `Cekirdek/runtime-additions.json` | Çekirdekle dağıtılacak ek çalışma dosyaları |
| `Test/Betikler/iptv.test.cjs` | Ayrıştırma, kayıt, iptal, arayüz ve ES5 kontrolleri |
| `Test/Sonuclar/iptv/SONUC.md` | Yerel kabul ve kapsam sınırları |

Tek M3U girişi en fazla 2 MiB / 10.000 kanal; toplam en fazla 30 kaynak kabul edilir. Xtream kategori yanıtı en fazla 2 MiB / 20.000 kayıtla sınırlıdır; bütün kanal tablosu yerine kategori alınır. Katalog/detay ve görsel önbelleği hesap kaydından ayrıdır. Varsayılan 32 MiB (16 MiB veri + 16 MiB görsel), seçenekler 16 MiB (8+8) / 64 MiB (24+40). Kapasite düşürülünce en eski kullanılan girdiler temizlenir. Logolar ve afişler yalnız göründükçe alınır; video saklanmaz. Hesap/favori/gizleme/rehber kaydının mevcut 1 MiB sınırı korunur. Kataloglar dosyalara ayrılır; bellekte en fazla bir canlı/bir diğer kategori ve toplu listede 90 hazır içerik, DOM'da dokuz satır bulunur. Tüm taramanın küçük kimlik/ad indeksi ayrı tutulur. Yazma/kota hatası eski kaydı bozmaz. Bunlar video tampon bütçesi değildir.

[Xtream yerel testleri, sağlayıcı envanteri ve sınırlamalar](../Test/Sonuclar/xtream/SONUC.md).

[Son IPTV yerel revizyonu ve bilinen erişim sınırları](../Test/Sonuclar/iptv-revision/SONUC.md).
