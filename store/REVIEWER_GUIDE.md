# Store Review & Submission Guide (ChatGloss v2.5.0)

Repository: https://github.com/UnnamedPeople-Chin/chatgloss
Privacy Policy URL (GitHub Pages): https://unnamedpeople-chin.github.io/chatgloss/privacy.html
Support / Contact URL: https://github.com/UnnamedPeople-Chin/chatgloss/issues

---

## 1. Chrome Web Store: Store Listing & Privacy Practices

### Single Purpose Description
Translate foreign-language messages, social posts, and outgoing compose drafts cleanly in place across supported messaging and social web apps (Telegram Web, X/Twitter, Threads, Discord Web, and WhatsApp Web), with optional user-configured AI assistance and per-chat language preferences.

### Permission Justifications

1. **`storage`**
   Stores user settings, per-channel language rules, custom glossary entries, local `64x64` channel avatar thumbnails, local translation cache metadata, and optional user-entered API keys inside browser extension storage (`storage.sync` for non-sensitive preferences, `storage.local` for secrets and local avatar thumbnails).
2. **`host_permissions`: Supported Chat & Feed Origins**
   - `https://web.telegram.org/*`
   - `https://x.com/*`, `https://twitter.com/*`
   - `https://threads.com/*`, `https://www.threads.com/*`, `https://threads.net/*`, `https://www.threads.net/*`
   - `https://discord.com/*`
   - `https://web.whatsapp.com/*`
   - `https://github.com/*`
   Required so the content script runs only on these user-supported messaging and feed apps to extract visible text nodes, preserve emojis/metadata, and render in-place translations when enabled by the user.
3. **`host_permissions`: `https://translate.googleapis.com/*`**
   Used by the background service worker to translate visible message text or compose drafts via HTTPS when the user selects Google Translate Free as their translation engine.
4. **`optional_host_permissions`: `https://*/*`, `http://localhost/*`, `http://127.0.0.1/*`**
   Never granted on install. Requested strictly at runtime via `chrome.permissions.request()` only when the user explicitly saves or tests an optional BYOK AI / translation provider (Gemini, DeepL, OpenAI-compatible remote server, or local Ollama endpoint).

### Remote Code Certification
- **Are you using remote code?** **No.**
  All JavaScript and CSS are bundled at build time inside the extension package (`content.js`, `background.js`, `popup/popup.js`, `options/options.js`). Zero remote scripts, `eval`, `new Function`, or external CSS/font CDNs are loaded.

### Data Usage Disclosures (Privacy Practices Form)
- **Website content:** Check **Yes** (only when user-triggered translation or catch-up summary is active, visible text is transmitted directly to the selected translation engine).
- **Personally identifiable info / Health / Financial / Authentication / Personal communications telemetry:** **Not collected by developer.** All developer servers = none; check the three certification boxes confirming data is not sold to third parties, not used outside the single purpose, and not used for creditworthiness/lending.

---

## 2. Firefox Add-ons (AMO): Reviewer Build & Verification Notes

Upload:
- **Add-on package:** `release/chatgloss-firefox-v2.5.0.zip`
- **Source code archive:** `release/chatgloss-source-v2.5.0.zip`

### Exact Reproducible Build Instructions (Node 22 LTS)
Environment tested on **Node.js `v22.x`** and **npm `10+`**. No native addons, Python, Rust, or external network downloads during compilation.

```bash
unzip chatgloss-source-v2.5.0.zip -d chatgloss-src
cd chatgloss-src
npm ci
npm run typecheck
npm test
npm run build:firefox
```

- Built output directory: `dist/firefox/`
- Packaged output should match `chatgloss-firefox-v2.5.0.zip` (`manifests/base.json` + `manifests/firefox.json`, bundled via `esbuild` in `scripts/build.mjs` without minifying away readability or injecting remote URLs; `build.mjs` minifies in production builds as standard bundling while keeping full unminified TypeScript source in `src/`).

### Key Notes for Reviewers
- **Gecko `data_collection_permissions`:** Declared as `required: ["websiteContent"]` because the extension transmits user-selected visible message/post text directly to the active translation API (`translate.googleapis.com` or user-supplied BYOK endpoint).
- **No innerHTML XSS sinks:** All dynamic UI rendering (Shadow DOM overlays, Hover Popover, Smart Catch-up drawer, localized Changelog cards, Options lists) constructs DOM nodes safely via `document.createElement`, `textContent`, and strict URL protocol checks (`https:` / `http:` / `mailto:`).
- **CSP compliance:** Extension pages use dedicated JS bundles (`popup/popup.js`, `options/options.js`) with zero inline `<script>` or external assets.
