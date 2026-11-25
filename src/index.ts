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
    '[esp32cam] GeaStack headless ESP32-CAM hazir (frame=' +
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
  console.log('[esp32cam] heartbeat #' + heartbeatTick + ' ap=' + activeConfig.apSsid)
}

initHeadlessApp()
setInterval(heartbeat, HEARTBEAT_INTERVAL_MS)
