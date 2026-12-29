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

function makeFakeBtn(id, { disabled = false, ariaDisabled = null, ariaLabel = '', hidden = false } = {}) {
  return {
    id,
    disabled,
    hidden,
    getAttribute: (name) => {
      if (name === 'aria-disabled') return ariaDisabled;
      if (name === 'aria-label') return ariaLabel;
      return null;
    },
    getBoundingClientRect: () => (hidden ? { width: 0, height: 0 } : { width: 32, height: 32 }),
  };
}

function makeFakeRoot(bySelector = {}) {
  return {
    querySelector: (sel) => {
      const list = bySelector[sel];
      return list && list.length ? list[0] : null;
    },
    querySelectorAll: (sel) => bySelector[sel] || [],
  };
}

test('findSendButton matches send button selectors and mat-icon fallback', () => {
  const h = loadGeminiHelpers();
  const fakeSendBtn = makeFakeBtn('send-btn', { ariaLabel: 'Send message' });
  const fakeDoc = makeFakeRoot({
    'button[aria-label*="Send" i]': [fakeSendBtn],
  });
  assert.equal(h.findSendButton(fakeDoc), fakeSendBtn);

  const fakeIconDoc = makeFakeRoot({
    'mat-icon': [
      {
        getAttribute: (name) => (name === 'fonticon' ? 'send' : null),
        textContent: '',
        closest: () => fakeSendBtn,
      },
    ],
  });
  assert.equal(h.findSendButton(fakeIconDoc), fakeSendBtn);
});

test('findSendButton skips Send feedback, disabled, and hidden buttons', () => {
  const h = loadGeminiHelpers();
  const feedbackBtn = makeFakeBtn('feedback', { ariaLabel: 'Send feedback' });
  const disabledBtn = makeFakeBtn('disabled-send', { ariaLabel: 'Send message', disabled: true });
  const hiddenBtn = makeFakeBtn('hidden-send', { ariaLabel: 'Send message', hidden: true });
  const realBtn = makeFakeBtn('real-send', { ariaLabel: 'Send message' });

  const fakeDoc = makeFakeRoot({
    'button[aria-label*="Send" i]': [feedbackBtn, disabledBtn, hiddenBtn, realBtn],
  });
  assert.equal(h.findSendButton(fakeDoc), realBtn);
});

test('findSendButton matches arrow_upward mat-icon and Finnish Lähetä label', () => {
  const h = loadGeminiHelpers();
  const arrowBtn = makeFakeBtn('arrow-send', { ariaLabel: 'Submit' });
  const arrowDoc = makeFakeRoot({
    'mat-icon': [
      {
        getAttribute: (name) => (name === 'data-mat-icon-name' ? 'arrow_upward' : null),
        textContent: '',
        closest: () => arrowBtn,
      },
    ],
  });
  assert.equal(h.findSendButton(arrowDoc), arrowBtn);

  const fiBtn = makeFakeBtn('fi-send', { ariaLabel: 'Lähetä viesti' });
  const fiDoc = makeFakeRoot({
    'button[aria-label*="Lähetä" i]': [fiBtn],
  });
  assert.equal(h.findSendButton(fiDoc), fiBtn);

  const textIconBtn = makeFakeBtn('text-icon-send', { ariaLabel: 'Go' });
  const textIconDoc = makeFakeRoot({
    'mat-icon': [
      {
        getAttribute: () => null,
        textContent: '  arrow_upward ',
        closest: () => textIconBtn,
      },
    ],
  });
  assert.equal(h.findSendButton(textIconDoc), textIconBtn);
});

test('findSendButton scopes search to input container first', () => {
  const h = loadGeminiHelpers();
  const unrelatedBtn = makeFakeBtn('other-send', { ariaLabel: 'Send' });
  const localBtn = makeFakeBtn('local-send', { ariaLabel: 'Send message' });
  const container = makeFakeRoot({
    'button[aria-label*="Send" i]': [localBtn],
  });
  const doc = makeFakeRoot({
    'button[aria-label*="Send" i]': [unrelatedBtn, localBtn],
  });
  const input = {
    closest: (sel) => (sel.includes('input-area-v2') ? container : null),
  };
  assert.equal(h.findSendButton(doc, input), localBtn);
});

test('isPromptInputEmpty detects empty vs populated editor', () => {
  const h = loadGeminiHelpers();
  assert.equal(h.isPromptInputEmpty({ textContent: '' }), true);
  assert.equal(h.isPromptInputEmpty({ textContent: '   \n ' }), true);
  assert.equal(h.isPromptInputEmpty({ textContent: 'Summarize this video' }), false);
  assert.equal(h.isPromptInputEmpty({ tagName: 'TEXTAREA', value: '' }), true);
  assert.equal(h.isPromptInputEmpty({ tagName: 'TEXTAREA', value: 'hi' }), false);
});

test('findPromptInput matches Gemini rich editor selectors', () => {
  const h = loadGeminiHelpers();
  const editor = { tagName: 'DIV', isContentEditable: true };
  const fakeDoc = {
    querySelector: (sel) => (sel === 'rich-textarea .ql-editor[contenteditable="true"]' ? editor : null),
  };
  assert.equal(h.findPromptInput(fakeDoc), editor);
});
