# CANLI ve IPTV

CANLI ekranında site eklentilerinin canlı yayınları ile kullanıcının eklediği M3U/M3U8 kanal listeleri birlikte görünür. Hazır IPTV listesi dağıtılmaz.

- **Ayarlar → IPTV → Listeleri yönet:** adres veya erişilebilir dosyadan liste ekleyin. Tizen'de dosya seçimi `downloads` ve `documents` alanlarıyla sınırlıdır. Bilgisayarın dosya yolu TV'de kullanılamaz.
- Kanal satırlarında yön tuşlarıyla gezinilir. **OK** seçili kanalı sağ altta açar; aynı kanalda tekrar **OK** tam ekran yapar. **Geri** tam ekrandan önizlemeye döner; önizlemede Geri yayını durdurup kanal listesine döner. CANLI'dan çıkış da yayını durdurur. Canlı yayında ilerlemeyi kaydetme/çıkış penceresi gösterilmez.
- Kanal arama, kategori, kaynak, sıralama ve favoriler kullanılabilir. Gizlemek kanalı listeden saklar; listeyi kaldırmak o listenin kanallarını ve favorilerini kaldırır.
- Adresli listeler CANLI açıkken üç saatlik süreye göre yenilenir. Elle yenileme de mümkündür. Yenileme başarısızsa önceki liste korunur. Dosyadan eklenen listeyi değiştirmek için dosyayı yeniden içeri aktarın.
- XMLTV isteğe bağlıdır. Liste ayarlarından adres ve saat kaydırması girilebilir. Program bilgisi gelmezse kanal izlenmeye devam edilebilir. Rehber eşleştirmesi kanalın `tvg-id` bilgisiyle yapılır.

Bu kapsam canlı kanal listeleridir. Xtream hesap girişi, kayıt, geçmiş yayın izleme, DRM ve yeni codec desteği eklenmemiştir. Oynatma mevcut WGT ve cihaz desteğiyle sınırlıdır; web sayfası bağlantıları ve özel başlık isteyen liste öğeleri desteklenmez. Her liste öğesinin çalışacağı garanti edilmez.

Liste adresleri ve yayın bağlantıları cihazda saklanır; IPTV hata raporu gönderilmez. TLS ve eklenti imzalarının denetimleri korunur.

