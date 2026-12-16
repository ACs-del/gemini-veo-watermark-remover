'use strict';

const GEMINI_TAB_PATTERN = /^https:\/\/(?:(?:business\.)?gemini|aistudio)\.google\.com\//i;

const settingGroup = document.getElementById('setting-group');
const toggle = document.getElementById('cleanup');
const cleanupNote = document.getElementById('cleanup-note');
const statusBar = document.getElementById('status-bar');
const count = document.getElementById('count');
const reviewPill = document.getElementById('review-pill');
const reviewDismiss = document.getElementById('review-dismiss');
const tabStatus = document.getElementById('tab-status');
const tabStatusText = document.getElementById('tab-status-text');
const activateTabBtn = document.getElementById('activate-tab');

function t(key, substitutions, fallback = '') {
  try {
    const msg = chrome.i18n?.getMessage?.(key, substitutions);
    if (msg) return msg;
  } catch {
    // Ignore when i18n is unavailable.
  }
  return fallback;
}

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const translated = t(key);
    if (translated) el.textContent = translated;
  });
}

applyI18n();
document.getElementById('version').textContent = 'v' + chrome.runtime.getManifest().version;

let cachedState = { gvwrEnabled: true, gvwrTotalCleaned: 0, gvwrReviewDismissed: false };
let activeGeminiTabId = null;
let contentAttached = false;

function formatCleanedCount(total) {
  const num = total.toLocaleString();
  if (total === 1) return t('cleanedOne', [num], `${num} image cleaned`);
  return t('cleanedMany', [num], `${num} images cleaned`);
}

function renderStatus(total, dismissed, enabled) {
  const hasCount = total > 0;
  const showReview = total >= 3 && !dismissed && enabled;
  count.textContent = hasCount ? formatCleanedCount(total) : '';
  reviewPill.hidden = !showReview;
  statusBar.hidden = !hasCount && !showReview;

  settingGroup.classList.toggle('is-paused', !enabled);
  cleanupNote.textContent = enabled
    ? t('toggleNoteOn', undefined, 'Cleans previews, copies & full-res downloads on Gemini')
    : t('toggleNoteOff', undefined, 'Paused · Original images restored without reloading');
}

function renderTabBanner() {
  tabStatus.classList.remove('tab-status--active', 'tab-status--paused', 'tab-status--warn', 'tab-status--idle');
  activateTabBtn.hidden = true;

  if (!cachedState.gvwrEnabled) {
    tabStatus.classList.add('tab-status--paused');
    tabStatusText.textContent = activeGeminiTabId
      ? t('statusPausedOnTab', undefined, 'Paused on this Gemini tab')
      : t('statusPaused', undefined, 'Cleanup paused');
    return;
  }

  if (activeGeminiTabId) {
    if (contentAttached) {
      tabStatus.classList.add('tab-status--active');
      tabStatusText.textContent = t('statusActiveOnTab', undefined, 'Active on this tab');
    } else {
      tabStatus.classList.add('tab-status--warn');
      tabStatusText.textContent = t('statusNeedsActivate', undefined, 'Click Activate to clean this open tab');
      activateTabBtn.hidden = false;
    }
    return;
  }

  tabStatus.classList.add('tab-status--idle');
  tabStatusText.textContent = t('statusReady', undefined, 'Ready · Open Gemini or AI Studio');
}

async function injectContentScript(tabId) {
  if (!chrome.scripting?.executeScript || !tabId) return false;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    contentAttached = true;
    renderTabBanner();
    return true;
  } catch {
    return false;
  }
}

async function probeActiveTab() {
  if (!chrome.tabs?.query) {
    renderTabBanner();
    return;
  }
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = Array.isArray(tabs) ? tabs[0] : null;
    if (tab?.id && GEMINI_TAB_PATTERN.test(tab.url || '')) {
      activeGeminiTabId = tab.id;
      try {
        const pong = await chrome.tabs.sendMessage(tab.id, { type: 'gvwr-ping' });
        contentAttached = Boolean(pong?.ok);
      } catch {
        contentAttached = false;
        // Automatically attach on already-open Gemini tab so users never hit a dead state.
        if (cachedState.gvwrEnabled) {
          await injectContentScript(tab.id);
        }
      }
    } else {
      activeGeminiTabId = null;
      contentAttached = false;
    }
  } catch {
    activeGeminiTabId = null;
    contentAttached = false;
  }
  renderTabBanner();
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.gvwrTotalCleaned) cachedState.gvwrTotalCleaned = changes.gvwrTotalCleaned.newValue || 0;
  if (changes.gvwrReviewDismissed) cachedState.gvwrReviewDismissed = Boolean(changes.gvwrReviewDismissed.newValue);
  if (changes.gvwrEnabled) {
    cachedState.gvwrEnabled = changes.gvwrEnabled.newValue !== false;
    toggle.checked = cachedState.gvwrEnabled;
  }
  renderStatus(cachedState.gvwrTotalCleaned, cachedState.gvwrReviewDismissed, cachedState.gvwrEnabled);
  renderTabBanner();
});

chrome.storage.local.get({ gvwrEnabled: true, gvwrTotalCleaned: 0, gvwrReviewDismissed: false }).then((state) => {
  cachedState = {
    gvwrEnabled: state.gvwrEnabled !== false,
    gvwrTotalCleaned: state.gvwrTotalCleaned || 0,
    gvwrReviewDismissed: Boolean(state.gvwrReviewDismissed),
  };
  toggle.checked = cachedState.gvwrEnabled;
  renderStatus(cachedState.gvwrTotalCleaned, cachedState.gvwrReviewDismissed, cachedState.gvwrEnabled);
  toggle.disabled = false;
  probeActiveTab();
});

toggle.addEventListener('change', async () => {
  const nextEnabled = toggle.checked;
  cachedState.gvwrEnabled = nextEnabled;
  await chrome.storage.local.set({ gvwrEnabled: nextEnabled });
  // No full-page reload: content script applies/restores in place so unsaved prompts are preserved.
  if (nextEnabled && activeGeminiTabId && !contentAttached) {
    await injectContentScript(activeGeminiTabId);
  }
  renderStatus(cachedState.gvwrTotalCleaned, cachedState.gvwrReviewDismissed, nextEnabled);
  renderTabBanner();
});

activateTabBtn?.addEventListener('click', () => {
  if (activeGeminiTabId) injectContentScript(activeGeminiTabId);
});

reviewDismiss?.addEventListener('click', () => {
  chrome.storage.local.set({ gvwrReviewDismissed: true });
});
