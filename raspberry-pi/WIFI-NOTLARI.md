# OvMux kamera ve Wi-Fi notları

- Raspberry Pi’nin çalışması için güç gerekir. Wi-Fi bağlantısı tek başına kamera yayınını başlatmaz.
- `start.sh` ile yayın açıldığında, Pi’nin `8080` portuna erişebilen yerel ağ cihazları görüntüyü parolasız izleyebilir.
- Wi-Fi şifresi ağa girişi sınırlar. Kamera yayını kendi giriş doğrulamasını yapmaz.
- Yayını yalnızca kendi bilgisayarından izlemek için Pi’de proje kökünden `python3 raspberry-pi/server.py` çalıştır. Ardından [SSH tüneli kurulumunu](README.md#kurulum-ve-önizleme) izle. Bu yöntemde yayın portu yalnızca Pi’nin kendi adresinde (`127.0.0.1`) dinler ve görüntü SSH tünelinde şifreli taşınır.
- Yayını durdurmak için çalıştığı terminalde `Ctrl+C` kullan. Raspberry Pi açık kalabilir.
