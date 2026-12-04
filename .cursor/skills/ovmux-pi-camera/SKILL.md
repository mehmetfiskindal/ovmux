---
name: ovmux-pi-camera
description: Verify SSH connectivity and the CSI IMX219 camera on the Raspberry Pi 4 used for OvMux. Use when checking the Pi address, diagnosing camera detection, or verifying capture before a GeaStack build.
disable-model-invocation: true
---

# OvMux Raspberry Pi kamera doğrulaması

1. Kullanıcının verdiği SSH hedefinde `ssh -o BatchMode=yes -o ConnectTimeout=5 <kullanıcı@hedef>` ile erişimi doğrula. Son başarılı hedef `mehmet@192.168.1.179`. IP değişebilir. Ağ veya ad çözümleme hatasını SSH kimlik doğrulamasından ayır. Erişim yoksa Pi’deki `hostname -I` çıktısını kullan.
2. `uname -sm`, `cat /etc/os-release` ve `rpicam-hello --list-cameras` ile ortamı doğrula. Eski imajlarda `libcamera-hello --list-cameras` kullanılabilir. Son doğrulanan ortam Debian 13 `aarch64` ve Camera Module 2.1 (IMX219, 3280×2464).
3. Pi’de geçici bir JPEG’e tam çözünürlükte çekim yap. Dosya türünü ve boyutunu `file` ile doğrula.

   ```sh
   capture=$(mktemp /tmp/ovmux-camera.XXXXXX.jpg) || exit 1
   trap 'rm -f "$capture"' EXIT
   rpicam-still --nopreview --timeout 1200 --width 3280 --height 2464 -o "$capture" && file "$capture"
   ```

4. SSH erişimi, sensör algılama ve gerçek çekim sonuçlarını ayrı ayrı bildir. JPEG doğrulaması OvMux’un Pi üzerinde çalıştığını göstermez.
