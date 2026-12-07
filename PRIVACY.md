# Privacy Policy for ChatGloss

**Last updated:** December 8, 2026
**Extension repository:** https://github.com/UnnamedPeople-Chin/chatgloss
**Contact & privacy support:** https://github.com/UnnamedPeople-Chin/chatgloss/issues

ChatGloss is an open-source browser extension that translates messages, posts, and compose drafts across Telegram Web, X (Twitter), Threads, Discord Web, and WhatsApp Web.

## 1. Zero Tracking, Zero Developer Servers

ChatGloss does **not** operate any analytics, telemetry, crash reporting, advertising SDK, or developer-hosted backend servers. Your browsing history, chat membership lists, messages, API keys, and extension data are never collected by or shared with the developer.

## 2. What Text Is Sent for Translation (and When)

By default, all supported sites start in **Original** mode and ChatGloss sends **no page content** over the network until you explicitly activate translation or summarize a conversation:

- **Daily translation (default engine):** Only visible message text nodes or user-typed compose drafts from the active chat or feed are sent over HTTPS to Google Translate (`https://translate.googleapis.com`).
- **Optional BYOK AI engines:** If you configure an optional API key (Google Gemini, DeepL, OpenAI, Groq, OpenRouter, or compatible endpoint) and trigger translation, **Retranslate (AI)**, **Explain slang**, or **Smart Catch-up**, only the relevant visible text (plus your matching glossary rules) is sent directly from your browser to the endpoint you configured.
- **Local Ollama:** If you configure a local Ollama server (`http://localhost:11434` or `http://127.0.0.1`), requests remain completely on your machine.

Protected elements (URLs, `@mentions`, Latin `#hashtags`, code snippets, and custom protected glossary entries) are masked locally before transmission.

## 3. Data Stored Locally vs. Synced in Your Browser

ChatGloss uses only browser extension storage APIs (`storage.local`, `storage.sync`, and IndexedDB):

- **Stored strictly locally (`storage.local` & IndexedDB, never synced):**
  - Optional API keys you enter (`tgtr_secrets`)
  - Compact `64x64` channel and group avatar thumbnails (`tgtr_chat_avatars_v1`, capped at 200 LRU entries) captured only for saved chats
  - Local translation cache (`IndexedDB`, keyed by content hash) to avoid redundant network requests while scrolling
- **Synced across your browser profile (`storage.sync`, non-sensitive settings only):**
  - Per-channel / per-chat target language rules and source filters (`tgtr_chat_rules`)
  - Custom glossary entries (`tgtr_glossary`)
  - Display preferences, Quick Slots, and UI language settings (`tgtr_global_settings`)

Secret API keys and cached avatars are never included when you export JSON backups from Settings.

## 4. Permissions Explanation

- **`storage`:** Saves preferences, per-channel translation rules, glossary terms, local cache metadata, and optional local API keys.
- **Supported site host permissions (`web.telegram.org`, `x.com`, `twitter.com`, `threads.com`, `threads.net`, `discord.com`, `web.whatsapp.com`):** Runs the content script to replace message text nodes in place on user action. ChatGloss does not read or run on any other websites.
- **`https://translate.googleapis.com/*`:** Sends user-requested text for free daily translation.
- **Optional host permissions (`https://*/*`, `http://localhost/*`, `http://127.0.0.1/*`):** Requested at runtime only when you save or test an optional BYOK AI provider (Gemini, DeepL, OpenAI-compatible API, or local Ollama).

## 5. Deleting Your Data

You can clear cached translations anytime from **Settings -> Data & Version -> Clear cache**, remove individual channel rules or avatars from **Channels & Chats**, or delete all stored extension data by uninstalling ChatGloss.

## 6. Contact

For privacy questions, security disclosures, or data-handling reports, open an issue on GitHub:
https://github.com/UnnamedPeople-Chin/chatgloss/issues
