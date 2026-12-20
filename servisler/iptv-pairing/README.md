# Telefondan IPTV listesi aktarımı

Cloudflare Worker ve SQLite Durable Object kaynağı. TV’deki altı haneli kodla URL veya en fazla 10 MiB M3U gönderilir. TV onayı gerekir. Oturum tek gönderim ve beş dakika geçerlidir; tamamlanma/iptal/süre dolumunda geçici liste silinir.

Node kurulu bir bilgisayarda `npm ci`, `npx wrangler@4.158.0 login` ve `npm run deploy` ile kendi hesabınızda yayımlayabilirsiniz. `SESSIONS` SQLite bağı ve ilk migration `wrangler.jsonc` içindedir. Kendi servisinizi kullanacaksanız çekirdeğin `phone-pairing-config.js` adresini değiştirin.

Servis liste URL’sini indiren bir proxy değildir. URL TV’den indirilir. İstek/payload loglaması ve analitik yoktur. Cloudflare kullanım kotaları geçerlidir. QR kütüphanesi qrcode-generator MIT lisanslıdır. Kullanım: [IPTV](../../docs/IPTV.md).
