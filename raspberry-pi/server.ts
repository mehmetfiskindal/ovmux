/**
 * Headless IMX219 preview and MJPEG HTTP server for OvMux (geatsc / Node.js).
 *
 * Receives raw MJPEG bytes over TCP from `rpicam-vid --output tcp://127.0.0.1:<ingest-port>`
 * and serves `/`, `/api/status`, `/capture`, and `/stream` on `127.0.0.1:<port>`.
 */

import * as http from 'node:http'
import * as net from 'node:net'

const PREVIEW_HTML = `<!doctype html>
<html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>OvMux | Raspberry Pi</title>
<main><h1>OvMux</h1><img src="/stream" alt="Canli kamera" style="max-width:100%">
<p><a href="/capture" download="ovmux.jpg">Kareyi indir</a></p></main></html>
`

const MAX_BUFFER_BYTES = 16 * 1024 * 1024
const FRAME_WAIT_TIMEOUT_MS = 5000

interface ServerConfig {
  port: number
  ingestPort: number
}

interface FrameWaiter {
  settled: boolean
  timer: ReturnType<typeof setTimeout>
  resolve: (frame: Uint8Array | null) => void
}

function parseArgs(argv: readonly string[]): ServerConfig {
  let port = 8080
  let ingestPort = 9000

  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i]
    const next = argv[i + 1]
    if (arg === '--port' && next !== undefined) {
      const parsed = Number.parseInt(next, 10)
      if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 65535) {
        port = parsed
      }
      i += 1
    } else if (arg === '--ingest-port' && next !== undefined) {
      const parsed = Number.parseInt(next, 10)
      if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 65535) {
        ingestPort = parsed
      }
      i += 1
    }
  }

  return { port, ingestPort }
}

function findMarker(buf: Uint8Array, len: number, from: number, b0: number, b1: number): number {
  const limit = len - 1
  for (let i = from; i < limit; i += 1) {
    if (buf[i] === b0 && buf[i + 1] === b1) {
      return i
    }
  }
  return -1
}

function writeMultipartFrame(res: http.ServerResponse, frame: Uint8Array): boolean {
  if (res.writableEnded || res.destroyed) {
    return false
  }
  const header =
    '--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ' +
    String(frame.byteLength) +
    '\r\n\r\n'
  res.write(header)
  res.write(frame)
  res.write('\r\n')
  return true
}

class CameraHub {
  private buf: Uint8Array = new Uint8Array(256 * 1024)
  private bufLen: number = 0
  private latestFrame: Uint8Array | null = null
  private streamClients: http.ServerResponse[] = []
  private waiters: FrameWaiter[] = []

  isReady(): boolean {
    return this.latestFrame !== null
  }

  getLatestFrame(): Uint8Array | null {
    return this.latestFrame
  }

  waitForFrame(cb: (frame: Uint8Array | null) => void): void {
    if (this.latestFrame !== null) {
      cb(this.latestFrame)
      return
    }
    const waiter: FrameWaiter = {
      settled: false,
      timer: setTimeout(() => {
        if (waiter.settled) return
        waiter.settled = true
        this.removeWaiter(waiter)
        cb(null)
      }, FRAME_WAIT_TIMEOUT_MS),
      resolve: cb
    }
    this.waiters.push(waiter)
  }

  addStreamClient(res: http.ServerResponse): void {
    this.streamClients.push(res)
  }

  removeStreamClient(res: http.ServerResponse): void {
    const idx = this.streamClients.indexOf(res)
    if (idx >= 0) {
      this.streamClients.splice(idx, 1)
    }
  }

  resetSource(): void {
    this.bufLen = 0
    this.latestFrame = null
  }

  pushChunk(chunk: Uint8Array): void {
    if (chunk.byteLength === 0) return

    if (this.bufLen + chunk.byteLength > MAX_BUFFER_BYTES) {
      this.bufLen = 0
    }
    if (this.bufLen + chunk.byteLength > this.buf.byteLength) {
      let nextCap = this.buf.byteLength * 2
      while (nextCap < this.bufLen + chunk.byteLength) {
        nextCap *= 2
      }
      const grown = new Uint8Array(nextCap)
      grown.set(this.buf.subarray(0, this.bufLen), 0)
      this.buf = grown
    }

    this.buf.set(chunk, this.bufLen)
    this.bufLen += chunk.byteLength

    this.extractFrames()
  }

  private shiftLeft(offset: number): void {
    const remaining = this.bufLen - offset
    for (let i = 0; i < remaining; i += 1) {
      this.buf[i] = this.buf[offset + i]
    }
    this.bufLen = remaining
  }

  private extractFrames(): void {
    while (true) {
      const start = findMarker(this.buf, this.bufLen, 0, 0xff, 0xd8)
      if (start < 0) {
        // Keep the last byte in case 0xFF arrived at the end of a chunk
        if (this.bufLen > 1) {
          this.buf[0] = this.buf[this.bufLen - 1]
          this.bufLen = 1
        }
        return
      }
      if (start > 0) {
        this.shiftLeft(start)
      }

      const endIdx = findMarker(this.buf, this.bufLen, 2, 0xff, 0xd9)
      if (endIdx < 0) {
        return
      }

      const frameLen = endIdx + 2
      const frame = new Uint8Array(frameLen)
      frame.set(this.buf.subarray(0, frameLen), 0)

      this.shiftLeft(frameLen)

      this.onFrame(frame)
    }
  }

  private onFrame(frame: Uint8Array): void {
    this.latestFrame = frame

    if (this.waiters.length > 0) {
      const pending = this.waiters
      this.waiters = []
      for (let i = 0; i < pending.length; i += 1) {
        const w = pending[i]
        if (!w.settled) {
          w.settled = true
          clearTimeout(w.timer)
          w.resolve(frame)
        }
      }
    }

    let i = 0
    while (i < this.streamClients.length) {
      const client = this.streamClients[i]
      if (!writeMultipartFrame(client, frame)) {
        this.streamClients.splice(i, 1)
      } else {
        i += 1
      }
    }
  }

  private removeWaiter(target: FrameWaiter): void {
    const idx = this.waiters.indexOf(target)
    if (idx >= 0) {
      this.waiters.splice(idx, 1)
    }
  }
}

function sendBytes(
  res: http.ServerResponse,
  status: number,
  contentType: string,
  body: Uint8Array | string
): void {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store'
  })
  res.end(body)
}

function getPathname(rawUrl: string | undefined): string {
  const url = rawUrl ?? '/'
  const q = url.indexOf('?')
  return q >= 0 ? url.slice(0, q) : url
}

function main(): void {
  const config = parseArgs(process.argv)
  const hub = new CameraHub()

  const ingestServer = net.createServer((socket: net.Socket) => {
    hub.resetSource()
    socket.on('data', (chunk: Uint8Array | string) => {
      if (typeof chunk === 'string') {
        const encoded = new Uint8Array(chunk.length)
        for (let i = 0; i < chunk.length; i += 1) {
          encoded[i] = chunk.charCodeAt(i) & 0xff
        }
        hub.pushChunk(encoded)
      } else {
        hub.pushChunk(chunk)
      }
    })
    socket.on('close', () => {
      hub.resetSource()
    })
    socket.on('error', () => {
      hub.resetSource()
    })
  })

  ingestServer.listen(config.ingestPort, '127.0.0.1', () => {
    console.log('OvMux ingest: tcp://127.0.0.1:' + String(config.ingestPort))
  })

  const httpServer = http.createServer((req: http.IncomingMessage, res: http.ServerResponse) => {
    if (req.method !== 'GET') {
      sendBytes(res, 405, 'text/plain; charset=utf-8', 'Method Not Allowed')
      return
    }

    const path = getPathname(req.url)

    if (path === '/') {
      sendBytes(res, 200, 'text/html; charset=utf-8', PREVIEW_HTML)
      return
    }

    if (path === '/api/status') {
      const payload = JSON.stringify({ cameraReady: hub.isReady() })
      sendBytes(res, 200, 'application/json', payload)
      return
    }

    if (path === '/capture') {
      hub.waitForFrame((frame: Uint8Array | null) => {
        if (frame === null) {
          sendBytes(res, 503, 'text/plain; charset=utf-8', 'Camera unavailable')
          return
        }
        sendBytes(res, 200, 'image/jpeg', frame)
      })
      return
    }

    if (path === '/stream') {
      hub.waitForFrame((frame: Uint8Array | null) => {
        if (frame === null) {
          sendBytes(res, 503, 'text/plain; charset=utf-8', 'Camera unavailable')
          return
        }
        res.writeHead(200, {
          'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
          'Cache-Control': 'no-store'
        })
        if (!writeMultipartFrame(res, frame)) {
          return
        }
        hub.addStreamClient(res)
        req.on('close', () => {
          hub.removeStreamClient(res)
        })
        res.on('close', () => {
          hub.removeStreamClient(res)
        })
      })
      return
    }

    sendBytes(res, 404, 'text/plain; charset=utf-8', 'Not Found')
  })

  httpServer.listen(config.port, () => {
    console.log('OvMux: http://127.0.0.1:' + String(config.port))
  })
}

main()
