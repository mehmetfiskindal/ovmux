# OvMux Raspberry Pi kamera sunucusu

Bu sürüm Raspberry Pi 4 ve Camera Module 2.1 (IMX219) üzerinde doğrulandı. Pi’de Python sunucusu ve `rpicam-vid`, Mac’te ise Node.js 22.18+ ve FFmpeg kullanılır. GeaStack, OvMux’un ESP32-CAM kontrol kodunu derler. Yerel GeaStack Raspberry Pi OS uyarlaması bekliyor.

![Raspberry Pi 4 + IMX219 Kamera Bağlantı ve Akış Şeması](../docs/raspberry-pi-camera-cheatsheet.png)

## Kurulum ve önizleme

Pi’de `rpicam-hello --list-cameras` çıktısında IMX219 görünmelidir. Proje Pi’deyse kök dizinden sunucuyu başlat.

```sh
python3 raspberry-pi/server.py
```

Yalnızca `raspberry-pi` klasörünü `ovmux-raspberry-pi` adıyla kopyaladıysan `python3 ~/ovmux-raspberry-pi/server.py` çalıştır.

Sunucu, 1280 × 720 ve 15 fps MJPEG akışı sunar. `/capture` aynı akışın güncel JPEG karesini verir. `/api/status` kamera hazır olduğunda `cameraReady` değerini `true` yapar. Sunucu Pi’nin `127.0.0.1:8080` adresinde dinler. Mac’te bir SSH tüneli aç ve komuttaki `KULLANICI` ile `PI_ADRESI` değerlerini değiştir.

```sh
ssh -N -o ExitOnForwardFailure=yes -L 8081:127.0.0.1:8080 KULLANICI@PI_ADRESI
```

Tarayıcıda `http://127.0.0.1:8081/` adresini aç. Tüneli önizleme, yayın ve komut provası boyunca açık bırak. Bağlantıyı `curl -fsS --max-time 5 http://127.0.0.1:8081/api/status` ile kontrol edebilirsin.

## Raspberry Pi üzerinden doğrudan RTMP yayını

Masaüstü oturumu veya Mac olmadan yayın yapmak için Pi’de Node.js 22.18+, Python 3, `rpicam-vid`, FFmpeg ve curl gerekir. Kamerayı kullanan ayrı bir OvMux önizleme süreci açıksa önce onu durdur. Pi’de proje kökünden çalıştır:

```sh
read -rs OVMUX_RTMP_KEY
export OVMUX_RTMP_KEY
OVMUX_RTMP_PLATFORM=youtube ./raspberry-pi/broadcast.sh
unset OVMUX_RTMP_KEY
```

İlk komuttan sonra yayın anahtarını yapıştırıp Enter’a bas. Özel bir RTMP sunucusu için platform ve anahtar yerine tam adresi `OVMUX_RTMP_URL` ortam değişkeniyle ver.

Komut kameranın hazır olmasını bekler ve varsayılan olarak sessiz ses kanalıyla yayın yapar. Önizleme aynı anda Pi’nin `127.0.0.1:8080` adresinde çalışır. Portu `OVMUX_CAMERA_PORT` ile değiştirebilirsin. `Ctrl+C` yayını ve kamera sunucusunu kapatır.

Ses eklemek için Pi’deki PulseAudio veya PipeWire ses kaynağıyla `OVMUX_MIC=pc` ve `--mic-device KAYNAK_ADI` kullan. Eşzamanlı yerel kayıt için komuta `--record-dir ./recordings` ekle.

## RTMP yayın ve Mac’e eşzamanlı kayıt

Aşağıdaki komutları Mac’te OvMux proje kökünden çalıştır. Örnekler, `OVMUX_RTMP_KEY` ortam değişkeninin yayın anahtarını içerdiğini varsayar. Sessiz yayın için:

```sh
npm run relay -- --ip 127.0.0.1 --port 8081 --stream-port 8081 --mic none --platform youtube
```

Kulaklık sesi ve eşzamanlı kayıt için `npm run relay -- --list-mics` ile mikrofon numarasını bul. Örnekteki `2` numarasını kendi girişine göre değiştir.

```sh
npm run relay -- --ip 127.0.0.1 --port 8081 --stream-port 8081 \
  --mic pc --mic-device 2 --platform youtube --record-dir ./recordings
```

FFmpeg aynı H.264 görüntü ve AAC sesi RTMP hedefine ve `recordings/ovmux-*/stream.mkv` dosyasına yazar. `--record-dir` için Mac’e takılı bir diskin dizinini de verebilirsin. Bitirmek için `Ctrl+C` kullan. RTMP çıkışı yazma hatasıyla kapanırsa FFmpeg yerel kaydı sürdürür. Yayın çıkışını tekrar bağlamak için köprüyü yeniden başlat.

Pi görüntüsüyle tarayıcı önizlemesi, JPEG yakalama ve yerel RTMP aktarımı doğrulandı. Eşzamanlı RTMP ve MKV kaydı, test görüntüsü ve gerçek JBL Tune 525BT mikrofonuyla doğrulandı. Pi görüntüsü, JBL sesi ve eşzamanlı kaydın tek oturumda doğrulanması bekliyor.

## Mac’te kulaklıkla komut provası

Mac’in ses girişinde kulaklık mikrofonunu seç. Klavye ayarlarında Dikte’yi aç ve Türkçe’yi seç. Prova varsayılan olarak Mac’te `8081` portundaki tüneli kullanır. Başka bir port için `OVMUX_CAMERA_URL` ortam değişkenine örneğin `http://127.0.0.1:8082` ver.

Ayrı bir terminalde ve OvMux dizininde `node scripts/voice-rehearsal.ts` çalıştır. Terminal odaktayken Mac’in Dikte kısayoluna bas, “OvMux, yayın durumu” veya “OvMux, anı işaretle” de ve Enter’a bas. Dikte metninde `OvMux` farklı yazılırsa gönderimden önce düzeltebilirsin. İşaretler `ovmux-markers.local.json` dosyasına satır başına bir JSON nesnesi olarak eklenir.

Komut işleme yazılı girdilerle test edildi. Kulaklık üzerinden Türkçe Dikte provası bekliyor. Sürekli dinleme, yayın denetimi ve sahne değiştirme ileriki geliştirme adımlarıdır.
