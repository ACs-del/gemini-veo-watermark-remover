'use strict';

// Multiple tabs may finish an image before the previous storage write completes.
let pendingCount = Promise.resolve();

const ALLOWED_IMAGE_HOST = /(?:^|\.)googleusercontent\.com$|^(?:(?:business\.)?gemini|aistudio)\.google\.com$/i;
const GEMINI_TAB_URLS = [
  'https://gemini.google.com/*',
  'https://business.gemini.google/*',
  'https://aistudio.google.com/*',
];

async function incrementCount() {
  const { gvwrTotalCleaned } = await chrome.storage.local.get({ gvwrTotalCleaned: 0 });
  await chrome.storage.local.set({ gvwrTotalCleaned: gvwrTotalCleaned + 1 });
}

function isAllowedImageUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && ALLOWED_IMAGE_HOST.test(parsed.hostname);
  } catch {
    return false;
  }
}

function uint8ToBase64(bytes) {
  const chunkSize = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
}

async function fetchImageBytes(url) {
  if (!isAllowedImageUrl(url)) {
    return { ok: false, error: 'Unsupported image origin' };
  }
  const response = await fetch(url, { credentials: 'include', redirect: 'follow' });
  if (!response.ok) {
    return { ok: false, status: response.status, error: `HTTP ${response.status}` };
  }
  const buffer = await response.arrayBuffer();
  return {
    ok: true,
    contentType: response.headers.get('content-type') || 'image/png',
    base64: uint8ToBase64(new Uint8Array(buffer)),
  };
}

async function injectIntoOpenGeminiTabs() {
  if (!chrome.tabs?.query || !chrome.scripting?.executeScript) return;
  try {
    const tabs = await chrome.tabs.query({ url: GEMINI_TAB_URLS });
    await Promise.all(
      tabs
        .filter(tab => typeof tab.id === 'number')
        .map(tab =>
          chrome.scripting
            .executeScript({ target: { tabId: tab.id }, files: ['content.js'] })
            .catch(() => {}),
        ),
    );
  } catch {
    // Ignore restricted/discarded tabs.
  }
}

chrome.runtime.onInstalled.addListener(() => {
  injectIntoOpenGeminiTabs();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return;

  if (message.type === 'gvwr-image-cleaned') {
    const write = pendingCount.then(incrementCount);
    pendingCount = write.catch(() => {});
    write.then(() => sendResponse(true), () => sendResponse(false));
    return true;
  }

  if (message.type === 'gvwr-fetch-image') {
    fetchImageBytes(message.url)
      .then(sendResponse)
      .catch(error => sendResponse({ ok: false, error: String(error?.message || error) }));
    return true;
  }
});
