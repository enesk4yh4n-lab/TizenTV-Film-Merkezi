# Film Merkezi

Samsung Tizen TV’ler için ücretsiz ve açık kaynaklı bir **medya merkezi**. Desteklenen web kaynaklarının katalog ve videolarını TV kumandasına uygun bir arayüzde sunar.

**2.x yapısı:** Site ve çözümleyiciler kullanıcının seçtiği depolardan ayrı paketler olarak kurulur. WGT hazır site veya önceden seçili depo içermez.

## Son güncelleme · Çekirdek 2.1.27

**Beğendiysen Destek ol** penceresi ve QR kod eklendi. Yeni çekirdek için daha yeni WGT gerektiğinde gerekli sürüm ve kurulum bilgisi gösterilir; mevcut uyumlu çekirdek korunur.

Mevcut **WGT 2.0.3** üzerinden güncelleyebilirsiniz. [IPTV kullanımı](docs/IPTV.md) · [Ayrıntılı sürüm notları](CHANGELOG.md).

## Özellikler

- Ortak arama, filtreleme ve içerik birleştirme.
- CANLI yayınlar ve kullanıcı M3U/M3U8 listeleri; program rehberi ve favoriler.
- Listem, kaldığın yerden devam ve bölüm takibi.
- HTML5/hls.js ve Samsung AVPlay; kalite, ses ve altyazı seçenekleri.
- Türkçe/İngilizce arayüz, uygulama içi güncellemeler ve isteğe bağlı hata bildirimi.

## Ekran görüntüleri

Çekirdek 2.1.5 ile **gerçek Tizen 3 emülatöründen** alınmıştır; yeni sürümde Keşfet yerine ÇizgiFilm/Anime ve Drama/Short bulunur. Görseller, kullanıcının eklediği depolarla oluşan örnek görünümü gösterir; WGT hazır site veya depo içermez.

| Ana Sayfa | Filmler · En Çok İzlenenler |
|---|---|
| ![Ana Sayfa](docs/gorseller/anasayfa.png) | ![Filmler](docs/gorseller/filmler.png) |
| **Diziler** | **Keşfet · Bilim Kurgu** |
| ![Diziler](docs/gorseller/diziler.png) | ![Keşfet](docs/gorseller/kesfet.png) |

## Kurulum

Güncel paket: **[Film Merkezi TV 2.0.3 public WGT](Film-Merkezi-TV-2.0.3-public.wgt)**. Apps2Samsung ile kurabilirsiniz. [Release dosyaları](https://github.com/enesk4yh4n-lab/TizenTV-Film-Merkezi/releases/latest) ve [SHA-256 özeti](SHA256SUMS.txt). Kullanım sırasında bilgisayar veya yerel sunucu gerekmez.

- [Ekran görüntülü TV’ye kurulum kılavuzu](docs/KURULUM.md)
- [Ekran görüntülü depo ve eklenti kurulum kılavuzu](docs/DEPO_EKLEME.md)

İlk kurulumda dil, kullanım bilgilendirmesi, depo, birleştirme ve arama tercihleri adım adım sunulur. Hazır site veya önceden seçili depo gelmez; depo eklemeden devam edebilirsiniz. [Eklenti SDK 2.0.2](https://github.com/enesk4yh4n-lab/Film-Merkezi-Eklentiler/blob/main/SDK/README.md) kullanılabilir; ayrı grafik arayüz henüz yayımlanmamıştır.

## Depo bulma

**Güncelleme Merkezi → Depolar → GitHub’da depo ara** açıldığında uyumlu depolar listelenir. Depo adı veya GitHub kullanıcı adıyla ayrıca arayabilirsiniz. Seçtiğiniz depo doğrulandıktan sonra **Ekle** deyin. Doğrudan HTTPS adresi ekleme de kullanılabilir.

Bu ana depo uygulama ve çekirdek güncellemelerini sunar; eklenti deposu olarak eklenmez. Eklentiler için [Film-Merkezi-Eklentiler](https://github.com/enesk4yh4n-lab/Film-Merkezi-Eklentiler) deposunu veya seçtiğiniz başka bir uyumlu depoyu ekleyebilirsiniz.


Uygulamadaki GitHub depo aramasında **Film-Merkezi** aratarak bulunan depoları ekleyebilirsiniz.


Tizen 3.0 hedeflenerek geliştirilmiştir. Uyumluluk TV modeline ve kaynağa bağlıdır. Genel amaçlı bir web tarayıcısı değildir; harici sitelerdeki değişiklikler çalışmasını etkileyebilir. Yetişkin içeriklerini göstermemeye yönelik filtreleme bulunur.

## Beğendiysen Destek ol

[![Beğendiysen Destek ol](https://img.shields.io/badge/%E2%98%95-Be%C4%9Fendiysen%20Destek%20ol-FFDD00?style=for-the-badge&labelColor=FFDD00&logoColor=000000)](https://www.buymeacoffee.com/enesk4yh4n)

## Lisans ve teşekkürler

Proje [MIT lisanslıdır](uygulama/LICENSE). Üçüncü taraf bileşenler kendi lisanslarına tabidir; katkı sağlayan geliştiricilere ve Apps2Samsung ekibine teşekkür ederiz. [Lisanslar ve teşekkürler](uygulama/THIRD_PARTY_NOTICES.md).

**İletişim:** destekfilmmerkezi@gmail.com
