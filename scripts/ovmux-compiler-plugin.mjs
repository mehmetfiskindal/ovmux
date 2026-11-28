import { fileURLToPath } from 'node:url'
import { inertPluginInstance } from '@geastack/compiler/plugin'

const declarations = fileURLToPath(new URL('../src/native.d.ts', import.meta.url))
const header = fileURLToPath(new URL('../native/esp32cam_controls_binding.h', import.meta.url))
const bindings = [
  'registerOvMuxControls',
  'applyCameraSettings',
  'openRecording',
  'closeRecording',
]

export default {
  name: 'ovmux',
  instantiate() {
    return {
      ...inertPluginInstance,
      capabilities: {
        ...inertPluginInstance.capabilities,
        hostFunctionsByDeclaration: new Map([
          [declarations, new Map(bindings.map((name) => [name, `esp32cam::${name}`]))],
        ]),
        hostPreambles: new Map(bindings.map((name) => [
          `esp32cam::${name}`, [`#include ${JSON.stringify(header)}`],
        ])),
      },
    }
  },
}
