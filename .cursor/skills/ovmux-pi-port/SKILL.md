---
name: ovmux-pi-port
description: Port, build, and verify OvMux on Raspberry Pi 4 with GeaStack and the CSI IMX219 camera. Use when adding a Raspberry Pi OS target, integrating libcamera, or deploying the Linux build over SSH.
disable-model-invocation: true
---

# OvMux GeaStack Raspberry Pi uyarlaması

1. `package.json`, `src/index.ts`, `src/native.d.ts`, `native/esp32cam_*` ve `web/app.ts` üzerinden yapılandırma, kamera, kayıt ve HTTP sözleşmelerini incele. Mevcut üretici ESP-IDF’ye bağlı. Ortak denetim ve yapılandırma mantığını yeniden kullan, platform kaynaklarını ilgili hedefle eşleştir.
2. Kurulu GeaStack CLI’ın Raspberry Pi OS desteğini `node_modules/@geastack/cli/docs/LINUX-NATIVE-DEPLOYMENT.md` ve CLI yardımı üzerinden doğrula. `linux-native` dağıtım yolunun oturum ve SDL gereksinimlerini OvMux’un ekransız çalışma ihtiyacına göre değerlendir. Derleme ve dağıtımın ayrı doğrulama adımları olduğunu göz önünde bulundur.
3. [Kamera becerisi](../ovmux-pi-camera/SKILL.md) ile gerçek sensör ve çekimi doğrula. Pi kamera katmanını libcamera tabanlı kur. Kamera çözünürlüğü ve JPEG kalite ayarlarını, akış zamanlamasını ve kamera kaynaklarının bırakılmasını gerçek cihazda dene.
4. Pi hedefinde `/capture`, MJPEG `/stream`, durum API’si ve web önizlemesini gerçek istemciyle doğrula. Kayıt ve ses kapsamdaysa dosya oluşturma, oynatma ve durdurmayı ayrıca doğrula. ESP32 tarafının mevcut derleme ve test girişlerini koru.
5. Derleme, Pi üzerinde süreç başlatma ve gerçek kamera akışı durumlarını ayrı ayrı raporla. Makineye özgü SSH anahtarlarını ve dağıtım yollarını yerel yapılandırmada tut.
