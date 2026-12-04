#!/usr/bin/env node
/**
 * OvMux — ESP32-CAM (MJPEG) + Ses (ESP32 3.5mm veya Bilgisayar/Bluetooth Kulaklik Mikrofonu)
 * -> Populer Platformlar (YouTube / Twitch / Kick / Facebook / Custom RTMP) Koprusu
 *
 * Kullanim (Bluetooth kulaklik - orn. Nokia TWS-521 bilgisayara bagliyken):
 *   npm run relay -- --ip 192.168.1.50 --mic pc --platform youtube --key XXXX-XXXX-XXXX-XXXX
 *
 * Kullanim (ESP32-CAM uzerindeki 3.5mm analog ses ile):
 *   npm run relay -- --ip 192.168.1.50 --mic esp32 --platform youtube --key XXXX-XXXX-XXXX-XXXX
 *
 * Bagli mikrofonlari listeleme (Linux PulseAudio/PipeWire):
 *   npm run relay -- --list-mics
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { isValidApiToken, isValidHost } from './record-lib.ts'

const PLATFORMS: Record<string, string> = {
  youtube: 'rtmp://a.rtmp.youtube.com/live2/',
  twitch: 'rtmp://live.twitch.tv/app/',
  kick: 'rtmps://fa723fc1b171.global-contribute.live-video.net/app/',
  facebook: 'rtmps://live-api-s.facebook.com:443/rtmp/',
}

function getArg(flag: string, fallback = ''): string {
  const idx = process.argv.indexOf(flag)
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback
}

if (process.argv.includes('--list-mics')) {
  if (process.platform === 'darwin') {
    const devices = spawnSync('ffmpeg', ['-hide_banner', '-f', 'avfoundation', '-list_devices', 'true', '-i', ''], { encoding: 'utf8' })
    const audio = devices.stderr?.split('AVFoundation audio devices:')[1]
    if (audio) {
      console.log(audio.split('\n').filter((line) => /\[\d+\]/.test(line)).join('\n'))
      process.exit(0)
    }
    console.error(devices.error?.message ?? devices.stderr ?? 'Ses girisi bulunamadi.')
    process.exit(1)
  }
  const wp = spawnSync('wpctl', ['status'], { encoding: 'utf8' })
  if (!wp.error && wp.status === 0) {
    const lines = wp.stdout.split('\n')
    const audioStart = lines.findIndex((l) => l.trim() === 'Audio')
    const videoStart = lines.findIndex((l, idx) => idx > audioStart && l.trim() === 'Video')
    const section = audioStart !== -1
      ? lines.slice(audioStart, videoStart !== -1 ? videoStart : undefined).join('\n')
      : wp.stdout
    console.log(section)
    process.exit(0)
  }
  const pa = spawnSync('pactl', ['list', 'short', 'sources'], { stdio: 'inherit' })
  if (!pa.error) process.exit(pa.status ?? 0)
  const al = spawnSync('arecord', ['-l'], { stdio: 'inherit' })
  if (!al.error) process.exit(al.status ?? 0)
  console.error('wpctl / pactl / arecord bulunamadi.')
  process.exit(1)
}

const ip = getArg('--ip')
const port = getArg('--port', '80')
const streamPort = getArg('--stream-port', String(Number(port) + 1))
const platform = getArg('--platform', '').toLowerCase()
const key = getArg('--key', process.env.OVMUX_RTMP_KEY || '')
const customRtmp = getArg('--rtmp', process.env.OVMUX_RTMP_URL || '')
const token = getArg('--token', process.env.OVMUX_TOKEN || '')
const fps = getArg('--fps', '15')
const bitrate = getArg('--bitrate', '1200k')
const micMode = getArg('--mic', 'esp32').toLowerCase() // 'esp32' | 'pc' | 'none'
const micDevice = getArg('--mic-device', 'default')
const recordDir = getArg('--record-dir')

let rtmpUrl = customRtmp
if (!rtmpUrl && platform && key) {
  const base = PLATFORMS[platform]
  if (!base) {
    console.error(`Desteklenmeyen platform: ${platform}. Secenekler: ${Object.keys(PLATFORMS).join(', ')}`)
    process.exit(1)
  }
  rtmpUrl = `${base}${key}`
}

if (!ip || !rtmpUrl) {
  console.log(`Kullanim:
  # Bluetooth kulaklik (Nokia TWS-521 vb. bilgisayara bagli):
  npm run relay -- --ip <ESP32_IP> --mic pc --platform youtube|twitch|kick --key <YAYIN_ANAHTARI>

  # ESP32-CAM uzerindeki 3.5mm jack ile:
  npm run relay -- --ip <ESP32_IP> --mic esp32 --platform youtube|twitch|kick --key <YAYIN_ANAHTARI>

  # Ozel RTMP sunucusu:
  npm run relay -- --ip <ESP32_IP> --mic pc --rtmp <TAM_RTMP_URL>

  # Bilgisayardaki mikrofonlari listele:
  npm run relay -- --list-mics

Opsiyonel:
  --mic esp32|pc|none  Ses kaynagi (varsayilan: esp32)
  --mic-device default macOS mikrofon numarasi veya Linux PulseAudio/PipeWire kaynak adi
  --record-dir <DIZIN> Yayinla birlikte bu dizine MKV kaydi olusturur
  --token <TOKEN>      API erisim anahtari (veya OVMUX_TOKEN ortam degiskeni)
  --port 80            HTTP kontrol portu (varsayilan: 80)
  --stream-port 81     MJPEG stream portu (varsayilan: port + 1)
  --fps 15             Cikis FPS (varsayilan: 15)
  --bitrate 1200k      Video bitrate (varsayilan: 1200k)
  Ortam degiskenleri : OVMUX_RTMP_KEY, OVMUX_RTMP_URL, OVMUX_TOKEN`)
  process.exit(1)
}

if (!isValidHost(ip)) {
  console.error(`Gecersiz --ip degeri: ${ip}`)
  process.exit(1)
}
if (!isValidApiToken(token)) {
  console.error('Gecersiz --token / OVMUX_TOKEN degeri (satir sonu iceremez, maks. 200 karakter)')
  process.exit(1)
}

const videoUrl = `http://${ip}:${streamPort}/stream`
const audioUrl = `http://${ip}:${port}/audio`
const authHeaderArgs = token ? ['-headers', `Authorization: Bearer ${token}\r\n`] : []

const ffmpegArgs: string[] = [
  '-use_wallclock_as_timestamps', '1',
  '-fflags', 'nobuffer',
  '-flags', 'low_delay',
  '-probesize', '32768',
  '-analyzeduration', '0',
  '-reconnect', '1',
  '-reconnect_streamed', '1',
  '-reconnect_delay_max', '2',
  ...authHeaderArgs,
  '-f', 'mjpeg',
  '-i', videoUrl,
]

if (micMode === 'pc') {
  const inputFormat = process.platform === 'darwin' ? 'avfoundation' : 'pulse'
  const inputDevice = inputFormat === 'avfoundation' ? `:${micDevice}` : micDevice
  console.log(`Video kaynagi : ${videoUrl}`)
  console.log(`Ses kaynagi   : Bilgisayar / Bluetooth mikrofonu (${inputFormat}:${micDevice})`)
  if (inputFormat === 'pulse') ffmpegArgs.push('-thread_queue_size', '512')
  ffmpegArgs.push('-f', inputFormat, '-i', inputDevice)
} else if (micMode === 'none') {
  console.log(`Video kaynagi : ${videoUrl}`)
  console.log('Ses kaynagi   : Sessiz (anullsrc)')
  ffmpegArgs.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=mono:sample_rate=44100')
} else {
  console.log(`Video kaynagi : ${videoUrl}`)
  console.log(`Ses kaynagi   : ${audioUrl}`)
  ffmpegArgs.push('-thread_queue_size', '512', ...authHeaderArgs, '-f', 'wav', '-i', audioUrl)
}

console.log(`RTMP hedefi   : ${rtmpUrl.replace(/\/[^/]+$/, '/***')}`)

ffmpegArgs.push(
  '-c:v', 'libx264',
  '-preset', 'veryfast',
  '-tune', 'zerolatency',
  '-r', fps,
  '-g', String(Number(fps) * 2),
  '-b:v', bitrate,
  '-maxrate', bitrate,
  '-bufsize', '2400k',
  '-pix_fmt', 'yuv420p',
  '-c:a', 'aac',
  '-b:a', '128k',
  '-ar', '44100',
  '-ac', '1',
)

if (recordDir) {
  try {
    const directory = resolve(recordDir)
    mkdirSync(directory, { recursive: true })
    const session = mkdtempSync(join(directory, 'ovmux-'))
    const recording = join(session, 'stream.mkv')
    const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'"
    console.log(`Yerel kayit   : ${recording}`)
    ffmpegArgs.push(
      '-map', '0:v:0', '-map', '1:a:0', '-flags', '+global_header', '-f', 'tee',
      `[f=matroska]${quote(recording)}|[f=flv:onfail=ignore:flvflags=no_duration_filesize]${quote(rtmpUrl)}`,
    )
  } catch (error) {
    console.error(`Kayit dizini hazirlanamadi: ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)
  }
} else {
  ffmpegArgs.push('-f', 'flv', rtmpUrl)
}

const child = spawn('ffmpeg', ffmpegArgs, { stdio: 'inherit' })
child.on('error', (err) => {
  const nodeErr = err as NodeJS.ErrnoException
  if (nodeErr.code === 'ENOENT') {
    console.error('ffmpeg bulunamadi! Kurulum: sudo apt install ffmpeg')
  } else {
    console.error('ffmpeg hatasi:', nodeErr.message)
  }
  process.exit(1)
})
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)))
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => child.kill(signal))
}
