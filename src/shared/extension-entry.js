import { observeGeminiImages } from './pageImages.js'

if (!window.__gvwrExtensionLoaded) {
  window.__gvwrExtensionLoaded = true
  let currentEnabled = true
  let pageCleanedCount = 0

  const toggle = observeGeminiImages({
    enabled: false,
    onCleaned: () => {
      pageCleanedCount += 1
      chrome.runtime.sendMessage({ type: 'gvwr-image-cleaned' }).catch(() => {})
    },
  })

  function applyEnabled(value) {
    currentEnabled = value !== false
    toggle(currentEnabled)
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.gvwrEnabled) applyEnabled(changes.gvwrEnabled.newValue)
  })

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'gvwr-ping') {
      sendResponse({ ok: true, enabled: currentEnabled, pageCleaned: pageCleanedCount })
    }
  })

  chrome.storage.local.get({ gvwrEnabled: true }).then(state => applyEnabled(state.gvwrEnabled))
}
