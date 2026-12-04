/**
 * Headless IMX219 preview and MJPEG HTTP server for OvMux (geatsc / Node.js).
 *
 * Receives raw MJPEG bytes over TCP from `rpicam-vid --output tcp://127.0.0.1:<ingest-port>`
 * and serves `/`, `/api/status`, `/capture`, and `/stream` on `0.0.0.0:<port>`.
 */

import * as http from 'node:http'
import * as net from 'node:net'

const PREVIEW_HTML = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>OvMux — Canlı Kamera</title>
<style>
  :root {
    --canvas: #121417;
    --surface: #1a1e24;
    --surface-hover: #232932;
    --border: #2a303a;
    --ink: #eceff4;
    --muted: #8e98a8;
    --signal: #e03e3e;
    --focus: #4c9aff;
  }

  * { box-sizing: border-box; }

  html, body {
    margin: 0;
    height: 100%;
    background: var(--canvas);
    color: var(--ink);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 14px;
    line-height: 1.4;
    -webkit-font-smoothing: antialiased;
  }

  .app {
    display: flex;
    flex-direction: column;
    height: 100dvh;
    min-height: 480px;
  }

  /* Top status strip */
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    height: 48px;
    padding: 0 18px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .brand h1 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--ink);
  }

  .tally {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--canvas);
    font-size: 12px;
    font-weight: 500;
    color: var(--muted);
  }

  .tally-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--muted);
  }

  .tally.live {
    color: var(--ink);
    border-color: rgba(224, 62, 62, 0.45);
  }

  .tally.live .tally-dot {
    background: var(--signal);
    box-shadow: 0 0 0 3px rgba(224, 62, 62, 0.2);
  }

  .telemetry {
    display: flex;
    align-items: center;
    gap: 18px;
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    color: var(--muted);
  }

  .metric {
    display: inline-flex;
    align-items: baseline;
    gap: 5px;
    white-space: nowrap;
  }

  .metric strong {
    color: var(--ink);
    font-weight: 500;
  }

  /* Main viewfinder stage */
  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #0a0c0e;
    overflow: hidden;
  }

  .frame-wrap {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    max-width: 100%;
    max-height: 100%;
  }

  #streamImg {
    display: block;
    max-width: 100%;
    max-height: calc(100dvh - 108px);
    width: auto;
    height: auto;
    object-fit: contain;
    background: #0a0c0e;
    user-select: none;
  }

  #streamImg.mirrored {
    transform: scaleX(-1);
  }

  .stage.fullscreen #streamImg {
    max-height: 100dvh;
  }

  /* Framing guides (rule of thirds + center mark) */
  .guides {
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
    transition: opacity 140ms ease;
  }

  .guides.visible {
    opacity: 1;
  }

  .guides::before,
  .guides::after {
    content: "";
    position: absolute;
    inset: 0;
  }

  .guides::before {
    background:
      linear-gradient(to right, transparent 33.33%, rgba(255, 255, 255, 0.22) 33.33%, rgba(255, 255, 255, 0.22) calc(33.33% + 1px), transparent calc(33.33% + 1px),
        transparent 66.66%, rgba(255, 255, 255, 0.22) 66.66%, rgba(255, 255, 255, 0.22) calc(66.66% + 1px), transparent calc(66.66% + 1px));
  }

  .guides::after {
    background:
      linear-gradient(to bottom, transparent 33.33%, rgba(255, 255, 255, 0.22) 33.33%, rgba(255, 255, 255, 0.22) calc(33.33% + 1px), transparent calc(33.33% + 1px),
        transparent 66.66%, rgba(255, 255, 255, 0.22) 66.66%, rgba(255, 255, 255, 0.22) calc(66.66% + 1px), transparent calc(66.66% + 1px));
  }

  .crosshair {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 18px;
    height: 18px;
    transform: translate(-50%, -50%);
  }

  .crosshair::before,
  .crosshair::after {
    content: "";
    position: absolute;
    background: rgba(255, 255, 255, 0.45);
  }

  .crosshair::before {
    top: 8px;
    left: 0;
    right: 0;
    height: 1px;
  }

  .crosshair::after {
    left: 8px;
    top: 0;
    bottom: 0;
    width: 1px;
  }

  /* Shutter flash */
  .shutter {
    position: absolute;
    inset: 0;
    background: #ffffff;
    opacity: 0;
    pointer-events: none;
  }

  .shutter.flash {
    animation: shutterFlash 220ms ease-out;
  }

  @keyframes shutterFlash {
    0% { opacity: 0.45; }
    100% { opacity: 0; }
  }

  /* Offline / waiting overlay */
  .empty-state {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 24px;
    text-align: center;
    background: rgba(10, 12, 14, 0.92);
  }

  .empty-state[hidden] {
    display: none;
  }

  .empty-state h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: var(--ink);
  }

  .empty-state p {
    margin: 0;
    max-width: 40ch;
    color: var(--muted);
    font-size: 13px;
  }

  /* Bottom instrument dock */
  .dock {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 60px;
    padding: 10px 18px;
    background: var(--surface);
    border-top: 1px solid var(--border);
    flex-shrink: 0;
    flex-wrap: wrap;
  }

  .dock-group {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .btn {
    appearance: none;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 36px;
    padding: 0 13px;
    border-radius: 6px;
    border: 1px solid var(--border);
    background: var(--canvas);
    color: var(--ink);
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: background 120ms ease, border-color 120ms ease;
  }

  .btn:hover {
    background: var(--surface-hover);
    border-color: #3a4250;
  }

  .btn:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .btn-primary {
    background: var(--ink);
    color: #121417;
    border-color: var(--ink);
  }

  .btn-primary:hover {
    background: #d8dee9;
    border-color: #d8dee9;
  }

  .btn[aria-pressed="true"] {
    border-color: var(--focus);
    background: rgba(76, 154, 255, 0.14);
    color: var(--ink);
  }

  .kbd {
    font-size: 11px;
    color: var(--muted);
    padding: 1px 5px;
    border-radius: 4px;
    border: 1px solid var(--border);
    background: var(--surface);
  }

  .btn-primary .kbd {
    color: #2e3440;
    border-color: rgba(18, 20, 23, 0.25);
    background: rgba(18, 20, 23, 0.08);
  }

  .toast {
    position: fixed;
    left: 50%;
    bottom: 74px;
    transform: translateX(-50%) translateY(8px);
    padding: 7px 14px;
    border-radius: 6px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--ink);
    font-size: 13px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 150ms ease, transform 150ms ease;
  }

  .toast.show {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }

  @media (max-width: 720px) {
    .topbar { padding: 0 12px; }
    .telemetry { gap: 10px; }
    .metric-hide-sm { display: none; }
    .dock { padding: 10px 12px; }
    .kbd { display: none; }
  }

  @media (prefers-reduced-motion: reduce) {
    .guides, .btn, .toast { transition: none; }
    .shutter.flash { animation: none; }
  }
</style>
</head>
<body>
<div class="app">
  <header class="topbar">
    <div class="brand">
      <h1>OvMux</h1>
      <span id="tally" class="tally" role="status" aria-live="polite">
        <span class="tally-dot" aria-hidden="true"></span>
        <span id="tallyText">Kamera bekleniyor</span>
      </span>
    </div>
    <div class="telemetry" aria-label="Akış telemetrisi">
      <span class="metric"><strong id="mFps">0.0</strong> fps</span>
      <span class="metric"><strong id="mSize">0</strong> KB</span>
      <span class="metric metric-hide-sm"><strong id="mClients">0</strong> izleyici</span>
      <span class="metric metric-hide-sm"><strong id="mUptime">00:00</strong></span>
    </div>
  </header>

  <main class="stage" id="stage">
    <div class="frame-wrap">
      <img id="streamImg" src="/stream" alt="Canlı kamera görüntüsü">
      <div id="guides" class="guides" aria-hidden="true">
        <div class="crosshair"></div>
      </div>
      <div id="shutter" class="shutter" aria-hidden="true"></div>
    </div>

    <div id="emptyState" class="empty-state" hidden>
      <h2 id="emptyTitle">Kamera akışı bekleniyor</h2>
      <p id="emptyDesc">Raspberry Pi üzerindeki kamera yayını bağlandığında görüntü otomatik olarak açılır.</p>
      <button type="button" class="btn" id="retryBtn">Akışı yeniden bağla</button>
    </div>
  </main>

  <footer class="dock">
    <div class="dock-group">
      <button type="button" class="btn btn-primary" id="captureBtn">
        Kare indir <span class="kbd">Space</span>
      </button>
      <button type="button" class="btn" id="gridBtn" aria-pressed="false">
        Izgara <span class="kbd">G</span>
      </button>
      <button type="button" class="btn" id="mirrorBtn" aria-pressed="false">
        Aynala <span class="kbd">M</span>
      </button>
      <button type="button" class="btn" id="fullscreenBtn" aria-pressed="false">
        Tam ekran <span class="kbd">F</span>
      </button>
    </div>
    <div class="dock-group">
      <button type="button" class="btn" id="reconnectBtn">
        Yenile <span class="kbd">R</span>
      </button>
      <button type="button" class="btn" id="copyBtn">
        Akış adresini kopyala
      </button>
    </div>
  </footer>
</div>

<div id="toast" class="toast" role="status" aria-live="polite"></div>

<script>
(() => {
  const img = document.getElementById('streamImg');
  const stage = document.getElementById('stage');
  const guides = document.getElementById('guides');
  const shutter = document.getElementById('shutter');
  const tally = document.getElementById('tally');
  const tallyText = document.getElementById('tallyText');
  const emptyState = document.getElementById('emptyState');
  const emptyTitle = document.getElementById('emptyTitle');
  const emptyDesc = document.getElementById('emptyDesc');
  const toastEl = document.getElementById('toast');

  const mFps = document.getElementById('mFps');
  const mSize = document.getElementById('mSize');
  const mClients = document.getElementById('mClients');
  const mUptime = document.getElementById('mUptime');

  const captureBtn = document.getElementById('captureBtn');
  const gridBtn = document.getElementById('gridBtn');
  const mirrorBtn = document.getElementById('mirrorBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const reconnectBtn = document.getElementById('reconnectBtn');
  const retryBtn = document.getElementById('retryBtn');
  const copyBtn = document.getElementById('copyBtn');

  let toastTimer = 0;
  let lastReady = false;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  function formatUptime(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? pad(h) + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s);
  }

  function reconnectStream() {
    img.src = '/stream?t=' + Date.now();
  }

  function captureFrame() {
    shutter.classList.remove('flash');
    void shutter.offsetWidth;
    shutter.classList.add('flash');

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const name = 'ovmux-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) +
      '-' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()) + '.jpg';

    const a = document.createElement('a');
    a.href = '/capture?t=' + Date.now();
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Kare indiriliyor: ' + name);
  }

  function toggleGrid() {
    const on = gridBtn.getAttribute('aria-pressed') !== 'true';
    gridBtn.setAttribute('aria-pressed', String(on));
    guides.classList.toggle('visible', on);
  }

  function toggleMirror() {
    const on = mirrorBtn.getAttribute('aria-pressed') !== 'true';
    mirrorBtn.setAttribute('aria-pressed', String(on));
    img.classList.toggle('mirrored', on);
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      stage.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  document.addEventListener('fullscreenchange', () => {
    const active = document.fullscreenElement === stage;
    stage.classList.toggle('fullscreen', active);
    fullscreenBtn.setAttribute('aria-pressed', String(active));
  });

  async function copyStreamUrl() {
    const url = window.location.origin + '/stream';
    try {
      await navigator.clipboard.writeText(url);
      showToast('Akış adresi kopyalandı');
    } catch {
      showToast(url);
    }
  }

  img.addEventListener('load', () => {
    emptyState.hidden = true;
  });

  img.addEventListener('error', () => {
    emptyTitle.textContent = 'Akış kesildi';
    emptyDesc.textContent = 'Kamera yeniden bağlandığında görüntü otomatik olarak geri gelecek.';
    emptyState.hidden = false;
  });

  captureBtn.addEventListener('click', captureFrame);
  gridBtn.addEventListener('click', toggleGrid);
  mirrorBtn.addEventListener('click', toggleMirror);
  fullscreenBtn.addEventListener('click', toggleFullscreen);
  reconnectBtn.addEventListener('click', () => {
    reconnectStream();
    showToast('Akış yenilendi');
  });
  retryBtn.addEventListener('click', reconnectStream);
  copyBtn.addEventListener('click', copyStreamUrl);

  document.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Space') { e.preventDefault(); captureFrame(); }
    else if (e.key === 'g' || e.key === 'G') { toggleGrid(); }
    else if (e.key === 'm' || e.key === 'M') { toggleMirror(); }
    else if (e.key === 'f' || e.key === 'F') { toggleFullscreen(); }
    else if (e.key === 'r' || e.key === 'R') { reconnectStream(); showToast('Akış yenilendi'); }
  });

  async function pollStatus() {
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      if (!res.ok) throw new Error('status');
      const data = await res.json();
      const ready = Boolean(data.cameraReady);

      tally.classList.toggle('live', ready);
      tallyText.textContent = ready ? 'Canlı' : 'Kamera bekleniyor';
      mFps.textContent = Number(data.fps || 0).toFixed(1);
      mSize.textContent = String(Math.round((Number(data.lastFrameBytes || 0)) / 1024));
      mClients.textContent = String(data.clients || 0);
      mUptime.textContent = formatUptime(Number(data.uptimeSec || 0));

      if (ready && !lastReady) {
        reconnectStream();
        emptyState.hidden = true;
      } else if (!ready) {
        emptyTitle.textContent = 'Kamera akışı bekleniyor';
        emptyDesc.textContent = 'Raspberry Pi üzerindeki kamera yayını bağlandığında görüntü otomatik olarak açılır.';
        emptyState.hidden = false;
      }
      lastReady = ready;
    } catch {
      tally.classList.remove('live');
      tallyText.textContent = 'Sunucuya ulaşılamıyor';
      lastReady = false;
    }
  }

  pollStatus();
  setInterval(pollStatus, 1500);
})();
</script>
</body>
</html>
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

interface CameraStatus {
  cameraReady: boolean
  fps: number
  frameCount: number
  lastFrameBytes: number
  clients: number
  uptimeSec: number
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
  private startedAtMs: number = Date.now()
  private frameCount: number = 0
  private lastFrameBytes: number = 0
  private fpsWindowStartMs: number = Date.now()
  private fpsWindowFrames: number = 0
  private currentFps: number = 0

  getStatus(): CameraStatus {
    const now = Date.now()
    if (now - this.fpsWindowStartMs > 2500) {
      this.currentFps = 0
      this.fpsWindowFrames = 0
      this.fpsWindowStartMs = now
    }
    return {
      cameraReady: this.latestFrame !== null,
      fps: this.currentFps,
      frameCount: this.frameCount,
      lastFrameBytes: this.lastFrameBytes,
      clients: this.streamClients.length,
      uptimeSec: Math.floor((now - this.startedAtMs) / 1000)
    }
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
    this.currentFps = 0
    this.fpsWindowFrames = 0
    this.fpsWindowStartMs = Date.now()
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
    this.frameCount += 1
    this.lastFrameBytes = frame.byteLength
    this.fpsWindowFrames += 1

    const now = Date.now()
    const elapsed = now - this.fpsWindowStartMs
    if (elapsed >= 1000) {
      this.currentFps = Math.round((this.fpsWindowFrames * 10000) / elapsed) / 10
      this.fpsWindowFrames = 0
      this.fpsWindowStartMs = now
    }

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
      const payload = JSON.stringify(hub.getStatus())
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
