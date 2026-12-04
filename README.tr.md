# OvMux

[![Lisans: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![Platform: ESP32-CAM](https://img.shields.io/badge/Platform-ESP32--CAM%20(AI--Thinker)-orange.svg)](#donanim-ve-pin-semasi)
[![Framework: ESP-IDF](https://img.shields.io/badge/Framework-ESP--IDF-red.svg)](#gereksinimler)

[English](README.md) | [Türkçe](README.tr.md) | [Hızlı Başvuru (Cheatsheet)](CHEATSHEET.md)

**OvMux**, **AI-Thinker ESP32-CAM** veya **Camera Module 2.1 (IMX219) takılı Raspberry Pi 4** üzerinden görüntü aktarır. Node.js ve FFmpeg yayın köprüsü, kamera görüntüsünü kulaklık mikrofonuyla birleştirip RTMP üzerinden H.264 ve AAC olarak yayınlayabilir ve eşzamanlı yerel MKV kaydı alabilir.

## Platform desteği ve GeaStack

| Platform | Çalışma ortamı ve özellikler |
| --- | --- |
| **ESP32-CAM** | GeaStack Embedded (`geatsc`), TypeScript kontrol kodunu ESP-IDF için C++’a derler. Cihaz yazılımı OV2640 akışı, web kontrol paneli, isteğe bağlı analog ses ve MicroSD kaydı sunar. `npm run record` birleşik MP4 dosyasını kameranın MicroSD kartına yükleyebilir. |
| **Raspberry Pi 4** | Ekransız Python sunucusu `rpicam-vid` ile 720p 15 fps MJPEG akışı, tarayıcı önizlemesi ve JPEG kare yakalama sunar. Mac, akışı RTMP’ye gönderebilir ve kendi diskine veya bağlı bir diske kaydedebilir. Yerel GeaStack Raspberry Pi OS uyarlaması bekliyor. |

Kurulum, SSH üzerinden önizleme, eşzamanlı yayın ve kayıt ile macOS Dikte kullanarak Türkçe kulaklık komutu provası için [Raspberry Pi kılavuzuna](raspberry-pi/README.md) bak.

![Raspberry Pi 4 + IMX219 Kamera Bağlantı ve Akış Şeması](docs/raspberry-pi-camera-cheatsheet.png)

Aşağıdaki donanım ve cihaz yazılımı adımları ESP32-CAM içindir.

![ESP32-CAM Bağlantı ve Hızlı Başvuru Şeması](docs/esp32cam-cheatsheet.png)

## Neden OvMux?

Klasik ESP32-CAM kartları düşük maliyetli olsa da tek başına ses kaydı, senkron `.mp4` üretimi veya YouTube/Twitch canlı yayını (RTMP) için ek kurulum gerektirir. **OvMux** bu boşluğu tek bir açık kaynaklı araç setinde kapatır:

- **Tak-Çalıştır & Lehimsiz:** Standart 4 kablolu USB-UART bağlantısıyla yükleyin; Bluetooth kulaklık mikrofonunuzu kullanarak hiç lehim yapmadan sesli `.mp4` kaydedin veya canlı yayın açın.
- **Tek Komutla Senkron Kayıt & Yayın:** `npm run record` ile video + sesi birleştirip doğrudan ESP32-CAM'in MicroSD kartına aktarın; `npm run relay` ile YouTube, Twitch, Kick veya özel RTMP sunucularına yayın yapın.
- **Tam Yerel Kontrol:** Dahili web paneli, 1-bit MicroSD kayıt, flaş LED kontrolü, SoftAP yedek modu (`OvMux-CAM`) ve opsiyonel `apiToken` korumasıyla yerel ağda güvenle çalışır.
- **Genişleyen Donanım Desteği:** Yeni kameralı kartlar (ESP32-S3, XIAO Sense, M5Stack, ESP-EYE vb.) için çoklu kart desteği yol haritası [Issue #1](https://github.com/mehmetfiskindal/ovmux/issues/1) üzerinden takip edilmektedir. Tanıtım metinleri: [TR](docs/PROMO.tr.md) · [EN](docs/PROMO.en.md).

## Özellikler

- **OV2640 Kamera (Yüksek FPS MJPEG)**: AI-Thinker ESP32-CAM pin düzeni, PSRAM çift tamponlu akış, adanmış Core-1 yayın sunucusu (`:81/stream`) ve anlık JPEG fotoğraf (`/capture`).
- **Dahili Web Kontrol Paneli (`/`)**: Canlı önizleme, anlık çözünürlük/JPEG kalite ayarı, flaş LED kontrolü, MicroSD kayıt başlat/durdur ve kayıtlı dosyaları listeleme/indirme.
- **MicroSD Kart (1-bit SDMMC)**:
  - Açılışta `/sdcard/config.json` dosyasından WiFi SSID/şifre ve çalışma ayarlarını okur (bulamazsa `192.168.4.1` adresinde `OvMux-CAM` SoftAP açar).
  - `/sdcard/recordings/` altına `.mjpeg` video, `.wav` ses, `.jpg` fotoğraf ve `npm run record` ile yüklenen birleşik `.mp4` kayıtlarını saklar.
  - 1-bit SDMMC modu sayesinde `GPIO 4` (Flaş LED) ve `GPIO 12/13` pinleri boşta kalır.
- **Bluetooth Mikrofonlu Sesli MP4 Kaydı & Otomatik SD Karta Yazma (`npm run record`)**: Bilgisayara bağlı Bluetooth kulaklık mikrofonu ile ESP32-CAM görüntüsünü gerçek zamanlı tek bir `.mp4` (H.264 + AAC) dosyasında birleştirir ve kayıt bitince WiFi üzerinden otomatik olarak ESP32-CAM'in MicroSD kartına (`/sdcard/recordings/`) yükler.
- **Popüler Platformlara RTMP Canlı Yayın (`npm run relay`)**: Klasik ESP32'de donanımsal H.264 kodlayıcı bulunmadığından, dahili FFmpeg köprüsü ESP32-CAM MJPEG akışını + sesi (PC/Bluetooth mikrofon veya ESP32 3.5mm girişi) gerçek zamanlı H.264 + AAC'ye çevirip doğrudan YouTube, Twitch, Kick, Facebook Live veya özel RTMP sunucularına gönderir.
- **Opsiyonel 3.5mm Analog Ses Girişi**: ESP32 **ADC1 continuous DMA** (`ADC1_CHANNEL_5` / `GPIO 33`, WiFi ile çakışmaz) üzerinden 16 kHz 16-bit mono PCM/WAV ses akışı (`/audio`) ve yazılımsal DC-offset temizleme.

## Donanım ve Pin Şeması

| Bileşen | Pinler | Not |
| --- | --- | --- |
| **OV2640 Kamera** | AI-Thinker standart pinleri | 80 MHz PSRAM aktif |
| **MicroSD (1-bit SDMMC)** | `CLK=14`, `CMD=15`, `D0=2` | FAT32 formatlı olmalı (exFAT desteklenmez) |
| **Flaş LED** | `GPIO 4` | Web arayüzü veya `/api/flash` ile kontrol edilir |
| **3.5mm Analog Ses (Opsiyonel)** | `GPIO 33` (`ADC1_CH5`) | 1.65V DC bias + 10uF kuplaj kondansatörü gerekir |
| **UART0 (Programlama/Log)** | `U0T=1`, `U0R=3` | Yüklerken `IO0` → `GND` bağlı olmalı |

### 3.5mm Analog Jack Bağlantısı (Opsiyonel)

Klasik ESP32'de **WiFi açıkken ADC2 pinleri çalışmaz**; bu yüzden ses girişi mutlaka bir **ADC1** pinine bağlanmalıdır (`GPIO 33`, AI-Thinker kartın arkasındaki kırmızı LED direncinin pedi).

> **Devre Uyarısı:** 3.5mm jack'tan gelen ses sinyali AC'dir (-V ile +V arası). ESP32 ADC pini yalnızca **0V – 3.3V** arası okur. Sesin kırpılmaması ve pinin zarar görmemesi için:
> - **Sleeve (GND)** → ESP32-CAM `GND`
> - **Tip (Sol/Mono Ses)** → `10uF` kuplaj kondansatörü → `GPIO 33`
> - `GPIO 33` pinine `3.3V` ve `GND` arasından iki adet `10kΩ` dirençle **1.65V DC bias** verin (yazılımdaki yüksek geçiren filtre 1.65V DC bileşeni otomatik temizler).

<details>
<summary>3.5mm Jack Bağlantı Şemasını Göster</summary>

![3.5mm Jack Bağlantı Şeması](docs/jack-3.5mm-wiring.jpg)

</details>

> **Not:** Varsayılan olarak dahili analog ADC ses pasiftir (`ESP32CAM_ENABLE_ANALOG_AUDIO` tanımlı değildir); böylece I2S0 tamamen kameraya ayrılır. Hem `npm run record` (birleşik `.mp4` → MicroSD) hem de `npm run relay` (RTMP canlı yayın) için `--mic pc` (bilgisayar/Bluetooth kulaklık mikrofonu) kullanılması önerilir.

## Gereksinimler

- **Node.js** 22.18+ ve **npm** (yerleşik TypeScript çalıştırma)
- **ESP-IDF** (v5.x / v6.x) ve ayarlı `IDF_PATH` ortam değişkeni
- **FFmpeg** (`npm run record` MP4 birleştirme ve `npm run relay` RTMP yayını için gereklidir): `sudo apt install ffmpeg`
- **USB-UART Adaptörü** (FTDI / CP2102 / ESP32-CAM-MB)

## Kurulum ve Derleme

```bash
git clone https://github.com/mehmetfiskindal/OvMux.git
cd OvMux
npm install

# 1. TypeScript tip kontrolü, Web UI başlık dosyası ve GeaStack C++ derlemesi
npm run check
npm run build:web
npm run compile:cpp

# 2. ESP32-CAM firmware derle (isteğe bağlı varsayılan WiFi bilgileriyle)
npm run build:firmware -- --ssid "WIFI_AG_ADINIZ" --pass "WIFI_SIFRENIZ"

# 3. USB-UART ile yükle ve seri portu izle
# Not: Yüklerken IO0 -> GND bağlı olmalı; yükleme bitince çıkarıp RST'ye basın
npm run flash
npm run monitor
```

Tek komutla derle + yükle + izle:

```bash
npm run run -- --ssid "WIFI_AG_ADINIZ" --pass "WIFI_SIFRENIZ"
```

## MicroSD Yapılandırması

[`sdcard-template/config.json`](sdcard-template/config.json) dosyasını **FAT32** formatlı MicroSD kartın ana dizinine `/config.json` olarak kopyalayıp kendi WiFi bilgilerinizi yazın:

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

WiFi bağlanamazsa cihaz otomatik olarak **`OvMux-CAM`** (`http://192.168.4.1/`) erişim noktası açar.

> **Güvenlik Önerisi:** `apiToken` alanına güçlü bir anahtar tanımladığınızda tüm API, canlı akış (`:81/stream`), ses (`/audio`) ve SD kart uç noktaları `Authorization: Bearer <TOKEN>` / `X-API-Key` doğrulaması ister; web paneli tarayıcıda anahtarı yalnızca oturum boyunca (`sessionStorage`) saklar. Komut satırı araçlarında anahtarı argüman yerine `OVMUX_TOKEN` (ve RTMP için `OVMUX_RTMP_KEY`) ortam değişkeniyle vermeniz önerilir:
> ```bash
> export OVMUX_TOKEN="GUCLU_RASTGELE_API_ANAHTARI"
> npm run record -- --ip 192.168.1.50
> ```

## Bluetooth Mikrofonla Birleşik MP4 Kaydı ve SD Karta Yazma

![ESP32-CAM + Bluetooth Mikrofon Kurulum Şeması](docs/esp32cam-bluetooth-cheatsheet.png)

ESP32-CAM görüntüsüyle (`:81/stream`) bilgisayara bağlı Bluetooth kulaklığın (örn. Nokia TWS-521) mikrofonunu tek bir senkron `.mp4` (`H.264 + AAC`, `faststart`) dosyasında birleştirip WiFi üzerinden otomatik olarak ESP32-CAM'deki MicroSD karta (`/sdcard/recordings/`) yazmak için:

```bash
# 1. Bağlı mikrofonları kontrol et (varsayılan mikrofon '*' ile gösterilir)
npm run record -- --list-mics

# 2. Kaydı başlat — MP4 başlığını düzgün kapatıp SD karta yüklemek için Ctrl+C basın
npm run record -- --ip 192.168.1.50

# Belirli süre (sn) kaydet ve otomatik SD karta yaz:
npm run record -- --ip 192.168.1.50 --duration 60

# Belirli bir Bluetooth mikrofonunu seç / SD'ye yazıldıktan sonra PC kopyasını sil:
npm run record -- --ip 192.168.1.50 --mic-device bluez_input.XX:XX:XX:XX:XX:XX --delete-local

# Yalnızca bilgisayara kaydet (SD karta yükleme):
npm run record -- --ip 192.168.1.50 --no-upload
```

> Yerel yedekler varsayılan olarak `recordings/` klasöründe saklanır ve yükleme hatasında (`--delete-local` verilmiş olsa bile) asla silinmez. Bluetooth kulaklık mikrofonunun aktif olması için sistem ses ayarlarında kulaklık profilinin **Hands-Free (`HFP`/`HSP`)** seçili olduğundan emin olun.

## YouTube / Twitch / Kick Canlı Yayın (RTMP)

Cihaz WiFi'ye bağlandıktan sonra `npm run monitor` çıktısından IP adresini alın (örn. `192.168.1.50`):

- **Web Kontrol Paneli:** `http://192.168.1.50/`
- **Bilgisayardaki / Bluetooth mikrofonları listeleme:**
  ```bash
  npm run relay -- --list-mics
  ```
- **YouTube Live yayını (PC / Bluetooth mikrofonu ile):**
  ```bash
  npm run relay -- --ip 192.168.1.50 --mic pc --platform youtube --key YAYIN_ANAHTARINIZ
  ```
- **ESP32-CAM 3.5mm analog ses girişi ile:**
  ```bash
  npm run relay -- --ip 192.168.1.50 --mic esp32 --platform youtube --key YAYIN_ANAHTARINIZ
  ```
- **Twitch / Kick / Özel RTMP sunucusu:**
  ```bash
  npm run relay -- --ip 192.168.1.50 --mic pc --platform twitch --key YAYIN_ANAHTARINIZ
  npm run relay -- --ip 192.168.1.50 --mic pc --platform kick --key YAYIN_ANAHTARINIZ
  npm run relay -- --ip 192.168.1.50 --mic none --rtmp rtmp://sunucu/live/anahtar
  ```

## HTTP & API Adresleri

Bu uç noktalar ESP32-CAM cihaz yazılımına aittir. Raspberry Pi sunucusu kendi döngü arayüzünde `/`, `/stream`, `/capture` ve `/api/status` uç noktalarını sunar.

| Adres | Metod | İşlev |
| --- | --- | --- |
| `/` | `GET` | Web kontrol paneli (canlı izleme, kamera ayarları, SD kayıtları) |
| `:81/stream` | `GET` | Adanmış Core-1 canlı MJPEG video akışı (`:80/stream` buraya yönlendirir) |
| `/audio` | `GET` | Canlı 16 kHz 16-bit mono WAV/PCM ses akışı |
| `/capture` | `GET` | Anlık JPEG fotoğraf (`?save=1` ile SD karta da kaydeder) |
| `/api/status` | `GET` | JSON cihaz durumu (IP, FPS, SD, kayıt, RAM/PSRAM) |
| `/api/camera` | `POST` | Canlı kamera ayarı (`?framesize=VGA&quality=15`) |
| `/api/record/start` | `POST` | MicroSD karta `.mjpeg` + `.wav` kaydı başlat |
| `/api/record/stop` | `POST` | Kaydı durdur ve WAV başlığını kapat |
| `/api/flash?on=1` | `POST` | Flaş LED kontrolü (`on=1` / `on=0`) |
| `/api/files` | `GET` | SD karttaki kayıtların JSON listesi (`?remount=1` kartı yeniden bağlar) |
| `/api/sd/upload?name=<dosya>` | `POST` | Birleşik `.mp4` vb. dosyayı akış halinde MicroSD karta (`/sdcard/recordings/`) yükle |
| `/sd/<dosya>` | `GET` | Kayıtlı dosyayı MicroSD karttan indir / oynat |

## Sorun Giderme

- **`Failed to connect` (Flash):** `IO0`–`GND` bağlı olduğundan emin olun, `RST` tuşuna basın ve `TXD`/`RXD` kablolarının ters olmadığını kontrol edin.
- **Kart sürekli reset atıyor (Brownout):** USB-UART 5V çıkışı WiFi başlangıcında yetersiz kalabilir; daha kaliteli USB kablosu/portu veya harici 5V besleme kullanın.
- **MicroSD görünmüyor:** Kartın **FAT32** formatlı olduğundan emin olun (exFAT desteklenmez).
- **Bluetooth kulaklık mikrofonundan ses gelmiyor:** Sistem ses ayarlarında kulaklık profilini `A2DP` (sadece dinleme) yerine **Hands-Free (`HFP`/`HSP`)** yapın ve `npm run record -- --list-mics` ile aktif mikrofonu doğrulayın.
- **`401 Unauthorized` / `413 Payload Too Large`:** Cihazda `apiToken` tanımlıysa komut satırında `OVMUX_TOKEN` ortam değişkenini ayarlayın veya web paneline anahtarınızı girin. `413` hatasında `/config.json` içindeki `maxUploadMb` sınırını (varsayılan `128`, maks. `1024`) artırın ya da `--crf` / `--bitrate` ile boyutu küçültün.

## Yasal Bilgilendirme ve Sorumluluk Reddi

> *Aşağıdaki uyarılar genel bilgilendirme amaçlıdır ve resmî hukuki danışmanlık (mütalaa) yerine geçmez.*

- **Gizlilik, Kişisel Veriler ve Ses Kaydı (KVKK & TCK m. 132–134):** Görüntü ve ses kayıtları **6698 sayılı KVKK** kapsamında kişisel veridir. İşyeri ve ortak alanlarda **aydınlatma yükümlülüğü** (görünür uyarı levhası + aydınlatma metni + saklama/imha politikası) ve apartman/site ortak alanlarında **Kat Malikleri Kurulu kararı** gerekir. **TCK m. 133** (aleni olmayan konuşmaların rızasız dinlenmesi/kaydı) ve **TCK m. 134** (özel hayatın gizliliğini ihlal) uyarınca izinsiz ses ve görüntü kaydı suç teşkil eder; güvenlik/izleme amaçlı kullanımlarda **ses kaydını kapalı (`--mic none`)** tutun. Kamera açısı komşuların veya üçüncü kişilerin özel alanlarını görmemeli; tuvalet/soyunma odası gibi mahrem alanlarda, askerî/güvenlik yasak bölgelerinde veya gizli gözetim amacıyla **kullanılmamalıdır**.
- **Frekans Kullanımı ve Ticari Satış (BTK & CE / RED):** ESP32'nin kullandığı 2.4 GHz WiFi/Bluetooth bandı, bireysel/hobi/Ar-Ge kullanımında BTK **Frekans Tahsisinden Muaf Telsiz Cihaz ve Sistemleri (FTM)** yönetmeliği kapsamında lisanssızdır (BTK izni/ruhsatı gerekmez). Ancak donanımın hazır ürün olarak ticari satışı veya piyasaya arzı; **Telsiz Ekipmanları Yönetmeliği (CE / RED)**, EMC/LVD/RF test raporları, AB Uygunluk Beyanı (DoC), Türkçe kullanım kılavuzu ve **7223 sayılı Ürün Güvenliği ve Teknik Düzenlemeler Kanunu** şartlarına tabidir.
- **Ağ Güvenliği:** Dahili HTTP sunucusu (`/`, `:81/stream`, `/audio`, `/api/*`, `/sd/*`) şifresiz HTTP üzerinden çalışır (isteğe bağlı `apiToken` doğrulaması boş bırakıldığında kapalıdır) ve yalnızca **güvenilir yerel ağ (LAN)** kullanımı içindir. Güçlü bir `apiToken` ve `apPassword` belirleyin; cihazı VPN veya HTTPS ters vekil (reverse proxy) olmadan doğrudan internete açmayın.
- **Canlı Yayın, RTÜK, Vergi ve Telif Hakları:** `npm run relay` ile YouTube, Twitch, Kick, Facebook Live veya özel sunuculara yayın yaparken platform kullanım koşullarına, telif haklarına ve yayına giren kişilerin açık rızasına uymak kullanıcının sorumluluğundadır. Bireysel/amatör canlı yayınlar için RTÜK lisansı gerekmez; ancak düzenli yayın akışına sahip profesyonel/kurumsal medya kanalları **6112 sayılı Kanun m. 29/A** kapsamına girebilir. Yayınlardan düzenli gelir elde ediliyorsa ilgili vergi yükümlülüklerinin (ör. GVK mükerrer m. 20/B sosyal içerik üreticiliği istisnası) yerine getirilmesi gerekir. Adı geçen tüm üçüncü taraf marka ve ürün isimleri ilgili sahiplerine aittir.
- **Donanım Güvenliği ve Garanti Reddi:** Harici 5V besleme veya opsiyonel 3.5mm analog devre bağlantıları tamamen kullanıcının kendi sorumluluğundadır. **GPL-3.0** lisansı uyarınca bu yazılım **"OLDUĞU GİBİ" (AS IS)** ve hiçbir garanti verilmeksizin sunulur; donanım hasarı, veri kaybı veya hukuka aykırı kullanımdan geliştirici ve katkıda bulunanlar sorumlu tutulamaz.

## Lisans

Bu proje **GNU General Public License v3.0** ile lisanslanmıştır — ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.
