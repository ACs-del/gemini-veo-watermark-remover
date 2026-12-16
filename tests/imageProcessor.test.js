import assert from 'node:assert/strict'
import test from 'node:test'

import { applySyntheticWatermark } from '../src/core/blendModes.js'
import { getGeminiAlphaMap } from '../src/core/gemini/geminiAlphaMaps.js'
import { getGeminiWatermarkInfo } from '../src/core/gemini/geminiConfig.js'
import { computeNCC, processImage } from '../src/core/gemini/imageProcessor.js'
import { validateRestoration } from '../src/core/gemini/restorationMetrics.js'

function createSolidImage(width, height, color = 120) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = color
    data[i + 1] = color - 10
    data[i + 2] = color + 5
    data[i + 3] = 255
  }
  return { width, height, data }
}

function cloneImage(imageData) {
  return {
    width: imageData.width,
    height: imageData.height,
    data: new Uint8ClampedArray(imageData.data),
  }
}

function applyGeminiWatermark(imageData, profile = 'current') {
  const info = getGeminiWatermarkInfo(imageData.width, imageData.height, profile)
  assert.ok(info, 'expected watermark info for test dimensions')

  const alphaMapEntry = getGeminiAlphaMap(info.alphaMapKey)
  assert.ok(alphaMapEntry, 'expected alpha map for test profile')

  const watermarked = cloneImage(imageData)
  applySyntheticWatermark(watermarked, alphaMapEntry.data, {
    x: info.position.x,
    y: info.position.y,
    width: alphaMapEntry.width,
    height: alphaMapEntry.height,
  })

  return { watermarked, info, alphaMapEntry }
}

test('processImage removes synthetic current-profile watermark with validation', () => {
  const base = createSolidImage(1400, 1400, 140)
  const { watermarked } = applyGeminiWatermark(base, 'current')

  const result = processImage(watermarked, { profile: 'current', adaptiveMode: 'auto' })

  assert.equal(result.processed, true)
  assert.equal(result.decisionTier, 'validated')
  assert.ok(result.confidence >= 0.5)
})

test('processImage rejects plain image without watermark (restoration validation)', () => {
  const plain = createSolidImage(1400, 1400, 130)

  const result = processImage(plain, { profile: 'auto', adaptiveMode: 'auto' })

  assert.equal(result.processed, false)
  assert.equal(result.reason, 'watermark_not_detected')
})

test('adaptiveMode off skips validation tier but still requires NCC match', () => {
  const base = createSolidImage(1400, 1400, 140)
  const { watermarked } = applyGeminiWatermark(base, 'legacy')

  const result = processImage(watermarked, { profile: 'legacy', adaptiveMode: 'off' })

  assert.equal(result.processed, true)
  assert.equal(result.decisionTier, 'ncc_only')
})

test('validateRestoration rejects when halo is absent on original', () => {
  const plain = createSolidImage(1400, 1400, 130)
  const info = getGeminiWatermarkInfo(plain.width, plain.height, 'current')
  const alphaMapEntry = getGeminiAlphaMap(info.alphaMapKey)
  const position = {
    x: info.position.x,
    y: info.position.y,
    width: alphaMapEntry.width,
    height: alphaMapEntry.height,
  }

  const restored = cloneImage(plain)
  const preNcc = computeNCC(
    plain.data,
    plain.width,
    position.x,
    position.y,
    alphaMapEntry.data,
    alphaMapEntry.width,
    alphaMapEntry.height,
    2,
  )

  const validation = validateRestoration(plain, restored, position, alphaMapEntry.data, preNcc)
  assert.equal(validation.valid, false)
  assert.equal(validation.decisionTier, 'rejected')
})

test('legacy profile processes synthetic legacy watermark', () => {
  const base = createSolidImage(800, 800, 100)
  const { watermarked } = applyGeminiWatermark(base, 'legacy')

  const result = processImage(watermarked, { profile: 'legacy', adaptiveMode: 'auto' })

  assert.equal(result.processed, true)
  assert.equal(result.profile, 'legacy')
})

test('half-scale V2 exports use a 48px current mask at a 96px margin', () => {
  for (const width of [1376, 1408, 1424]) {
    const base = createSolidImage(width, 768)
    const { info, watermarked } = applyGeminiWatermark(base)
    assert.equal(info.size, 48)
    assert.equal(info.margin, 96)
    const strict = processImage(cloneImage(watermarked), { threshold: 1 })
    assert.equal(strict.processed, false)
    assert.ok(strict.confidence > 0.9)
    const result = processImage(watermarked)
    assert.equal(result.processed, true)
    assert.deepEqual(result.position, info.position)
  }
})

test('processImage removes synthetic watermark on pure-black and near-black corners', () => {
  for (const bg of [0, 3, 5]) {
    const base = {
      width: 1024,
      height: 1024,
      data: new Uint8ClampedArray(1024 * 1024 * 4),
    }
    for (let i = 0; i < base.data.length; i += 4) {
      base.data[i] = bg
      base.data[i + 1] = bg
      base.data[i + 2] = bg
      base.data[i + 3] = 255
    }
    const { watermarked } = applyGeminiWatermark(base, 'current')
    const result = processImage(watermarked, { profile: 'auto', adaptiveMode: 'auto' })
    assert.equal(result.processed, true, `expected bg=${bg} to be processed`)
    assert.equal(result.decisionTier, 'validated')
    assert.ok(result.confidence > 0.9)
  }

  // Plain pure-black image without watermark must still be rejected.
  const plainBlack = {
    width: 1024,
    height: 1024,
    data: new Uint8ClampedArray(1024 * 1024 * 4).fill(255),
  }
  for (let i = 0; i < plainBlack.data.length; i += 4) {
    plainBlack.data[i] = 0
    plainBlack.data[i + 1] = 0
    plainBlack.data[i + 2] = 0
  }
  const plainResult = processImage(plainBlack, { profile: 'auto', adaptiveMode: 'auto' })
  assert.equal(plainResult.processed, false)
})

test('processImage removes half-scale 1024x1024 preview downscaled from 2048x2048 V2 image', () => {
  const base2048 = createSolidImage(2048, 2048, 120)
  const { watermarked: wm2048 } = applyGeminiWatermark(base2048, 'current')

  // 2x box downscale 2048x2048 -> 1024x1024
  const downData = new Uint8ClampedArray(1024 * 1024 * 4)
  for (let y = 0; y < 1024; y++) {
    for (let x = 0; x < 1024; x++) {
      const dst = (y * 1024 + x) * 4
      for (let c = 0; c < 4; c++) {
        const s00 = wm2048.data[((y * 2) * 2048 + (x * 2)) * 4 + c]
        const s10 = wm2048.data[((y * 2) * 2048 + (x * 2 + 1)) * 4 + c]
        const s01 = wm2048.data[((y * 2 + 1) * 2048 + (x * 2)) * 4 + c]
        const s11 = wm2048.data[((y * 2 + 1) * 2048 + (x * 2 + 1)) * 4 + c]
        downData[dst + c] = Math.round((s00 + s10 + s01 + s11) / 4)
      }
    }
  }

  const result = processImage({ width: 1024, height: 1024, data: downData }, { profile: 'auto', adaptiveMode: 'auto' })
  assert.equal(result.processed, true)
  assert.equal(result.profile, 'current')
  assert.equal(result.position.width, 48)
  assert.ok(result.confidence > 0.9)
})
