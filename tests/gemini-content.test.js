'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function loadGeminiHelpers() {
  const coreSrc = fs.readFileSync(
    path.join(__dirname, '../extension/shared/core.js'),
    'utf8'
  );
  const geminiSrc = fs.readFileSync(
    path.join(__dirname, '../extension/content/gemini.js'),
    'utf8'
  );

  const context = {
    chrome: { runtime: { sendMessage: () => Promise.resolve({ job: null }) } },
    location: { href: 'https://example.com/' },
    document: {
      readyState: 'complete',
      addEventListener: () => {},
      querySelector: () => null,
      querySelectorAll: () => [],
    },
    window: { location: { href: 'https://example.com/' } },
    console,
    setTimeout,
    clearTimeout,
    URL,
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(coreSrc, context);
  vm.runInContext(geminiSrc, context);
  return context.YT_GEMINI_RECAP_GEMINI;
}

test('isButtonEnabled detects enabled vs disabled buttons', () => {
  const h = loadGeminiHelpers();
  assert.equal(h.isButtonEnabled({ disabled: false, getAttribute: () => null }), true);
  assert.equal(h.isButtonEnabled({ disabled: true, getAttribute: () => null }), false);
  assert.equal(
    h.isButtonEnabled({ disabled: false, getAttribute: (k) => (k === 'aria-disabled' ? 'true' : null) }),
    false
  );
  assert.equal(
    h.isButtonEnabled({ disabled: false, getAttribute: (k) => (k === 'aria-disabled' ? 'false' : null) }),
    true
  );
  assert.equal(h.isButtonEnabled(null), false);
});

test('findSendButton matches send button selectors and mat-icon fallback', () => {
  const h = loadGeminiHelpers();
  const fakeSendBtn = { id: 'send-btn', disabled: false, getAttribute: () => null };
  const fakeDoc = {
    querySelector: (sel) => (sel === 'button[aria-label*="Send" i]' ? fakeSendBtn : null),
  };
  assert.equal(h.findSendButton(fakeDoc), fakeSendBtn);

  const fakeIconDoc = {
    querySelector: (sel) => {
      if (sel === 'mat-icon[fonticon="send"], mat-icon[data-mat-icon-name="send"]') {
        return { closest: () => fakeSendBtn };
      }
      return null;
    },
  };
  assert.equal(h.findSendButton(fakeIconDoc), fakeSendBtn);
});

test('findPromptInput matches Gemini rich editor selectors', () => {
  const h = loadGeminiHelpers();
  const editor = { tagName: 'DIV', isContentEditable: true };
  const fakeDoc = {
    querySelector: (sel) => (sel === 'rich-textarea .ql-editor[contenteditable="true"]' ? editor : null),
  };
  assert.equal(h.findPromptInput(fakeDoc), editor);
});
