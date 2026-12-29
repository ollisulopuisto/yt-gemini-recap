'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function createChromeMock() {
  const syncStore = {};
  const localStore = {};
  const createdTabs = [];
  const badgeUpdates = [];
  const contextMenus = [];
  const listeners = {
    installed: [],
    actionClicked: [],
    command: [],
    contextMenuClicked: [],
    message: [],
    tabRemoved: [],
  };

  let nextTabId = 100;

  const chrome = {
    runtime: {
      onInstalled: { addListener: (fn) => listeners.installed.push(fn) },
      onMessage: { addListener: (fn) => listeners.message.push(fn) },
      lastError: null,
    },
    storage: {
      sync: {
        get: async (defaults) => {
          const out = { ...defaults };
          for (const [k, v] of Object.entries(syncStore)) {
            out[k] = v;
          }
          return out;
        },
        set: async (data) => Object.assign(syncStore, data),
      },
      local: {
        get: async (keys) => {
          const out = {};
          const list = Array.isArray(keys) ? keys : [keys];
          for (const k of list) {
            if (k in localStore) out[k] = localStore[k];
          }
          return out;
        },
        set: async (data) => Object.assign(localStore, data),
      },
    },
    tabs: {
      create: async (opts) => {
        const tab = { id: nextTabId++, ...opts };
        createdTabs.push(tab);
        return tab;
      },
      query: async () => [{ id: 1, url: 'https://www.youtube.com/watch?v=uOhdiXRr-h8' }],
      onRemoved: { addListener: (fn) => listeners.tabRemoved.push(fn) },
    },
    action: {
      onClicked: { addListener: (fn) => listeners.actionClicked.push(fn) },
      setBadgeText: async (details) => badgeUpdates.push({ type: 'text', ...details }),
      setBadgeBackgroundColor: async (details) => badgeUpdates.push({ type: 'color', ...details }),
      setTitle: async (details) => badgeUpdates.push({ type: 'title', ...details }),
    },
    commands: {
      onCommand: { addListener: (fn) => listeners.command.push(fn) },
    },
    contextMenus: {
      removeAll: (cb) => {
        contextMenus.length = 0;
        if (cb) cb();
      },
      create: (item) => contextMenus.push(item),
      onClicked: { addListener: (fn) => listeners.contextMenuClicked.push(fn) },
    },
  };

  return {
    chrome,
    syncStore,
    localStore,
    createdTabs,
    badgeUpdates,
    contextMenus,
    listeners,
  };
}

function loadServiceWorker(mock) {
  const coreSrc = fs.readFileSync(
    path.join(__dirname, '../extension/shared/core.js'),
    'utf8'
  );
  const swSrc = fs.readFileSync(
    path.join(__dirname, '../extension/background/service-worker.js'),
    'utf8'
  );

  const context = {
    chrome: mock.chrome,
    console,
    Date,
    URL,
    setTimeout: () => 1,
    clearTimeout: () => {},
    importScripts: () => {
      vm.runInContext(coreSrc, context);
    },
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(swSrc, context);
  return context;
}

function sendMessage(listeners, message, sender) {
  return new Promise((resolve) => {
    let handled = false;
    for (const fn of listeners.message) {
      const keepOpen = fn(message, sender, (res) => {
        handled = true;
        resolve(res);
      });
      if (!keepOpen && handled) return;
    }
  });
}

test('toolbar click on YouTube video opens Gemini tab and stores claimable job', async () => {
  const mock = createChromeMock();
  loadServiceWorker(mock);

  await mock.listeners.actionClicked[0]({
    id: 5,
    url: 'https://www.youtube.com/watch?v=uOhdiXRr-h8&t=12s',
  });

  assert.equal(mock.createdTabs.length, 1);
  assert.equal(mock.createdTabs[0].url, 'https://gemini.google.com/app');
  assert.equal(mock.createdTabs[0].active, true);

  const claimed = await sendMessage(
    mock.listeners,
    { type: 'CLAIM_PENDING_JOB' },
    { tab: { id: mock.createdTabs[0].id } }
  );
  assert.equal(claimed.job.videoUrl, 'https://www.youtube.com/watch?v=uOhdiXRr-h8');
  assert.equal(claimed.job.autoSubmit, true);
  assert.match(claimed.job.prompt, /uOhdiXRr-h8/);

  // Claiming a second time on the same tab must return null (prevents re-submit on reload).
  const secondClaim = await sendMessage(
    mock.listeners,
    { type: 'CLAIM_PENDING_JOB' },
    { tab: { id: mock.createdTabs[0].id } }
  );
  assert.equal(secondClaim.job, null);
});

test('toolbar click on non-YouTube page sets warning badge and opens no tab', async () => {
  const mock = createChromeMock();
  loadServiceWorker(mock);

  await mock.listeners.actionClicked[0]({
    id: 7,
    url: 'https://example.com',
  });

  assert.equal(mock.createdTabs.length, 0);
  assert.ok(mock.badgeUpdates.some((b) => b.type === 'text' && b.text === '!'));
});

test('RECAP_VIDEO message from content script respects saved settings', async () => {
  const mock = createChromeMock();
  mock.syncStore.promptTemplate = 'Short recap for {url}';
  mock.syncStore.autoSubmit = false;
  mock.syncStore.openInForeground = false;
  loadServiceWorker(mock);

  const res = await sendMessage(
    mock.listeners,
    { type: 'RECAP_VIDEO', url: 'https://youtu.be/uOhdiXRr-h8' },
    { tab: { id: 12 } }
  );

  assert.equal(res.ok, true);
  assert.equal(mock.createdTabs.length, 1);
  assert.equal(mock.createdTabs[0].active, false);

  const claimed = await sendMessage(
    mock.listeners,
    { type: 'CLAIM_PENDING_JOB' },
    { tab: { id: mock.createdTabs[0].id } }
  );
  assert.equal(claimed.job.prompt, 'Short recap for https://www.youtube.com/watch?v=uOhdiXRr-h8');
  assert.equal(claimed.job.autoSubmit, false);
});

test('tab removal cleans up unclaimed pending job', async () => {
  const mock = createChromeMock();
  loadServiceWorker(mock);

  await mock.listeners.actionClicked[0]({
    id: 5,
    url: 'https://www.youtube.com/watch?v=uOhdiXRr-h8',
  });
  const tabId = mock.createdTabs[0].id;
  await mock.listeners.tabRemoved[0](tabId);

  const claimed = await sendMessage(
    mock.listeners,
    { type: 'CLAIM_PENDING_JOB' },
    { tab: { id: tabId } }
  );
  assert.equal(claimed.job, null);
});

test('onInstalled registers context menus for YouTube pages and links', () => {
  const mock = createChromeMock();
  loadServiceWorker(mock);

  mock.listeners.installed[0]();
  assert.equal(mock.contextMenus.length, 2);
  assert.equal(mock.contextMenus[0].id, 'yt-gemini-recap-page');
  assert.deepEqual(Array.from(mock.contextMenus[0].contexts), ['page']);
  assert.equal(mock.contextMenus[1].id, 'yt-gemini-recap-link');
  assert.deepEqual(Array.from(mock.contextMenus[1].contexts), ['link']);
});
