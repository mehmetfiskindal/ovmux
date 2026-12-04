---
name: ovmux-kulaklik-komutlari
description: Implement and verify Turkish voice control for OvMux livestreams using a Bluetooth or USB headset microphone. Use for push-to-talk, scene changes, microphone mute, recording markers, and broadcast controls.
disable-model-invocation: true
---

# OvMux kulaklıkla sesli kontrol

1. Kulaklığın hangi makineye bağlı olduğunu doğrula. Mevcut `npm run relay -- --list-mics` ve `--mic pc --mic-device` seçeneklerini incele. Bunlar yayın mikrofonunu seçer. Sesli komut için ayrıca konuşma tanıma ve bir kontrol arayüzü gerekir. Pi’de Bluetooth kulaklığın mikrofon profilini ve etkin girişi kontrol et. Kulaklık Mac’e bağlıysa FFmpeg’in mevcut PulseAudio girişine uygun bir ses yakalama yolu olduğunu varsayma.
2. İlk prototipi bas-konuş ile dene. Kulaklık düğmesi işletim sistemine uygun bir olay göndermiyorsa klavye kısayolunu kullan. Kulaklıktan eller serbest kontrol istenirse ikinci aşamada “OvMux” uyandırma sözcüğünü dene. Türkçe ve yerel konuşma tanıma ile başla. Komut dinleme sırasında yayın sesine komutun karışıp karışmadığını ayrı bir kayıtla kontrol et.
3. Tanınan ifadeleri sabit komutlara eşle. Örnekler “mikrofonu sustur”, “mikrofonu aç”, “mola sahnesi”, “atölye sahnesi”, “anı işaretle” ve “yayın durumu”. Tanıma metnini kabuk komutuna dönüştürme. Bilinmeyen veya belirsiz ifadede yayın durumunu koru. Başlatma ve bitirme için ikinci bir açık sesli onay iste ve onayı sınırlı süre geçerli tut.
4. Yayın denetleyicisinin sonucuna göre kulaklığa kısa geri bildirim ver. Geri bildirim sesinin yayına karışmasını ve tanıyıcıyı tekrar tetiklemesini test et. Yerel provada gürültü, benzer ifadeler, yinelenen komut, kulaklık kopup geri gelmesi ve mikrofonun yanlışlıkla açılması senaryolarını dene.

Sahne seçenekleri ve prova için [yayın sahnesi becerisini](../ovmux-yayin-sahnesi/SKILL.md) kullan.
