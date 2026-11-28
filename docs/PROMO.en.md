# OvMux — Showcase & Promotional Copy (EN)

> **Repository:** [https://github.com/mehmetfiskindal/ovmux](https://github.com/mehmetfiskindal/ovmux)  
> **Multi-Board Roadmap:** [Issue #1](https://github.com/mehmetfiskindal/ovmux/issues/1)  
> **License:** GPL-3.0

---

## 1. Elevator Pitch (One Paragraph)

**OvMux** is an open-source headless firmware and CLI toolkit built with **TypeScript**, **GeaStack Embedded** (`geatsc`), and **ESP-IDF** that turns a low-cost **AI-Thinker ESP32-CAM (ESP-32S)** into a high-FPS WiFi live streamer, a solder-free Bluetooth-mic `.mp4` recorder with automatic MicroSD upload, and a one-command **RTMP live streaming bridge** for YouTube, Twitch, Kick, and Facebook Live.

---

## 2. Key Highlights

- **TypeScript + GeaStack + `geatsc` (AOT to Native C++):** Firmware app logic, the embedded web dashboard, and the Node.js CLI/test suite are all written in strongly-typed **TypeScript**. `geatsc` compiles the TypeScript entrypoint directly into native C++ for ESP-IDF—delivering **zero JS VM/interpreter overhead** while keeping RAM and CPU free for MJPEG streaming and audio DMA.
- **High-FPS MJPEG Streaming:** PSRAM double buffering with a dedicated Core-1 streaming server (`:81/stream`) and instant JPEG snapshots.
- **Solder-Free Bluetooth Mic + Auto SD Upload (`npm run record`):** Muxes the ESP32-CAM video stream with your PC/Bluetooth headset microphone (`HFP/HSP`) into a synchronized **H.264 + AAC `.mp4`** (`faststart`) and automatically uploads it over WiFi to the ESP32-CAM MicroSD card (`/sdcard/recordings/`).
- **One-Command RTMP Live Streaming (`npm run relay`):** Built-in Node.js + FFmpeg bridge transcodes and pushes live video + audio to YouTube Live, Twitch, Kick, Facebook Live, or any custom RTMP endpoint.
- **Optional 3.5mm Analog Audio Input:** WiFi-safe `ADC1` (`GPIO 33`) continuous DMA capture (16 kHz 16-bit mono PCM/WAV) with software DC-offset removal.
- **Built-in Web Dashboard & LAN Security:** Live preview, resolution/quality tuning, flash LED toggle, MicroSD file manager, SoftAP fallback (`OvMux-CAM`), and optional `apiToken` authentication.

---

## 3. Why TypeScript + GeaStack + `geatsc`?

Embedded camera projects usually force a painful split between raw C/C++ firmware, ad-hoc shell scripts, and untyped frontend code. OvMux uses **TypeScript**, **GeaStack Embedded**, and **`geatsc`** to unify the entire stack without sacrificing bare-metal performance:

- **Zero VM Overhead on ESP32 (`geatsc` AOT Compilation):** Unlike embedded JS runtimes (such as MicroPython or JerryScript/QuickJS), `geatsc` compiles `src/index.ts` ahead-of-time into native C++ (`--target cpp`) linked straight into ESP-IDF. You get native speed and predictable memory usage—critical when PSRAM and CPU are busy handling OV2640 frames and WiFi streams.
- **End-to-End Type Safety Before Flashing:** A single `npm run check` type-checks the firmware logic (`tsconfig.json`), the Node.js CLI/build scripts (`tsconfig.node.json`), and the browser dashboard (`tsconfig.web.json`), catching configuration, pin, and API mistakes in milliseconds instead of after a slow firmware compile-and-flash cycle.
- **Clean Hybrid Architecture (GeaStack `gea` Manifest):** High-level application logic, GPIO control (`@geastack/core`), and device configuration stay clean and readable in TypeScript, while performance-critical hardware drivers (`native/esp32cam_*.cpp` for OV2640, ADC1 DMA, SD_MMC, and Core-1 HTTP streaming) live in native C++ and wire together declaratively through `package.json`.
- **One Language Across Firmware, Web UI & CLI:** Contributors only need TypeScript to work across the device app (`src/`), the embedded web dashboard (`web/app.ts`), the FFmpeg recording/RTMP tools (`scripts/`), and automated tests (`tests/`).

---

## 4. LinkedIn / Blog Post

```text
OvMux: Turn a $5 ESP32-CAM into a Live Streaming & Bluetooth-Mic MP4 Recording Station

I just open-sourced OvMux — a TypeScript + GeaStack Embedded (geatsc) + ESP-IDF firmware and CLI toolkit for AI-Thinker ESP32-CAM (ESP-32S) boards.

While ESP32-CAM modules are inexpensive, combining video with audio, producing synchronized .mp4 files, or streaming to YouTube/Twitch usually requires cobbling together multiple tools. OvMux brings it all into one clean workflow:

• TypeScript Compiled to Native C++ (GeaStack & geatsc): Write firmware logic, the embedded web UI, and CLI tooling in one strongly-typed language. geatsc compiles TypeScript directly to native C++ for ESP-IDF—no JS VM overhead, leaving RAM/CPU free for real-time video & audio while catching bugs with tsc before flashing.
• High-FPS MJPEG Stream: Dedicated Core-1 streaming server (:81/stream) + built-in web control panel.
• Solder-Free Bluetooth Mic + Auto MicroSD Upload: Muxes ESP32-CAM video with your PC/Bluetooth headset mic into a single H.264 + AAC .mp4 and automatically uploads it over WiFi to the board's MicroSD card (npm run record).
• One-Command RTMP Relay: Stream live to YouTube, Twitch, Kick, Facebook Live, or custom RTMP servers via the built-in FFmpeg bridge (npm run relay).
• Optional 3.5mm Analog Audio: WiFi-safe ADC1 (GPIO 33) capture with automatic DC-offset filtering.
• Ready-to-Use Visual Wiring Guides: Includes both 3.5mm analog and solder-free Bluetooth setup diagrams.

Multi-Board Support (Contributors Welcome!):
We've opened a roadmap issue to add support for additional camera boards such as Seeed XIAO ESP32S3 Sense, Freenove ESP32-S3 CAM, M5Stack Camera, and ESP-EYE.

GitHub: https://github.com/mehmetfiskindal/ovmux
Multi-Board Issue #1: https://github.com/mehmetfiskindal/ovmux/issues/1

#ESP32 #ESP32CAM #ESPIDF #TypeScript #GeaStack #OpenSource #IoT #Embedded #FFmpeg
```

---

## 5. X (Twitter) / Short Post

```text
Turn a $5 ESP32-CAM into a solder-free Bluetooth-mic MP4 recorder & YouTube/Twitch RTMP streamer with OvMux (open-source, TypeScript + GeaStack/geatsc + ESP-IDF):

• TypeScript AOT-compiled to native C++ via geatsc (zero JS VM overhead)
• Core-1 MJPEG stream + built-in web UI
• BT headset mic + video → H.264/AAC .mp4 → auto-upload to MicroSD
• 1-command RTMP live streaming (FFmpeg)
• Multi-board support open for contributions (Issue #1)

https://github.com/mehmetfiskindal/ovmux
#ESP32 #ESP32CAM #TypeScript #GeaStack #OpenSource #IoT #Embedded
```

---

## 6. Reddit (`r/esp32` / `r/embedded`) / Hacker News Intro

```text
Title: OvMux – Open-source ESP32-CAM WiFi MJPEG streamer with TypeScript-to-C++ (GeaStack/geatsc), Bluetooth-mic MP4 muxing & RTMP live relay

Hey everyone,

I built OvMux, an open-source (GPL-3.0) firmware and TypeScript/Node.js/FFmpeg CLI toolkit for AI-Thinker ESP32-CAM (ESP-32S) using ESP-IDF and GeaStack Embedded (`geatsc`).

Why TypeScript + GeaStack + `geatsc`?
- `geatsc` compiles our TypeScript firmware entrypoint directly into native C++ for ESP-IDF—so there's no JS VM/interpreter eating PSRAM or CPU cycles needed for OV2640 streaming.
- High-level app logic, config parsing, the embedded web dashboard, and the CLI/test suite all share one strongly-typed TypeScript codebase (`npm run check` validates everything before flashing), while low-level camera/audio/SD/HTTP drivers stay in native C++.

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
