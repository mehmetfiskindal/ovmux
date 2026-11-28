# OvMux — Showcase & Promotional Copy (EN)

> **Repository:** [https://github.com/mehmetfiskindal/ovmux](https://github.com/mehmetfiskindal/ovmux)  
> **Multi-Board Roadmap:** [Issue #1](https://github.com/mehmetfiskindal/ovmux/issues/1)  
> **License:** GPL-3.0

---

## 1. Elevator Pitch (One Paragraph)

**OvMux** is an open-source headless firmware and CLI toolkit built with **GeaStack Embedded** (`geatsc`) and **ESP-IDF** that turns a low-cost **AI-Thinker ESP32-CAM (ESP-32S)** into a high-FPS WiFi live streamer, a solder-free Bluetooth-mic `.mp4` recorder with automatic MicroSD upload, and a one-command **RTMP live streaming bridge** for YouTube, Twitch, Kick, and Facebook Live.

---

## 2. Key Highlights

- **High-FPS MJPEG Streaming:** PSRAM double buffering with a dedicated Core-1 streaming server (`:81/stream`) and instant JPEG snapshots.
- **Solder-Free Bluetooth Mic + Auto SD Upload (`npm run record`):** Muxes the ESP32-CAM video stream with your PC/Bluetooth headset microphone (`HFP/HSP`) into a synchronized **H.264 + AAC `.mp4`** (`faststart`) and automatically uploads it over WiFi to the ESP32-CAM MicroSD card (`/sdcard/recordings/`).
- **One-Command RTMP Live Streaming (`npm run relay`):** Built-in Node.js + FFmpeg bridge transcodes and pushes live video + audio to YouTube Live, Twitch, Kick, Facebook Live, or any custom RTMP endpoint.
- **Optional 3.5mm Analog Audio Input:** WiFi-safe `ADC1` (`GPIO 33`) continuous DMA capture (16 kHz 16-bit mono PCM/WAV) with software DC-offset removal.
- **Built-in Web Dashboard & LAN Security:** Live preview, resolution/quality tuning, flash LED toggle, MicroSD file manager, SoftAP fallback (`OvMux-CAM`), and optional `apiToken` authentication.

---

## 3. LinkedIn / Blog Post

```text
OvMux: Turn a $5 ESP32-CAM into a Live Streaming & Bluetooth-Mic MP4 Recording Station

I just open-sourced OvMux — an ESP-IDF + GeaStack Embedded firmware and CLI toolkit for AI-Thinker ESP32-CAM (ESP-32S) boards.

While ESP32-CAM modules are inexpensive, combining video with audio, producing synchronized .mp4 files, or streaming to YouTube/Twitch usually requires cobbling together multiple tools. OvMux brings it all into one clean workflow:

• High-FPS MJPEG Stream: Dedicated Core-1 streaming server (:81/stream) + built-in web control panel.
• Solder-Free Bluetooth Mic + Auto MicroSD Upload: Muxes ESP32-CAM video with your PC/Bluetooth headset mic into a single H.264 + AAC .mp4 and automatically uploads it over WiFi to the board's MicroSD card (npm run record).
• One-Command RTMP Relay: Stream live to YouTube, Twitch, Kick, Facebook Live, or custom RTMP servers via the built-in FFmpeg bridge (npm run relay).
• Optional 3.5mm Analog Audio: WiFi-safe ADC1 (GPIO 33) capture with automatic DC-offset filtering.
• Ready-to-Use Visual Wiring Guides: Includes both 3.5mm analog and solder-free Bluetooth setup diagrams.

Multi-Board Support (Contributors Welcome!):
We've opened a roadmap issue to add support for additional camera boards such as Seeed XIAO ESP32S3 Sense, Freenove ESP32-S3 CAM, M5Stack Camera, and ESP-EYE.

GitHub: https://github.com/mehmetfiskindal/ovmux
Multi-Board Issue #1: https://github.com/mehmetfiskindal/ovmux/issues/1

#ESP32 #ESP32CAM #ESPIDF #OpenSource #IoT #Embedded #FFmpeg #GeaStack
```

---

## 4. X (Twitter) / Short Post

```text
Turn a $5 ESP32-CAM into a solder-free Bluetooth-mic MP4 recorder & YouTube/Twitch RTMP streamer with OvMux (open-source, ESP-IDF + GeaStack Embedded):

• Core-1 MJPEG stream + built-in web UI
• BT headset mic + video → H.264/AAC .mp4 → auto-upload to MicroSD
• 1-command RTMP live streaming (FFmpeg)
• Multi-board support open for contributions (Issue #1)

https://github.com/mehmetfiskindal/ovmux
#ESP32 #ESP32CAM #OpenSource #IoT #Embedded
```

---

## 5. Reddit (`r/esp32` / `r/embedded`) / Hacker News Intro

```text
Title: OvMux – Open-source ESP32-CAM WiFi MJPEG streamer with solder-free Bluetooth-mic MP4 muxing (auto MicroSD upload) & RTMP live relay

Hey everyone,

I built OvMux, an open-source (GPL-3.0) firmware and Node.js/FFmpeg CLI toolkit for AI-Thinker ESP32-CAM (ESP-32S) using ESP-IDF and GeaStack Embedded.

Key features:
- Dedicated Core-1 MJPEG streaming (:81/stream) + built-in web dashboard (/)
- Solder-free audio workflow: muxes ESP32-CAM video with a PC/Bluetooth headset mic into an H.264 + AAC faststart .mp4 and automatically uploads it back to the ESP32-CAM's MicroSD card over WiFi (`npm run record`)
- One-command RTMP relay to YouTube, Twitch, Kick, Facebook Live, or custom RTMP servers (`npm run relay`)
- Optional WiFi-safe ADC1 (GPIO 33) 3.5mm analog audio input
- Optional API token auth, upload size limits, and visual wiring cheatsheets (both 3.5mm analog & Bluetooth setups)

I also just opened Issue #1 to bring multi-board support (XIAO ESP32S3 Sense, Freenove ESP32-S3 CAM, M5Stack Camera, ESP-EYE, etc.) — feedback and PRs are very welcome!

Repo: https://github.com/mehmetfiskindal/ovmux
Issue #1: https://github.com/mehmetfiskindal/ovmux/issues/1
```
