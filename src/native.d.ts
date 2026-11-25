export interface Esp32CamStatus {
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
}
