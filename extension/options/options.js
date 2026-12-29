(function () {
  'use strict';

  const core = globalThis.YT_GEMINI_RECAP;
  const SAMPLE_URL = 'https://www.youtube.com/watch?v=uOhdiXRr-h8';

  const form = document.getElementById('settings-form');
  const promptInput = document.getElementById('prompt-template');
  const preview = document.getElementById('prompt-preview');
  const autoSubmitInput = document.getElementById('auto-submit');
  const openForegroundInput = document.getElementById('open-foreground');
  const showYouTubeButtonInput = document.getElementById('show-youtube-button');
  const resetBtn = document.getElementById('reset-btn');
  const statusEl = document.getElementById('status');

  let statusTimer = null;

  function showStatus(text) {
    statusEl.textContent = text;
    if (statusTimer) {
      clearTimeout(statusTimer);
    }
    statusTimer = setTimeout(() => {
      statusEl.textContent = '';
    }, 2500);
  }

  function updatePreview() {
    preview.textContent = core.buildPrompt(SAMPLE_URL, promptInput.value);
  }

  function applySettings(settings) {
    promptInput.value = settings.promptTemplate;
    autoSubmitInput.checked = settings.autoSubmit;
    openForegroundInput.checked = settings.openInForeground;
    showYouTubeButtonInput.checked = settings.showYouTubeButton;
    updatePreview();
  }

  chrome.storage.sync.get(core.DEFAULT_SETTINGS, (stored) => {
    applySettings(core.mergeSettings(stored));
  });

  promptInput.addEventListener('input', updatePreview);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const next = core.mergeSettings({
      promptTemplate: promptInput.value,
      autoSubmit: autoSubmitInput.checked,
      openInForeground: openForegroundInput.checked,
      showYouTubeButton: showYouTubeButtonInput.checked,
    });
    chrome.storage.sync.set(next, () => {
      applySettings(next);
      showStatus('Saved.');
    });
  });

  resetBtn.addEventListener('click', () => {
    const defaults = core.mergeSettings(core.DEFAULT_SETTINGS);
    chrome.storage.sync.set(defaults, () => {
      applySettings(defaults);
      showStatus('Reset to defaults.');
    });
  });
})();
