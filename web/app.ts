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

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id)
  if (!el) {
    throw new Error(`Missing element #${id}`)
  }
  return el as T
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
  btn.textContent = flashState ? 'Flas: Acik' : 'Flas: Kapali'
}

async function post(url: string): Promise<void> {
  try {
    await apiFetch(url, { method: 'POST' })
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
  } catch {}
}

async function snapshot(): Promise<void> {
  try {
    await apiFetch('/capture?save=1')
    await refreshAll(false)
  } catch {}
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

  const badge = byId<HTMLElement>('liveBadge')
  const badgeTxt = byId<HTMLElement>('liveBadgeTxt')
  if (s.recording) {
    badge.className = 'badge rec'
    badgeTxt.textContent = 'KAYIT AKTIF'
  } else {
    badge.className = 'badge'
    badgeTxt.textContent = (s.streamClients ?? 0) > 0 ? 'CANLI YAYIN' : 'HAZIR'
  }

  const st = byId<HTMLElement>('st')
  st.textContent = ''
  st.appendChild(makeChip('IP', s.ip || '', 'hi-blue'))
  st.appendChild(makeChip('FPS', Number(s.fps || 0).toFixed(1), 'hi-blue'))
  st.appendChild(makeChip('SD', s.sdMounted ? 'OK' : 'YOK', s.sdMounted ? 'hi-blue' : 'hi-red'))
  st.appendChild(makeChip('Kayit', s.recording ? 'AKTIF' : 'KAPALI', s.recording ? 'hi-red' : ''))
  st.appendChild(makeChip('Izleyici', s.streamClients ?? 0))
  st.appendChild(makeChip('Heap', `${s.freeHeap ?? 0} B`))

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

  const ul = byId<HTMLUListElement>('files')
  ul.textContent = ''
  if (!files.length) {
    const li = document.createElement('li')
    li.className = 'muted'
    li.textContent = 'Kayit bulunamadi'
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
  byId<HTMLButtonElement>('recStartBtn').addEventListener('click', () => void post('/api/record/start'))
  byId<HTMLButtonElement>('recStopBtn').addEventListener('click', () => void post('/api/record/stop'))
  byId<HTMLButtonElement>('flashBtn').addEventListener('click', () => void toggleFlash())
  byId<HTMLButtonElement>('snapBtn').addEventListener('click', () => void snapshot())
  byId<HTMLSelectElement>('res').addEventListener('change', () => void applyCam())
  byId<HTMLSelectElement>('qual').addEventListener('change', () => void applyCam())
  byId<HTMLButtonElement>('refreshBtn').addEventListener('click', () => void refreshAll(true))
  byId<HTMLButtonElement>('saveTokenBtn').addEventListener('click', saveToken)
  byId<HTMLButtonElement>('clearTokenBtn').addEventListener('click', clearToken)
  byId<HTMLInputElement>('tokInput').addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') saveToken()
  })
}

bindEvents()
updateMediaSources()
void refreshAll(false)
setInterval(() => void refreshStatus(), 5000)
