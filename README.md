# OvMux

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![Platform: ESP32-CAM](https://img.shields.io/badge/Platform-ESP32--CAM%20(AI--Thinker)-orange.svg)](#hardware--pinout)
[![Framework: ESP-IDF](https://img.shields.io/badge/Framework-ESP--IDF-red.svg)](#prerequisites)

[English](README.md) | [Türkçe](README.tr.md) | [Quick Cheatsheet (TR)](CHEATSHEET.md)

**OvMux** streams video from an **AI-Thinker ESP32-CAM** or a **Raspberry Pi 4 with Camera Module 2.1 (IMX219)**. Its Node.js and FFmpeg relay can combine the camera feed with a headset microphone, send H.264 and AAC to an RTMP destination, and save a local MKV during the broadcast.

## Platform support and GeaStack

| Platform | Runtime and features |
| --- | --- |
| **ESP32-CAM** | GeaStack Embedded (`geatsc`) compiles the TypeScript controls to C++ for ESP-IDF. The firmware provides the OV2640 stream, a web control panel, optional analog audio and MicroSD recording. `npm run record` can upload a combined MP4 to the camera’s MicroSD. |
| **Raspberry Pi 4** | A headless Python server uses `rpicam-vid` for 720p MJPEG at 15 fps, browser preview and JPEG snapshots. The Mac can relay the feed over RTMP and record to its disk or an attached drive. The native GeaStack Raspberry Pi OS port is pending. |

See the [Raspberry Pi guide](raspberry-pi/README.md) for setup, SSH preview, simultaneous streaming and recording, and a Turkish headset command rehearsal using macOS Dictation.

![Raspberry Pi 4 + IMX219 Camera Setup & Streaming Schema](docs/raspberry-pi-camera-cheatsheet.png)

The hardware and firmware instructions below apply to ESP32-CAM.

![ESP32-CAM Wiring & Reference Cheatsheet](docs/esp32cam-cheatsheet.png)

## Why OvMux?

Classic ESP32-CAM boards are inexpensive, but recording synchronized audio + video `.mp4` files or streaming live to YouTube/Twitch (RTMP) usually requires cobbling together multiple tools. **OvMux** brings everything into one open-source workflow:

- **Solder-Free & Plug-and-Play:** Flash via a standard 4-wire USB-UART adapter and use your Bluetooth headset mic to record `.mp4` or stream live without soldering.
- **One-Command Recording & Live Streaming:** Combine video + audio and auto-upload to the ESP32-CAM MicroSD card with `npm run record`, or stream to YouTube, Twitch, Kick, and custom RTMP servers with `npm run relay`.
- **Full Local Control:** Built-in web dashboard, 1-bit MicroSD storage, flash LED control, SoftAP fallback (`OvMux-CAM`), and optional `apiToken` authentication.
- **Growing Hardware Support:** Multi-board support (ESP32-S3, XIAO Sense, M5Stack, ESP-EYE, etc.) is tracked in [Issue #1](https://github.com/mehmetfiskindal/ovmux/issues/1). Showcase copy: [EN](docs/PROMO.en.md) · [TR](docs/PROMO.tr.md).

## Features

- **OV2640 Camera (High-FPS MJPEG)**: AI-Thinker ESP32-CAM pinout with PSRAM-backed double buffering, dedicated Core-1 streaming server (`:81/stream`), and instant JPEG snapshots (`/capture`).
- **Built-in Web Dashboard (`/`)**: Live preview, real-time resolution/JPEG quality controls, flash LED toggle, MicroSD recording start/stop, and recorded file browser/downloader.
- **MicroSD Card (1-bit SDMMC)**:
  - Reads WiFi credentials and runtime settings from `/sdcard/config.json` on boot (falls back to `OvMux-CAM` SoftAP at `192.168.4.1`).
  - Stores `.mjpeg` video, `.wav` audio, `.jpg` snapshots, and uploaded `.mp4` recordings under `/sdcard/recordings/`.
  - Keeps `GPIO 4` (Flash LED) and `GPIO 12/13` free by using 1-bit SDMMC mode.
- **Combined Bluetooth-Mic MP4 Recording & SD Auto-Upload (`npm run record`)**: Muxes the ESP32-CAM video stream with a PC/Bluetooth headset microphone into a single synchronized `.mp4` (H.264 + AAC, `faststart`) and automatically uploads it over WiFi to the ESP32-CAM MicroSD card (`/sdcard/recordings/`).
- **RTMP Live Streaming Bridge (`npm run relay`)**: Since the classic ESP32 lacks a hardware H.264 encoder, the included FFmpeg bridge transcodes the ESP32-CAM MJPEG stream + audio (from either a PC/Bluetooth microphone or the ESP32 3.5mm input) into H.264 + AAC and pushes directly to YouTube, Twitch, Kick, Facebook Live, or any custom RTMP server.
- **Optional 3.5mm Analog Audio Input**: Uses ESP32 **ADC1 continuous DMA** (`ADC1_CHANNEL_5` / `GPIO 33`, which does not conflict with WiFi) for 16 kHz 16-bit mono PCM/WAV audio (`/audio`) with software DC-offset removal.

## Hardware & Pinout

| Component | Pins | Notes |
| --- | --- | --- |
| **OV2640 Camera** | Standard AI-Thinker pins | PSRAM @ 80 MHz enabled |
| **MicroSD (1-bit SDMMC)** | `CLK=14`, `CMD=15`, `D0=2` | FAT32 required (exFAT unsupported) |
| **Flash LED** | `GPIO 4` | Controlled via web UI or `/api/flash` |
| **3.5mm Analog Audio (Optional)** | `GPIO 33` (`ADC1_CH5`) | Requires 1.65V DC bias + 10uF coupling capacitor |
| **UART0 (Flash & Logs)** | `U0T=1`, `U0R=3` | Connect `IO0` to `GND` during flashing |

### 3.5mm Analog Audio Wiring (Optional)

On the classic ESP32, **ADC2 cannot be used while WiFi is active**, so analog audio must use an **ADC1** pin (`GPIO 33`, accessible on the rear red LED resistor pad of AI-Thinker boards).

> **Circuit Warning:** Line/mic audio signals are AC (swinging negative and positive), whereas the ESP32 ADC only accepts **0V – 3.3V**. To avoid clipping or damaging the pin:
> - **Sleeve (GND)** → ESP32-CAM `GND`
> - **Tip (Left/Mono Audio)** → `10uF` coupling capacitor → `GPIO 33`
> - Bias `GPIO 33` to **1.65V DC** using two `10kΩ` resistors between `3.3V` and `GND` (the firmware high-pass filter removes the 1.65V DC offset automatically).

<details>
<summary>View 3.5mm Jack Wiring Diagram</summary>

![3.5mm Jack Wiring](docs/jack-3.5mm-wiring.jpg)

</details>

> **Note:** By default, internal analog ADC audio is disabled (`ESP32CAM_ENABLE_ANALOG_AUDIO` not set) so I2S0 remains dedicated to the camera, and `--mic pc` (computer/Bluetooth headset mic) is recommended for both `npm run record` (muxed `.mp4` → MicroSD) and `npm run relay` (RTMP live streaming).

## Prerequisites

- **Node.js** 22.18+ and **npm** (native TypeScript execution)
- **ESP-IDF** (v5.x / v6.x) with `IDF_PATH` configured
- **FFmpeg** (required for `npm run record` MP4 muxing and `npm run relay` RTMP streaming): `sudo apt install ffmpeg`
- **USB-UART Adapter** (FTDI / CP2102 / ESP32-CAM-MB)

## Quick Start

```bash
git clone https://github.com/mehmetfiskindal/OvMux.git
cd OvMux
npm install

# 1. TypeScript type check, Web UI header & GeaStack C++ codegen
npm run check
npm run build:web
npm run compile:cpp

# 2. Build ESP32-CAM firmware (optionally bake default WiFi credentials)
npm run build:firmware -- --ssid "YOUR_WIFI_SSID" --pass "YOUR_WIFI_PASSWORD"

# 3. Flash & monitor (connect IO0 -> GND before flashing, remove & press RST after)
npm run flash
npm run monitor
```

Or run build + flash + monitor in a single command:

```bash
npm run run -- --ssid "YOUR_WIFI_SSID" --pass "YOUR_WIFI_PASSWORD"
```

## MicroSD Configuration

Copy [`sdcard-template/config.json`](sdcard-template/config.json) to the root of a **FAT32**-formatted MicroSD card as `/config.json`:

```json
{
  "wifiSsid": "YOUR_WIFI_SSID",
  "wifiPassword": "YOUR_WIFI_PASSWORD",
  "apSsid": "OvMux-CAM",
  "apPassword": "CHANGE_ME_STRONG_PASS",
  "hostname": "OvMux",
  "frameSize": "VGA",
  "jpegQuality": 15,
  "audioSampleRate": 16000,
  "audioGain": 2,
  "autoRecord": false,
  "httpPort": 80,
  "apiToken": "STRONG_RANDOM_API_TOKEN",
  "maxUploadMb": 128
}
```

If WiFi connection fails or no credentials are provided, the board starts a fallback SoftAP named **`OvMux-CAM`** at `http://192.168.4.1/`.

> **Security Recommendation:** When a strong key is set in `apiToken`, all API, live stream (`:81/stream`), audio (`/audio`), and SD card endpoints require `Authorization: Bearer <TOKEN>` or `X-API-Key` authentication; the web dashboard keeps the token only for the active tab (`sessionStorage`). For CLI tools, pass secrets via `OVMUX_TOKEN` (and `OVMUX_RTMP_KEY` for RTMP) environment variables instead of command-line arguments:
> ```bash
> export OVMUX_TOKEN="STRONG_RANDOM_API_TOKEN"
> npm run record -- --ip 192.168.1.50
> ```

## Combined MP4 Recording with Bluetooth Mic & Auto SD Upload

![ESP32-CAM + Bluetooth Mic Setup Cheatsheet](docs/esp32cam-bluetooth-cheatsheet.png)

Combine the ESP32-CAM live video stream (`:81/stream`) and your PC/Bluetooth headset microphone into a single synchronized `.mp4` (`H.264 + AAC`, `faststart`) file and automatically stream-upload it over WiFi to the ESP32-CAM's MicroSD card (`/sdcard/recordings/`):

```bash
# 1. List available PC / Bluetooth microphones (default marked with '*')
npm run record -- --list-mics

# 2. Start recording — press Ctrl+C to cleanly finalize MP4 and upload to ESP32-CAM SD card
npm run record -- --ip 192.168.1.50

# Timed recording (seconds) with auto SD upload:
npm run record -- --ip 192.168.1.50 --duration 60

# Pin a specific Bluetooth mic and remove local copy after verified SD upload:
npm run record -- --ip 192.168.1.50 --mic-device bluez_input.XX:XX:XX:XX:XX:XX --delete-local

# Save locally only (skip uploading to ESP32-CAM SD card):
npm run record -- --ip 192.168.1.50 --no-upload
```

> Local backups are kept under `recordings/` by default and are always preserved if an upload fails (even with `--delete-local`). Make sure your Bluetooth headset is switched to **Hands-Free (HFP/HSP)** profile in system sound settings so its microphone is active.

## Live Streaming to YouTube / Twitch / Kick (RTMP)

Once the ESP32-CAM connects to WiFi, find its IP address from `npm run monitor` (e.g., `192.168.1.50`):

- **Web Control Panel:** `http://192.168.1.50/`
- **List local PC / Bluetooth microphones:**
  ```bash
  npm run relay -- --list-mics
  ```
- **Stream to YouTube Live (using PC / Bluetooth mic):**
  ```bash
  npm run relay -- --ip 192.168.1.50 --mic pc --platform youtube --key YOUR_STREAM_KEY
  ```
- **Stream using ESP32 3.5mm analog audio:**
  ```bash
  npm run relay -- --ip 192.168.1.50 --mic esp32 --platform youtube --key YOUR_STREAM_KEY
  ```
- **Stream to Twitch / Kick / Custom RTMP:**
  ```bash
  npm run relay -- --ip 192.168.1.50 --mic pc --platform twitch --key YOUR_STREAM_KEY
  npm run relay -- --ip 192.168.1.50 --mic pc --platform kick --key YOUR_STREAM_KEY
  npm run relay -- --ip 192.168.1.50 --mic none --rtmp rtmp://your-server/live/key
  ```

## HTTP & REST API Endpoints

These endpoints belong to the ESP32-CAM firmware. The Raspberry Pi server exposes `/`, `/stream`, `/capture`, and `/api/status` on its loopback interface.

| Endpoint | Method | Description |
| --- | --- | --- |
| `/` | `GET` | Web dashboard (live preview, camera settings, SD recordings) |
| `:81/stream` | `GET` | Dedicated Core-1 live MJPEG video stream (`:80/stream` redirects here) |
| `/audio` | `GET` | Live 16 kHz 16-bit mono WAV/PCM audio stream |
| `/capture` | `GET` | Instant JPEG snapshot (`?save=1` also saves to MicroSD) |
| `/api/status` | `GET` | JSON device status (IP, FPS, SD status, recording, RAM/PSRAM) |
| `/api/camera` | `POST` | Live camera tuning (`?framesize=VGA&quality=15`) |
| `/api/record/start` | `POST` | Start recording `.mjpeg` + `.wav` to MicroSD |
| `/api/record/stop` | `POST` | Stop recording and finalize WAV header |
| `/api/flash?on=1` | `POST` | Toggle Flash LED (`on=1` / `on=0`) |
| `/api/files` | `GET` | JSON list of SD recordings (`?remount=1` remounts card) |
| `/api/sd/upload?name=<filename>` | `POST` | Stream-upload a muxed `.mp4` (or file) to `/sdcard/recordings/` |
| `/sd/<filename>` | `GET` | Download / play a recorded file from MicroSD |

## Troubleshooting

- **`Failed to connect` during flash:** Make sure `IO0` is bridged to `GND`, press `RST`, and verify `TXD`/`RXD` are not swapped.
- **Frequent resets / Brownout:** USB-UART 5V rails can be weak during WiFi TX peaks. Use a shorter cable, better USB port, or external 5V power supply.
- **MicroSD not detected:** Ensure the card is formatted as **FAT32** (exFAT is not supported).
- **Bluetooth headset mic not capturing audio:** Switch the headset audio profile from `A2DP` (playback only) to **Hands-Free (`HFP`/`HSP`)** in your OS sound settings, then verify with `npm run record -- --list-mics`.
- **`401 Unauthorized` / `413 Payload Too Large`:** If `apiToken` is configured on the device, export `OVMUX_TOKEN` for CLI commands or enter the token in the web dashboard. For `413`, raise `maxUploadMb` in `/config.json` (default `128`, max `1024`) or reduce recording size with `--crf` / `--bitrate`.

## Legal Notice & Disclaimer

> *The notes below are for general informational purposes only and do not constitute formal legal advice.*

- **Privacy, Audio Recording & Consent (GDPR / KVKK / Wiretapping Laws):** Video and audio recordings are personal data subject to local privacy and criminal laws (e.g., **GDPR** in the EU, **KVKK No. 6698** and **Turkish Penal Code Art. 132–134** in Turkey). Workplaces and shared/condominium areas typically require formal authorization, visible disclosure signage, and proportionality compliance. Recording non-public conversations without consent is a criminal offense in many jurisdictions — keep audio recording disabled (`--mic none`) for general monitoring, avoid capturing neighboring private properties or restricted/military zones, and **never** use this project for covert or unlawful surveillance.
- **Radio Spectrum & Commercial Compliance (CE RED / FCC / BTK):** The ESP32's 2.4 GHz WiFi/Bluetooth radio operates in the license-exempt ISM band for personal, hobby, and R&D use (no individual BTK radio license required in Turkey). However, importing, marketing, or selling a finished commercial product requires full regulatory compliance (e.g., **CE / RED 2014/53/EU**, EMC/LVD/RF test reports, Declaration of Conformity, FCC, or local product safety laws).
- **Network Security:** The built-in HTTP server (`/`, `:81/stream`, `/audio`, `/api/*`, `/sd/*`) runs over unencrypted HTTP (optional `apiToken` authentication is disabled when left empty) and is intended **only for trusted local networks (LAN)**. Configure a strong `apiToken` and `apPassword`, and do not expose the device directly to the public internet without a VPN or a TLS reverse proxy.
- **Live Streaming Platforms, Broadcasting & Copyright:** When streaming via `npm run relay` to YouTube, Twitch, Kick, Facebook Live, or custom servers, you must comply with each platform's Terms of Service, copyright laws, local broadcasting/media regulations (e.g., RTÜK rules for commercial/scheduled media channels in Turkey), and any applicable tax obligations for monetized content. All third-party product and platform names belong to their respective owners.
- **Hardware Safety & No Warranty:** Custom wiring (such as 5V power supply or the optional 3.5mm analog bias circuit) is performed at your own risk. Per **GPL-3.0**, this software is provided **"AS IS"**, without warranty of any kind; the author and contributors accept no liability for hardware damage, data loss, or misuse.

## License

This project is licensed under the **GNU General Public License v3.0** — see the [LICENSE](LICENSE) file for details.
