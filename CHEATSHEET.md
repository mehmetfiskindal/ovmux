# AirMux — ESP32-CAM (ESP-32S) Hızlı Başvuru (Cheatsheet)

## 1. USB-UART (4 Kablo) Programlama Bağlantısı

| USB-UART Kablo | ESP32-CAM Pini | Not |
| --- | --- | --- |
| **Kırmızı (5V)** | `5V` | 3.3V değil, 5V pini kullanın |
| **Siyah (GND)** | `GND` | `5V` pininin hemen altı |
| **Yeşil (TXD)** | `U0R` | Bağlanmazsa Beyaz ile yer değiştirin |
| **Beyaz (RXD)** | `U0T` | Bağlanmazsa Yeşil ile yer değiştirin |
| **Jumper (Sadece yüklerken)** | `IO0` ↔ `GND` | Yüklemeden önce tak + RST; yükleme bitince çıkar + RST |

---

## 2. 3.5mm Kesik Kablo & 1.65V DC Bias Lehimleme

| 3.5mm Kablo Teli | Bağlantı |
| --- | --- |
| **Çıplak bakır / Siyah (Sleeve)** | `GND` |
| **Beyaz / Yeşil / Mavi (Tip - Ses)** | `10uF` kondansatör → `GPIO 33` (1.65V bias noktası) |
| **Kırmızı (Ring - Sağ)** | Boşta (izole bantla kapatın) |

```text
3.3V ──[10kΩ]──┬──► GPIO 33 (Kırmızı LED pedi / ADC1_CH5)
               │
Ses ──[10uF]───┘
               │
GND ───[10kΩ]──┴──► GND
```
> **Emaye tel ipucu:** İnce kulaklık teli lehim tutmuyorsa ucunu 1 saniye çakmakla yakıp temizleyin.

---

## 3. ESP32-CAM (AI-Thinker) Pin Özeti

| Görev | Pinler |
| --- | --- |
| **MicroSD (1-bit SDMMC)** | `CLK=14`, `CMD=15`, `D0=2` |
| **Flaş LED** | `GPIO 4` |
| **3.5mm Ses (ADC1_CH5)** | `GPIO 33` (WiFi ile çakışmaz) |
| **UART0 (Programlama/Log)** | `U0T=1`, `U0R=3` |
| **Boot / Flash Modu** | `GPIO 0` → `GND` |
| **OV2640 Kamera** | `PWDN=32`, `XCLK=0`, `SIOD=26`, `SIOC=27`, `Y2..Y9=5,18,19,21,36,39,34,35`, `VSYNC=25`, `HREF=23`, `PCLK=22` |

---

## 4. Terminal Komutları (`~/airmux`)

```bash
# TypeScript tip kontrolü
npm run check

# GeaStack (geatsc) -> C++ derlemesi
npm run compile:cpp

# Tam ESP32-CAM firmware derlemesi (.bin)
npm run build:firmware

# Karta yükleme (IO0-GND köprüsü takılı + RST)
npm run flash

# Seri port logları ve IP adresi (IO0-GND çıkarılmış + RST)
npm run monitor

# Tek komutla derle + yükle + izle
npm run run
```

---

## 5. Bluetooth Mikrofonla Birleşik MP4 Kaydı (SD Karta Otomatik Yazma)

```bash
# Bluetooth kulaklik mikrofonu + ESP32-CAM -> tek MP4 (Ctrl+C ile durdurur ve SD karta yukler)
npm run record -- --ip 192.168.1.50

# 60 saniye kaydet ve otomatik SD karta yaz
npm run record -- --ip 192.168.1.50 --duration 60

# Belirli BT mikrofonu sec + SD yukleme bitince PC kopyasini sil
npm run record -- --ip 192.168.1.50 --mic-device bluez_input.XX:XX:XX:XX:XX:XX --delete-local

# Sadece PC'ye kaydet (SD karta yukleme)
npm run record -- --ip 192.168.1.50 --no-upload
```

---

## 6. Popüler Platformlara Canlı Yayın (RTMP Köprüsü)

```bash
# Bluetooth kulaklik (orn. Nokia TWS-521 bilgisayara bagli — lehim gerektirmez!)
npm run relay -- --ip 192.168.1.50 --mic pc --platform youtube --key XXXX-XXXX-XXXX-XXXX

# Bilgisayardaki mikrofonlari listeleme (Nokia TWS-521 adini gormek icin)
npm run relay -- --list-mics

# ESP32-CAM 3.5mm analog jack ile YouTube Live
npm run relay -- --ip 192.168.1.50 --mic esp32 --platform youtube --key XXXX-XXXX-XXXX-XXXX

# Twitch / Kick
npm run relay -- --ip 192.168.1.50 --mic pc --platform twitch --key live_xxxxxxxx
npm run relay -- --ip 192.168.1.50 --mic pc --platform kick --key sk_xxxxxxxx
```
*(Gereksinim: `sudo apt install ffmpeg`)*

---

## 7. MicroSD `/config.json` Şablonu

FAT32 formatlı kartın ana dizinine kaydedin:

```json
{
  "wifiSsid": "WIFI_AG_ADINIZ",
  "wifiPassword": "WIFI_SIFRENIZ",
  "apSsid": "AIRMUX-CAM",
  "apPassword": "geastack123",
  "hostname": "airmux",
  "frameSize": "VGA",
  "jpegQuality": 12,
  "audioSampleRate": 16000,
  "audioGain": 2,
  "autoRecord": false,
  "httpPort": 80
}
```
> WiFi bağlanamazsa cihaz otomatik olarak **`AIRMUX-CAM`** (`192.168.4.1`) erişim noktası açar.

---

## 8. HTTP & API Adresleri (`http://<ESP32_IP>`)

| Adres | Metod | İşlev |
| --- | --- | --- |
| `/` | `GET` | Canlı izleme, FPS/çözünürlük/kalite kontrolü, SD kayıt ve dosya indirme paneli |
| `:81/stream` | `GET` | Adanmış Core-1 canlı MJPEG video akışı (`:80/stream` otomatik yönlendirir) |
| `/audio` | `GET` | Canlı WAV/PCM ses akışı (16 kHz, 16-bit mono) |
| `/capture` | `GET` | Anlık JPEG fotoğraf (`?save=1` ile SD'ye kaydeder) |
| `/api/status` | `GET` | JSON cihaz durumu (IP, FPS, SD, kayıt, RAM/PSRAM) |
| `/api/camera` | `POST` | Canlı kamera ayarı (`?framesize=VGA&quality=15`) |
| `/api/record/start` | `POST` | SD karta `.mjpeg` + `.wav` kaydı başlat |
| `/api/record/stop` | `POST` | SD kaydı durdur ve WAV başlığını kapat |
| `/api/flash?on=1` | `POST` | Flaş LED aç (`on=0` kapat) |
| `/api/files` | `GET` | SD karttaki kayıtların JSON listesi (`?remount=1` ile kartı yeniden bağlar) |
| `/api/sd/upload?name=<dosya>` | `POST` | Birleşik `.mp4` dosyasını akış halinde SD karta (`/sdcard/recordings/`) yükle |
| `/sd/<dosya>` | `GET` | Kayıtlı fotoğraf/video/ses dosyasını indir / oynat |

---

## 9. Hızlı Sorun Giderme

- **`Failed to connect` (Flash):** `IO0`–`GND` bağlı mı? RST'ye bastınız mı? Yeşil/Beyaz kabloları yer değiştirip deneyin.
- **Kart sürekli reset atıyor (Brownout):** USB-UART 5V çıkışı zayıf olabilir; kaliteli USB portu veya harici 5V besleme kullanın.
- **SD kart görünmüyor:** Kart **FAT32** formatlı olmalı (exFAT desteklenmez).
- **Ses gelmiyor / çok kısık:** `config.json` içindeki `"audioGain"` değerini `4`–`6` yapın ve `1.65V` bias noktasını multimetreyle ölçün.

---

> **Yasal Uyarı:** Görüntü ve ses kaydı/yayını KVKK, TCK ve yerel gizlilik yasalarına tabidir; izinsiz veya gizli kayıt için kullanmayın. Cihaz yalnızca güvenilir yerel ağ (LAN) için tasarlanmıştır. Ayrıntılar için [README.tr.md — Yasal Bilgilendirme](README.tr.md#yasal-bilgilendirme-ve-sorumluluk-reddi) bölümüne bakın.
