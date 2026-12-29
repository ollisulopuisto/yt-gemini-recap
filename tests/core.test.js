'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../extension/shared/core.js');

test('DEFAULT_PROMPT matches user bookmarklet phrasing with {url} placeholder', () => {
  assert.equal(
    core.DEFAULT_SETTINGS.promptTemplate,
    'Summarize this video. Short summary for short videos with not a lot of content and a sturdier one for long videos with a lot of content: {url}'
  );
  assert.equal(core.DEFAULT_SETTINGS.autoSubmit, true);
  assert.equal(core.DEFAULT_SETTINGS.openInForeground, true);
  assert.equal(core.DEFAULT_SETTINGS.showYouTubeButton, true);
});

test('extractVideoId handles standard YouTube watch URLs and strips extra params', () => {
  assert.equal(
    core.extractVideoId('https://www.youtube.com/watch?v=uOhdiXRr-h8'),
    'uOhdiXRr-h8'
  );
  assert.equal(
    core.extractVideoId('https://www.youtube.com/watch?list=PL123&v=uOhdiXRr-h8&t=42s'),
    'uOhdiXRr-h8'
  );
  assert.equal(
    core.extractVideoId('https://m.youtube.com/watch?v=uOhdiXRr-h8'),
    'uOhdiXRr-h8'
  );
  assert.equal(
    core.extractVideoId('https://music.youtube.com/watch?v=uOhdiXRr-h8'),
    'uOhdiXRr-h8'
  );
});

test('extractVideoId handles shorts, live, embed, and youtu.be URLs', () => {
  assert.equal(
    core.extractVideoId('https://www.youtube.com/shorts/uOhdiXRr-h8'),
    'uOhdiXRr-h8'
  );
  assert.equal(
    core.extractVideoId('https://www.youtube.com/shorts/uOhdiXRr-h8?feature=share'),
    'uOhdiXRr-h8'
  );
  assert.equal(
    core.extractVideoId('https://www.youtube.com/live/uOhdiXRr-h8?si=abc'),
    'uOhdiXRr-h8'
  );
  assert.equal(
    core.extractVideoId('https://www.youtube.com/embed/uOhdiXRr-h8'),
    'uOhdiXRr-h8'
  );
  assert.equal(
    core.extractVideoId('https://youtu.be/uOhdiXRr-h8?t=10'),
    'uOhdiXRr-h8'
  );
});

test('extractVideoId rejects non-video URLs and invalid IDs', () => {
  assert.equal(core.extractVideoId('https://www.youtube.com/'), null);
  assert.equal(core.extractVideoId('https://www.youtube.com/results?search_query=cats'), null);
  assert.equal(core.extractVideoId('https://www.youtube.com/playlist?list=PL123'), null);
  assert.equal(core.extractVideoId('https://www.youtube.com/watch?v=short'), null);
  assert.equal(core.extractVideoId('https://www.youtube.com/watch?v=waytoolongvideoid123'), null);
  assert.equal(core.extractVideoId('https://example.com/watch?v=uOhdiXRr-h8'), null);
  assert.equal(core.extractVideoId('not a url'), null);
  assert.equal(core.extractVideoId(''), null);
  assert.equal(core.extractVideoId(null), null);
});

test('normalizeYouTubeUrl returns canonical watch URL or null', () => {
  assert.equal(
    core.normalizeYouTubeUrl('https://youtu.be/uOhdiXRr-h8?t=99'),
    'https://www.youtube.com/watch?v=uOhdiXRr-h8'
  );
  assert.equal(
    core.normalizeYouTubeUrl('https://www.youtube.com/shorts/uOhdiXRr-h8'),
    'https://www.youtube.com/watch?v=uOhdiXRr-h8'
  );
  assert.equal(
    core.normalizeYouTubeUrl('https://www.youtube.com/feed/subscriptions'),
    null
  );
});

test('buildPrompt substitutes {url} placeholder', () => {
  const prompt = core.buildPrompt('https://www.youtube.com/watch?v=uOhdiXRr-h8');
  assert.equal(
    prompt,
    'Summarize this video. Short summary for short videos with not a lot of content and a sturdier one for long videos with a lot of content: https://www.youtube.com/watch?v=uOhdiXRr-h8'
  );
});

test('buildPrompt supports custom templates and appends URL if placeholder missing', () => {
  assert.equal(
    core.buildPrompt('https://www.youtube.com/watch?v=uOhdiXRr-h8', 'TLDR {url} please'),
    'TLDR https://www.youtube.com/watch?v=uOhdiXRr-h8 please'
  );
  assert.equal(
    core.buildPrompt('https://www.youtube.com/watch?v=uOhdiXRr-h8', 'Key takeaways:'),
    'Key takeaways:\nhttps://www.youtube.com/watch?v=uOhdiXRr-h8'
  );
  assert.equal(
    core.buildPrompt('https://www.youtube.com/watch?v=uOhdiXRr-h8', '   '),
    'Summarize this video. Short summary for short videos with not a lot of content and a sturdier one for long videos with a lot of content: https://www.youtube.com/watch?v=uOhdiXRr-h8'
  );
});

test('buildPrompt replaces multiple {url} occurrences', () => {
  assert.equal(
    core.buildPrompt('https://www.youtube.com/watch?v=uOhdiXRr-h8', 'Recap {url} (ref: {url})'),
    'Recap https://www.youtube.com/watch?v=uOhdiXRr-h8 (ref: https://www.youtube.com/watch?v=uOhdiXRr-h8)'
  );
});

test('mergeSettings overlays saved settings onto defaults safely', () => {
  const merged = core.mergeSettings({ autoSubmit: false, promptTemplate: '   ' });
  assert.equal(merged.autoSubmit, false);
  assert.equal(merged.openInForeground, true);
  assert.equal(merged.showYouTubeButton, true);
  assert.equal(merged.promptTemplate, core.DEFAULT_SETTINGS.promptTemplate);
});

test('isGeminiPromptPage matches /app and /u/N/app routes', () => {
  assert.equal(core.isGeminiPromptPage('https://gemini.google.com/app'), true);
  assert.equal(core.isGeminiPromptPage('https://gemini.google.com/app/'), true);
  assert.equal(core.isGeminiPromptPage('https://gemini.google.com/app/abc123'), true);
  assert.equal(core.isGeminiPromptPage('https://gemini.google.com/u/1/app'), true);
  assert.equal(core.isGeminiPromptPage('https://gemini.google.com/'), true);
  assert.equal(core.isGeminiPromptPage('https://gemini.google.com/gems/view'), false);
  assert.equal(core.isGeminiPromptPage('https://example.com/app'), false);
  assert.equal(core.isGeminiPromptPage('invalid'), false);
});

test('pruneExpiredJobs removes jobs older than ttlMs', () => {
  const now = 1000000;
  const jobs = {
    10: { prompt: 'fresh', createdAt: now - 1000 },
    20: { prompt: 'stale', createdAt: now - 600000 },
    30: { prompt: 'missing-ts' },
  };
  const pruned = core.pruneExpiredJobs(jobs, now, 300000);
  assert.deepEqual(Object.keys(pruned), ['10']);
});
