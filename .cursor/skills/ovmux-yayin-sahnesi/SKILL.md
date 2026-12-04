---
name: ovmux-yayin-sahnesi
description: Design and rehearse creative OvMux livestream scenes for the Raspberry Pi camera. Use for live overlays, break scenes, chapter markers, local RTMP rehearsals, and camera or microphone failure handling.
disable-model-invocation: true
---

# OvMux canlı yayın sahneleri

Yayının konusuna göre bir sahne seç ve izleyiciye hangi bilgiyi göstereceğini belirle. Önce `scripts/relay-rtmp.ts` içindeki girişleri ve FFmpeg çıkışını, ardından kullanılacak Pi kamera kaynağını doğrula. Sahne kontrolü henüz yoksa önce yerel provada uygulanacak en küçük değişikliği yap.

| Sahne | Görüntü ve ses | Örnek kulaklık komutu |
| --- | --- | --- |
| Atölye | Tam ekran kamera ve o anki adımı gösteren kısa alt yazı | “OvMux, atölye sahnesi” |
| Soru zamanı | Kamera, gerektiğinde gösterilen soru başlığı ve konuşma sesi | “OvMux, soru sahnesi” |
| Mola | Kamera yerine süre göstergesi ve yayın mikrofonu kapalı | “OvMux, mola sahnesi” |
| Öne çıkan an | Aynı görüntü sürerken yerel kayda zaman damgalı bölüm işareti | “OvMux, anı işaretle” |

Önce yerel bir kayıt veya yerel RTMP hedefi kullan. Sahne geçişinde görüntü, ses ve yayın oturumunun sürekliliğini gözle. Kamera kesilirse geçici durum kartını, kamera döndüğünde geri geçişi dene. Mola sahnesinden dönüşte mikrofonu ayrı bir komutla aç. Yayın anahtarını mevcut ortam değişkeni üzerinden al ve çıktılarda maskele.

Sesli komut eşlemesi ve doğrulaması için [kulaklık komutları becerisini](../ovmux-kulaklik-komutlari/SKILL.md) kullan.
