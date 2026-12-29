(function () {
  'use strict';

  const core = globalThis.YT_GEMINI_RECAP;
  const BUTTON_ID = 'yt-gemini-recap-btn';
  const ACTION_CONTAINERS = [
    'ytd-watch-metadata #actions-inner #top-level-buttons-computed',
    'ytd-watch-metadata #top-level-buttons-computed',
    '#actions #top-level-buttons-computed',
    'ytd-menu-renderer.ytd-watch-metadata #top-level-buttons-computed',
  ];

  let showButton = core.DEFAULT_SETTINGS.showYouTubeButton;
  let scheduled = false;

  function removeButton() {
    const existing = document.getElementById(BUTTON_ID);
    if (existing) {
      existing.remove();
    }
  }

  function createRecapButton() {
    const btn = document.createElement('button');
    btn.id = BUTTON_ID;
    btn.type = 'button';
    btn.className = 'yt-gemini-recap-btn';
    btn.title = 'Summarize this video in Gemini';
    btn.setAttribute('aria-label', 'Recap this video with Gemini');

    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('width', '16');
    icon.setAttribute('height', '16');
    icon.setAttribute('aria-hidden', 'true');
    icon.classList.add('yt-gemini-recap-icon');

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute(
      'd',
      'M12 2l2.1 6.9L21 11l-6.9 2.1L12 20l-2.1-6.9L3 11l6.9-2.1L12 2z'
    );
    path.setAttribute('fill', 'currentColor');
    icon.appendChild(path);

    const label = document.createElement('span');
    label.textContent = 'Recap';

    btn.appendChild(icon);
    btn.appendChild(label);

    btn.addEventListener('click', () => {
      const videoUrl = core.normalizeYouTubeUrl(window.location.href);
      if (!videoUrl) {
        return;
      }

      btn.disabled = true;
      label.textContent = 'Opening…';

      chrome.runtime.sendMessage({ type: 'RECAP_VIDEO', url: videoUrl }, (res) => {
        if (chrome.runtime.lastError || !res || !res.ok) {
          label.textContent = 'Retry';
        } else {
          label.textContent = 'Sent!';
        }
        setTimeout(() => {
          btn.disabled = false;
          label.textContent = 'Recap';
        }, 1600);
      });
    });

    return btn;
  }

  function findActionContainer() {
    for (const selector of ACTION_CONTAINERS) {
      const el = document.querySelector(selector);
      if (el) {
        return el;
      }
    }
    return null;
  }

  function syncButton() {
    scheduled = false;
    if (!showButton) {
      removeButton();
      return;
    }

    const videoUrl = core.normalizeYouTubeUrl(window.location.href);
    if (!videoUrl) {
      removeButton();
      return;
    }

    const container = findActionContainer();
    if (!container) {
      return;
    }

    const existing = document.getElementById(BUTTON_ID);
    if (existing) {
      if (existing.parentElement !== container) {
        container.appendChild(existing);
      }
      return;
    }

    container.appendChild(createRecapButton());
  }

  function scheduleSync() {
    if (scheduled) {
      return;
    }
    scheduled = true;
    requestAnimationFrame(syncButton);
  }

  chrome.storage.sync.get(core.DEFAULT_SETTINGS, (stored) => {
    showButton = core.mergeSettings(stored).showYouTubeButton;
    scheduleSync();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.showYouTubeButton) {
      showButton = Boolean(changes.showYouTubeButton.newValue);
      scheduleSync();
    }
  });

  window.addEventListener('yt-navigate-finish', scheduleSync);
  const observer = new MutationObserver(scheduleSync);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  scheduleSync();
})();
