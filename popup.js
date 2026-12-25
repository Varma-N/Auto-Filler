const fields = [
  // General Details
  'email',
  'city',
  'pincode',
  'state',
  'country',
  // Pilgrim 1 (Required)
  'fullName',
  'age',
  'gender',
  'idType',
  'idNumber',
  // Pilgrim 2 (Optional)
  'p2_fullName',
  'p2_age',
  'p2_gender',
  'p2_idType',
  'p2_idNumber',
  // Pilgrim 3 (Optional)
  'p2_fullName',
  'p3_age',
  'p3_gender',
  'p3_idType',
  'p3_idNumber',
  // Pilgrim 4 (Optional)
  'p4_fullName',
  'p4_age',
  'p4_gender',
  'p4_idType',
  'p4_idNumber'
];

const statusEl = document.getElementById('status');
const autoFillToggle = document.getElementById('autoFillToggle');

// Load saved profile
chrome.storage.local.get(['ttdProfile', 'ttdAutoFill'], res => {
  if (res.ttdProfile) {
    fields.forEach(f => {
      const el = document.getElementById(f);
      if (el && res.ttdProfile[f] !== undefined) {
        el.value = res.ttdProfile[f];
      }
    });
  }
  autoFillToggle.checked = !!res.ttdAutoFill;
});

// Save profile
document.getElementById('saveBtn').addEventListener('click', () => {
  const profile = {};
  fields.forEach(f => {
    profile[f] = document.getElementById(f).value.trim();
  });

  chrome.storage.local.set(
    { ttdProfile: profile, ttdAutoFill: autoFillToggle.checked },
    () => {
      statusEl.textContent = 'Saved! Click floating icon on TTD page to fill.';
      setTimeout(() => (statusEl.textContent = ''), 3000);
    }
  );
});

// Fill Now button in popup
document.getElementById('fillBtn').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    statusEl.textContent = 'No active tab found.';
    return;
  }

  chrome.tabs.sendMessage(tab.id, { action: 'FILL_NOW' }, async () => {
    if (chrome.runtime.lastError) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['page-bridge.js'],
          world: 'MAIN'
        });
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content.js'],
          world: 'ISOLATED'
        });
        setTimeout(() => {
          chrome.tabs.sendMessage(tab.id, { action: 'FILL_NOW' }, () => {
            statusEl.textContent = 'Form filled! Check page toast.';
          });
        }, 300);
      } catch (err) {
        statusEl.textContent = 'Open the TTD pilgrim-details page first.';
      }
    } else {
      statusEl.textContent = 'Fill command sent!';
    }
  });
});

// Toggle auto-fill
autoFillToggle.addEventListener('change', async () => {
  const enabled = autoFillToggle.checked;
  chrome.storage.local.set({ ttdAutoFill: enabled });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { action: 'TOGGLE_AUTOFILL', enabled }, () => {
      void chrome.runtime.lastError;
    });
  }
});