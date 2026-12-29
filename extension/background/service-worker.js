'use strict';

importScripts('../shared/core.js');

const core = globalThis.YT_GEMINI_RECAP;
const CONTEXT_MENU_PAGE_ID = 'yt-gemini-recap-page';
const CONTEXT_MENU_LINK_ID = 'yt-gemini-recap-link';
const DEFAULT_TITLE = 'Recap YouTube video with Gemini';
let pendingQueueChain = Promise.resolve();

function serializeQueue(fn) {
  const next = pendingQueueChain.then(fn, fn);
  pendingQueueChain = next.catch(() => {});
  return next;
}

async function getSettings() {
  const stored = await chrome.storage.sync.get(core.DEFAULT_SETTINGS);
  return core.mergeSettings(stored);
}

async function showBadgeFeedback(tabId, text, color, title) {
  const target = typeof tabId === 'number' ? { tabId } : {};
  await Promise.all([
    chrome.action.setBadgeText({ ...target, text }),
    chrome.action.setBadgeBackgroundColor({ ...target, color }),
    chrome.action.setTitle({ ...target, title }),
  ]);

  if (typeof tabId === 'number') {
    setTimeout(() => {
      chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
      chrome.action.setTitle({ tabId, title: DEFAULT_TITLE }).catch(() => {});
    }, 3000);
  }
}

function savePendingJob(tabId, job) {
  return serializeQueue(async () => {
    const data = await chrome.storage.local.get([core.PENDING_JOBS_STORAGE_KEY]);
    const jobs = core.pruneExpiredJobs(data[core.PENDING_JOBS_STORAGE_KEY]);
    jobs[String(tabId)] = job;
    await chrome.storage.local.set({ [core.PENDING_JOBS_STORAGE_KEY]: jobs });
  });
}

function claimPendingJob(tabId) {
  return serializeQueue(async () => {
    const data = await chrome.storage.local.get([core.PENDING_JOBS_STORAGE_KEY]);
    const jobs = core.pruneExpiredJobs(data[core.PENDING_JOBS_STORAGE_KEY]);
    const key = String(tabId);
    const job = jobs[key] || null;
    if (job) {
      delete jobs[key];
      await chrome.storage.local.set({ [core.PENDING_JOBS_STORAGE_KEY]: jobs });
    }
    return job;
  });
}

function deletePendingJob(tabId) {
  return serializeQueue(async () => {
    const data = await chrome.storage.local.get([core.PENDING_JOBS_STORAGE_KEY]);
    const jobs = core.pruneExpiredJobs(data[core.PENDING_JOBS_STORAGE_KEY]);
    const key = String(tabId);
    if (key in jobs) {
      delete jobs[key];
      await chrome.storage.local.set({ [core.PENDING_JOBS_STORAGE_KEY]: jobs });
    }
  });
}

async function startRecap(rawUrl, sourceTabId) {
  const videoUrl = core.normalizeYouTubeUrl(rawUrl);
  if (!videoUrl) {
    await showBadgeFeedback(
      sourceTabId,
      '!',
      '#d93025',
      'Open a YouTube video page first'
    );
    return { ok: false, error: 'Not a supported YouTube video URL' };
  }

  const settings = await getSettings();
  const prompt = core.buildPrompt(videoUrl, settings.promptTemplate);
  const tab = await chrome.tabs.create({
    url: core.GEMINI_APP_URL,
    active: settings.openInForeground,
  });

  if (tab && typeof tab.id === 'number') {
    await savePendingJob(tab.id, {
      videoUrl,
      prompt,
      autoSubmit: settings.autoSubmit,
      createdAt: Date.now(),
    });
  }

  return { ok: true, videoUrl, tabId: tab ? tab.id : null };
}

function registerContextMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_PAGE_ID,
      title: 'Recap video with Gemini',
      contexts: ['page'],
      documentUrlPatterns: [
        '*://*.youtube.com/watch*',
        '*://*.youtube.com/shorts/*',
        '*://*.youtube.com/live/*',
      ],
    });
    chrome.contextMenus.create({
      id: CONTEXT_MENU_LINK_ID,
      title: 'Recap video with Gemini',
      contexts: ['link'],
      targetUrlPatterns: [
        '*://*.youtube.com/watch*',
        '*://*.youtube.com/shorts/*',
        '*://*.youtube.com/live/*',
        '*://youtu.be/*',
      ],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenu();
});

chrome.action.onClicked.addListener(async (tab) => {
  await startRecap(tab && tab.url, tab && tab.id);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'summarize-video') {
    return;
  }
  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  await startRecap(activeTab && activeTab.url, activeTab && activeTab.id);
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (
    info.menuItemId !== CONTEXT_MENU_PAGE_ID &&
    info.menuItemId !== CONTEXT_MENU_LINK_ID
  ) {
    return;
  }
  const candidateUrl = info.linkUrl || info.pageUrl || (tab && tab.url);
  await startRecap(candidateUrl, tab && tab.id);
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  await deletePendingJob(tabId);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') {
    return false;
  }

  if (message.type === 'RECAP_VIDEO') {
    const senderTabId = sender && sender.tab ? sender.tab.id : undefined;
    startRecap(message.url, senderTabId)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'CLAIM_PENDING_JOB') {
    const tabId = sender && sender.tab ? sender.tab.id : null;
    if (typeof tabId !== 'number') {
      sendResponse({ job: null });
      return false;
    }
    claimPendingJob(tabId)
      .then((job) => sendResponse({ job }))
      .catch(() => sendResponse({ job: null }));
    return true;
  }

  return false;
});
