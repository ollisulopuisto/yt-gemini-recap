# YouTube Gemini Recap

Chrome extension (Manifest V3) that replaces the manual bookmarklet copy/paste flow: click once on a YouTube video, and it opens `https://gemini.google.com/app` in a new tab, inserts your recap prompt with the canonical video URL, and submits it using your logged-in Gemini account.

## Install in Chrome

1. Download `yt-gemini-recap-v*.zip` from the latest **GitHub Release** and unzip it
   (or clone this repo and use the `extension/` folder directly).
2. Open `chrome://extensions`
3. Enable **Developer mode** (top right)
4. Click **Load unpacked**
5. Select the unzipped `yt-gemini-recap` folder (containing `manifest.json`)

## Ways to trigger

- **Toolbar icon** on any YouTube video page (`watch`, `shorts`, `live`, `embed`, or `youtu.be` links)
- **Recap button** injected next to Like/Share under YouTube videos
- **Keyboard shortcut**: `Alt+Shift+G` (`Option+Shift+G` on macOS), customizable at `chrome://extensions/shortcuts`
- **Right-click menu**: "Recap video with Gemini" on YouTube pages and video links

## Settings

Open the extension's **Details → Extension options** to customize:

- Prompt template (`{url}` placeholder, defaults to your exact bookmarklet prompt)
- Auto-submit in Gemini (on by default)
- Open Gemini tab in foreground (on by default)
- Show "Recap" button on YouTube pages (on by default)

## Development

```bash
npm install
npm run check
npm run build
```

Icons can be regenerated with:

```bash
python3 scripts/generate_icons.py
```

## Versioning

Uses CalVer (`YYYY.M.D`, with optional `.N` for same-day rebuilds — no leading zeros, as required by Chrome's `manifest.json`).
