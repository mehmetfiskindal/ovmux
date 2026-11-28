import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  buildFfmpegArgs,
  buildMp4OutputArgs,
  defaultRecordingFilename,
  isValidApiToken,
  isValidHost,
  isValidRemoteFilename,
  parseRecordArgs,
  resolveUniqueFilePath,
  uploadFileToSd,
} from '../scripts/record-lib.ts'
import type { UploadProgress } from '../scripts/record-lib.ts'

interface FfprobeStream {
  codec_name?: string
  nb_frames?: string
}

interface FfprobeOutput {
  streams: FfprobeStream[]
}

function getBoundPort(server: http.Server): number {
  const addr = server.address() as AddressInfo | null
  assert.ok(addr && typeof addr === 'object', 'expected bound AddressInfo')
  return addr.port
}

test('isValidRemoteFilename accepts safe names and rejects unsafe ones', () => {
  assert.equal(isValidRemoteFilename('rec_20261128_134000.mp4'), true)
  assert.equal(isValidRemoteFilename('clip-01.MP4'), true)
  assert.equal(isValidRemoteFilename('a'.repeat(64)), true)

  assert.equal(isValidRemoteFilename(''), false)
  assert.equal(isValidRemoteFilename('.'), false)
  assert.equal(isValidRemoteFilename('..'), false)
  assert.equal(isValidRemoteFilename('.hidden.mp4'), false)
  assert.equal(isValidRemoteFilename('../evil.mp4'), false)
  assert.equal(isValidRemoteFilename('sub/clip.mp4'), false)
  assert.equal(isValidRemoteFilename('sub\\clip.mp4'), false)
  assert.equal(isValidRemoteFilename('a..b.mp4'), false)
  assert.equal(isValidRemoteFilename('bad name.mp4'), false)
  assert.equal(isValidRemoteFilename('a'.repeat(65)), false)
})

test('parseRecordArgs applies safe defaults for Bluetooth PC mic recording', () => {
  const fixedNow = new Date(2026, 10, 28, 13, 40, 0)
  const opts = parseRecordArgs(['--ip', '192.168.1.50'], fixedNow)

  assert.equal(opts.help, false)
  assert.equal(opts.listMics, false)
  assert.equal(opts.ip, '192.168.1.50')
  assert.equal(opts.port, 80)
  assert.equal(opts.streamPort, 81)
  assert.equal(opts.mic, 'pc')
  assert.equal(opts.micDevice, 'default')
  assert.equal(opts.fps, '15')
  assert.equal(opts.crf, '23')
  assert.equal(opts.bitrate, '')
  assert.equal(opts.duration, '')
  assert.equal(opts.upload, true)
  assert.equal(opts.deleteLocal, false)
  assert.equal(opts.remoteName, defaultRecordingFilename(fixedNow))
  assert.equal(opts.remoteName, 'rec_20261128_134000.mp4')
  assert.ok(opts.outPath.endsWith(join('recordings', 'rec_20261128_134000.mp4')))
})

test('parseRecordArgs handles custom flags and rejects invalid inputs', () => {
  const opts = parseRecordArgs([
    '--ip', '192.168.1.50',
    '--port', '8080',
    '--mic', 'esp32',
    '--mic-device', 'bluez_input.AA:BB:CC:DD:EE:FF',
    '--fps', '20',
    '--bitrate', '1500k',
    '--duration', '30',
    '--out', '/tmp/custom.mp4',
    '--name', 'demo.mp4',
    '--delete-local',
    '--no-upload',
  ])

  assert.equal(opts.port, 8080)
  assert.equal(opts.streamPort, 8081)
  assert.equal(opts.mic, 'esp32')
  assert.equal(opts.micDevice, 'bluez_input.AA:BB:CC:DD:EE:FF')
  assert.equal(opts.fps, '20')
  assert.equal(opts.bitrate, '1500k')
  assert.equal(opts.duration, '30')
  assert.equal(opts.outPath, '/tmp/custom.mp4')
  assert.equal(opts.remoteName, 'demo.mp4')
  assert.equal(opts.upload, false)
  assert.equal(opts.deleteLocal, true)

  assert.throws(() => parseRecordArgs([]), /--ip/)
  assert.throws(() => parseRecordArgs(['--ip', '192.168.1.50', '--mic', 'foo']), /--mic/)
  assert.throws(() => parseRecordArgs(['--ip', '192.168.1.50', '--duration', '0']), /--duration/)
  assert.throws(() => parseRecordArgs(['--ip', '192.168.1.50', '--duration', '-5']), /--duration/)
  assert.throws(() => parseRecordArgs(['--ip', '192.168.1.50', '--name', '../evil.mp4']), /dosya adi/i)
  assert.throws(() => parseRecordArgs(['--ip', '192.168.1.50', '--name', '.hidden.mp4']), /dosya adi/i)
  assert.throws(() => parseRecordArgs(['--ip', '192.168.1.50', '--name', 'bad name.mp4']), /dosya adi/i)

  assert.equal(parseRecordArgs(['--help']).help, true)
  assert.equal(parseRecordArgs(['--list-mics']).listMics, true)
})

test('buildFfmpegArgs builds valid FFmpeg args for pc, esp32, none, duration, and bitrate', () => {
  const pcArgs = buildFfmpegArgs({
    ip: '192.168.1.50',
    port: 80,
    streamPort: 81,
    mic: 'pc',
    micDevice: 'default',
    fps: '15',
    crf: '23',
    bitrate: '',
    duration: '',
    outPath: '/tmp/out.mp4',
  })

  assert.ok(pcArgs.includes('-f'))
  assert.ok(pcArgs.includes('mjpeg'))
  assert.ok(pcArgs.includes('http://192.168.1.50:81/stream'))
  assert.ok(pcArgs.includes('pulse'))
  assert.ok(pcArgs.includes('default'))
  assert.ok(pcArgs.includes('-vf'))
  assert.ok(pcArgs.includes('setpts=PTS-STARTPTS'))
  assert.ok(pcArgs.includes('libx264'))
  assert.ok(pcArgs.includes('-fps_mode'))
  assert.ok(pcArgs.includes('cfr'))
  assert.ok(pcArgs.includes('-crf'))
  assert.ok(pcArgs.includes('23'))
  assert.ok(pcArgs.includes('asetpts=PTS-STARTPTS,aresample=async=1:first_pts=0'))
  assert.ok(pcArgs.includes('aac'))
  assert.ok(pcArgs.includes('-movflags'))
  assert.ok(pcArgs.includes('+faststart'))
  assert.ok(pcArgs.includes('-n'))
  assert.ok(!pcArgs.includes('-y'))
  assert.equal(pcArgs.at(-1), '/tmp/out.mp4')

  const espArgs = buildFfmpegArgs({
    ip: '192.168.1.50',
    port: 80,
    streamPort: 81,
    mic: 'esp32',
    micDevice: 'default',
    fps: '20',
    crf: '23',
    bitrate: '1200k',
    duration: '12',
    outPath: '/tmp/esp.mp4',
  })
  assert.ok(espArgs.includes('wav'))
  assert.ok(espArgs.includes('http://192.168.1.50:80/audio'))
  assert.ok(espArgs.includes('-t'))
  assert.ok(espArgs.includes('12'))
  assert.ok(espArgs.includes('-b:v'))
  assert.ok(espArgs.includes('1200k'))
  assert.ok(!espArgs.includes('-crf'))

  const noneArgs = buildFfmpegArgs({
    ip: '192.168.1.50',
    port: 80,
    streamPort: 81,
    mic: 'none',
    micDevice: 'default',
    fps: '15',
    crf: '23',
    bitrate: '',
    duration: '',
    outPath: '/tmp/none.mp4',
  })
  assert.ok(noneArgs.includes('lavfi'))
  assert.ok(noneArgs.includes('anullsrc=channel_layout=mono:sample_rate=44100'))
})

test('uploadFileToSd streams exact bytes, reports progress, and handles server errors cleanly', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'esp32cam-upload-test-'))
  const filePath = join(dir, 'clip.mp4')
  const payload = Buffer.alloc(65536)
  for (let i = 0; i < payload.length; i++) payload[i] = i & 0xff
  writeFileSync(filePath, payload)

  let mode: 'ok' | 'busy' | 'nosd' | 'disconnect' = 'ok'
  let receivedUrl = ''
  let receivedLen = ''
  let receivedBody = Buffer.alloc(0)

  const server = http.createServer((req, res) => {
    receivedUrl = req.url || ''
    receivedLen = String(req.headers['content-length'] || '')

    if (mode === 'disconnect') {
      req.once('data', () => {
        req.socket.destroy()
      })
      return
    }

    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      receivedBody = Buffer.concat(chunks)
      if (mode === 'busy') {
        res.writeHead(409, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: false, error: 'SD kart mesgul' }))
        return
      }
      if (mode === 'nosd') {
        res.writeHead(503, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: false, error: 'MicroSD kart hazir degil' }))
        return
      }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ ok: true, name: 'clip.mp4', size: receivedBody.length }))
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = getBoundPort(server)

  try {
    // 1. Success upload
    const progressEvents: UploadProgress[] = []
    const result = await uploadFileToSd({
      filePath,
      ip: '127.0.0.1',
      port,
      remoteName: 'clip.mp4',
      onProgress: (p) => progressEvents.push(p),
    })

    assert.equal(receivedUrl, '/api/sd/upload?name=clip.mp4')
    assert.equal(receivedLen, String(payload.length))
    assert.equal(Buffer.compare(receivedBody, payload), 0)
    assert.deepEqual(result, { ok: true, name: 'clip.mp4', size: 65536 })
    assert.ok(progressEvents.length > 0)
    assert.equal(progressEvents.at(-1)?.sent, 65536)
    assert.equal(progressEvents.at(-1)?.total, 65536)

    // 2. 409 Busy error
    mode = 'busy'
    await assert.rejects(
      () => uploadFileToSd({ filePath, ip: '127.0.0.1', port, remoteName: 'clip.mp4' }),
      /SD kart mesgul/,
    )
    assert.equal(existsSync(filePath), true)

    // 3. 503 No SD error
    mode = 'nosd'
    await assert.rejects(
      () => uploadFileToSd({ filePath, ip: '127.0.0.1', port, remoteName: 'clip.mp4' }),
      /MicroSD kart hazir degil/,
    )
    assert.equal(existsSync(filePath), true)

    // 4. Premature disconnect mid-upload
    mode = 'disconnect'
    await assert.rejects(
      () => uploadFileToSd({ filePath, ip: '127.0.0.1', port, remoteName: 'clip.mp4' }),
    )
    assert.equal(existsSync(filePath), true)
  } finally {
    server.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('real FFmpeg output flags + graceful q stop produce playable H.264 + AAC MP4', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'esp32cam-ffmpeg-test-'))
  const outPath = join(dir, 'muxed.mp4')

  try {
    const args = [
      '-hide_banner',
      '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=15',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100',
      ...buildMp4OutputArgs({ fps: '15', crf: '23', bitrate: '', duration: '', outPath }),
    ]

    const child = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] })
    let stderr = ''
    child.stderr.on('data', (d: Buffer) => { stderr += d.toString() })

    await new Promise((resolve) => setTimeout(resolve, 1100))
    child.stdin.write('q\n')

    const code = await new Promise<number | null>((resolve, reject) => {
      child.on('error', reject)
      child.on('exit', (exitCode) => resolve(exitCode))
    })

    assert.equal(code, 0, `ffmpeg exited with ${code}: ${stderr}`)
    assert.equal(existsSync(outPath), true)

    const probe = spawnSync(
      'ffprobe',
      ['-v', 'error', '-show_streams', '-of', 'json', outPath],
      { encoding: 'utf8' },
    )
    assert.equal(probe.status, 0, probe.stderr)
    const parsed = JSON.parse(probe.stdout) as FfprobeOutput
    const codecs = parsed.streams.map((s) => s.codec_name)
    assert.ok(codecs.includes('h264'), `expected h264 stream, got ${codecs}`)
    assert.ok(codecs.includes('aac'), `expected aac stream, got ${codecs}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('record.ts handles process-group SIGINT (Ctrl+C) cleanly and uploads playable MP4', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'esp32cam-ctrlc-test-'))
  const outPath = join(dir, 'ctrlc.mp4')
  const uploadedPath = join(dir, 'uploaded.mp4')

  // Generate one real tiny JPEG frame for the mock MJPEG stream
  const jpegRes = spawnSync(
    'ffmpeg',
    [
      '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=blue:s=160x120:r=15:d=0.1',
      '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-',
    ],
    { maxBuffer: 1024 * 1024 },
  )
  assert.equal(jpegRes.status, 0, 'failed to synthesize test JPEG frame')
  const jpegFrame = jpegRes.stdout
  assert.ok(jpegFrame.length > 100)

  const streamTimers = new Set<ReturnType<typeof setInterval>>()
  let uploadedUrl = ''
  let uploadedBuf = Buffer.alloc(0)

  const server = http.createServer((req, res) => {
    if (req.url === '/stream') {
      res.writeHead(200, {
        'Content-Type': 'multipart/x-mixed-replace;boundary=geastackframe',
        'Cache-Control': 'no-cache',
      })
      const sendFrame = (): void => {
        if (res.writableEnded || res.destroyed) return
        res.write(
          `\r\n--geastackframe\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpegFrame.length}\r\n\r\n`,
        )
        res.write(jpegFrame)
      }
      sendFrame()
      const timer = setInterval(sendFrame, 65)
      streamTimers.add(timer)
      req.on('close', () => {
        clearInterval(timer)
        streamTimers.delete(timer)
      })
      return
    }

    if (req.method === 'POST' && req.url?.startsWith('/api/sd/upload?')) {
      uploadedUrl = req.url
      const chunks: Buffer[] = []
      req.on('data', (c: Buffer) => chunks.push(c))
      req.on('end', () => {
        uploadedBuf = Buffer.concat(chunks)
        writeFileSync(uploadedPath, uploadedBuf)
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true, name: 'ctrlc.mp4', size: uploadedBuf.length }))
      })
      return
    }

    res.writeHead(404)
    res.end('not found')
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = getBoundPort(server)

  try {
    // Spawn record.ts in its own process group so kill(-pid, 'SIGINT') simulates real terminal Ctrl+C
    const cli = spawn(
      process.execPath,
      [
        'scripts/record.ts',
        '--ip', '127.0.0.1',
        '--port', String(port),
        '--stream-port', String(port),
        '--mic', 'none',
        '--out', outPath,
      ],
      { detached: true, stdio: ['ignore', 'pipe', 'pipe'] },
    )
    assert.ok(cli.pid, 'expected spawned CLI pid')
    const cliPid = cli.pid

    let stdout = ''
    let stderr = ''
    cli.stdout.on('data', (d: Buffer) => { stdout += d.toString() })
    cli.stderr.on('data', (d: Buffer) => { stderr += d.toString() })

    await new Promise((resolve) => setTimeout(resolve, 1400))
    process.kill(-cliPid, 'SIGINT')

    const code = await new Promise<number | null>((resolve, reject) => {
      const killer = setTimeout(() => {
        try { process.kill(-cliPid, 'SIGKILL') } catch {}
        reject(new Error(`record.ts hung after SIGINT\nstdout: ${stdout}\nstderr: ${stderr}`))
      }, 10000)
      cli.on('error', (err) => { clearTimeout(killer); reject(err) })
      cli.on('exit', (exitCode) => { clearTimeout(killer); resolve(exitCode) })
    })

    assert.equal(code, 0, `record.ts exited ${code} instead of 0\nstdout: ${stdout}\nstderr: ${stderr}`)
    assert.equal(uploadedUrl, '/api/sd/upload?name=ctrlc.mp4')
    assert.ok(uploadedBuf.length > 0)

    const probe = spawnSync(
      'ffprobe',
      ['-v', 'error', '-show_streams', '-of', 'json', uploadedPath],
      { encoding: 'utf8' },
    )
    assert.equal(probe.status, 0, probe.stderr)
    const streams = (JSON.parse(probe.stdout) as FfprobeOutput).streams
    const videoStream = streams.find((s) => s.codec_name === 'h264')
    const audioStream = streams.find((s) => s.codec_name === 'aac')
    assert.ok(videoStream, `expected h264 in uploaded MP4, got ${streams.map((s) => s.codec_name)}`)
    assert.ok(audioStream, `expected aac in uploaded MP4, got ${streams.map((s) => s.codec_name)}`)
    assert.ok(Number(videoStream.nb_frames) > 0, `expected >0 video frames, got ${videoStream.nb_frames}`)
    assert.ok(Number(audioStream.nb_frames) > 0, `expected >0 audio frames, got ${audioStream.nb_frames}`)
  } finally {
    for (const t of streamTimers) clearInterval(t)
    server.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('uploadFileToSd stops reading fileStream immediately on early 409 response', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'esp32cam-early409-test-'))
  const filePath = join(dir, 'big.mp4')
  writeFileSync(filePath, Buffer.alloc(8 * 1024 * 1024, 0x41))

  const server = http.createServer((_req, res) => {
    // Reply 409 immediately without draining request body
    res.writeHead(409, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ ok: false, error: 'SD kart mesgul' }))
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = getBoundPort(server)

  try {
    let settled = false
    let progressAfterSettled = 0

    await assert.rejects(
      () =>
        uploadFileToSd({
          filePath,
          ip: '127.0.0.1',
          port,
          remoteName: 'big.mp4',
          onProgress: () => {
            if (settled) progressAfterSettled++
          },
        }),
      /SD kart mesgul/,
    )
    settled = true

    await new Promise((resolve) => setTimeout(resolve, 150))
    assert.equal(progressAfterSettled, 0, 'fileStream continued reading after early 409 rejection')
    assert.equal(existsSync(filePath), true)
  } finally {
    server.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('resolveUniqueFilePath never overwrites existing recordings and increments suffix', () => {
  const dir = mkdtempSync(join(tmpdir(), 'esp32cam-unique-test-'))
  try {
    const base = join(dir, 'clip.mp4')
    assert.equal(resolveUniqueFilePath(base), base)

    writeFileSync(base, 'first')
    const second = resolveUniqueFilePath(base)
    assert.equal(second, join(dir, 'clip_1.mp4'))

    writeFileSync(second, 'second')
    const third = resolveUniqueFilePath(base)
    assert.equal(third, join(dir, 'clip_2.mp4'))

    // Long 64-char filename keeps valid <=64 char basename
    const longBase = join(dir, `${'a'.repeat(60)}.mp4`)
    writeFileSync(longBase, 'long')
    const longNext = resolveUniqueFilePath(longBase)
    assert.ok(longNext.endsWith('_1.mp4'))
    assert.ok((longNext.split('/').at(-1)?.length ?? 0) <= 64)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('parseRecordArgs tracks whether --name was explicitly supplied', () => {
  const implicit = parseRecordArgs(['--ip', '192.168.1.50', '--out', '/tmp/clip.mp4'])
  assert.equal(implicit.explicitName, false)
  assert.equal(implicit.remoteName, 'clip.mp4')

  const explicit = parseRecordArgs(['--ip', '192.168.1.50', '--out', '/tmp/clip.mp4', '--name', 'custom.mp4'])
  assert.equal(explicit.explicitName, true)
  assert.equal(explicit.remoteName, 'custom.mp4')
})

test('security validators reject unsafe hosts and CRLF tokens', () => {
  assert.equal(isValidHost('192.168.1.50'), true)
  assert.equal(isValidHost('ovmux.local'), true)
  assert.equal(isValidHost('192.168.1.50@evil.com'), false)
  assert.equal(isValidHost('192.168.1.50/path'), false)
  assert.equal(isValidHost('-bad.host'), false)

  assert.equal(isValidApiToken(''), true)
  assert.equal(isValidApiToken('my-strong-token_123'), true)
  assert.equal(isValidApiToken('bad\r\nX-Injected: 1'), false)

  assert.throws(() => parseRecordArgs(['--ip', '192.168.1.50@evil.com']), /--ip/)
  assert.throws(() => parseRecordArgs(['--ip', '192.168.1.50', '--token', 'bad\nline']), /token/i)
})

test('parseRecordArgs and buildFfmpegArgs propagate OVMUX_TOKEN as Bearer header', () => {
  const opts = parseRecordArgs(
    ['--ip', '192.168.1.50', '--mic', 'esp32'],
    new Date(2026, 10, 28, 13, 40, 0),
    { OVMUX_TOKEN: 'env-secret-token' },
  )
  assert.equal(opts.token, 'env-secret-token')

  const args = buildFfmpegArgs(opts)
  const headerIndices = args.reduce<number[]>((acc, val, idx) => {
    if (val === '-headers') acc.push(idx)
    return acc
  }, [])
  assert.equal(headerIndices.length, 2)
  assert.equal(args[headerIndices[0] + 1], 'Authorization: Bearer env-secret-token\r\n')
  assert.equal(args[headerIndices[1] + 1], 'Authorization: Bearer env-secret-token\r\n')
})

test('uploadFileToSd sends Authorization Bearer header and rejects 401 cleanly', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ovmux-auth-test-'))
  const filePath = join(dir, 'clip.mp4')
  writeFileSync(filePath, Buffer.from('fake-mp4-data'))

  let seenAuth = ''
  const server = http.createServer((req, res) => {
    seenAuth = req.headers.authorization || ''
    if (seenAuth !== 'Bearer top-secret') {
      res.writeHead(401, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ ok: false, error: 'Yetkisiz erisim' }))
      return
    }
    req.resume()
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ ok: true, name: 'clip.mp4', size: 13 }))
    })
  })

  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const port = getBoundPort(server)

    await assert.rejects(
      () => uploadFileToSd({ filePath, ip: '127.0.0.1', port, remoteName: 'clip.mp4' }),
      /HTTP 401.*Yetkisiz erisim/,
    )

    const okRes = await uploadFileToSd({
      filePath,
      ip: '127.0.0.1',
      port,
      token: 'top-secret',
      remoteName: 'clip.mp4',
    })
    assert.equal(seenAuth, 'Bearer top-secret')
    assert.equal(okRes.ok, true)
  } finally {
    server.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
