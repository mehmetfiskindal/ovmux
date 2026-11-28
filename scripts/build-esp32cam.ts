#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'

type BuildAction = 'build' | 'flash' | 'monitor' | 'run'

function detectDefaultSerialPort(): string {
  if (process.platform !== 'linux') return ''
  try {
    const devs = readdirSync('/dev')
      .filter((name) => /^tty(USB|ACM)\d+$/.test(name))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    return devs.length > 0 ? `/dev/${devs[0]}` : ''
  } catch {
    return ''
  }
}

const rootDir = resolve(import.meta.dirname, '..')
const targetDir = resolve(rootDir, 'esp32cam-target')
const action = (process.argv[2] || 'build') as BuildAction | string
const rawArgs = process.argv.slice(3)

function shellQuote(val: string): string {
  return `'${String(val).replace(/'/g, `'\\''`)}'`
}

let wifiSsid = process.env.WIFI_SSID || ''
let wifiPass = process.env.WIFI_PASS || ''
let apiToken = process.env.OVMUX_TOKEN || ''
let serialPort = process.env.ESPPORT || ''
let baudRate = process.env.ESPBAUD || '115200'
const passthrough: string[] = []

for (let i = 0; i < rawArgs.length; i++) {
  const arg = rawArgs[i]
  if ((arg === '--ssid' || arg === '-s') && rawArgs[i + 1] !== undefined) {
    wifiSsid = rawArgs[++i]
  } else if ((arg === '--pass' || arg === '--password' || arg === '-p') && rawArgs[i + 1] !== undefined) {
    wifiPass = rawArgs[++i]
  } else if (arg === '--token' && rawArgs[i + 1] !== undefined) {
    apiToken = rawArgs[++i]
  } else if (arg === '--port' && rawArgs[i + 1] !== undefined) {
    serialPort = rawArgs[++i]
  } else if ((arg === '--baud' || arg === '-b') && rawArgs[i + 1] !== undefined) {
    baudRate = rawArgs[++i]
  } else {
    passthrough.push(arg)
  }
}

if (
  !serialPort &&
  (action === 'monitor' || action === 'flash' || action === 'run') &&
  !passthrough.includes('-p') &&
  !passthrough.includes('--port')
) {
  serialPort = detectDefaultSerialPort()
}

// Preserve cached WiFi credentials and API token across sdkconfig / set-target fullclean rebuilds
const cmakeCachePath = resolve(targetDir, 'build', 'CMakeCache.txt')
if ((!wifiSsid || !wifiPass || !apiToken) && existsSync(cmakeCachePath)) {
  const cache = readFileSync(cmakeCachePath, 'utf8')
  if (!wifiSsid) {
    const m = cache.match(/^ESP32CAM_WIFI_SSID:STRING=(.*)$/m)
    if (m?.[1]) wifiSsid = m[1]
  }
  if (!wifiPass) {
    const m = cache.match(/^ESP32CAM_WIFI_PASS:STRING=(.*)$/m)
    if (m?.[1]) wifiPass = m[1]
  }
  if (!apiToken) {
    const m = cache.match(/^ESP32CAM_API_TOKEN:STRING=(.*)$/m)
    if (m?.[1]) apiToken = m[1]
  }
}

const candidateIdfPaths = [
  process.env.IDF_PATH,
  resolve(homedir(), 'esp32', 'esp-idf-v6.2-dev'),
  resolve(homedir(), 'esp', 'esp-idf'),
].filter((p): p is string => Boolean(p))

const idfPath = candidateIdfPaths.find((p) => existsSync(resolve(p, 'export.sh')))
if (!idfPath) {
  console.error('ESP-IDF bulunamadi. IDF_PATH ortam degiskenini ayarlayin.')
  process.exit(1)
}
const exportScript = resolve(idfPath, 'export.sh')

function runShell(cmd: string, cwd = rootDir): void {
  const masked = cmd
    .replace(/ESP32CAM_WIFI_PASS='[^']*'/g, "ESP32CAM_WIFI_PASS='***'")
    .replace(/ESP32CAM_API_TOKEN='[^']*'/g, "ESP32CAM_API_TOKEN='***'")
  console.log(`\n> ${masked}`)
  const res = spawnSync('bash', ['-lc', cmd], { cwd, stdio: 'inherit' })
  if (res.status !== 0) {
    process.exit(res.status ?? 1)
  }
}

// 1. GeaStack TypeScript check, web UI header build & geatsc C++ compilation
if (action === 'build' || action === 'run') {
  runShell('npm run check', rootDir)
  runShell('npm run build:web', rootDir)
  runShell('npm run compile:cpp', rootDir)
}

// 2. Build idf.py arguments
const cmakeDefs: string[] = []
if (wifiSsid) cmakeDefs.push(`-DESP32CAM_WIFI_SSID=${shellQuote(wifiSsid)}`)
if (wifiPass) cmakeDefs.push(`-DESP32CAM_WIFI_PASS=${shellQuote(wifiPass)}`)
if (apiToken) cmakeDefs.push(`-DESP32CAM_API_TOKEN=${shellQuote(apiToken)}`)
const defsStr = cmakeDefs.join(' ')
const portStr = serialPort ? `-p ${shellQuote(serialPort)}` : ''
const baudStr = baudRate ? `-b ${shellQuote(baudRate)}` : ''
const extra = passthrough.map(shellQuote).join(' ')

const idfPrefix = `. "${exportScript}" >/dev/null 2>&1 && cd "${targetDir}"`

if (action === 'build') {
  runShell(`${idfPrefix} && [ ! -f build/CMakeCache.txt ] && rm -rf build; [ ! -f sdkconfig ] && idf.py set-target esp32; idf.py ${defsStr} build ${extra}`)
} else if (action === 'flash') {
  runShell(`${idfPrefix} && idf.py ${portStr} ${baudStr} flash ${extra}`)
} else if (action === 'monitor') {
  runShell(`${idfPrefix} && idf.py ${portStr} monitor ${extra}`)
} else if (action === 'run') {
  runShell(`${idfPrefix} && [ ! -f build/CMakeCache.txt ] && rm -rf build; [ ! -f sdkconfig ] && idf.py set-target esp32; idf.py ${defsStr} ${portStr} ${baudStr} build flash monitor ${extra}`)
} else {
  console.error(`Bilinmeyen komut: ${action} (build | flash | monitor | run)`)
  process.exit(1)
}
