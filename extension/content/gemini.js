(function (root) {
  'use strict';

  const core = root.YT_GEMINI_RECAP;
  const INPUT_SELECTORS = [
    'rich-textarea .ql-editor[contenteditable="true"]',
    '.ql-editor[contenteditable="true"]',
    'div[role="textbox"][contenteditable="true"]',
    'textarea[aria-label*="prompt" i]',
    'textarea',
  ];
  const INPUT_CONTAINER_SELECTORS = [
    'input-area-v2',
    'input-container',
    '.input-area-container',
    '.input-area',
    '.text-input-field',
    'form',
  ].join(', ');
  const SEND_SELECTORS = [
    'button.send-button',
    '.send-button-container button',
    'button.submit',
    'button[aria-label*="Send message" i]',
    'button[aria-label*="Send prompt" i]',
    'button[aria-label*="Send" i]',
    'button[aria-label*="Submit" i]',
    'button[aria-label*="Lähetä" i]',
    'button[data-testid*="send" i]',
  ];
  const SEND_ICON_NAMES = new Set([
    'send',
    'arrow_upward',
    'arrow_forward',
    'send_spark',
  ]);
  const EXCLUDED_LABEL_RE = /feedback|palaute/i;
  const TOAST_ID = 'yt-gemini-recap-toast';

  function findPromptInput(doc) {
    if (!doc) {
      return null;
    }
    for (const selector of INPUT_SELECTORS) {
      for (const el of queryAll(doc, selector)) {
        if (isButtonVisible(el)) {
          return el;
        }
      }
    }
    return null;
  }

  function queryAll(scope, selector) {
    if (!scope) {
      return [];
    }
    if (typeof scope.querySelectorAll === 'function') {
      return Array.from(scope.querySelectorAll(selector));
    }
    if (typeof scope.querySelector === 'function') {
      const single = scope.querySelector(selector);
      return single ? [single] : [];
    }
    return [];
  }

  function isButtonVisible(btn) {
    if (!btn || btn.hidden) {
      return false;
    }
    if (typeof btn.getBoundingClientRect === 'function') {
      const rect = btn.getBoundingClientRect();
      if (rect && rect.width === 0 && rect.height === 0) {
        return false;
      }
    }
    return true;
  }

  function isUsableSendButton(btn) {
    if (!isButtonEnabled(btn) || !isButtonVisible(btn)) {
      return false;
    }
    const label =
      typeof btn.getAttribute === 'function' ? btn.getAttribute('aria-label') || '' : '';
    return !EXCLUDED_LABEL_RE.test(label);
  }

  function findSendButtonInScope(scope) {
    for (const selector of SEND_SELECTORS) {
      for (const btn of queryAll(scope, selector)) {
        if (isUsableSendButton(btn)) {
          return btn;
        }
      }
    }
    for (const icon of queryAll(scope, 'mat-icon')) {
      const fontIcon =
        typeof icon.getAttribute === 'function' ? icon.getAttribute('fonticon') : null;
      const matName =
        typeof icon.getAttribute === 'function'
          ? icon.getAttribute('data-mat-icon-name')
          : null;
      const textName = typeof icon.textContent === 'string' ? icon.textContent.trim() : '';
      const iconName = (fontIcon || matName || textName).toLowerCase();
      if (!SEND_ICON_NAMES.has(iconName) || typeof icon.closest !== 'function') {
        continue;
      }
      const btn = icon.closest('button');
      if (isUsableSendButton(btn)) {
        return btn;
      }
    }
    return null;
  }

  function findSendButton(doc, input) {
    if (!doc) {
      return null;
    }
    if (input && typeof input.closest === 'function') {
      const container = input.closest(INPUT_CONTAINER_SELECTORS);
      if (container) {
        const localBtn = findSendButtonInScope(container);
        if (localBtn) {
          return localBtn;
        }
      }
    }
    return findSendButtonInScope(doc);
  }

  function isPromptInputEmpty(input) {
    if (!input) {
      return true;
    }
    if (input.tagName === 'TEXTAREA' || input.tagName === 'INPUT') {
      return (input.value || '').trim().length === 0;
    }
    return (input.textContent || '').trim().length === 0;
  }

  function isButtonEnabled(btn) {
    if (!btn || btn.disabled) {
      return false;
    }
    const ariaDisabled =
      typeof btn.getAttribute === 'function' ? btn.getAttribute('aria-disabled') : null;
    return ariaDisabled !== 'true';
  }

  function showToast(text, fallbackPrompt) {
    if (!document.body) {
      return;
    }
    const existing = document.getElementById(TOAST_ID);
    if (existing) {
      existing.remove();
    }

    const toast = document.createElement('div');
    toast.id = TOAST_ID;
    Object.assign(toast.style, {
      position: 'fixed',
      right: '20px',
      bottom: '20px',
      zIndex: '2147483647',
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      maxWidth: '380px',
      padding: '10px 14px',
      borderRadius: '12px',
      background: '#1e1f22',
      color: '#f1f3f4',
      border: '1px solid rgba(138, 180, 248, 0.35)',
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '13px',
      lineHeight: '1.35',
    });

    const msg = document.createElement('span');
    msg.textContent = text;
    toast.appendChild(msg);

    if (fallbackPrompt && navigator.clipboard && navigator.clipboard.writeText) {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.textContent = 'Copy';
      Object.assign(copyBtn.style, {
        padding: '4px 10px',
        borderRadius: '8px',
        border: '1px solid rgba(138, 180, 248, 0.5)',
        background: '#2c3e50',
        color: '#e8f0fe',
        cursor: 'pointer',
        fontSize: '12px',
        whiteSpace: 'nowrap',
      });
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(fallbackPrompt).then(() => {
          copyBtn.textContent = 'Copied';
        }).catch(() => {});
      });
      toast.appendChild(copyBtn);
    }

    document.body.appendChild(toast);
    const delay = fallbackPrompt ? 12000 : 4000;
    setTimeout(() => {
      toast.remove();
    }, delay);
  }

  function waitForElement(finder, timeoutMs) {
    return new Promise((resolve) => {
      const immediate = finder(document);
      if (immediate) {
        resolve(immediate);
        return;
      }

      let finished = false;
      const done = (el) => {
        if (finished) {
          return;
        }
        finished = true;
        observer.disconnect();
        clearInterval(poller);
        clearTimeout(timer);
        resolve(el || null);
      };

      const observer = new MutationObserver(() => {
        const found = finder(document);
        if (found) {
          done(found);
        }
      });

      const poller = setInterval(() => {
        const found = finder(document);
        if (found) {
          done(found);
        }
      }, 250);

      const timer = setTimeout(() => done(null), timeoutMs);

      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
      });
    });
  }

  function dispatchSyntheticPaste(input, prompt) {
    let pasteEvent;
    try {
      const dt = new DataTransfer();
      dt.setData('text/plain', prompt);
      pasteEvent = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: dt,
      });
      input.dispatchEvent(pasteEvent);
    } catch {
      return false;
    }
    return (
      Boolean(pasteEvent && pasteEvent.defaultPrevented) ||
      (input.textContent || '').includes(prompt.slice(0, 24))
    );
  }

  function insertPromptText(input, prompt) {
    input.focus();

    if (input.tagName === 'TEXTAREA' || input.tagName === 'INPUT') {
      const proto = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        'value'
      );
      if (proto && proto.set) {
        proto.set.call(input, prompt);
      } else {
        input.value = prompt;
      }
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }

    const marker = prompt.slice(0, 24);
    const beforeLen = (input.textContent || '').length;
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(input);
      selection.removeAllRanges();
      selection.addRange(range);
    }

    let execRet = null;
    try {
      document.execCommand('selectAll', false, null);
      execRet = document.execCommand('insertText', false, prompt);
    } catch {
      // Fall through to synthetic paste if execCommand is unavailable.
    }

    const afterExecLen = (input.textContent || '').length;
    console.info('[YGR] insertPromptText after execCommand', {
      promptLen: prompt.length,
      beforeLen,
      execRet,
      afterExecLen,
      hasMarker: (input.textContent || '').includes(marker),
    });

    if ((input.textContent || '').includes(marker)) {
      return true;
    }

    const pasteOk = dispatchSyntheticPaste(input, prompt);
    console.info('[YGR] insertPromptText after paste', {
      pasteOk,
      afterPasteLen: (input.textContent || '').length,
    });
    if (pasteOk) {
      return true;
    }

    input.textContent = '';
    const p = document.createElement('p');
    p.textContent = prompt;
    input.appendChild(p);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    console.info('[YGR] insertPromptText after domFallback', {
      afterDomLen: (input.textContent || '').length,
    });

    return (input.textContent || '').trim().length > 0;
  }

  function pressEnter(input) {
    const eventInit = {
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      which: 13,
      bubbles: true,
      cancelable: true,
    };
    input.dispatchEvent(new KeyboardEvent('keydown', eventInit));
    input.dispatchEvent(new KeyboardEvent('keypress', eventInit));
    input.dispatchEvent(new KeyboardEvent('keyup', eventInit));
  }

  async function submitPrompt(input) {
    let sendBtn = findSendButton(document, input);
    if (!sendBtn) {
      input.dispatchEvent(new Event('input', { bubbles: true }));
      sendBtn = await waitForElement((doc) => findSendButton(doc, input), 6000);
    }

    if (sendBtn) {
      sendBtn.click();
      await new Promise((r) => setTimeout(r, 700));
      if (isPromptInputEmpty(input)) {
        return true;
      }
    }

    pressEnter(input);
    await new Promise((r) => setTimeout(r, 700));
    if (isPromptInputEmpty(input)) {
      return true;
    }

    console.warn('[YouTube Gemini Recap] Could not confirm auto-submit; prompt left in input.');
    return false;
  }

  async function runPendingJob() {
    if (!core.isGeminiPromptPage(root.location.href)) {
      return;
    }

    let response;
    try {
      response = await chrome.runtime.sendMessage({ type: 'CLAIM_PENDING_JOB' });
    } catch {
      return;
    }

    const job = response && response.job;
    if (!job || !job.prompt) {
      return;
    }
    console.info('[YGR] runPendingJob start', {
      version: chrome.runtime.getManifest ? chrome.runtime.getManifest().version : '?',
      promptLen: job.prompt.length,
      url: root.location.href,
    });

    let input = await waitForElement(findPromptInput, 20000);
    if (!input) {
      showToast(
        'Could not find Gemini prompt box. Sign in or copy the prompt:',
        job.prompt
      );
      return;
    }

    let ok = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      const liveInput = findPromptInput(document) || input;
      input = liveInput;
      if (!isPromptInputEmpty(liveInput)) {
        ok = true;
        break;
      }
      if (insertPromptText(liveInput, job.prompt)) {
        await new Promise((r) => setTimeout(r, 200));
        if (!isPromptInputEmpty(liveInput)) {
          ok = true;
          break;
        }
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    if (!ok) {
      console.warn('[YouTube Gemini Recap] Failed to keep prompt in editor:', {
        tagName: input && input.tagName,
        className: input && input.className,
        isConnected: input && input.isConnected,
        contentEditable: input && input.contentEditable,
      });
      showToast('Could not paste prompt into Gemini. Copy it here:', job.prompt);
      return;
    }

    if (!job.autoSubmit) {
      showToast('YouTube recap prompt pasted. Press Enter to send.');
      return;
    }

    await new Promise((r) => setTimeout(r, 200));
    const submitted = await submitPrompt(input);
    if (submitted) {
      showToast('YouTube recap prompt sent to Gemini.');
    } else {
      showToast('Prompt pasted — click Send or press Enter.');
    }
  }

  const helpers = {
    INPUT_SELECTORS,
    SEND_SELECTORS,
    findPromptInput,
    findSendButton,
    insertPromptText,
    isButtonEnabled,
    isPromptInputEmpty,
  };
  root.YT_GEMINI_RECAP_GEMINI = helpers;

  if (root.location && core.isGeminiPromptPage(root.location.href)) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', runPendingJob, { once: true });
    } else {
      runPendingJob();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
