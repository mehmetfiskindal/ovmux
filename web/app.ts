interface DeviceStatusResponse {
  ip?: string
  fps?: number
  sdMounted?: boolean
  recording?: boolean
  flashOn?: boolean
  streamClients?: number
  freeHeap?: number
}

interface SdFileEntry {
  name: string
  size: number
}

const TOKEN_STORAGE_KEY = 'ovmux_token'
const streamPort = Number(location.port || 80) + 1
let flashState = false
let toastTimer = 0

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id)
  if (!el) {
    throw new Error(`Missing element #${id}`)
  }
  return el as T
}

function showToast(msg: string): void {
  const el = byId<HTMLElement>('toast')
  el.textContent = msg
  el.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 2200)
}

function getToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

function authHeaders(): Record<string, string> {
  const token = getToken()
  return token ? { 'X-API-Key': token } : {}
}

function withToken(url: string): string {
  const token = getToken()
  if (!token) return url
  return `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`
}

function updateMediaSources(): void {
  const cam = byId<HTMLImageElement>('cam')
  const aud = byId<HTMLAudioElement>('aud')
  cam.src = withToken(`${location.protocol}//${location.hostname}:${streamPort}/stream`)
  aud.src = withToken('/audio')
}

function showAuthPrompt(show: boolean): void {
  byId<HTMLElement>('authCard').style.display = show ? 'block' : 'none'
}

async function apiFetch(url: string, opts: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = {
    ...(opts.headers as Record<string, string> | undefined),
    ...authHeaders(),
  }
  const res = await fetch(url, { ...opts, headers })
  if (res.status === 401) {
    showAuthPrompt(true)
    throw new Error('Yetkisiz')
  }
  showAuthPrompt(false)
  return res
}

function saveToken(): void {
  const input = byId<HTMLInputElement>('tokInput')
  const value = input.value.trim()
  try {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, value)
  } catch {}
  input.value = ''
  updateMediaSources()
  void refreshAll(false)
}

function clearToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {}
  updateMediaSources()
  showAuthPrompt(true)
}

function syncFlashBtn(): void {
  const btn = byId<HTMLButtonElement>('flashBtn')
  btn.setAttribute('aria-pressed', flashState ? 'true' : 'false')
  btn.textContent = flashState ? 'Flaş: Açık' : 'Flaş: Kapalı'
}

async function post(url: string, okMsg: string): Promise<void> {
  try {
    await apiFetch(url, { method: 'POST' })
    showToast(okMsg)
    await refreshAll(false)
  } catch {}
}

async function toggleFlash(): Promise<void> {
  flashState = !flashState
  syncFlashBtn()
  try {
    await apiFetch(`/api/flash?on=${flashState ? 1 : 0}`, { method: 'POST' })
    await refreshStatus()
  } catch {}
}

async function applyCam(): Promise<void> {
  const frameSize = byId<HTMLSelectElement>('res').value
  const quality = byId<HTMLSelectElement>('qual').value
  try {
    await apiFetch(
      `/api/camera?framesize=${encodeURIComponent(frameSize)}&quality=${encodeURIComponent(quality)}`,
      { method: 'POST' },
    )
    showToast(`Kamera güncellendi (${frameSize})`)
  } catch {}
}

async function snapshot(): Promise<void> {
  const shutter = byId<HTMLElement>('shutter')
  shutter.classList.remove('flash')
  void shutter.offsetWidth
  shutter.classList.add('flash')
  try {
    await apiFetch('/capture?save=1')
    showToast('Fotoğraf SD karta kaydedildi')
    await refreshAll(false)
  } catch {}
}

function toggleGrid(): void {
  const btn = byId<HTMLButtonElement>('gridBtn')
  const on = btn.getAttribute('aria-pressed') !== 'true'
  btn.setAttribute('aria-pressed', String(on))
  byId<HTMLElement>('guides').classList.toggle('visible', on)
}

function toggleMirror(): void {
  const btn = byId<HTMLButtonElement>('mirrorBtn')
  const on = btn.getAttribute('aria-pressed') !== 'true'
  btn.setAttribute('aria-pressed', String(on))
  byId<HTMLImageElement>('cam').classList.toggle('mirrored', on)
}

function toggleFullscreen(): void {
  const stage = byId<HTMLElement>('stage')
  if (!document.fullscreenElement) {
    void stage.requestFullscreen().catch(() => {})
  } else {
    void document.exitFullscreen().catch(() => {})
  }
}

async function copyCode(id: string): Promise<void> {
  const text = byId<HTMLElement>(id).textContent || ''
  try {
    await navigator.clipboard.writeText(text)
    showToast('Komut kopyalandı')
  } catch {
    showToast('Kopyalanamadı')
  }
}

function makeChip(label: string, value: string | number, cls = ''): HTMLSpanElement {
  const sp = document.createElement('span')
  sp.className = cls ? `chip ${cls}` : 'chip'
  sp.appendChild(document.createTextNode(label))
  const b = document.createElement('b')
  b.textContent = String(value)
  sp.appendChild(b)
  return sp
}

async function refreshStatus(): Promise<void> {
  let s: DeviceStatusResponse
  try {
    const res = await apiFetch('/api/status')
    s = (await res.json()) as DeviceStatusResponse
  } catch {
    return
  }

  flashState = Boolean(s.flashOn)
  syncFlashBtn()

  const recording = Boolean(s.recording)
  byId<HTMLButtonElement>('recStartBtn').disabled = recording
  byId<HTMLButtonElement>('recStopBtn').disabled = !recording

  const badge = byId<HTMLElement>('liveBadge')
  const badgeTxt = byId<HTMLElement>('liveBadgeTxt')
  if (recording) {
    badge.className = 'badge rec'
    badgeTxt.textContent = 'Kayıt aktif'
  } else if ((s.streamClients ?? 0) > 0) {
    badge.className = 'badge live'
    badgeTxt.textContent = 'Canlı'
  } else {
    badge.className = 'badge'
    badgeTxt.textContent = 'Hazır'
  }

  const st = byId<HTMLElement>('st')
  st.textContent = ''
  st.appendChild(makeChip('IP', s.ip || '-', 'hi-blue'))
  st.appendChild(makeChip('FPS', Number(s.fps || 0).toFixed(1)))
  st.appendChild(makeChip('SD', s.sdMounted ? 'Hazır' : 'Yok', s.sdMounted ? '' : 'hi-red'))
  st.appendChild(makeChip('İzleyici', s.streamClients ?? 0))
  st.appendChild(makeChip('Heap', `${Math.round((s.freeHeap ?? 0) / 1024)} KB`))

  const ip = s.ip || '...'
  byId<HTMLElement>('recCmd').textContent = `npm run record -- --ip ${ip}`
  byId<HTMLElement>('rtmpCmd').textContent =
    `npm run relay -- --ip ${ip} --mic pc --platform youtube --key YAYIN_ANAHTARI`
}

async function refreshFiles(remount: boolean): Promise<void> {
  let files: SdFileEntry[]
  try {
    const res = await apiFetch(remount ? '/api/files?remount=1' : '/api/files')
    files = (await res.json()) as SdFileEntry[]
  } catch {
    return
  }

  byId<HTMLElement>('fileCount').textContent = String(files.length)
  const ul = byId<HTMLUListElement>('files')
  ul.textContent = ''
  if (!files.length) {
    const li = document.createElement('li')
    li.className = 'muted'
    li.textContent = 'Kayıt bulunamadı'
    ul.appendChild(li)
    return
  }

  for (const f of files) {
    const li = document.createElement('li')
    const a = document.createElement('a')
    a.href = withToken(`/sd/${encodeURIComponent(f.name)}`)
    a.setAttribute('download', '')
    a.textContent = f.name
    const sz = document.createElement('span')
    sz.className = 'fsize'
    sz.textContent = `${(f.size / 1024).toFixed(1)} KB`
    li.appendChild(a)
    li.appendChild(sz)
    ul.appendChild(li)
  }
}

async function refreshAll(remount: boolean): Promise<void> {
  await refreshStatus()
  await refreshFiles(remount)
}

function bindEvents(): void {
  byId<HTMLButtonElement>('recStartBtn').addEventListener('click', () =>
    void post('/api/record/start', 'SD kayıt başlatıldı'),
  )
  byId<HTMLButtonElement>('recStopBtn').addEventListener('click', () =>
    void post('/api/record/stop', 'SD kayıt durduruldu'),
  )
  byId<HTMLButtonElement>('flashBtn').addEventListener('click', () => void toggleFlash())
  byId<HTMLButtonElement>('snapBtn').addEventListener('click', () => void snapshot())
  byId<HTMLSelectElement>('res').addEventListener('change', () => void applyCam())
  byId<HTMLSelectElement>('qual').addEventListener('change', () => void applyCam())
  byId<HTMLButtonElement>('gridBtn').addEventListener('click', toggleGrid)
  byId<HTMLButtonElement>('mirrorBtn').addEventListener('click', toggleMirror)
  byId<HTMLButtonElement>('fullscreenBtn').addEventListener('click', toggleFullscreen)
  byId<HTMLButtonElement>('refreshBtn').addEventListener('click', () => {
    updateMediaSources()
    void refreshAll(true)
    showToast('Yenilendi')
  })
  byId<HTMLButtonElement>('copyRecBtn').addEventListener('click', () => void copyCode('recCmd'))
  byId<HTMLButtonElement>('copyRtmpBtn').addEventListener('click', () => void copyCode('rtmpCmd'))
  byId<HTMLButtonElement>('saveTokenBtn').addEventListener('click', saveToken)
  byId<HTMLButtonElement>('clearTokenBtn').addEventListener('click', clearToken)
  byId<HTMLInputElement>('tokInput').addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') saveToken()
  })

  document.addEventListener('fullscreenchange', () => {
    const stage = byId<HTMLElement>('stage')
    const active = document.fullscreenElement === stage
    stage.classList.toggle('fullscreen', active)
    byId<HTMLButtonElement>('fullscreenBtn').setAttribute('aria-pressed', String(active))
  })
}

bindEvents()
updateMediaSources()
void refreshAll(false)
setInterval(() => void refreshStatus(), 5000)
