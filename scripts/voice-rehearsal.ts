import { appendFile } from 'node:fs/promises'
import { stdin, stdout } from 'node:process'
import { createInterface } from 'node:readline'

const cameraUrl = new URL('/api/status', process.env.OVMUX_CAMERA_URL || 'http://127.0.0.1:8081')
const markerFile = 'ovmux-markers.local.json'
const input = createInterface({ input: stdin, output: stdout, terminal: Boolean(stdin.isTTY) })

console.log('Komut: “OvMux, yayın durumu” veya “OvMux, anı işaretle”. Çıkmak için Ctrl+C.')
for await (const line of input) {
  const command = line.normalize('NFC').toLocaleLowerCase('tr-TR')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().replace(/\s+/g, ' ')

  try {
    switch (command) {
      case 'ovmux yayın durumu': {
        const response = await fetch(cameraUrl, { signal: AbortSignal.timeout(2500) })
        if (!response.ok) throw new Error(`Kamera durum sorgusu HTTP ${response.status} döndürdü.`)
        const status = await response.json() as { cameraReady?: boolean }
        console.log(status.cameraReady === true ? 'Pi kamerası hazır.' : 'Pi kamerası hazır değil.')
        break
      }
      case 'ovmux anı işaretle': {
        const timestamp = new Date().toISOString()
        await appendFile(markerFile, JSON.stringify({ timestamp }) + '\n')
        console.log(`İşaret eklendi: ${timestamp}`)
        break
      }
      default:
        if (command) console.log('Komut tanınmadı.')
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      console.error('Kamera zamanında yanıt vermedi. SSH tünelini kontrol et.')
    } else {
      console.error(error instanceof Error ? error.message : String(error))
    }
  }
}
