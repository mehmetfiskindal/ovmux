# OvMux — Tanıtım ve Paylaşım Metinleri (TR)

> **Proje:** [https://github.com/mehmetfiskindal/ovmux](https://github.com/mehmetfiskindal/ovmux)  
> **Çoklu Kart Desteği (Yol Haritası):** [Issue #1](https://github.com/mehmetfiskindal/ovmux/issues/1)  
> **Lisans:** GPL-3.0

---

## 1. Kısa Özet (Tek Paragraf)

**OvMux**, uygun maliyetli **AI-Thinker ESP32-CAM (ESP-32S)** kartını **GeaStack Embedded** (`geatsc`) ve **ESP-IDF** ile yüksek FPS canlı video yayını, lehimsiz Bluetooth mikrofonlu senkron `.mp4` kaydı (otomatik MicroSD yükleme) ve YouTube/Twitch/Kick/Facebook **RTMP canlı yayın** istasyonuna dönüştüren açık kaynaklı bir gömülü yazılım ve CLI araç setidir.

---

## 2. Öne Çıkan Özellikler

- **Yüksek FPS MJPEG Canlı Akış:** PSRAM çift tamponlama ve adanmış Core-1 akış sunucusu (`:81/stream`) ile akıcı görüntü.
- **Lehimsiz Bluetooth Mikrofon + Otomatik SD Kayıt (`npm run record`):** PC'ye bağlı Bluetooth kulaklık mikrofonu (`HFP/HSP`) ile ESP32-CAM görüntüsünü gerçek zamanlı **H.264 + AAC `.mp4`** olarak birleştirir ve WiFi üzerinden otomatik olarak ESP32-CAM'deki MicroSD karta (`/sdcard/recordings/`) yazar.
- **Tek Komutla RTMP Canlı Yayın (`npm run relay`):** FFmpeg tabanlı köprü ile YouTube Live, Twitch, Kick, Facebook Live veya özel RTMP sunucularına canlı yayın.
- **Opsiyonel 3.5mm Analog Ses Girişi:** WiFi ile çakışmayan `ADC1` (`GPIO 33`) üzerinden 16 kHz 16-bit mono PCM/WAV ses yakalama ve yazılımsal DC-offset temizleme.
- **Dahili Web Kontrol Paneli & Güvenlik:** Tarayıcıdan canlı izleme, çözünürlük/kalite ayarı, flaş LED, SD dosya yöneticisi, SoftAP yedek modu (`OvMux-CAM`) ve opsiyonel `apiToken` kimlik doğrulaması.

---

## 3. LinkedIn / Blog Paylaşım Metni

```text
OvMux: Uygun Maliyetli ESP32-CAM'i Canlı Yayın ve Sesli MP4 Kayıt İstasyonuna Dönüştürün!

GeaStack Embedded (geatsc) ve ESP-IDF kullanarak geliştirdiğim açık kaynaklı OvMux projesini paylaştım.

Klasik ESP32-CAM kartları ekonomik olsa da tek başına ses kaydı, senkron .mp4 üretimi veya YouTube/Twitch canlı yayını (RTMP) için ek kurulum gerektiriyor. OvMux bu süreci tek bir açık kaynaklı araç setinde birleştiriyor:

• Yüksek FPS MJPEG Canlı Akış: Adanmış Core-1 yayın sunucusu (:81/stream) ve dahili web kontrol paneli.
• Lehimsiz Bluetooth Mikrofon + Otomatik SD Kayıt: Bilgisayara bağlı Bluetooth kulaklık mikrofonuyla ESP32-CAM görüntüsünü gerçek zamanlı H.264 + AAC .mp4 olarak birleştirir ve WiFi üzerinden otomatik olarak ESP32-CAM'in MicroSD kartına yazar (npm run record).
• Popüler Platformlara RTMP Canlı Yayın: Dahili FFmpeg köprüsü ile YouTube Live, Twitch, Kick ve Facebook Live'a tek komutla yayın (npm run relay).
• Opsiyonel 3.5mm Analog Ses: WiFi ile çakışmayan ADC1 (GPIO 33) girişi ve yazılımsal DC-offset filtresi.
• Güvenlik Odaklı Yerel Ağ Mimarisi: Opsiyonel API Token doğrulaması, yükleme boyutu sınırları ve şeffaf kurulum şemaları.

Çoklu Kart Desteği (Katkıya Açık):
XIAO ESP32S3 Sense, Freenove ESP32-S3 CAM, M5Stack Camera, ESP-EYE gibi diğer kameralı kartlar için çoklu kart desteği yol haritasını açtık. Katkıda bulunmak veya kart önermek için Issue #1'e göz atabilirsiniz!

GitHub: https://github.com/mehmetfiskindal/ovmux
Çoklu Kart Desteği: https://github.com/mehmetfiskindal/ovmux/issues/1

#ESP32 #ESP32CAM #ESPIDF #OpenSource #IoT #Embedded #FFmpeg #GeaStack
```

---

## 4. X (Twitter) Paylaşım Metni

```text
5 dolarlık ESP32-CAM'i lehimsiz Bluetooth mikrofonlu MP4 kayıt + YouTube/Twitch canlı yayın kamerasına dönüştüren açık kaynaklı OvMux yayında!

• Core-1 MJPEG akış + Web paneli
• BT kulaklık + video → senkron .mp4 → otomatik MicroSD yükleme
• Tek komutla RTMP canlı yayın (FFmpeg)
• Çoklu kart desteği için katkılara açık (Issue #1)

GitHub: https://github.com/mehmetfiskindal/ovmux
#ESP32 #ESP32CAM #OpenSource #IoT #Embedded
```

---

## 5. YouTube / Demo Video Açıklaması

```text
OvMux — ESP32-CAM (AI-Thinker) WiFi Video & Bluetooth Mikrofonlu MP4 Kayıt / RTMP Canlı Yayın

Bu projede AI-Thinker ESP32-CAM (ESP-32S) kartını GeaStack Embedded ve ESP-IDF kullanarak yüksek FPS canlı yayın ve sesli MP4 kayıt istasyonuna dönüştürüyoruz.

Bağlantılar:
• GitHub Deposu: https://github.com/mehmetfiskindal/ovmux
• Türkçe Dokümantasyon: https://github.com/mehmetfiskindal/ovmux/blob/main/README.tr.md
• Hızlı Başvuru (Cheatsheet): https://github.com/mehmetfiskindal/ovmux/blob/main/CHEATSHEET.md
• Bluetooth Kurulum Şeması: https://github.com/mehmetfiskindal/ovmux/blob/main/docs/esp32cam-bluetooth-cheatsheet.png
• Diğer Kameralı Kartlar İçin Destek Talebi: https://github.com/mehmetfiskindal/ovmux/issues/1

Lisans: GNU GPL v3.0
```
