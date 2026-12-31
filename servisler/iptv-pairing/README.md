# Telefondan IPTV listesi ekleme servisi

Canlı servis: https://film-merkezi-iptv-pairing.kaynakkod.workers.dev

TV, IPTV ayarlarındaki **Telefondan ekle** ile beş dakikalık kod ve QR oluşturur. Telefon liste adresi veya yeni çekirdekte en fazla 64 MiB M3U/M3U8 dosyası gönderir. TV yalnız ad/tür/boyut bilgisini gösterir; **Ekle** onayından sonra listeyi alıp mevcut IPTV içe aktarma yoluna verir. Adres TV'den indirilir; Worker adreslere istek atan bir proxy değildir.

## Çalıştırma

Node.js 22 veya üzeri gerekir. Komutları bu klasörde çalıştırın; geliştirme araçları `npm ci` ile kurulur.

```powershell
npm ci
npm test
npm run check
npm run dev
npm run deploy
```

Yayın kendi Cloudflare hesabında OAuth ile yapılır. `wrangler.jsonc`, SQLite Durable Object `SESSIONS` bağını ve `PairingSession` sınıfını tanımlar. Sırlar kaynak dosyalarına yazılmaz. Çekirdeğin `ortak/iptv/phone-pairing-config.js` dosyasındaki servis adresi değişirse çekirdek güncellemesi gerekir.

## Veri ömrü

- Tek kod tek gönderim kabul eder. TV'nin 256 bit yetkisi yalnız TV belleğindedir; QR/telefon URL'sinde bulunmaz. Sunucuda yalnız özeti tutulur.
- Liste tamamlanma veya iptal isteğiyle silinir. Bağlantı koparsa beş dakikalık süre ve Durable Object alarmı geçici içeriği temizler. Tamamlanana kadar indirme yeniden denenebilir.
- Telefon→servis ve servis→TV aktarımı en fazla 1 MiB isteklerle yapılır. Yeni çekirdek transfer:2 yeteneğini bildirir; eski çekirdekler 10 MiB ile sınırlanır. Eksik/sırasız parça ve eski yükleme yetkisi reddedilir; aynı son parça yeniden denenebilir.
- Dosyalar 64 KiB SQLite parçalarıyla saklanır. Kalıcı kullanıcı hesabı, liste arşivi ve istek/payload günlüğü yoktur; Worker observability kapalıdır.
- IP başına kod oluşturma 4/dakika, gönderim 8/dakika sınırındadır. Paylaşımlı ağda sınır aynı internet çıkışını paylaşır.
- Cloudflare altyapı işlemesi ve hesap kullanım kotaları geçerlidir; bu servis sınırsız veya maliyetsiz kullanım garantisi vermez.

## Kabul

Servis testleri `npm test` ile çalıştırılır. 64 MiB parçalı aktarım, eski 10 MiB istemci uyumu, iptal, yeniden deneme ve geçici veri ömrü denetlenir. Çekirdek tarafı ayrıca gerçek Tizen 3 emülatöründe 64 MiB dosya aktarımıyla doğrulandı. Telefon sayfası harici script/analitik yüklemez. QR kütüphanesinin MIT bildirimi `qrcode-generator` paketinde korunur.
