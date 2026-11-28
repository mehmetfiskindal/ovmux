interface Esp32CamStatus {
  sdMounted: boolean
  cameraReady: boolean
  audioReady: boolean
  wifiConnected: boolean
  recording: boolean
  flashOn: boolean
  ip: string
  freeHeap: number
  freePsram: number
  streamClients: number
  fps: number
}

declare function applyCameraSettings(frameSize: string, jpegQuality: number): boolean
declare function openRecording(): boolean
declare function closeRecording(): void

declare function registerOvMuxControls(
  startApp: () => void,
  camera: (frameSize: string, jpegQuality: number) => boolean,
  recording: (start: boolean) => string,
  status: (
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
  ) => string,
): void
