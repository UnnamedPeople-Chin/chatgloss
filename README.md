# ChatGloss

**Multi-platform browser extension that translates chats, social feeds, and compose drafts cleanly in place** across **Telegram Web (A & K)**, **X (Twitter)**, **Threads (Feed + DMs)**, **Discord Web**, and **WhatsApp Web** without breaking inline formatting, custom emojis, reactions, or message metadata.

Available for **Chrome / Edge / Brave / Arc / Vivaldi** and **Firefox Desktop (v140+)** (Manifest V3).

---

## Key Features

- **Non-Destructive In-Place Translation:** Replaces only underlying text nodes while keeping fonts, bold/italic markup, links, custom animated emojis, timestamps, and counters intact. Supports both **Replace** and **Bilingual** display modes.
- **15+ Target Languages & 2 Quick Slots:** Switch instantly between Original and your two customizable Quick Slots across the corner Floating Pill, Toolbar Popup, and Smart Catch-up (`en`, `id`, `es`, `pt`, `ar` RTL, `zh-CN`, `ja`, `ko`, `ru`, `fr`, `de`, `tr`, `vi`, `th`, `hi`).
- **Threads DM, X DM, Reply Quotes & Full Coverage:** Translates Threads `/messages` conversations (including shared post cards), X DMs, reply quotes, polls/quizzes, link previews, fullscreen media captions, pinned messages, channel headers, and sidebar previews while keeping UI chrome untouched.
- **Original Text Hover Popover & Hybrid AI:** Hover any translated message to inspect its original formatted text (with proper RTL handling), copy it, or trigger on-demand **Retranslate (AI)** and **Explain slang** using optional BYOK Gemini, Groq, OpenRouter, DeepL, OpenAI, or offline **Local Ollama**.
- **Compose Box Translator (`Alt+Shift+T`):** Write replies in your native language and translate directly inside Lexical, Slate, DraftJS, and contenteditable compose boxes with SVG flag picker, instant Undo, and automatic hide when cleared.
- **Smart Catch-up (`Summarize`):** Turn up to 45 visible messages or posts into concise bullet points and toggle summary languages directly inside the drawer.
- **Custom Glossary & Local Channel Avatars:** Protect brand names or enforce term replacements globally or per channel, and view saved rules in Settings with locally cached circular group avatars (`storage.local`, never synced or exported).
- **8 App UI Locales + Full Arabic RTL:** English (Default), Bahasa Indonesia, Espanol, Portugues (Brasil), Arabic (`dir="rtl"`), Simplified Chinese, Japanese, and Russian.

---

## Supported Platforms

| Platform | Chat / Feed Mode | Reply Quotes & Extras | Compose Translator |
| :--- | :--- | :--- | :--- |
| **Telegram Web A & K** | Per-channel & per-chat rules | Comments, Polls, Webpages, Media captions, Channel Bio, Pinned & Sidebar | Yes |
| **X (Twitter)** | Feed + DM (`messageEntry`) | Auto / Non-Latin / Manual modes | Yes |
| **Threads** | Feed + DM (`/messages` + shared posts) | Preserves `Translate` & `1/2` counters | Yes (Lexical) |
| **Discord Web** | Per-channel SPA rules | Reply quotes & dark themes | Yes (Slate) |
| **WhatsApp Web** | Per-chat / group rules | Reply quotes | Yes (Lexical) |
| **GitHub** | Opt-in Markdown & Discussions | Code-safe READMEs, Issues, PRs, `<details>` & Smart Catch-up | Yes (`textarea`) |

---

## Install & Load Locally

### From Source or GitHub Releases
1. Download `chatgloss-chrome-v2.5.1.zip` or `chatgloss-firefox-v2.5.1.zip` from [GitHub Releases](https://github.com/UnnamedPeople-Chin/chatgloss/releases), or build locally:
   ```bash
   npm ci
   npm run build
   ```
2. **Chrome / Edge / Brave / Arc / Vivaldi:**
   - Open `chrome://extensions` and enable **Developer mode**.
   - Click **Load unpacked** and select `dist/chrome/` (or unzip the release archive first).
3. **Firefox Desktop (v140+):**
   - Open `about:debugging#/runtime/this-firefox`.
   - Click **Load Temporary Add-on...** and select `dist/firefox/manifest.json`.
4. Open any supported site (pages stay in **Original** mode by default) and click a language slot on the corner pill or extension popup.

---

## Development & Store Packaging

```bash
npm run typecheck         # Run TypeScript compiler checks
npm test                  # Run Vitest unit & integration test suite
npm run build             # Build dist/chrome and dist/firefox
npm run gen:store-assets  # Render 1280x800 screenshots and 440x280 / 1400x560 promo tiles
npm run package           # Validate manifests & output release/*.zip + SHA256SUMS.txt
```

## Privacy & Support

- **Privacy Policy:** [PRIVACY.md](./PRIVACY.md) (Web view: [docs/privacy.html](./docs/privacy.html))
- **Bug Reports & Support:** https://github.com/UnnamedPeople-Chin/chatgloss/issues
- **License:** [MIT](./LICENSE)
