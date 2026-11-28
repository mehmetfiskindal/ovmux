export interface DeviceConfig {
  wifiSsid: string
  wifiPassword: string
  apSsid: string
  apPassword: string
  hostname: string
  frameSize: 'QVGA' | 'VGA' | 'SVGA'
  jpegQuality: number
  audioSampleRate: number
  audioGain: number
  autoRecord: boolean
  httpPort: number
  apiToken: string
  maxUploadMb: number
}

export const DEFAULT_CONFIG: DeviceConfig = {
  wifiSsid: '',
  wifiPassword: '',
  apSsid: 'OvMux-CAM',
  apPassword: 'geastack123',
  hostname: 'OvMux',
  frameSize: 'VGA',
  jpegQuality: 15,
  audioSampleRate: 16000,
  audioGain: 2,
  autoRecord: false,
  httpPort: 80,
  apiToken: '',
  maxUploadMb: 128,
}

export function parseDeviceConfig(rawJson: string): DeviceConfig {
  if (!rawJson || rawJson.length === 0) {
    return { ...DEFAULT_CONFIG }
  }
  try {
    const parsed = JSON.parse(rawJson) as Partial<DeviceConfig>
    const frameSize =
      parsed.frameSize === 'QVGA' || parsed.frameSize === 'VGA' || parsed.frameSize === 'SVGA'
        ? parsed.frameSize
        : DEFAULT_CONFIG.frameSize
    const jpegQuality =
      typeof parsed.jpegQuality === 'number' && parsed.jpegQuality >= 6 && parsed.jpegQuality <= 40
        ? parsed.jpegQuality | 0
        : DEFAULT_CONFIG.jpegQuality
    const audioSampleRate =
      typeof parsed.audioSampleRate === 'number' &&
      parsed.audioSampleRate >= 8000 &&
      parsed.audioSampleRate <= 22050
        ? parsed.audioSampleRate | 0
        : DEFAULT_CONFIG.audioSampleRate
    const audioGain =
      typeof parsed.audioGain === 'number' && parsed.audioGain >= 1 && parsed.audioGain <= 8
        ? parsed.audioGain | 0
        : DEFAULT_CONFIG.audioGain
    const httpPort =
      typeof parsed.httpPort === 'number' && parsed.httpPort >= 1 && parsed.httpPort <= 65535
        ? parsed.httpPort | 0
        : DEFAULT_CONFIG.httpPort
    const maxUploadMb =
      typeof parsed.maxUploadMb === 'number' &&
      parsed.maxUploadMb >= 1 &&
      parsed.maxUploadMb <= 1024
        ? parsed.maxUploadMb | 0
        : DEFAULT_CONFIG.maxUploadMb

    return {
      wifiSsid: typeof parsed.wifiSsid === 'string' ? parsed.wifiSsid : DEFAULT_CONFIG.wifiSsid,
      wifiPassword:
        typeof parsed.wifiPassword === 'string' ? parsed.wifiPassword : DEFAULT_CONFIG.wifiPassword,
      apSsid: typeof parsed.apSsid === 'string' && parsed.apSsid.length > 0 ? parsed.apSsid : DEFAULT_CONFIG.apSsid,
      apPassword:
        typeof parsed.apPassword === 'string' ? parsed.apPassword : DEFAULT_CONFIG.apPassword,
      hostname:
        typeof parsed.hostname === 'string' && parsed.hostname.length > 0
          ? parsed.hostname
          : DEFAULT_CONFIG.hostname,
      frameSize,
      jpegQuality,
      audioSampleRate,
      audioGain,
      autoRecord: parsed.autoRecord === true,
      httpPort,
      apiToken: typeof parsed.apiToken === 'string' ? parsed.apiToken : DEFAULT_CONFIG.apiToken,
      maxUploadMb,
    }
  } catch {
    console.error('[OvMux] config.json gecersiz, varsayilan ayarlar kullaniliyor')
    return { ...DEFAULT_CONFIG }
  }
}
