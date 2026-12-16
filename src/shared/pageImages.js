import { processImage } from '../core/gemini/imageProcessor.js'

const GEMINI_IMAGE_HOST = /^https:\/\/[\w.-]+\.googleusercontent\.com\//
const GOOGLE_SIZE_SUFFIX = /=([whs]\d+[^/?#]*)(?=([?#]|$))/i

const CARD_CONTAINER = [
  'generated-image',
  'generated-image-container',
  'image-generation-result',
  '.image-container',
  '.generated-image',
  '[role="dialog"]',
  '.cdk-overlay-pane',
  '.cdk-overlay-container',
  'figure',
].join(', ')

const TURN_CONTAINER = [
  '[data-message-id]',
  'model-response',
  '.model-response',
  '.response-container',
  'article',
].join(', ')

const ALL_CONTAINER = `${CARD_CONTAINER}, ${TURN_CONTAINER}`

const DOWNLOAD_LABEL_RE = /\bdownload\b|下载|下載|ダウンロード|다운로드|descargar|herunterladen|t[ée]l[ée]charger|baixar|скачать|scarica|indir|tải|unduh|ดาวน์โหลด|تنزيل|डाउनलोड|завантажити|muat turun|downloaden/i
const COPY_LABEL_RE = /\bcopy\b|复制|複製|コピー|복사|copiar|kopieren|copier|копировать|copia|kopyala|sao chép|salin|คัดลอก|نسخ|कॉपी|скопіювати|kopiëren/i
const IMAGE_LABEL_RE = /\b(image|photo|picture|full\s*size|original)\b|图片|圖像|原图|原圖|完整尺寸|画像|이미지|imagen|bild|imagem|изображение|immagine|görsel|hình ảnh|gambar|รูปภาพ|صورة|छवि|зображення|afbeelding/i
const DOWNLOAD_ICON_RE = /download|save_alt|file_download|arrow_downward/i
const COPY_ICON_RE = /content_copy|file_copy|copy_all/i

const TOAST_STRINGS = {
  en: {
    cleaning: 'Cleaning full-res image…',
    saved: 'Clean image saved',
    copied: 'Clean image copied',
    copyFailed: 'Copy failed — try right-click Copy image',
  },
  zh: {
    cleaning: '正在清理高清原图水印…',
    saved: '已保存无水印原图',
    copied: '已复制无水印图片',
    copyFailed: '复制失败，请右键复制图片',
  },
  'zh-tw': {
    cleaning: '正在清理高解析原圖浮水印…',
    saved: '已儲存無浮水印原圖',
    copied: '已複製無浮水印圖片',
    copyFailed: '複製失敗，請右鍵複製圖片',
  },
  ja: {
    cleaning: '高解像度画像をクリーン中…',
    saved: '透かしなしの画像を保存しました',
    copied: '透かしなしの画像をコピーしました',
    copyFailed: 'コピーに失敗しました',
  },
  ko: {
    cleaning: '고해상도 이미지 정리 중…',
    saved: '워터마크 없는 이미지를 저장했습니다',
    copied: '워터마크 없는 이미지를 복사했습니다',
    copyFailed: '복사에 실패했습니다',
  },
  es: {
    cleaning: 'Limpiando imagen en alta resolución…',
    saved: 'Imagen limpia guardada',
    copied: 'Imagen limpia copiada',
    copyFailed: 'Error al copiar',
  },
  de: {
    cleaning: 'Originalbild wird bereinigt…',
    saved: 'Bereinigtes Bild gespeichert',
    copied: 'Bereinigtes Bild kopiert',
    copyFailed: 'Kopieren fehlgeschlagen',
  },
  fr: {
    cleaning: 'Nettoyage de l’image haute résolution…',
    saved: 'Image nettoyée enregistrée',
    copied: 'Image nettoyée copiée',
    copyFailed: 'Échec de la copie',
  },
  pt: {
    cleaning: 'Limpando imagem em alta resolução…',
    saved: 'Imagem limpa salva',
    copied: 'Imagem limpa copiada',
    copyFailed: 'Falha ao copiar',
  },
}

function getToastCopy() {
  const raw = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en').toLowerCase()
  if (raw.startsWith('zh-tw') || raw.startsWith('zh-hk') || raw.startsWith('zh-hant')) return TOAST_STRINGS['zh-tw']
  const base = raw.split('-')[0]
  return TOAST_STRINGS[base] || TOAST_STRINGS.en
}

let toastEl = null
let toastTimer = null

function showToast(text, isError = false) {
  if (typeof document === 'undefined' || !document.body) return
  if (!toastEl || !toastEl.isConnected) {
    toastEl = document.createElement('div')
    toastEl.id = 'gvwr-toast'
    toastEl.setAttribute('role', 'status')
    toastEl.setAttribute('aria-live', 'polite')
    Object.assign(toastEl.style, {
      position: 'fixed',
      right: '20px',
      bottom: '20px',
      zIndex: '2147483647',
      padding: '9px 14px',
      borderRadius: '999px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
      fontSize: '12.5px',
      fontWeight: '600',
      lineHeight: '1.3',
      color: '#ffffff',
      background: 'rgba(24, 24, 27, 0.92)',
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.22)',
      backdropFilter: 'blur(8px)',
      pointerEvents: 'none',
      opacity: '0',
      transform: 'translateY(6px)',
      transition: 'opacity 160ms ease, transform 160ms ease',
    })
    document.body.appendChild(toastEl)
  }
  toastEl.style.background = isError ? 'rgba(185, 28, 28, 0.94)' : 'rgba(24, 24, 27, 0.92)'
  toastEl.textContent = text
  requestAnimationFrame(() => {
    if (!toastEl) return
    toastEl.style.opacity = '1'
    toastEl.style.transform = 'translateY(0)'
  })
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    if (!toastEl) return
    toastEl.style.opacity = '0'
    toastEl.style.transform = 'translateY(6px)'
  }, 2400)
}

function makeCleanFilename() {
  const now = new Date()
  const pad = n => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  return `gemini-clean-${stamp}.png`
}

function base64ToBlob(base64, contentType) {
  const binary = atob(base64)
  const len = binary.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: contentType || 'image/png' })
}

export function normalizeOriginalGoogleUrl(rawUrl) {
  if (!rawUrl || !GEMINI_IMAGE_HOST.test(rawUrl)) return rawUrl
  if (GOOGLE_SIZE_SUFFIX.test(rawUrl)) {
    return rawUrl.replace(GOOGLE_SIZE_SUFFIX, '=s0')
  }
  return rawUrl
}

async function fetchBlobWithExtensionFallback(url) {
  try {
    const res = await fetch(url)
    if (res.ok) return await res.blob()
  } catch {
    // Fall through to background service worker fetch when CORS blocks content-script fetch.
  }

  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    const response = await chrome.runtime.sendMessage({ type: 'gvwr-fetch-image', url }).catch(() => null)
    if (response?.ok) {
      if (typeof response.base64 === 'string') {
        return base64ToBlob(response.base64, response.contentType)
      }
      if (Array.isArray(response.bytes)) {
        return new Blob([new Uint8Array(response.bytes)], { type: response.contentType || 'image/png' })
      }
    }
  }
  return null
}

async function decodeAndCleanUrl(url) {
  const blob = await fetchBlobWithExtensionFallback(url)
  if (!blob) return { cleaned: null, raw: null }
  const bitmap = await createImageBitmap(blob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(bitmap, 0, 0)
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    if (!processImage(pixels).processed) return { cleaned: null, raw: blob }
    ctx.putImageData(pixels, 0, 0)
    const cleaned = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
    return { cleaned, raw: blob }
  } finally {
    bitmap.close()
  }
}

function rectDistance(a, b) {
  const dx = Math.max(0, Math.max(a.left - b.right, b.left - a.right))
  const dy = Math.max(0, Math.max(a.top - b.bottom, b.top - a.bottom))
  return Math.hypot(dx, dy)
}

function pickNearestEntry(control, entries) {
  if (entries.length === 1) return entries[0]
  // Prefer an immediate local wrapper (up to 4 parents) that holds exactly 1 image.
  let parent = control.parentElement
  for (let depth = 0; depth < 4 && parent && parent !== document.body; depth++) {
    const inside = entries.filter(([img]) => parent.contains(img))
    if (inside.length === 1) return inside[0]
    parent = parent.parentElement
  }
  const ctrlRect = control.getBoundingClientRect()
  if (!ctrlRect.width && !ctrlRect.height) return null
  let best = null
  let bestDist = Infinity
  for (const entry of entries) {
    const imgRect = entry[0].getBoundingClientRect()
    if (!imgRect.width && !imgRect.height) continue
    const dist = rectDistance(ctrlRect, imgRect)
    if (dist < bestDist) {
      bestDist = dist
      best = entry
    }
  }
  return best
}

function getIconHints(control) {
  const nodes = control.querySelectorAll('mat-icon, [fonticon], [data-mat-icon-name], [data-icon]')
  if (!nodes.length) return ''
  return [...nodes]
    .map(el => el.getAttribute('fonticon') || el.getAttribute('data-mat-icon-name') || el.getAttribute('data-icon') || el.textContent || '')
    .join(' ')
}

export function observeGeminiImages({ enabled = true, onCleaned = () => {} } = {}) {
  const records = new Map()
  const tracked = new Map()
  const pending = new WeakMap()
  const inFlightControls = new WeakSet()

  function restore(img) {
    const record = records.get(img)
    if (!record) return
    if (img.src === record.url) {
      img.src = record.src
      if (record.srcset !== null) img.setAttribute('srcset', record.srcset)
    }
    if (record.fullUrl) URL.revokeObjectURL(record.fullUrl)
    records.delete(img)
    URL.revokeObjectURL(record.url)
  }

  function cleanupDisconnected() {
    for (const img of records.keys()) {
      if (!img.isConnected) restore(img)
    }
    for (const img of tracked.keys()) {
      if (!img.isConnected) {
        const entry = tracked.get(img)
        if (entry?.fullUrl) URL.revokeObjectURL(entry.fullUrl)
        tracked.delete(img)
      }
    }
  }

  async function resolveFullBlob(img) {
    const record = records.get(img)
    const entry = tracked.get(img)
    const source = record?.source || entry?.source
    if (record?.fullBlob) return { blob: record.fullBlob, url: record.fullUrl, cleaned: true }
    if (entry?.fullBlob) return { blob: entry.fullBlob, url: entry.fullUrl, cleaned: true }

    const fullSrc = normalizeOriginalGoogleUrl(source)
    const shouldFetchFull = Boolean(fullSrc && (fullSrc !== source || !record))
    if (shouldFetchFull) {
      try {
        const { cleaned, raw } = await decodeAndCleanUrl(fullSrc)
        if (cleaned) {
          const fullUrl = URL.createObjectURL(cleaned)
          if (record) {
            record.fullBlob = cleaned
            record.fullUrl = fullUrl
          } else if (entry) {
            entry.fullBlob = cleaned
            entry.fullUrl = fullUrl
            onCleaned()
          }
          return { blob: cleaned, url: fullUrl, cleaned: true }
        }
        if (!record && raw) {
          return { blob: raw, url: URL.createObjectURL(raw), cleaned: false, temporaryUrl: true }
        }
      } catch {
        // Fall back to already-cleaned preview blob.
      }
    }

    if (record?.blob) return { blob: record.blob, url: record.url, cleaned: true }
    if (source) {
      const raw = await fetchBlobWithExtensionFallback(source).catch(() => null)
      if (raw) return { blob: raw, url: URL.createObjectURL(raw), cleaned: false, temporaryUrl: true }
    }
    return null
  }

  function findTargetImage(control) {
    const allEntries = new Map()
    for (const [img, entry] of tracked.entries()) allEntries.set(img, entry)
    for (const [img, record] of records.entries()) allEntries.set(img, record)
    const entries = [...allEntries.entries()]
    if (!entries.length) return null

    if (control.href) {
      const exact = entries.find(([, data]) => [data.source, data.src, data.url].includes(control.href))
      if (exact) return exact[0]
    }

    const cardScope = control.closest(CARD_CONTAINER)
    if (cardScope) {
      const inCard = entries.filter(([img]) => cardScope.contains(img))
      if (inCard.length) return pickNearestEntry(control, inCard)?.[0] || null
    }

    const turnScope = control.closest(TURN_CONTAINER)
    if (turnScope) {
      const inTurn = entries.filter(([img]) => turnScope.contains(img))
      if (inTurn.length) return pickNearestEntry(control, inTurn)?.[0] || null
    }

    return null
  }

  async function inspect(img) {
    if (!enabled || !img.isConnected || !img.complete || Math.min(img.naturalWidth, img.naturalHeight) < 128) return
    const src = img.currentSrc || img.src
    if (records.get(img)?.url === img.src || pending.get(img) === src) return
    restore(img)
    if (!img.closest(ALL_CONTAINER) && !GEMINI_IMAGE_HOST.test(src)) return

    tracked.set(img, { source: src, src: img.src })
    pending.set(img, src)
    try {
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      let pixels
      try {
        ctx.drawImage(img, 0, 0)
        pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
      } catch {
        const fetchedBlob = await fetchBlobWithExtensionFallback(src)
        if (!fetchedBlob) return
        const bitmap = await createImageBitmap(fetchedBlob)
        try {
          canvas.width = bitmap.width
          canvas.height = bitmap.height
          ctx.drawImage(bitmap, 0, 0)
          pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
        } finally {
          bitmap.close()
        }
      }
      if (!processImage(pixels).processed) return
      ctx.putImageData(pixels, 0, 0)
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
      if (!blob || !enabled || !img.isConnected || src !== (img.currentSrc || img.src)) return
      const url = URL.createObjectURL(blob)
      records.set(img, { src: img.src, srcset: img.getAttribute('srcset'), source: src, blob, url })
      img.removeAttribute('srcset')
      img.src = url
      onCleaned()
    } catch (error) {
      console.debug('Gemini image cleanup skipped:', error.message)
    } finally {
      if (pending.get(img) === src) pending.delete(img)
    }
  }

  function scan(node) {
    if (node instanceof HTMLImageElement) inspect(node)
    else node.querySelectorAll?.('img').forEach(inspect)
  }

  document.addEventListener('load', event => {
    if (event.target instanceof HTMLImageElement) inspect(event.target)
  }, true)

  new MutationObserver(changes => {
    for (const change of changes) {
      if (change.type === 'attributes') inspect(change.target)
      for (const node of change.addedNodes) scan(node)
    }
    cleanupDisconnected()
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'srcset'] })

  document.addEventListener('click', event => {
    const control = event.target?.closest?.('a, button, [role="button"]')
    if (!enabled || !control || control.dataset.gvwrSynthetic === '1') return

    const targetImg = findTargetImage(control)
    if (!targetImg) return

    const label = [
      control.ariaLabel,
      control.title,
      control.dataset.testid,
      control.getAttribute('mattooltip'),
      control.textContent,
    ].filter(Boolean).join(' ')
    const iconHints = getIconHints(control)

    const inImageCard = Boolean(control.closest(CARD_CONTAINER))
    const isDownloadAnchor = control instanceof HTMLAnchorElement && control.hasAttribute('download')
    const isDownload = isDownloadAnchor || DOWNLOAD_LABEL_RE.test(label) || DOWNLOAD_ICON_RE.test(iconHints)
    const isCopy = !isDownload && (COPY_LABEL_RE.test(label) || COPY_ICON_RE.test(iconHints))

    if (!isDownload && !isCopy) return
    // Avoid hijacking Gemini's markdown text-response Copy button outside image cards/lightboxes.
    if (!inImageCard && !isDownloadAnchor && !IMAGE_LABEL_RE.test(label)) return

    if (inFlightControls.has(control)) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }

    const toast = getToastCopy()
    const existingRecord = records.get(targetImg)
    const needsFetch = !(existingRecord?.fullBlob || tracked.get(targetImg)?.fullBlob)

    if (isDownload) {
      event.preventDefault()
      event.stopImmediatePropagation()
      inFlightControls.add(control)
      if (needsFetch) showToast(toast.cleaning)
      resolveFullBlob(targetImg).then(res => {
        if (!res?.url) return
        const link = document.createElement('a')
        link.dataset.gvwrSynthetic = '1'
        link.href = res.url
        link.download = makeCleanFilename()
        link.click()
        showToast(toast.saved)
        if (res.temporaryUrl) setTimeout(() => URL.revokeObjectURL(res.url), 10000)
      }).catch(console.warn).finally(() => {
        inFlightControls.delete(control)
      })
    } else if (isCopy && navigator.clipboard?.write) {
      event.preventDefault()
      event.stopImmediatePropagation()
      inFlightControls.add(control)
      if (needsFetch) showToast(toast.cleaning)
      // Pass a Promise<Blob> directly to ClipboardItem inside the click handler
      // so Chrome preserves user gesture activation even during slow =s0 fetches.
      const blobPromise = resolveFullBlob(targetImg).then(res => {
        if (!res?.blob) throw new Error('Image unavailable')
        return res.blob
      })
      const writePromise = (() => {
        try {
          return navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })])
        } catch {
          return blobPromise.then(blob => navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]))
        }
      })()
      writePromise
        .then(() => showToast(toast.copied))
        .catch(err => {
          console.warn('Gemini clean copy failed:', err)
          showToast(toast.copyFailed, true)
        })
        .finally(() => {
          inFlightControls.delete(control)
        })
    }
  }, true)

  scan(document)
  return active => {
    enabled = active
    if (enabled) scan(document)
    else for (const img of records.keys()) restore(img)
  }
}
