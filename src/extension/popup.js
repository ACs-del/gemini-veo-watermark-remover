'use strict';

const GEMINI_TAB_PATTERN = /^https:\/\/(?:(?:business\.)?gemini|aistudio)\.google\.com\//i;

const toggle = document.getElementById('cleanup');
const statusBar = document.getElementById('status-bar');
const count = document.getElementById('count');
const reviewPill = document.getElementById('review-pill');
const reviewDismiss = document.getElementById('review-dismiss');

document.getElementById('version').textContent = 'v' + chrome.runtime.getManifest().version;

function renderStatus(total, dismissed) {
  const hasCount = total > 0;
  const showReview = total >= 3 && !dismissed;
  count.textContent = hasCount
    ? `${total.toLocaleString()} ${total === 1 ? 'image cleaned' : 'images cleaned'}`
    : '';
  reviewPill.hidden = !showReview;
  statusBar.hidden = !hasCount && !showReview;
}

function reloadActiveGeminiTab() {
  if (!chrome.tabs?.query) return;
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = Array.isArray(tabs) ? tabs[0] : null;
    if (tab?.id && GEMINI_TAB_PATTERN.test(tab.url || '')) {
      chrome.tabs.reload(tab.id);
    }
  });
}

let cachedState = { gvwrTotalCleaned: 0, gvwrReviewDismissed: false };

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.gvwrTotalCleaned) cachedState.gvwrTotalCleaned = changes.gvwrTotalCleaned.newValue || 0;
  if (changes.gvwrReviewDismissed) cachedState.gvwrReviewDismissed = Boolean(changes.gvwrReviewDismissed.newValue);
  if (changes.gvwrEnabled) toggle.checked = changes.gvwrEnabled.newValue !== false;
  renderStatus(cachedState.gvwrTotalCleaned, cachedState.gvwrReviewDismissed);
});

chrome.storage.local.get({ gvwrEnabled: true, gvwrTotalCleaned: 0, gvwrReviewDismissed: false }).then((state) => {
  cachedState = state;
  toggle.checked = state.gvwrEnabled !== false;
  renderStatus(state.gvwrTotalCleaned, state.gvwrReviewDismissed);
  toggle.disabled = false;
});

toggle.addEventListener('change', () => {
  chrome.storage.local.set({ gvwrEnabled: toggle.checked }, reloadActiveGeminiTab);
});

reviewDismiss?.addEventListener('click', () => {
  chrome.storage.local.set({ gvwrReviewDismissed: true });
});
