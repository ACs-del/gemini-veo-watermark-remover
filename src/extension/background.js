'use strict';

// Multiple tabs may finish an image before the previous storage write completes.
let pendingCount = Promise.resolve();

const ALLOWED_IMAGE_HOST = /(?:^|\.)googleusercontent\.com$|^(?:(?:business\.)?gemini|aistudio)\.google\.com$/i;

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
    bytes: Array.from(new Uint8Array(buffer)),
  };
}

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
