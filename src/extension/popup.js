'use strict';

const toggle = document.getElementById('cleanup');
const count = document.getElementById('count');
document.getElementById('version').textContent = 'v' + chrome.runtime.getManifest().version;

function showCount(total) {
  count.hidden = !(total > 0);
  count.textContent = count.hidden ? '' : total.toLocaleString() + (total === 1 ? ' image cleaned' : ' images cleaned');
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.gvwrTotalCleaned) showCount(changes.gvwrTotalCleaned.newValue);
  if (changes.gvwrEnabled) toggle.checked = changes.gvwrEnabled.newValue !== false;
});

chrome.storage.local.get({ gvwrEnabled: true, gvwrTotalCleaned: 0 }).then(state => {
  toggle.checked = state.gvwrEnabled;
  showCount(state.gvwrTotalCleaned);
  toggle.disabled = false;
});

toggle.addEventListener('change', () => {
  chrome.storage.local.set({ gvwrEnabled: toggle.checked });
});
