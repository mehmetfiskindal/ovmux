import { Gpio } from '@geastack/core'
import { DEFAULT_CONFIG, parseDeviceConfig, type DeviceConfig } from './config.js'

const FLASH_LED_PIN = 4
const HEARTBEAT_INTERVAL_MS = 10000

const activeConfig: DeviceConfig = parseDeviceConfig(JSON.stringify(DEFAULT_CONFIG))
let heartbeatTick = 0

function initHeadlessApp(): void {
  Gpio.configureOutput(FLASH_LED_PIN)
  Gpio.write(FLASH_LED_PIN, false)
  console.log(
    '[OvMux] OvMux headless ESP32-CAM hazir (frame=' +
      activeConfig.frameSize +
      ', audio=' +
      activeConfig.audioSampleRate +
      'Hz, port=' +
      activeConfig.httpPort +
      ')'
  )
}

function heartbeat(): void {
  heartbeatTick = heartbeatTick + 1
  console.log('[OvMux] heartbeat #' + heartbeatTick + ' ap=' + activeConfig.apSsid)
}

function startHeadlessApp(): void {
  initHeadlessApp()
  setInterval(heartbeat, HEARTBEAT_INTERVAL_MS)
}

function updateCamera(frameSize: string, jpegQuality: number): boolean {
  let size = frameSize
  if (size !== '' && size !== 'QVGA' && size !== 'SVGA') {
    size = 'VGA'
  }
  const quality = jpegQuality >= 6 && jpegQuality <= 40 ? jpegQuality : -1
  return applyCameraSettings(size, quality)
}

function updateRecording(start: boolean): string {
  if (start) {
    return openRecording() ? '{"recording":true}' : '{"recording":false}'
  }
  closeRecording()
  return '{"recording":false}'
}

function formatStatus(
  sdMounted: boolean,
  cameraReady: boolean,
  audioReady: boolean,
  wifiConnected: boolean,
  recording: boolean,
  flashOn: boolean,
  ip: string,
  freeHeap: number,
  freePsram: number,
  streamClients: number,
  fps: number,
): string {
  const status: Esp32CamStatus = {
    sdMounted,
    cameraReady,
    audioReady,
    wifiConnected,
    recording,
    flashOn,
    ip,
    freeHeap,
    freePsram,
    streamClients,
    fps: Number(fps.toFixed(1)),
  }
  return JSON.stringify(status)
}

registerOvMuxControls(startHeadlessApp, updateCamera, updateRecording, formatStatus)
