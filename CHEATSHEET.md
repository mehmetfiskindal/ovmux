# OvMux — ESP32-CAM (ESP-32S) Hızlı Başvuru (Cheatsheet)

![OvMux — ESP32-CAM Bağlantı ve Lehimleme Şeması](docs/esp32cam-cheatsheet.png)

## 1. USB-UART (4 Kablo) Programlama Bağlantısı

| USB-UART Kablo | ESP32-CAM Pini | Not |
| --- | --- | --- |
| **Kırmızı (5V)** | `5V` | 3.3V değil, `5V` pini kullanın |
| **Siyah (GND)** | `GND` | `5V` pininin hemen altı |
| **Yeşil (TXD)** | `U0R` | Bağlanmazsa Beyaz ile yer değiştirin |
| **Beyaz (RXD)** | `U0T` | Bağlanmazsa Yeşil ile yer değiştirin |
| **Jumper (Sadece yüklerken)** | `IO0` ↔ `GND` | Yüklemeden önce tak + `RST`; yükleme bitince çıkar + `RST` |

---

## 2. 3.5mm Kesik Kablo & 1.65V DC Bias Lehimleme *(Opsiyonel)*

| 3.5mm Kablo Teli | Bağlantı |
| --- | --- |
| **Çıplak bakır / Siyah (Sleeve)** | `GND` |
| **Beyaz / Yeşil / Mavi (Tip - Ses)** | `10uF` kondansatör (`+` bacağı GPIO 33 tarafında) → `GPIO 33` (1.65V bias noktası) |
| **Kırmızı (Ring - Sağ)** | Boşta (izole bantla kapatın) |

```text
3.3V ──[10kΩ]──┬──► GPIO 33 (Kırmızı LED pedi / ADC1_CH5)
               │
Ses ──[10uF]───┘
               │
GND ───[10kΩ]──┴──► GND
```
> **Not:** Varsayılan derlemede dahili analog ADC ses pasiftir (`ESP32CAM_ENABLE_ANALOG_AUDIO` tanımlı değildir; `I2S0` kameraya ayrılır). Lehimsiz kullanım için `npm run record` ve `npm run relay` araçlarında `--mic pc` (Bluetooth / PC mikrofonu) önerilir.
> **Emaye tel ipucu:** İnce kulaklık teli lehim tutmuyorsa ucunu 1 saniye çakmakla yakıp temizleyin.

---

## 3. ESP32-CAM (AI-Thinker) Pin Özeti

| Görev | Pinler |
| --- | --- |
| **MicroSD (1-bit SDMMC, 10 MHz)** | `CLK=14`, `CMD=15`, `D0=2` *(GPIO 4, 12, 13 boşta kalır)* |
| **Flaş LED** | `GPIO 4` |
| **3.5mm Ses (ADC1_CH5)** | `GPIO 33` *(WiFi ile çakışmaz)* |
| **UART0 (Programlama/Log)** | `U0T=1`, `U0R=3` |
| **Boot / Flash Modu** | `GPIO 0` → `GND` |
| **OV2640 Kamera** | `PWDN=32`, `XCLK=0`, `SIOD=26`, `SIOC=27`, `Y2..Y9=5,18,19,21,36,39,34,35`, `VSYNC=25`, `HREF=23`, `PCLK=22` |

---

## 4. Terminal Komutları (`~/ovmux`)

```bash
# TypeScript tip kontrolü
npm run check

# Web UI (web/ -> native/esp32cam_web_ui.h) üretimi
npm run build:web

# GeaStack (geatsc) -> C++ derlemesi
npm run compile:cpp

# Node.js birim testleri
npm test

# Tam ESP32-CAM firmware derlemesi (.bin)
# (isteğe bağlı varsayılan WiFi ve API token gömülebilir)
npm run build:firmware -- --ssid "WIFI_AG_ADINIZ" --pass "WIFI_SIFRENIZ" --token "API_TOKEN"

# Karta yükleme (IO0-GND köprüsü takılı + RST)
npm run flash
# Özel port / baud için:
npm run flash -- --port /dev/ttyUSB0 --baud 115200

# Seri port logları ve IP adresi (IO0-GND çıkarılmış + RST)
npm run monitor

# Tek komutla derle + yükle + izle
npm run run -- --ssid "WIFI_AG_ADINIZ" --pass "WIFI_SIFRENIZ"
```
> **Ortam değişkenleri:** `WIFI_SSID`, `WIFI_PASS`, `OVMUX_TOKEN`, `ESPPORT`, `ESPBAUD` desteklenir. `build-esp32cam.ts` önceki derlemedeki `CMakeCache.txt` değerlerini korur ve konsol çıktısında şifre/token bilgisini maskeler.

---

## 5. Bluetooth Mikrofonla Birleşik MP4 Kaydı (SD Karta Otomatik Yazma)

![OvMux — ESP32-CAM + Bluetooth Mikrofon Kurulum Şeması](docs/esp32cam-bluetooth-cheatsheet.png)

```bash
# 1. Bağlı PC / Bluetooth mikrofonlarını listele (varsayılan '*' ile gösterilir)
npm run record -- --list-mics

# (API token aktifse ortam değişkeni önerilir)
export OVMUX_TOKEN="GUCLU_RASTGELE_API_ANAHTARI"

# 2. Bluetooth kulaklık mikrofonu + ESP32-CAM -> tek MP4 (Ctrl+C kapatır ve SD karta yükler)
npm run record -- --ip 192.168.1.50

# Belirli süre (saniye) kaydet ve otomatik SD karta yaz
npm run record -- --ip 192.168.1.50 --duration 60

# Belirli BT mikrofonu seç + doğrulanmış SD yükleme sonrası PC kopyasını sil
npm run record -- --ip 192.168.1.50 --mic-device bluez_input.XX:XX:XX:XX:XX:XX --delete-local

# Sadece PC'ye (recordings/) kaydet (SD karta yükleme)
npm run record -- --ip 192.168.1.50 --no-upload
```
> **Opsiyonel bayraklar:** `--mic pc|esp32|none` (varsayılan `pc`), `--fps 15`, `--crf 23`, `--bitrate 1200k`, `--out <dosya.mp4>`, `--name <dosya.mp4>`, `--port 80`, `--stream-port 81`, `--token <TOKEN>`.
> **Notlar:** Her kayıt benzersiz dosya adıyla oluşturulur (eski kayıtların üzerine yazılmaz). Yükleme başarısız olursa `--delete-local` verilmiş olsa bile `recordings/` altındaki yerel kopya korunur. Bluetooth kulaklık profilinin **Hands-Free (`HFP`/`HSP`)** olduğundan emin olun.

---

## 6. Popüler Platformlara Canlı Yayın (RTMP Köprüsü)

```bash
# Gizli anahtarları argüman yerine ortam değişkeniyle vermek önerilir:
export OVMUX_TOKEN="GUCLU_RASTGELE_API_ANAHTARI"
export OVMUX_RTMP_KEY="YAYIN_ANAHTARINIZ"

# Bilgisayardaki / Bluetooth mikrofonları listeleme
npm run relay -- --list-mics

# YouTube Live (Bluetooth/PC mikrofonu — lehim gerektirmez)
npm run relay -- --ip 192.168.1.50 --mic pc --platform youtube

# YouTube Live (ESP32-CAM 3.5mm analog ses girişi ile)
npm run relay -- --ip 192.168.1.50 --mic esp32 --platform youtube --key XXXX-XXXX-XXXX-XXXX

# Twitch / Kick / Facebook Live
npm run relay -- --ip 192.168.1.50 --mic pc --platform twitch --key live_xxxxxxxx
npm run relay -- --ip 192.168.1.50 --mic pc --platform kick --key sk_xxxxxxxx
npm run relay -- --ip 192.168.1.50 --mic pc --platform facebook --key FB-xxxxxxxx

# Özel RTMP sunucusu (veya OVMUX_RTMP_URL ortam değişkeni)
npm run relay -- --ip 192.168.1.50 --mic none --rtmp rtmp://sunucu/live/anahtar
```
> *(Gereksinim: `sudo apt install ffmpeg` · Opsiyonel bayraklar: `--mic esp32|pc|none`, `--mic-device`, `--fps 15`, `--bitrate 1200k`, `--port 80`, `--stream-port 81`, `--token`)*

---

## 7. MicroSD `/config.json` Şablonu ve Güvenlik

[`sdcard-template/config.json`](sdcard-template/config.json) şablonunu **FAT32** formatlı kartın ana dizinine `/config.json` olarak kaydedin:

```json
{
  "wifiSsid": "WIFI_AG_ADINIZ",
  "wifiPassword": "WIFI_SIFRENIZ",
  "apSsid": "OvMux-CAM",
  "apPassword": "DEGISTIRIN_GUCLU_SIFRE",
  "hostname": "OvMux",
  "frameSize": "VGA",
  "jpegQuality": 15,
  "audioSampleRate": 16000,
  "audioGain": 2,
  "autoRecord": false,
  "httpPort": 80,
  "apiToken": "GUCLU_RASTGELE_API_ANAHTARI",
  "maxUploadMb": 128
}
```
> - **SoftAP Yedek Modu:** WiFi bağlanamazsa cihaz otomatik olarak **`OvMux-CAM`** (`http://192.168.4.1/`) erişim noktası açar. `apPassword` en az 8 karakter olmalı ve varsayılan şifre değiştirilmelidir.
> - **API Token Koruması (`apiToken`):** Doluysa `/` dışındaki tüm uç noktalar (`:81/stream`, `/audio`, `/capture`, `/api/*`, `/sd/*`) `Authorization: Bearer <TOKEN>`, `X-API-Key: <TOKEN>` veya `?token=<TOKEN>` doğrulaması ister. Web paneli anahtarı yalnızca aktif sekmede (`sessionStorage`) saklar; boş (`""`) bırakılırsa kimlik doğrulaması devre dışıdır.
> - **Sınırlar:** `frameSize` (`QVGA` | `VGA` | `SVGA`), `jpegQuality` (`6`–`40`, düşük = yüksek kalite), `audioSampleRate` (`8000`–`22050`), `audioGain` (`1`–`8`), `maxUploadMb` (`1`–`1024`, varsayılan `128`).

---

## 8. HTTP & API Adresleri (`http://<ESP32_IP>`)

| Adres | Metod | İşlev |
| --- | --- | --- |
| `/` | `GET` | Web kontrol paneli (canlı izleme, kamera ayarları, API token girişi, SD kayıt/dosya paneli) |
| `:81/stream` | `GET` | Adanmış Core-1 canlı MJPEG video akışı (`:80/stream` 302 ile yönlendirir) |
| `/audio` | `GET` | Canlı WAV/PCM ses akışı (16 kHz, 16-bit mono; analog ses aktifse) |
| `/capture` | `GET` | Anlık JPEG fotoğraf (`?save=1` ile SD karta benzersiz `snap_XXXX.jpg` kaydeder) |
| `/api/status` | `GET` | JSON cihaz durumu (IP, FPS, SD, kayıt, izleyici, flaş, RAM/PSRAM) |
| `/api/camera` | `POST` | Canlı kamera ayarı (`?framesize=QVGA\|VGA\|SVGA&quality=6..40`) |
| `/api/record/start` | `POST` | SD karta benzersiz `.mjpeg` + `.wav` kaydı başlat |
| `/api/record/stop` | `POST` | SD kaydı durdur ve WAV başlığını kapat |
| `/api/flash` | `POST` | Flaş LED kontrolü (`?on=1` aç, `?on=0` kapat, parametresiz tersine çevir) |
| `/api/files` | `GET` | SD karttaki kayıtların JSON listesi (`?remount=1` ile kartı yeniden bağlar) |
| `/api/sd/upload?name=<dosya>` | `POST` | Birleşik `.mp4` vb. dosyayı akış halinde `/sdcard/recordings/` altına yükle (`maxUploadMb` sınırı; benzersiz ad) |
| `/sd/<dosya>` | `GET` | Kayıtlı fotoğraf/video/ses dosyasını indir / oynat |

> `apiToken` tanımlıysa `/` dışındaki tüm uç noktalar doğrulama ister (hatalı/eksik token → `401 Unauthorized`). Yanıtlar `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` ve `Referrer-Policy: no-referrer` başlıklarıyla gönderilir.

---

## 9. Hızlı Sorun Giderme

- **`Failed to connect` (Flash):** `IO0`–`GND` bağlı mı? `RST`'ye bastınız mı? Yeşil/Beyaz kabloları yer değiştirip deneyin.
- **Kart sürekli reset atıyor (Brownout):** USB-UART 5V çıkışı zayıf olabilir; kısa/kaliteli USB kablosu, güçlü USB portu veya harici 5V besleme kullanın.
- **SD kart görünmüyor:** Kart **FAT32** formatlı olmalı (exFAT desteklenmez). Web panelinden **Yenile** (`/api/files?remount=1`) ile yeniden bağlamayı deneyin.
- **Bluetooth kulaklık mikrofonundan ses gelmiyor:** Sistem ses ayarlarında kulaklık profilini `A2DP` (sadece dinleme) yerine **Hands-Free (`HFP`/`HSP`)** yapın ve `npm run record -- --list-mics` ile doğrulayın.
- **`401 Unauthorized` (API / Kayıt / Yayın):** Cihazda `apiToken` aktif. Komut satırında `export OVMUX_TOKEN="..."` ayarlayın veya web panelindeki API Token alanına anahtarınızı girin.
- **`413 Payload Too Large` / `409 Conflict` (SD Yükleme):** `413` için `config.json` içindeki `maxUploadMb` sınırını (varsayılan `128`) artırın veya `--crf` / `--bitrate` ile boyutu küçültün; `409` için önce aktif SD kaydını durdurun.
- **3.5mm analog ses gelmiyor / çok kısık:** Derlemede `ESP32CAM_ENABLE_ANALOG_AUDIO` aktif olmalı; `config.json` içindeki `"audioGain"` değerini `4`–`6` yapın ve `1.65V` bias noktasını multimetreyle ölçün.

---

## 10. Yasal Uyarılar ve Kullanım İzinleri (Türkiye)

- **Gizlilik ve Ses Kaydı (KVKK & TCK m. 133–134):** Görüntü ve ses kişisel veridir. Rızasız ses/görüntü kaydı ve gizli gözetim suçtur; güvenlik/izleme amaçlı kullanımlarda **sesi kapalı (`--mic none`)** tutun ve komşuların/3. kişilerin özel alanlarını çekmeyin.
- **Ortak Alan, İşyeri ve Yasak Bölgeler:** Apartman/site ortak alanlarında **Kat Malikleri Kurulu kararı** ve kamera uyarı levhası; işyerlerinde **KVKK aydınlatma yükümlülüğü** zorunludur. Tuvalet/soyunma odaları ve askerî/güvenlik bölgelerinde çekim yasaktır.
- **WiFi Frekansı ve Ticari Satış (BTK / CE RED):** 2.4 GHz WiFi bireysel/hobi kullanımında lisanssızdır (BTK izni gerekmez). Hazır ürün olarak ticari satışta **CE / RED** testleri, Uygunluk Beyanı (DoC) ve 7223 sayılı Kanun şartları zorunludur.
- **Canlı Yayın (RTÜK & Vergi):** Bireysel/amatör yayınlarda RTÜK lisansı gerekmez; düzenli yayın akışlı profesyonel kanallar 6112 sayılı Kanun kapsamına girebilir. Düzenli yayın gelirinde vergi yükümlülüklerine (ör. GVK mük. m. 20/B) ve telif kurallarına uyulmalıdır.
- **Ağ Güvenliği & Sorumluluk Reddi:** HTTP sunucusu şifresizdir; yalnızca güvenilir LAN'da güçlü `apiToken` ve `apPassword` ile kullanın, doğrudan internete açmayın. Ayrıntılar için [README.tr.md — Yasal Bilgilendirme](README.tr.md#yasal-bilgilendirme-ve-sorumluluk-reddi) bölümüne bakın *(genel bilgilendirmedir, hukuki danışmanlık değildir)*.
