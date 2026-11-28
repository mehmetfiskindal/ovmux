import { createReadStream, existsSync, statSync } from 'node:fs'
import http from 'node:http'
import { basename, dirname, join, resolve } from 'node:path'

const SAFE_FILENAME_RE = /^[A-Za-z0-9._-]+$/
const SAFE_HOST_RE = /^[A-Za-z0-9.-]+$/
const VALID_MICS = new Set(['pc', 'esp32', 'none'])

export function isValidHost(host) {
  if (typeof host !== 'string' || host.length === 0 || host.length > 253) {
    return false
  }
  if (host.startsWith('-') || host.startsWith('.') || host.endsWith('.')) {
    return false
  }
  return SAFE_HOST_RE.test(host)
}

export function isValidApiToken(token) {
  if (typeof token !== 'string') {
    return false
  }
  return !/[\r\n]/.test(token) && token.length <= 200
}

export function isValidRemoteFilename(name) {
  if (typeof name !== 'string' || name.length === 0 || name.length > 64) {
    return false
  }
  if (name.startsWith('.') || name.includes('..')) {
    return false
  }
  return SAFE_FILENAME_RE.test(name)
}

export function defaultRecordingFilename(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  const y = now.getFullYear()
  const mo = pad(now.getMonth() + 1)
  const d = pad(now.getDate())
  const h = pad(now.getHours())
  const mi = pad(now.getMinutes())
  const s = pad(now.getSeconds())
  return `rec_${y}${mo}${d}_${h}${mi}${s}.mp4`
}

export function makeIndexedFilename(baseName, index) {
  if (index === 0) return baseName
  const dot = baseName.lastIndexOf('.')
  const hasExt = dot > 0
  let stem = hasExt ? baseName.slice(0, dot) : baseName
  const ext = hasExt ? baseName.slice(dot) : ''
  const suffix = `_${index}`
  const maxLen = 64
  if (stem.length + suffix.length + ext.length > maxLen) {
    const reserved = suffix.length + ext.length
    const maxStem = reserved < maxLen ? maxLen - reserved : 1
    stem = stem.slice(0, maxStem)
  }
  return `${stem}${suffix}${ext}`
}

export function resolveUniqueFilePath(filePath, checkExists = existsSync) {
  const dir = dirname(filePath)
  const base = basename(filePath)
  for (let i = 0; i <= 9999; i++) {
    const candidate = join(dir, makeIndexedFilename(base, i))
    if (!checkExists(candidate)) {
      return candidate
    }
  }
  throw new Error(`Yeni kayit dosya adi olusturulamadi: ${filePath}`)
}

export function parseRecordArgs(argv, now = new Date(), env = process.env) {
  const listMics = argv.includes('--list-mics')
  const help = argv.includes('--help') || argv.includes('-h')

  if (help || listMics) {
    return {
      help,
      listMics,
      ip: '',
      port: 80,
      streamPort: 81,
      token: '',
      mic: 'pc',
      micDevice: 'default',
      fps: '15',
      crf: '23',
      bitrate: '',
      duration: '',
      outPath: '',
      remoteName: '',
      explicitName: false,
      upload: true,
      deleteLocal: false,
    }
  }

  const getArg = (flag, fallback = '') => {
    const idx = argv.indexOf(flag)
    return idx !== -1 && argv[idx + 1] !== undefined ? argv[idx + 1] : fallback
  }

  const ip = getArg('--ip')
  if (!ip) {
    throw new Error('--ip parametresi gerekli (orn. --ip 192.168.1.50)')
  }
  if (!isValidHost(ip)) {
    throw new Error(`Gecersiz --ip degeri: ${ip}`)
  }

  const token = getArg('--token', (env && env.OVMUX_TOKEN) || '')
  if (!isValidApiToken(token)) {
    throw new Error('Gecersiz --token / OVMUX_TOKEN degeri (satir sonu iceremez, maks. 200 karakter)')
  }

  const port = Number(getArg('--port', '80'))
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Gecersiz --port degeri: ${getArg('--port')}`)
  }

  const streamPort = Number(getArg('--stream-port', String(port + 1)))
  if (!Number.isInteger(streamPort) || streamPort < 1 || streamPort > 65535) {
    throw new Error(`Gecersiz --stream-port degeri: ${getArg('--stream-port')}`)
  }

  const mic = getArg('--mic', 'pc').toLowerCase()
  if (!VALID_MICS.has(mic)) {
    throw new Error(`Gecersiz --mic degeri: ${mic} (secenekler: pc, esp32, none)`)
  }

  const micDevice = getArg('--mic-device', 'default')
  const fps = getArg('--fps', '15')
  const crf = getArg('--crf', '23')
  const bitrate = getArg('--bitrate', '')
  const duration = getArg('--duration', '')
  if (duration !== '') {
    const numDur = Number(duration)
    if (!Number.isFinite(numDur) || numDur <= 0) {
      throw new Error(`Gecersiz --duration degeri: ${duration} (pozitif saniye olmali)`)
    }
  }

  const upload = !argv.includes('--no-upload')
  const deleteLocal = argv.includes('--delete-local')
  const defaultName = defaultRecordingFilename(now)
  const rawOut = getArg('--out', '')
  const outPath = rawOut || resolve('recordings', defaultName)
  const rawName = getArg('--name', '')
  const remoteName = rawName || basename(outPath)

  if ((upload || rawName !== '') && !isValidRemoteFilename(remoteName)) {
    throw new Error(
      `Gecersiz SD dosya adi: "${remoteName}" (yalnizca A-Z, 0-9, ., _, -; . ile baslayamaz, .. iceremez, maks. 64 karakter)`
    )
  }

  return {
    help: false,
    listMics: false,
    ip,
    port,
    streamPort,
    token,
    mic,
    micDevice,
    fps,
    crf,
    bitrate,
    duration,
    outPath,
    remoteName,
    explicitName: rawName !== '',
    upload,
    deleteLocal,
  }
}

export function buildMp4OutputArgs({ fps, crf, bitrate, duration, outPath }) {
  const args = []
  if (duration) {
    args.push('-t', String(duration))
  }
  args.push(
    '-vf', 'setpts=PTS-STARTPTS',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-fps_mode', 'cfr',
    '-r', String(fps),
    '-pix_fmt', 'yuv420p',
  )
  if (bitrate) {
    args.push('-b:v', String(bitrate))
  } else {
    args.push('-crf', String(crf))
  }
  args.push(
    '-af', 'asetpts=PTS-STARTPTS,aresample=async=1:first_pts=0',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-ar', '44100',
    '-ac', '1',
    '-movflags', '+faststart',
    '-n',
    outPath,
  )
  return args
}

export function buildFfmpegArgs(opts) {
  const videoUrl = `http://${opts.ip}:${opts.streamPort}/stream`
  const audioUrl = `http://${opts.ip}:${opts.port}/audio`
  const authHeaderArgs = opts.token ? ['-headers', `Authorization: Bearer ${opts.token}\r\n`] : []

  const args = [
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

  if (opts.mic === 'pc') {
    args.push('-thread_queue_size', '512', '-f', 'pulse', '-i', opts.micDevice)
  } else if (opts.mic === 'esp32') {
    args.push('-thread_queue_size', '512', ...authHeaderArgs, '-f', 'wav', '-i', audioUrl)
  } else {
    args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=mono:sample_rate=44100')
  }

  args.push(...buildMp4OutputArgs(opts))
  return args
}

export function uploadFileToSd({
  filePath,
  ip,
  port = 80,
  token = '',
  remoteName,
  onProgress,
  timeoutMs = 120000,
}) {
  if (!isValidHost(ip)) {
    return Promise.reject(new Error(`Gecersiz ESP32-CAM IP/host degeri: ${ip}`))
  }
  if (!isValidApiToken(token)) {
    return Promise.reject(new Error('Gecersiz API token degeri'))
  }
  if (!isValidRemoteFilename(remoteName)) {
    return Promise.reject(new Error(`Gecersiz SD dosya adi: ${remoteName}`))
  }

  let total = 0
  try {
    total = statSync(filePath).size
  } catch (err) {
    return Promise.reject(new Error(`Kayit dosyasi okunamadi (${filePath}): ${err.message}`))
  }
  if (total <= 0) {
    return Promise.reject(new Error(`Kayit dosyasi bos: ${filePath}`))
  }

  return new Promise((resolvePromise, rejectPromise) => {
    let settled = false
    let fileStream = null
    let req = null

    const done = (err, val) => {
      if (settled) return
      settled = true
      if (fileStream) {
        if (req) fileStream.unpipe(req)
        fileStream.destroy()
      }
      if (err && req && !req.destroyed) {
        req.destroy()
      }
      if (err) rejectPromise(err)
      else resolvePromise(val)
    }

    const path = `/api/sd/upload?name=${encodeURIComponent(remoteName)}`
    const headers = {
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(total),
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }
    req = http.request(
      {
        hostname: ip,
        port,
        path,
        method: 'POST',
        headers,
      },
      (res) => {
        const chunks = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('aborted', () => done(new Error('ESP32-CAM yaniti yarida kesildi')))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          let parsed = null
          try {
            parsed = JSON.parse(text)
          } catch {
            parsed = null
          }

          const status = res.statusCode ?? 0
          if (status >= 200 && status < 300 && parsed && parsed.ok === true) {
            done(null, {
              ok: true,
              name: parsed.name || remoteName,
              size: typeof parsed.size === 'number' ? parsed.size : total,
            })
            return
          }

          const reason = (parsed && parsed.error) || text.trim() || `HTTP ${status}`
          done(new Error(`SD yukleme basarisiz (HTTP ${status}): ${reason}`))
        })
      },
    )

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`SD yukleme zaman asimina ugradi (${timeoutMs} ms)`))
    })

    req.on('error', (err) => {
      done(new Error(`ESP32-CAM baglanti hatasi: ${err.message}`))
    })

    fileStream = createReadStream(filePath)
    let sent = 0
    fileStream.on('data', (chunk) => {
      if (settled) return
      sent += chunk.length
      if (typeof onProgress === 'function') {
        onProgress({ sent, total })
      }
    })
    fileStream.on('error', (err) => {
      done(new Error(`Dosya okuma hatasi: ${err.message}`))
    })

    fileStream.pipe(req)
  })
}
