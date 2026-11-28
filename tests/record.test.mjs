import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  buildFfmpegArgs,
  buildMp4OutputArgs,
  defaultRecordingFilename,
  isValidRemoteFilename,
  parseRecordArgs,
  uploadFileToSd,
} from '../scripts/record-lib.mjs'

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
  assert.ok(pcArgs.includes('libx264'))
  assert.ok(pcArgs.includes('-fps_mode'))
  assert.ok(pcArgs.includes('cfr'))
  assert.ok(pcArgs.includes('-crf'))
  assert.ok(pcArgs.includes('23'))
  assert.ok(pcArgs.includes('aresample=async=1:first_pts=0'))
  assert.ok(pcArgs.includes('aac'))
  assert.ok(pcArgs.includes('-movflags'))
  assert.ok(pcArgs.includes('+faststart'))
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

  let mode = 'ok'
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

    const chunks = []
    req.on('data', (c) => chunks.push(c))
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

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()

  try {
    // 1. Success upload
    const progressEvents = []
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
    assert.equal(progressEvents.at(-1).sent, 65536)
    assert.equal(progressEvents.at(-1).total, 65536)

    // 2. 409 Busy error
    mode = 'busy'
    await assert.rejects(
      () => uploadFileToSd({ filePath, ip: '127.0.0.1', port, remoteName: 'clip.mp4' }),
      /SD kart mesgul/
    )
    assert.equal(existsSync(filePath), true)

    // 3. 503 No SD error
    mode = 'nosd'
    await assert.rejects(
      () => uploadFileToSd({ filePath, ip: '127.0.0.1', port, remoteName: 'clip.mp4' }),
      /MicroSD kart hazir degil/
    )
    assert.equal(existsSync(filePath), true)

    // 4. Premature disconnect mid-upload
    mode = 'disconnect'
    await assert.rejects(
      () => uploadFileToSd({ filePath, ip: '127.0.0.1', port, remoteName: 'clip.mp4' })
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
    child.stderr.on('data', (d) => { stderr += d.toString() })

    await new Promise((resolve) => setTimeout(resolve, 1100))
    child.stdin.write('q\n')

    const code = await new Promise((resolve, reject) => {
      child.on('error', reject)
      child.on('exit', (exitCode) => resolve(exitCode))
    })

    assert.equal(code, 0, `ffmpeg exited with ${code}: ${stderr}`)
    assert.equal(existsSync(outPath), true)

    const probe = spawnSync(
      'ffprobe',
      ['-v', 'error', '-show_streams', '-of', 'json', outPath],
      { encoding: 'utf8' }
    )
    assert.equal(probe.status, 0, probe.stderr)
    const parsed = JSON.parse(probe.stdout)
    const codecs = parsed.streams.map((s) => s.codec_name)
    assert.ok(codecs.includes('h264'), `expected h264 stream, got ${codecs}`)
    assert.ok(codecs.includes('aac'), `expected aac stream, got ${codecs}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
