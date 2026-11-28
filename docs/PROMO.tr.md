# OvMux — Tanıtım ve Paylaşım Metinleri (TR)

> **Proje:** [https://github.com/mehmetfiskindal/ovmux](https://github.com/mehmetfiskindal/ovmux)  
> **Çoklu Kart Desteği (Yol Haritası):** [Issue #1](https://github.com/mehmetfiskindal/ovmux/issues/1)  
> **Lisans:** GPL-3.0

---

## 1. Kısa Özet (Tek Paragraf)

**OvMux**, uygun maliyetli **AI-Thinker ESP32-CAM (ESP-32S)** kartını **TypeScript**, **GeaStack Embedded** (`geatsc`) ve **ESP-IDF** ile yüksek FPS canlı video yayını, lehimsiz Bluetooth mikrofonlu senkron `.mp4` kaydı (otomatik MicroSD yükleme) ve YouTube/Twitch/Kick/Facebook **RTMP canlı yayın** istasyonuna dönüştüren açık kaynaklı bir gömülü yazılım ve CLI araç setidir.

---

## 2. Öne Çıkan Özellikler

- **TypeScript + GeaStack + `geatsc` (Native C++'a AOT Derleme):** Firmware uygulama mantığı, dahili web paneli ve Node.js CLI/test araçlarının tamamı tip güvenli **TypeScript** ile yazılmıştır. `geatsc`, TypeScript giriş noktasını doğrudan ESP-IDF için native C++'a derleyerek **sıfır JS VM yükü** ile RAM ve CPU'yu gerçek zamanlı video/ses akışına ayırır.
- **Yüksek FPS MJPEG Canlı Akış:** PSRAM çift tamponlama ve adanmış Core-1 akış sunucusu (`:81/stream`) ile akıcı görüntü.
- **Lehimsiz Bluetooth Mikrofon + Otomatik SD Kayıt (`npm run record`):** PC'ye bağlı Bluetooth kulaklık mikrofonu (`HFP/HSP`) ile ESP32-CAM görüntüsünü gerçek zamanlı **H.264 + AAC `.mp4`** olarak birleştirir ve WiFi üzerinden otomatik olarak ESP32-CAM'deki MicroSD karta (`/sdcard/recordings/`) yazar.
- **Tek Komutla RTMP Canlı Yayın (`npm run relay`):** FFmpeg tabanlı köprü ile YouTube Live, Twitch, Kick, Facebook Live veya özel RTMP sunucularına canlı yayın.
- **Opsiyonel 3.5mm Analog Ses Girişi:** WiFi ile çakışmayan `ADC1` (`GPIO 33`) üzerinden 16 kHz 16-bit mono PCM/WAV ses yakalama ve yazılımsal DC-offset temizleme.
- **Dahili Web Kontrol Paneli & Güvenlik:** Tarayıcıdan canlı izleme, çözünürlük/kalite ayarı, flaş LED, SD dosya yöneticisi, SoftAP yedek modu (`OvMux-CAM`) ve opsiyonel `apiToken` kimlik doğrulaması.

---

## 3. Neden TypeScript + GeaStack + `geatsc`?

Gömülü kamera projelerinde genellikle ham C/C++ firmware, dağınık shell betikleri ve tipsiz frontend kodları arasında bölünme yaşanır. OvMux, **TypeScript**, **GeaStack Embedded** ve **`geatsc`** kullanarak donanım performansından ödün vermeden tüm yığını tek çatı altında birleştirir:

- **ESP32 Üzerinde Sıfır VM Yükü (`geatsc` AOT Derleme):** MicroPython veya gömülü JS motorlarından (JerryScript/QuickJS) farklı olarak `geatsc`, `src/index.ts` dosyasını derleme zamanında doğrudan native C++ koduna (`--target cpp`) dönüştürür ve ESP-IDF ile bağlar. OV2640 kareleri ve WiFi akışı çalışırken kritik olan PSRAM ve CPU bütçesi korunur.
- **Flash Öncesi Uçtan Uca Tip Güvenliği:** Tek bir `npm run check` komutu firmware mantığını (`tsconfig.json`), Node.js CLI/derleme betiklerini (`tsconfig.node.json`) ve tarayıcı panelini (`tsconfig.web.json`) milisaniyeler içinde doğrular; yapılandırma, pin ve API hataları uzun firmware derleme/flash döngüsünden önce yakalanır.
- **Temiz Hibrit Mimari (GeaStack `gea` Manifest):** Üst seviye uygulama akışı, GPIO kontrolü (`@geastack/core`) ve cihaz yapılandırması okunaklı TypeScript'te kalırken, performans kritik sürücüler (`native/esp32cam_*.cpp`: OV2640, ADC1 DMA, SD_MMC, Core-1 HTTP akışı) native C++ olarak `package.json` üzerinden bildirimsel biçimde bağlanır.
- **Firmware, Web Arayüzü ve CLI İçin Tek Dil:** Katkıda bulunanlar cihaz uygulaması (`src/`), dahili web paneli (`web/app.ts`), FFmpeg kayıt/RTMP araçları (`scripts/`) ve testler (`tests/`) boyunca yalnızca TypeScript ile çalışabilir.

---

## 4. LinkedIn / Blog Paylaşım Metni

```text
OvMux: Uygun Maliyetli ESP32-CAM'i Canlı Yayın ve Sesli MP4 Kayıt İstasyonuna Dönüştürün!

TypeScript, GeaStack Embedded (geatsc) ve ESP-IDF kullanarak geliştirdiğim açık kaynaklı OvMux projesini paylaştım.

Klasik ESP32-CAM kartları ekonomik olsa da tek başına ses kaydı, senkron .mp4 üretimi veya YouTube/Twitch canlı yayını (RTMP) için ek kurulum gerektiriyor. OvMux bu süreci tek bir açık kaynaklı araç setinde birleştiriyor:

• Native C++'a Derlenen TypeScript (GeaStack & geatsc): Firmware mantığı, dahili web paneli ve CLI araçları tek bir tip güvenli dilde yazıldı. geatsc, TypeScript'i doğrudan ESP-IDF için native C++'a derleyerek JS VM yükü oluşturmaz; hatalar flash öncesinde tsc ile yakalanır.
• Yüksek FPS MJPEG Canlı Akış: Adanmış Core-1 yayın sunucusu (:81/stream) ve dahili web kontrol paneli.
• Lehimsiz Bluetooth Mikrofon + Otomatik SD Kayıt: Bilgisayara bağlı Bluetooth kulaklık mikrofonuyla ESP32-CAM görüntüsünü gerçek zamanlı H.264 + AAC .mp4 olarak birleştirir ve WiFi üzerinden otomatik olarak ESP32-CAM'in MicroSD kartına yazar (npm run record).
• Popüler Platformlara RTMP Canlı Yayın: Dahili FFmpeg köprüsü ile YouTube Live, Twitch, Kick ve Facebook Live'a tek komutla yayın (npm run relay).
• Opsiyonel 3.5mm Analog Ses: WiFi ile çakışmayan ADC1 (GPIO 33) girişi ve yazılımsal DC-offset filtresi.
• Güvenlik Odaklı Yerel Ağ Mimarisi: Opsiyonel API Token doğrulaması, yükleme boyutu sınırları ve şeffaf kurulum şemaları.

Çoklu Kart Desteği (Katkıya Açık):
XIAO ESP32S3 Sense, Freenove ESP32-S3 CAM, M5Stack Camera, ESP-EYE gibi diğer kameralı kartlar için çoklu kart desteği yol haritasını açtık. Katkıda bulunmak veya kart önermek için Issue #1'e göz atabilirsiniz!

GitHub: https://github.com/mehmetfiskindal/ovmux
Çoklu Kart Desteği: https://github.com/mehmetfiskindal/ovmux/issues/1

#ESP32 #ESP32CAM #ESPIDF #TypeScript #GeaStack #OpenSource #IoT #Embedded #FFmpeg
```

---

## 5. X (Twitter) Paylaşım Metni

```text
5 dolarlık ESP32-CAM'i lehimsiz Bluetooth mikrofonlu MP4 kayıt + YouTube/Twitch canlı yayın kamerasına dönüştüren açık kaynaklı OvMux yayında! (TypeScript + GeaStack/geatsc + ESP-IDF)

• geatsc ile native C++'a derlenen TypeScript (sıfır JS VM yükü)
• Core-1 MJPEG akış + Web paneli
• BT kulaklık + video → senkron .mp4 → otomatik MicroSD yükleme
• Tek komutla RTMP canlı yayın (FFmpeg)
• Çoklu kart desteği için katkılara açık (Issue #1)

GitHub: https://github.com/mehmetfiskindal/ovmux
#ESP32 #ESP32CAM #TypeScript #GeaStack #OpenSource #IoT #Embedded
```

---

## 6. YouTube / Demo Video Açıklaması

```text
OvMux — ESP32-CAM (AI-Thinker) WiFi Video & Bluetooth Mikrofonlu MP4 Kayıt / RTMP Canlı Yayın

Bu projede AI-Thinker ESP32-CAM (ESP-32S) kartını TypeScript, GeaStack Embedded (geatsc — native C++ derleme) ve ESP-IDF kullanarak yüksek FPS canlı yayın ve sesli MP4 kayıt istasyonuna dönüştürüyoruz.

Bağlantılar:
• GitHub Deposu: https://github.com/mehmetfiskindal/ovmux
• Türkçe Dokümantasyon: https://github.com/mehmetfiskindal/ovmux/blob/main/README.tr.md
• Hızlı Başvuru (Cheatsheet): https://github.com/mehmetfiskindal/ovmux/blob/main/CHEATSHEET.md
• Bluetooth Kurulum Şeması: https://github.com/mehmetfiskindal/ovmux/blob/main/docs/esp32cam-bluetooth-cheatsheet.png
• Diğer Kameralı Kartlar İçin Destek Talebi: https://github.com/mehmetfiskindal/ovmux/issues/1

Lisans: GNU GPL v3.0
```
