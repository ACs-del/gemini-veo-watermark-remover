'use strict';

// Multiple tabs may finish an image before the previous storage write completes.
let pendingCount = Promise.resolve();

async function incrementCount() {
  const { gvwrTotalCleaned } = await chrome.storage.local.get({ gvwrTotalCleaned: 0 });
  await chrome.storage.local.set({ gvwrTotalCleaned: gvwrTotalCleaned + 1 });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type !== 'gvwr-image-cleaned') return;
  const write = pendingCount.then(incrementCount);
  pendingCount = write.catch(() => {});
  write.then(() => sendResponse(true), () => sendResponse(false));
  return true;
});
