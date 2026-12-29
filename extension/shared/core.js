(function (root) {
  'use strict';

  const DEFAULT_PROMPT_TEMPLATE = [
    'Recap this video. Scale length to information density: a tight 2–4 bullet recap for short/light videos, or a structured breakdown for dense/long ones.',
    '- **TL;DR** (1–2 sentences)',
    '- **Key points** (concrete facts, arguments, names, numbers, and timestamps where helpful)',
    '- **Bottom line** (main takeaway)',
    'Skip intros, sponsor reads, and filler.',
    '',
    'Separately at the end, add a **Need to watch?** section assessing whether it is worth watching in full or if this recap covers it, and who should watch it.',
    '',
    '{url}',
  ].join('\n');

  const DEFAULT_SETTINGS = Object.freeze({
    promptTemplate: DEFAULT_PROMPT_TEMPLATE,
    autoSubmit: true,
    openInForeground: true,
    showYouTubeButton: true,
  });

  const PENDING_JOBS_STORAGE_KEY = 'pendingJobsByTabId';
  const JOB_TTL_MS = 5 * 60 * 1000;
  const GEMINI_APP_URL = 'https://gemini.google.com/app';
  const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
  const YOUTUBE_HOSTS = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com',
  ]);

  function extractVideoId(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
      return null;
    }

    let parsed;
    try {
      parsed = new URL(rawUrl.trim());
    } catch {
      return null;
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }

    const host = parsed.hostname.toLowerCase();
    let candidate = null;

    if (host === 'youtu.be') {
      const segments = parsed.pathname.split('/').filter(Boolean);
      candidate = segments[0] || null;
    } else if (YOUTUBE_HOSTS.has(host)) {
      const path = parsed.pathname;
      if (path === '/watch') {
        candidate = parsed.searchParams.get('v');
      } else {
        const match = path.match(/^\/(?:shorts|live|embed)\/([^/?#]+)/);
        candidate = match ? match[1] : null;
      }
    } else {
      return null;
    }

    if (!candidate || !VIDEO_ID_RE.test(candidate)) {
      return null;
    }
    return candidate;
  }

  function normalizeYouTubeUrl(rawUrl) {
    const id = extractVideoId(rawUrl);
    if (!id) {
      return null;
    }
    return `https://www.youtube.com/watch?v=${id}`;
  }

  function mergeSettings(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    const template =
      typeof input.promptTemplate === 'string' && input.promptTemplate.trim()
        ? input.promptTemplate
        : DEFAULT_SETTINGS.promptTemplate;

    return {
      promptTemplate: template,
      autoSubmit:
        typeof input.autoSubmit === 'boolean'
          ? input.autoSubmit
          : DEFAULT_SETTINGS.autoSubmit,
      openInForeground:
        typeof input.openInForeground === 'boolean'
          ? input.openInForeground
          : DEFAULT_SETTINGS.openInForeground,
      showYouTubeButton:
        typeof input.showYouTubeButton === 'boolean'
          ? input.showYouTubeButton
          : DEFAULT_SETTINGS.showYouTubeButton,
    };
  }

  function buildPrompt(videoUrl, template) {
    const safeTemplate =
      typeof template === 'string' && template.trim()
        ? template
        : DEFAULT_PROMPT_TEMPLATE;

    if (safeTemplate.includes('{url}')) {
      return safeTemplate.replaceAll('{url}', videoUrl);
    }
    return `${safeTemplate.trimEnd()}\n${videoUrl}`;
  }

  function isGeminiPromptPage(rawUrl) {
    if (typeof rawUrl !== 'string') {
      return false;
    }
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return false;
    }
    if (parsed.hostname.toLowerCase() !== 'gemini.google.com') {
      return false;
    }
    const path = parsed.pathname;
    return path === '/' || /^\/(?:u\/\d+\/)?app(?:\/|$)/.test(path);
  }

  function pruneExpiredJobs(jobs, now = Date.now(), ttlMs = JOB_TTL_MS) {
    const cleaned = {};
    if (!jobs || typeof jobs !== 'object') {
      return cleaned;
    }
    for (const [tabId, job] of Object.entries(jobs)) {
      if (
        job &&
        typeof job.createdAt === 'number' &&
        now - job.createdAt >= 0 &&
        now - job.createdAt <= ttlMs
      ) {
        cleaned[tabId] = job;
      }
    }
    return cleaned;
  }

  const api = {
    DEFAULT_PROMPT_TEMPLATE,
    DEFAULT_SETTINGS,
    PENDING_JOBS_STORAGE_KEY,
    JOB_TTL_MS,
    GEMINI_APP_URL,
    extractVideoId,
    normalizeYouTubeUrl,
    mergeSettings,
    buildPrompt,
    isGeminiPromptPage,
    pruneExpiredJobs,
  };

  root.YT_GEMINI_RECAP = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
