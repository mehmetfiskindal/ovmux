import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import test from 'node:test'

import { buildWebUiHtml, generateWebUiHeader } from '../scripts/build-web-ui.ts'

test('buildWebUiHtml compiles web/app.ts and inlines styles and script cleanly', () => {
  const webDir = resolve(import.meta.dirname, '..', 'web')
  const html = buildWebUiHtml(webDir)

  assert.ok(html.startsWith('<!doctype html>'))
  assert.ok(!html.includes('/*__STYLES__*/'), 'expected styles placeholder to be replaced')
  assert.ok(!html.includes('/*__SCRIPT__*/'), 'expected script placeholder to be replaced')
  assert.ok(html.includes('color-scheme:dark'), 'expected CSS to be inlined')
  assert.ok(html.includes('function bindEvents()'), 'expected compiled JS to be inlined')
  assert.ok(!html.includes('interface DeviceStatusResponse'), 'expected TS interfaces to be stripped')
  assert.ok(html.includes('id="recStartBtn"'))
  assert.ok(html.includes('id="authCard"'))
})

test('generateWebUiHeader wraps HTML in a valid C++ header', () => {
  const header = generateWebUiHeader('<!doctype html><html></html>')
  assert.ok(header.includes('#pragma once'))
  assert.ok(header.includes('namespace esp32cam'))
  assert.ok(header.includes('inline constexpr const char* INDEX_HTML = R"OVMUX_HTML(<!doctype html><html></html>)OVMUX_HTML";'))
})
