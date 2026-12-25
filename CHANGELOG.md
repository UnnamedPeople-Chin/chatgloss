# Changelog

All notable changes to **ChatGloss** (evolved from **TeleGloss** into **ChatGloss** in V2) are documented in this file so features and updates stay easy to track.

This format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Semantic Versioning (`MAJOR.MINOR.PATCH`).

## [Unreleased]

### Planned (V2.6+)
- Safari Web Extension wrapper and customizable per-site keyboard shortcuts.

## [2.5.2] - 2026-12-25

Fixes posts that mix two languages and kept showing part of the text untranslated, such as Russian phrases in an English post.

### Fixed
- **Leftover Foreign Text in Mixed Posts (Google Translate Free):** Sends each mixed line again as a whole instead of only the foreign words, allows more time for the reply, and tries again when a request fails.
- **Half-Translated Posts No Longer Stick:** Incomplete translations are not cached anymore, and Telegram messages are completed automatically a few seconds later. Incomplete results cached by earlier versions are dropped.
- **Antigravity:** Keeps the product name as written instead of translating it.

## [2.5.1] - 2026-12-25

Fixes words that Google Translate Free kept getting wrong in AI and giveaway channels, and brings inline keyboard button translation to Telegram Web A.

### Added
- **Telegram Web A Inline Keyboard Buttons:** Translates the buttons that bots and channels place under a post, matching what Telegram Web K got in 2.5.0. Buttons that Telegram labels itself, such as approving or declining a suggested post, stay as they are.

### Fixed
- **AI Model Names:** Keeps names such as `sonnet 5.5`, `Opus/sonnet 5/5.5`, and `fable 5.2` as written instead of turning them into poems and fairy tales. Without a version number they are still translated as ordinary words, and Custom Glossary entries take priority.
- **"Prompt" in Indonesian (Google Translate Free):** Shows `prompt` instead of `perintah`, `petunjuk`, or `promosi`, and understands the common typo `promts` for every target language.
- **Russian Giveaway Wording (Google Translate Free):** Reads `уже разобрали` as "already taken" for subscriptions, accounts, tickets, and similar items instead of "deleted".
- **Fresh Cache:** Translations cached by earlier versions are no longer reused, so corrected wording shows up right away.

## [2.5.0] - 2026-12-25

Adds code-safe GitHub Markdown and Discussions translation, upgrades inline sentence translation across links and mixed-script posts, brings Telegram Web K document captions and inline keyboard buttons into coverage, and hardens error overlays against recursion and extension reloads.

### Added
- **GitHub Markdown & Discussions Support (`github.com`):** Translates READMEs, Issue/PR descriptions, Discussions, titles, tables, nested lists, and expandable `<details>` summaries in place while keeping `<pre>`, `<code>`, `<kbd>`, badges, and `<svg>` icons untouched. Starts opt-in in `Original`, defaults to `all-foreign` when activated, supports top-down Smart Catch-up, and adds comment `<textarea>` compose translation.
- **Telegram Web K Document Captions & Inline Keyboard Buttons:** Extracts captions inside `.document-container > .document-message` (including grouped file posts without touching file names or sizes) and translates `.reply-markup-button-text` inline keyboard buttons cleanly in place.

### Fixed
- **Whole-Sentence Translation Across Inline Links & Formatting:** Encodes sentences split by links or bold/italic tags on a single line with `<aN>...</aN>` markers so translation engines keep natural word order and spacing instead of translating broken fragments, with layout-aware `v5:` cache keys and selective per-sentence fallback.
- **Mixed-Script Second Pass & File-Name Protection:** Automatically catches untranslated non-Latin phrases left behind in mixed-language posts on Google Translate Free (2.5s bounded pass, preserving Greek symbols and quoted words) and masks file names like `message.txt` or `CLAUDE.md` without swallowing adjacent CJK text or overriding Custom Glossary terms.
- **Zero Recursive Error Overlays & Clean Reload Detection:** Excludes all `[data-tgtr-owned="true"]` overlays across adapters and controllers so error strips can never be re-extracted into nested loops, and detects `Extension context invalidated` to stop background scans cleanly with a localized tab-refresh notice.

## [2.4.2] - 2026-12-09

Draggable floating toolbar with per-site smart defaults and saved positions, one-click minimize/expand chip mode, and adaptive Auto-Offer and Smart Catch-up opening direction.

### Added
- **Per-Site Smart Toolbar Defaults:** Places the floating toolbar cleanly out of the way on each platform (Threads bottom-right clear of Search and compose actions, X bottom-right clear of Trending and Grok/DM buttons, and Telegram/WhatsApp/Discord top-right avoiding active sidebars).
- **Draggable Toolbar with Per-Site Persistence & Keyboard Control:** Drag from the `CG` grip handle to snap and save preferred corner offsets per site in `storage.local` (synced across tabs of the same site), double-click or press `Home` to reset, and use Arrow keys / `Enter` for full keyboard repositioning.
- **Minimize/Expand Chip & Adaptive Overlays:** Collapse the toolbar into a compact `CG` + active language chip anytime, with Auto-Offer cards and the Smart Catch-up panel automatically opening upward or left/right to stay cleanly inside the viewport.

## [2.4.1] - 2026-12-08

Prevents machine-translation hallucinations and country-flag swaps on Unicode flag emojis and subdivision tag sequences, with automatic cache invalidation for stale entries.

### Fixed
- **Flag Emoji & Unicode Tag Sequence Protection:** Masks subdivision tag flags (`🏴󠁧󠁢󠁥󠁮󠁧󠁿`, `🏴󠁧󠁢󠁳󠁣󠁴󠁿`, `🏴󠁧󠁢󠁷󠁬󠁳󠁿`), ZWJ flags (`🏴‍☠️`, `🏳️‍🌈`, `🏳️‍⚧️`), country flags (`🇬🇧`, `🇪🇸`, `🇮🇩`), standalone waving flags (`🏴`, `🏳️`), and stray Unicode tag codepoints (`U+E0020..U+E007F`) as `[[TGn]]` placeholders in `protectTokens` before sending text to translation providers, while leaving regular emojis intact and restoring fullwidth-bracket placeholders cleanly.
- **Automatic Cache Key Bump (`v4:`):** Increments `makeCacheKey` from `v3:` to `v4:` so previously cached corrupted flag translations in IndexedDB refresh automatically after upgrading.

## [2.4.0] - 2026-12-08

Store launch and distribution kit featuring reproducible Chrome Web Store and Firefox Add-ons ZIP packaging, manifest & `_locales` validation, Firefox AMO `data_collection_permissions`, Privacy Policy + GitHub Pages site, localized 8-language store listings, and automated promo graphics (`1280x800`, `440x280`, `1400x560`).

### Added
- **Reproducible Store Release Packager (`npm run package`):** Validates MV3 Chrome and Firefox manifests (localization lengths, `_locales` completeness, zero sourcemaps, Firefox AMO Gecko ID and `data_collection_permissions`) and builds clean POSIX-path archives (`chatgloss-chrome-v2.4.0.zip`, `chatgloss-firefox-v2.4.0.zip`, `chatgloss-source-v2.4.0.zip`, and `SHA256SUMS.txt`).
- **Privacy Policy, Reviewer Kit & 8-Language Store Listings:** Added `PRIVACY.md`, self-contained GitHub Pages (`docs/index.html`, `docs/privacy.html`), CWS Privacy Practices & AMO build instructions (`store/REVIEWER_GUIDE.md`), and localized store copy across all 8 app languages (`store/listings.json`, `store/LISTINGS.md`).
- **Automated Store Screenshots & Promo Tiles (`npm run gen:store-assets`):** Renders official `1280x800` storefront screenshots, `440x280` small tile, and `1400x560` marquee banner from real compiled extension UI bundles.

### Changed
- **Store-Ready Extension Manifests:** Added GitHub `homepage_url` in `manifests/base.json`, production Gecko ID (`chatgloss@unnamedpeople-chin.github.io`), `strict_min_version` `140.0`, and explicit `data_collection_permissions` in `manifests/firefox.json`.

## [2.3.0] - 2026-12-08

Channel and group avatars across Saved Channels and Popup, complete Threads DM and X DM translation (including shared post cards), instant auto-hide & viewport clamping for the compose translator bar, and localized release notes across all 8 app languages.

### Added
- **Channel & Group Avatars in Saved Channels and Popup:** Automatically captures compact `64x64` circular thumbnails in `storage.local` (200-entry LRU cap, never synced or exported in backups) from Telegram Web K/A sidebars and active headers plus WhatsApp Web and Discord Web headers, inherits parent channel avatars for discussion comment rules, and renders crisp multi-tone monogram fallbacks when no image is cached yet.
- **Threads DM & X DM Chat Translation:** Translates incoming/outgoing message bubbles and shared post card captions (`<a>` and clickable card wrappers) inside Threads `/messages` conversations and X `[data-testid="messageEntry"]` direct messages in place, complete with hover peek, Hybrid AI, and Smart Catch-up, while isolating inbox thread lists, member counts, timestamps, handles, and composer placeholders.
- **Localized Release History:** Automatically switches release summaries, section labels, and notes inside Settings -> Data & Version to follow the selected App language across English, Indonesian, Spanish, Portuguese, Arabic (RTL), Simplified Chinese, Japanese, and Russian.

### Fixed
- **Auto-Hide Empty Input Translator Bar:** Watches compose DOM mutations (`ComposeTextObserver`) and session state so the floating compose bar dismisses immediately when drafts are sent or deleted (including async Lexical/Slate/DraftJS clears) without waiting for focus loss, and ignores zero-width markers or framework placeholder elements in `readComposeText`.
- **Clamped Compose Bar on Long Scrollable Drafts:** Intersects the active compose editor bounds with its scrollable ancestor and viewport (`computeVisibleAnchorRect`) and tracks capture-phase scroll/resize events so tall or multi-line drafts never push the floating bar upward over chat messages.

## [2.2.0] - 2026-12-08

Global rollout across 15+ target translation languages and 8 interface locales (defaulting to English with full Arabic RTL support), configurable Quick Slots, native WebExtension `_locales/` browser integration, and a generalized Smart Same-Language Guard.

### Added
- **15 Target Translation Languages & Configurable Quick Slots:** Translate chats, feeds, and replies into English (`en`), Indonesian (`id`), Spanish (`es`), Portuguese (`pt`), Arabic (`ar` with automatic RTL direction), Simplified Chinese (`zh-CN`), Japanese (`ja`), Korean (`ko`), Russian (`ru`), French (`fr`), German (`de`), Turkish (`tr`), Vietnamese (`vi`), Thai (`th`), and Hindi (`hi`), with two customizable Quick Slots synced across the Floating Pill, Popup segmented control, and Smart Catch-up toggle.
- **English-First UI Across 8 App Locales + Arabic RTL:** Default interface language is now English (`en`), with live switching in Options (sidebar and Platforms & Display tab) between Auto (Browser), English, Bahasa Indonesia, Espanol, Portugues (Brasil), Arabic (full `dir="rtl"` mirrored layout), Simplified Chinese, Japanese, and Russian across Popup, Options, Pill, Hover Popover, Catch-up Panel, Input Translator, and Replacer strips.
- **Native WebExtension `_locales/` Metadata:** Bundled `assets/_locales/{en,id,es,pt_BR,ar,zh_CN,ja,ru}/messages.json` with `"default_locale": "en"` and `__MSG_*__` extension metadata for Chrome and Firefox builds.

### Changed
- **Generalized Smart Same-Language Guard & Expanded Defaults:** Upgraded post-translation skip checks across all supported scripts while still translating mixed Latin/non-Latin posts cleanly, updated feed/catch-up defaults (`uiLocale: 'en'`, `quickLangs: ['en', 'id']`, `catchupTargetLang: 'en'`), added Portuguese and Hindi SVG flags to the Input Translator, and enabled all 15 languages in DeepL (`PT-BR`), Hybrid AI prompts, Popup quick selector, Channel Rules, and Custom Glossary.

## [2.1.2] - 2026-12-07

Starts all platforms (`Telegram`, `X`, `Threads`, `Discord`, `WhatsApp`) in **`Original`** mode by default so pages never translate before requested, improves Smart Catch-up output fidelity, and adds an instant target language switcher directly inside the Smart Catch-up panel.

### Added
- **Language Toggle in Smart Catch-up Header:** Smart Catch-up now includes a quick language toggle in the drawer header to switch summary languages on the fly, backed by per-snapshot & per-language caching, stale request cancellation on rapid switches, and persistent preference saving when starting from `Original` mode.

### Changed
- **All Sites Default to `Original` Mode:** X and Threads Feed Mode now start in **`Original`** (`xFeedEnabled: false`, `threadsFeedEnabled: false`) just like Telegram, Discord, and WhatsApp, including a one-time migration for legacy unconfigured defaults and 3-option (`Original` / Quick Slots) selectors in Settings.

### Fixed
- **Smart Catch-up Output Language Compliance:** Tightened `catchup` and `explain` system prompts with target-language JSON instructions and examples so summaries stay consistently in the chosen language even when visible posts are in another language.

## [2.1.1] - 2026-12-07

Fixes Google AI Studio API keys prefixed with **`AQ.`** that rejected the older `gemini-2.5-flash` model (`404 NOT_FOUND`), updates the default model to **`gemini-3.5-flash-lite`**, and improves AI API error diagnostics.

### Fixed
- **Default Gemini Model Updated to `gemini-3.5-flash-lite` + Auto-Migration:** Switched the default Gemini model from `gemini-2.5-flash` (which returns `404 NOT_FOUND` on newer `AQ.` keys) to `gemini-3.5-flash-lite`, automatically migrating saved configs still using `gemini-2.5-flash`.
- **Accurate AI Error Messages & Thinking Parts Filtering:** Reads native server error details on `404`, `503`, and `400` (`API_KEY_INVALID`) instead of masking them as generic network failures, and skips internal `thought: true` response parts in Gemini 3.x replies.
- **Updated Google AI Studio Step-by-Step Guide:** Updated onboarding steps and key placeholders to cover both `AQ.` and `AIza` API key formats.

## [2.1.0] - 2026-12-07

Adds full **Threads (`threads.com` & `threads.net`) Feed Mode** support, including automatic post and reply translation, Smart Catch-up, Hybrid AI, and compose input translation.

### Added
- **Threads (`threads.com` & `threads.net`) Adapter:** Hash-resilient DOM extractor built around `/post/` links, `[data-pressable-container="true"]`, and `dir="auto"` / `[lang]`, preserving native `Translate` buttons and thread counters (`1/2`) while protecting the right suggestion panel.
- **Dedicated Threads Controls in Popup & Settings:** Added separate **Threads (Feed Mode)** toggles, auto-mode rules (`All foreign languages auto`, `Non-Latin auto`, `Manual`), and independent target language selection, plus `CG · Threads · Summarize` catch-up, compose box (`Alt+Shift+T`), and JSON backup fields.

### Changed
- **Generalized Social Feed Controller:** Generalized `XFeedController` to drive any `FeedSiteAdapter` cleanly so X and Threads share translation caching, passive scroll detection, anti-retry guards, Hover Popover, Hybrid AI, and Smart Catch-up.

## [2.0.3] - 2026-12-07

Complete **Options (Settings)** layout overhaul for clarity and beginner onboarding, adding 1-click Hybrid AI presets, step-by-step setup guides, separate live test buttons, and Saved Channels cleanup tools.

### Added
- **Sidebar Navigation & 6 Focused Categories:** Replaced the single long page with a structured left sidebar (collapsing to horizontal tabs on narrow screens): **Channels & Chats**, **Platforms & Display**, **Glossary**, **Engines & Hybrid AI**, **Quick Start**, and **Data & Version**.
- **1-Click Hybrid AI Presets & Guided Setup:** Quick cards for **Gemini Free**, **Groq**, **OpenRouter** (`openrouter/free`), **Local Ollama**, and **OpenAI / Custom**, with dynamic step-by-step instructions and direct API key creation links.
- **Separate Test Hybrid AI & Test Scroll Actions + Key Visibility Toggle:** Split AI slang testing from daily scroll engine testing and added an eye button to peek or hide saved API keys.
- **Quick Start Tab & Popup Shortcut:** Added a 1-minute onboarding guide and keyboard shortcut reference (`Alt+T`, `Alt+Shift+T`) with a direct **Guide** button in the Popup footer.

### Changed
- **Saved Channels Manager Overhaul:** Added platform filter pills (`Telegram`, `Discord`, `WhatsApp`, `X`), `Show Off` filter, bulk cleanup of `Off` rows with **Undo**, duplicate detection & merging (e.g. `handle:@` and `peer:`), 10-row pagination, and calmer delete icons.

### Fixed
- **Arabic RTL Channel Title Alignment & Multi-Site Copy:** Keeps Arabic channel titles start-aligned (`text-align: start`) beside platform badges, fixes model name auto-switching across AI providers, and updates Options/Popup labels consistently across all platforms.

## [2.0.2] - 2026-12-06

Major **X / Twitter DOM detector** upgrade for the 2026 XDS/Relay rollout that removed `data-testid` attributes, plus `IndexedDB` timeout guards and passive scroll rescanning.

### Fixed
- **X / Twitter 2026 Architecture (Zero `data-testid`):** Upgraded tweet extraction to a 4-tier cascade (`[data-testid="tweetText"]` -> `div/p/span[lang]` -> non-boilerplate `div/p[dir="auto"]` text leaves -> non-`<article>` `/status/<id>` cards) while still skipping author names, `Replying to @...`, action bars, `<nav>`, and `<aside>`.
- **IndexedDB Hang Guard & Scroll Rescan:** Added a `1.2s` timeout plus `onblocked`/`onabort` handlers on `TranslationCache`, `document.body` fallback scanning when main containers are empty, passive scroll rescanning on X Feed, `data-chatgloss-diag` diagnostics, and translated counts in `CG · X` tooltips.

## [2.0.1] - 2026-12-06

Hard-audit fixes for X / Twitter localized timelines, WhatsApp Web `[data-pre-plain-text]` extraction, Discord Web SPA routing & dark themes, and dark-surface contrast across platforms.

### Fixed
- **Localized X / Twitter Pages & Default Feed Mode:** Removed the `[aria-label*="Timeline" i]` selector that matched English sidebar trending widgets on localized X UIs, excluded `[data-testid="sidebarColumn"]`, supported `[role="dialog"]` tweets and `popstate` SPA navigation, prevented error retry loops, and defaulted `xFeedAutoMode` to `all-foreign`.
- **WhatsApp Web `[data-pre-plain-text]` Blocker:** Removed `[data-pre-plain-text]` from exclusion filters because WhatsApp wraps real message text inside it, and added `.copyable-text .selectable-text` support.
- **Discord Web SPA, Class Hashes & Dark Themes:** Added `[class*="messageContent_"]` / `[role="article"]`, `theme-darker` / `theme-midnight` detection, and `history.pushState` SPA channel-switch detection.
- **Cross-Platform Dark Mode Contrast:** Aligned `data-tgtr-surface-theme="dark"` styling so badges, status chips, and bilingual blocks remain legible on X, WhatsApp dark mode, and Discord dark themes.

## [2.0.0] - 2026-12-06

Major milestone introducing **Stage 2 (Hybrid AI On-Demand)** and **Stage 3 (ChatGloss Rebrand & Multi-Platform Expansion)** while keeping 100% of existing Telegram channel rules intact and Google Translate free as the default daily engine.

### Added
- **Hybrid AI On-Demand in Hover Popover:** 1-click **Retranslate (AI)** and **Explain slang** (dialects, sarcasm, community context) with **Apply to message** using optional Gemini, OpenAI-compatible, or key-free local Ollama credentials without consuming AI quota during daily scrolling.
- **Smart Catch-up (`Summarize`):** Concise drawer accessible from the corner pill and Popup that summarizes up to 45 visible messages or posts into key bullets with a tone indicator.
- **X / Twitter Adapter (Feed Mode):** Dynamic timeline language detection, automatic translation for non-Latin posts, inline **Translate (CG)** triggers or auto-translation for foreign Latin tweets, compose box translation, and glossary support.
- **Discord Web Adapter:** Non-destructive per-channel (`discord:channels/...`) translation for messages, reply quotes, and Slate (`data-slate-editor`) compose inputs.
- **WhatsApp Web Adapter:** Non-destructive per-chat/DM translation for messages, reply quotes, and Lexical (`data-lexical-editor`) compose inputs.
- **Platform Switches & Seamless Migration:** Rebranded UI and icons to **ChatGloss** with per-platform switches in Options and full backward compatibility with legacy `telegloss` JSON backups.

### Changed
- Floating mini-pill now displays **CG** (and **CG · X** on X timeline) with a quick **Summarize** action button.

## [1.5.2] - 2026-12-06

Tightens chat mapping accuracy so translations never leak into private chats and hides the floating pill when no chat panel is open.

### Fixed
- **Cross-Chat Alias Leakage:** Tightened 1-to-1 `peer` to `@handle` alias mapping with header title verification, restricted sidebar `data-peer-id` reads strictly to chat rows (not sender preview prefixes), added DOM recycling guards during async translation, and cleared stale `tgtr_peer_aliases` caches on startup.
- **Floating Pill on Empty Screen:** Hides the floating pill and compose translator panel on Telegram Web's empty home screen (`web.telegram.org/k/` or `/a/`) when no active chat panel is open.

## [1.5.1] - 2026-12-06

Polish release improving **Input Box Translator** clarity and adding built-in **Release History (Changelog)** plus clickable version badges.

### Added
- **In-App Release History & Clickable Version Badges:** Added version badges in Popup and Options header linking directly to the parsed **Release history** view generated from `CHANGELOG.md` at build time.
- **SVG Country Flags & Full Language Names in Compose Picker:** Custom Telegram-styled compose language menu with sharp inline SVG flags (consistent across Windows and macOS) and full language names.

### Fixed
- **Duplicate Custom Option (`MS`) in Compose Box:** Fixed duplicate custom language chips appearing while typing and stopped Malay/Javanese/Sundanese (`ms`/`jv`/`su`) misdetections from polluting chat target state.
- **Less Intrusive Compose Panel in Original DMs:** Auto-shows the quick compose bar only in actively translated or foreign-script chats while keeping `Alt+Shift+T` available anytime.

## [1.5.0] - 2026-12-06

Major **Stage 1 (Free Telegram Power Suite)** release for Telegram Web A & Web K, closing every reading blind spot and adding bidirectional compose translation, custom glossary, foreign-channel auto-offer, and JSON backups.

### Added
- **4 Telegram Blind Spots Closed:** Non-destructive in-place translation now covers **Polls & Quizzes** (questions & options), **Link Previews / Webpages** (title & description while preserving site names), **Fullscreen Media Viewer Captions**, and **Channel Bio / Info** in the right sidebar with Hover Popover support.
- **Custom Glossary:** Manage protected or custom-replaced terms globally or per channel in Options. Works across free Google Translate (via Tatweel-safe placeholder masking) and BYOK AI (via system prompt rules), with automatic cache isolation per glossary signature.
- **Input Box Translator (`Alt+Shift+T`):** Translates drafts inside Telegram's compose input into the chat's language (auto-detected or manually picked) with an inline floating bar and safe `Undo`.
- **Foreign-Channel Auto-Offer:** Shows a 1-click translation suggestion below the corner pill when opening an unconfigured non-Latin channel (>60% non-Latin script), with permanent per-channel dismiss (`×`) and a global opt-out toggle.
- **JSON Export & Import:** Export and restore per-channel rules, glossary terms, and preferences with validated `Merge` or `Replace all` modes while never exporting secret API keys.
- **Multi-Site Foundation (`V2 Ready`):** Added `siteId` to `SiteAdapter` and namespaced `chatKey` (`x:`, `discord:`, `whatsapp:`) storage while keeping legacy Telegram rules 100% compatible.

### Changed
- Upgraded local translation cache to schema `v3` keyed by active glossary signature so glossary updates invalidate stale cached entries automatically.

## [1.0.0] - 2026-12-06

Initial cross-browser Manifest V3 release for **Telegram Web A** (`web.telegram.org/a/`) and **Telegram Web K** (`web.telegram.org/k/`) targeting Chromium (`dist/chrome`) and Firefox (`dist/firefox`).

### Added
- **Non-Destructive Visual Replacement:** Translates messages and captions by updating `#text` nodes in place while preserving fonts, colors, inline formatting (`bold`, `italic`, `underline`, `strikethrough`), custom/animated emojis, metadata (`views`, timestamps, authors), reactions, and Telegram buttons.
- **Bilingual Display Mode:** Option to render original text above and translated text below inside each bubble.
- **Original Text Hover Popover:** Shadow DOM popover preserving original formatting and text direction (including Arabic RTL) with 1-click Copy and temporary View Original peek toggle.
- **Quick Controls & Shortcuts:** Corner floating mini-pill, Popup controls, global kill switch, and `Alt+T` toggle shortcut.
- **Persistent Per-Channel / Per-Chat Rules:** Language and source filters (`Auto`, `Non-Latin`, `Arabic only`) persist across browser restarts and account logouts.
- **Options Page:** Manage saved channel rules, hover delay, display mode, translation provider, Arabic test runner, and cache clearing.
- **Auto-Translate Comments & Reply Quotes:** Discussion threads inherit their parent channel's target language and reply quotes inside bubbles translate automatically.
- **Telegram Chrome & Extra Elements:** Translates pinned messages, service notifications, header channel names, sidebar titles, and chat previews in place without altering layout or typography.
- **Unicode Stylized Font Preservation:** Normalizes Mathematical Bold/Italic/Sans/Script/Fraktur/Monospace, Fullwidth, and Small Caps before translating and restores the original Unicode styling on output.
- **Anti-Formal-Indonesian Guard & Smart Skip Filters:** Skips casual Indonesian slang, match scores, URLs, `@mentions`, Latin hashtags, emoji-only messages, and code blocks.
- **Free Default Engine + Optional BYOK:** Zero-config Google Translate free default alongside optional Gemini, OpenAI-compatible (including local Ollama), and DeepL engines.
- **Hybrid Memory + IndexedDB Cache & Lazy Viewport Scanning:** Instant scroll-back caching and `IntersectionObserver` translation prioritization.

### Fixed
- **Custom Emoji & Animated Symbol Protection:** Prevents `<custom-emoji-element>` and decorative symbols from being altered during translation.
- **Non-Latin Hashtags & Rich Inline Markup:** Translates non-Latin hashtags (e.g. Arabic `#المباراة_القادمة`) in place while keeping link targets and colors intact.
- **Long Multi-Segment Messages & Punctuation Boundaries:** Splits >12-segment messages into chunks so entire paragraphs translate completely without double punctuation artifacts.
- **Chat Switch & Virtual Scroll Stability:** Prevents `peer:` aliases from drifting across fast chat switches and preserves original message extraction when reply quotes are present.
- **UI/UX & Motion Polish:** Refined Dark/Light themes, smooth transitions, and responsive layouts across Popup, Options, Pill, and Hover Popover.
