#!/usr/bin/env node
/**
 * OvMux — ESP32-CAM (MJPEG) + Bluetooth/PC Mikrofonu -> Birlesik MP4 (H.264 + AAC) Kaydi
 * ve otomatik olarak WiFi uzerinden ESP32-CAM MicroSD kartina yukleme araci.
 *
 * Kullanim:
 *   npm run record -- --ip 192.168.1.50
 *   npm run record -- --ip 192.168.1.50 --duration 30
 *   npm run record -- --ip 192.168.1.50 --mic-device bluez_input.AA:BB:CC:DD:EE:FF
 *   npm run record -- --list-mics
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, statSync, unlinkSync } from 'node:fs'
import { basename, dirname } from 'node:path'

import {
  buildFfmpegArgs,
  parseRecordArgs,
  resolveUniqueFilePath,
  uploadFileToSd,
} from './record-lib.ts'
import type { RecordOptions } from './record-lib.ts'

function printUsage(): void {
  console.log(`Kullanim:
  # Bluetooth kulaklik (varsayilan PC mikrofonu) + ESP32-CAM -> MP4 & otomatik SD kart:
  npm run record -- --ip <ESP32_IP>

  # Belirli sure kaydet (saniye) ve otomatik SD karta yaz:
  npm run record -- --ip <ESP32_IP> --duration 60

  # Belirli mikrofon cihazi sec:
  npm run record -- --ip <ESP32_IP> --mic-device <PULSE_SOURCE>

  # Sadece bilgisayara kaydet (SD karta yukleme):
  npm run record -- --ip <ESP32_IP> --no-upload

  # SD karta basariyla yazildiktan sonra PC kopyasini sil:
  npm run record -- --ip <ESP32_IP> --delete-local

  # Bilgisayardaki / Bluetooth mikrofonlari listele:
  npm run record -- --list-mics

Opsiyonel:
  --mic pc|esp32|none   Ses kaynagi (varsayilan: pc)
  --mic-device default  PulseAudio/PipeWire mikrofon adi (varsayilan: default)
  --fps 15              Cikis FPS (varsayilan: 15)
  --crf 23              x264 kalite faktoru (varsayilan: 23, dusuk = yuksek kalite)
  --bitrate 1200k       Sabit video bitrate (--crf yerine kullanilir)
  --duration <saniye>   Otomatik durdurma suresi
  --out <dosya.mp4>     Yerel cikis yolu (varsayilan: recordings/rec_YYYYMMDD_HHMMSS.mp4)
  --name <dosya.mp4>    ESP32-CAM SD karttaki dosya adi (varsayilan: yerel dosya adi)
  --port 80             ESP32-CAM HTTP kontrol portu (varsayilan: 80)
  --stream-port 81      MJPEG stream portu (varsayilan: port + 1)
  --token <TOKEN>       API erisim anahtari (veya OVMUX_TOKEN ortam degiskeni — onerilen)
  --no-upload           SD karta yukleme yapma, sadece yerel kaydet
  --delete-local        SD yukleme basariliysa yerel kopyayi sil`)
}

function listMicrophones(): never {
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

async function main(): Promise<void> {
  let opts: RecordOptions
  try {
    opts = parseRecordArgs(process.argv.slice(2))
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error(`Hata: ${msg}\n`)
    printUsage()
    process.exit(1)
  }

  if (opts.help) {
    printUsage()
    process.exit(0)
  }

  if (opts.listMics) {
    listMicrophones()
  }

  mkdirSync(dirname(opts.outPath), { recursive: true })
  // Never overwrite an existing local recording; always allocate a brand-new filename.
  opts.outPath = resolveUniqueFilePath(opts.outPath)
  if (!opts.explicitName) {
    opts.remoteName = basename(opts.outPath)
  }

  const videoUrl = `http://${opts.ip}:${opts.streamPort}/stream`
  const audioDesc = opts.mic === 'pc'
    ? `Bilgisayar / Bluetooth mikrofonu (pulse:${opts.micDevice})`
    : opts.mic === 'esp32'
      ? `ESP32-CAM analog ses (http://${opts.ip}:${opts.port}/audio)`
      : 'Sessiz (anullsrc)'

  console.log(`Video kaynagi : ${videoUrl}`)
  console.log(`Ses kaynagi   : ${audioDesc}`)
  console.log(`Yerel dosya   : ${opts.outPath}`)
  if (opts.upload) {
    console.log(`SD kart hedef : /sdcard/recordings/${opts.remoteName}`)
  } else {
    console.log('SD kart hedef : Kapali (--no-upload)')
  }
  console.log('Kaydi durdurmak ve MP4 dosyasini kapatmak icin Ctrl+C basin...\n')

  const ffmpegArgs = buildFfmpegArgs(opts)
  // Spawn detached so terminal Ctrl+C (SIGINT) hits only record.ts, letting us
  // stop ffmpeg cleanly via 'q\n' (exit 0) instead of ffmpeg exiting 255 on SIGINT.
  const child = spawn('ffmpeg', ffmpegArgs, {
    detached: true,
    stdio: ['pipe', 'inherit', 'inherit'],
  })
  child.stdin.on('error', () => {})

  let stopRequested = false
  let forceKilled = false
  let termFallbackTimer: ReturnType<typeof setTimeout> | null = null
  let killFallbackTimer: ReturnType<typeof setTimeout> | null = null

  const clearStopTimers = (): void => {
    if (termFallbackTimer) {
      clearTimeout(termFallbackTimer)
      termFallbackTimer = null
    }
    if (killFallbackTimer) {
      clearTimeout(killFallbackTimer)
      killFallbackTimer = null
    }
  }

  const killChild = (sig: NodeJS.Signals): void => {
    try {
      if (child.pid) process.kill(-child.pid, sig)
    } catch {
      try {
        child.kill(sig)
      } catch {}
    }
  }

  const cleanupOrphan = (): void => {
    if (child.exitCode === null && child.signalCode === null) {
      killChild('SIGKILL')
    }
  }
  process.once('exit', cleanupOrphan)

  const handleStopSignal = (): void => {
    if (!stopRequested) {
      stopRequested = true
      console.log('\nKayit durduruluyor, MP4 basligi kapatiliyor...')
      try {
        child.stdin.write('q\n')
      } catch {
        killChild('SIGTERM')
      }
      termFallbackTimer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) {
          killChild('SIGTERM')
          killFallbackTimer = setTimeout(() => {
            if (child.exitCode === null && child.signalCode === null) {
              killChild('SIGKILL')
            }
          }, 2000)
        }
      }, 5000)
    } else if (!forceKilled) {
      forceKilled = true
      clearStopTimers()
      console.log('\nZorla sonlandiriliyor (SD yukleme iptal edildi)...')
      killChild('SIGKILL')
    }
  }

  process.on('SIGINT', handleStopSignal)
  process.on('SIGTERM', handleStopSignal)

  let exitCode = 1
  try {
    exitCode = await new Promise<number>((resolvePromise, rejectPromise) => {
      child.on('error', (err) => {
        clearStopTimers()
        rejectPromise(err)
      })
      child.on('exit', (code) => {
        clearStopTimers()
        resolvePromise(code ?? 1)
      })
    })
  } catch (err) {
    const nodeErr = err as NodeJS.ErrnoException
    if (nodeErr.code === 'ENOENT') {
      console.error('ffmpeg bulunamadi! Kurulum: sudo apt install ffmpeg')
    } else {
      console.error('ffmpeg baslatma hatasi:', nodeErr.message)
    }
    process.exit(1)
  } finally {
    clearStopTimers()
    process.off('SIGINT', handleStopSignal)
    process.off('SIGTERM', handleStopSignal)
    process.off('exit', cleanupOrphan)
  }

  if (forceKilled) {
    process.exit(130)
  }

  if (exitCode !== 0) {
    console.error(`\nffmpeg hata koduyla cikti (${exitCode}). SD yukleme yapilmadi.`)
    process.exit(exitCode)
  }

  if (!existsSync(opts.outPath) || statSync(opts.outPath).size === 0) {
    console.error('\nCikis MP4 dosyasi olusmadi veya bos. SD yukleme yapilmadi.')
    process.exit(1)
  }

  const sizeMb = (statSync(opts.outPath).size / (1024 * 1024)).toFixed(2)
  console.log(`\nBirlesik MP4 hazir: ${opts.outPath} (${sizeMb} MB)`)

  if (!opts.upload) {
    process.exit(0)
  }

  try {
    const res = await uploadFileToSd({
      filePath: opts.outPath,
      ip: opts.ip,
      port: opts.port,
      token: opts.token,
      remoteName: opts.remoteName,
      onProgress: ({ sent, total }) => {
        const pct = Math.min(100, Math.round((sent / total) * 100))
        const sentMb = (sent / (1024 * 1024)).toFixed(2)
        const totalMb = (total / (1024 * 1024)).toFixed(2)
        process.stdout.write(`\rESP32-CAM SD karta yukleniyor: ${pct}% (${sentMb} / ${totalMb} MB)`)
      },
    })
    process.stdout.write('\n')

    const hostPort = opts.port === 80 ? opts.ip : `${opts.ip}:${opts.port}`
    console.log(`SD karta kaydedildi: /sdcard/recordings/${res.name} (${(res.size / (1024 * 1024)).toFixed(2)} MB)`)
    console.log(`Indir / izle       : http://${hostPort}/sd/${encodeURIComponent(res.name)}`)

    if (opts.deleteLocal) {
      unlinkSync(opts.outPath)
      console.log(`Yerel kopya silindi: ${opts.outPath}`)
    }
  } catch (err) {
    process.stdout.write('\n')
    const msg = err instanceof Error ? err.message : String(err)
    console.error(`Hata: ${msg}`)
    console.error(`Yerel kaydiniz korundu: ${opts.outPath}`)
    process.exit(1)
  }
}

void main()
