import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { deflateSync } from 'node:zlib';
import * as esbuild from 'esbuild';

const execFileAsync = promisify(execFile);

function findChromeExecutable() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe` : '',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) {
    throw new Error('Chrome/Edge executable not found. Set CHROME_PATH environment variable.');
  }
  return found;
}

export function readPngDimensions(pngBuf) {
  if (pngBuf.length < 24 || pngBuf.readUInt32BE(0) !== 0x89504e47) {
    throw new Error('Invalid PNG header');
  }
  return {
    width: pngBuf.readUInt32BE(16),
    height: pngBuf.readUInt32BE(20),
  };
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function makeAvatarPng(bgHex, fgHex, shape = 'stripes') {
  const size = 48;
  const parseHex = (h) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
    255,
  ];
  const bg = parseHex(bgHex);
  const fg = parseHex(fgHex);
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    row[0] = 0;
    for (let x = 0; x < size; x++) {
      const dx = x - size / 2 + 0.5;
      const dy = y - size / 2 + 0.5;
      const r = Math.hypot(dx, dy);
      const hit =
        shape === 'ring'
          ? r > 9 && r < 16
          : shape === 'bars'
            ? (x >= 13 && x <= 18 && y >= 10 && y <= 37) || (x >= 28 && x <= 33 && y >= 10 && y <= 37)
            : (x >= 18 && x <= 29 && y >= 10 && y <= 37) || (r < 14 && Math.abs(dx - dy) < 3.5);
      const c = hit ? fg : bg;
      const o = 1 + x * 4;
      row[o] = c[0];
      row[o + 1] = c[1];
      row[o + 2] = c[2];
      row[o + 3] = c[3];
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = deflateSync(Buffer.concat(rows));
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

function makeSampleStoreData() {
  const offsideAvatar = makeAvatarPng('#0f766e', '#fbbf24', 'stripes');
  const barcaAvatar = makeAvatarPng('#1e3a8a', '#e11d48', 'bars');
  const whatsappAvatar = makeAvatarPng('#15803d', '#ecfccb', 'ring');
  const discordAvatar = makeAvatarPng('#4338ca', '#e0e7ff', 'ring');

  const rules = {
    'handle:@offsideahdaff': {
      chatKey: 'handle:@offsideahdaff',
      siteId: 'telegram',
      title: 'أخبار الكرة و أهداف | OFFSIDE',
      targetLang: 'en',
      updatedAt: 1700000006000,
    },
    'comment:peer:-100999888': {
      chatKey: 'comment:peer:-100999888',
      siteId: 'telegram',
      title: 'أخبار الكرة و أهداف | OFFSIDE (Komentar)',
      targetLang: 'en',
      updatedAt: 1700000005000,
    },
    'handle:@barca_new_arab': {
      chatKey: 'handle:@barca_new_arab',
      siteId: 'telegram',
      title: 'برشلونة نيوز',
      targetLang: 'id',
      updatedAt: 1700000004000,
    },
    'discord:channels/98765/11223': {
      chatKey: 'discord:channels/98765/11223',
      siteId: 'discord',
      title: '#matchday-live',
      targetLang: 'en',
      updatedAt: 1700000003000,
    },
    'whatsapp:120363999@g.us': {
      chatKey: 'whatsapp:120363999@g.us',
      siteId: 'whatsapp',
      title: 'Global Engineering Squad',
      targetLang: 'ja',
      updatedAt: 1700000002000,
    },
    'handle:@tech_digest_ru': {
      chatKey: 'handle:@tech_digest_ru',
      siteId: 'telegram',
      title: 'DevOps Digest RU',
      targetLang: 'en',
      updatedAt: 1700000001000,
    },
  };

  const avatars = {
    'handle:@offsideahdaff': { dataUrl: offsideAvatar, updatedAt: 1700000006000 },
    'handle:@barca_new_arab': { dataUrl: barcaAvatar, updatedAt: 1700000004000 },
    'discord:channels/98765/11223': { dataUrl: discordAvatar, updatedAt: 1700000003000 },
    'whatsapp:120363999@g.us': { dataUrl: whatsappAvatar, updatedAt: 1700000002000 },
  };

  return { rules, avatars, offsideAvatar };
}

function makeChromeShim({ uiLocale, quickLangs, activeChatState, rules, avatars }) {
  return `
window.__cgStore = {
  tgtr_global_settings: {
    enabled: true,
    uiLocale: ${JSON.stringify(uiLocale)},
    quickLangs: ${JSON.stringify(quickLangs)},
    autoTranslateComments: true,
    autoOfferForeignChat: true,
    defaultSourceFilter: 'auto',
    displayMode: 'replace',
    showFloatingPill: true,
    hoverDelayMs: 250,
    antiIndoBakuGuard: true,
    provider: 'google-free',
    aiAssistProvider: 'gemini',
    byokModel: 'gemini-3.5-flash-lite',
    byokBaseUrl: 'https://api.openai.com/v1',
    deeplUsePro: false,
    enabledSites: { telegram: true, x: true, threads: true, discord: true, whatsapp: true },
    xFeedEnabled: false,
    threadsFeedEnabled: false,
    xFeedTargetLang: 'en',
    xFeedAutoMode: 'all-foreign',
    threadsFeedTargetLang: 'en',
    threadsFeedAutoMode: 'all-foreign',
    catchupTargetLang: 'en'
  },
  tgtr_secrets: { apiKey: 'AIzaSy-demo-configured-local' },
  tgtr_chat_rules: ${JSON.stringify(rules)},
  tgtr_chat_avatars_v1: ${JSON.stringify(avatars)},
  tgtr_glossary: []
};
window.chrome = {
  permissions: { request: async () => true },
  runtime: {
    sendMessage: (_m, cb) => (cb ? cb({ ok: true }) : Promise.resolve({ ok: true })),
    openOptionsPage: async () => {},
    getURL: (p) => p
  },
  storage: {
    local: {
      get: (k, cb) => {
        const res = typeof k === 'string' && k in window.__cgStore ? { [k]: window.__cgStore[k] } : { ...window.__cgStore };
        return cb ? cb(res) : Promise.resolve(res);
      },
      set: (obj, cb) => { Object.assign(window.__cgStore, obj); return cb ? cb() : Promise.resolve(); },
      remove: (_k, cb) => (cb ? cb() : Promise.resolve())
    },
    sync: {
      get: (k, cb) => {
        const res = typeof k === 'string' && k in window.__cgStore ? { [k]: window.__cgStore[k] } : { ...window.__cgStore };
        return cb ? cb(res) : Promise.resolve(res);
      },
      set: (obj, cb) => { Object.assign(window.__cgStore, obj); return cb ? cb() : Promise.resolve(); },
      remove: (_k, cb) => (cb ? cb() : Promise.resolve())
    },
    onChanged: { addListener: () => {}, removeListener: () => {} }
  },
  tabs: {
    query: async () => [{ id: 1, url: 'https://web.telegram.org/a/#@offsideahdaff' }],
    sendMessage: async (_tabId, msg) => {
      if (msg && msg.type === 'GET_ACTIVE_CHAT_STATE') {
        return ${JSON.stringify(activeChatState)};
      }
      return { ok: true };
    },
    create: async () => {}
  }
};
`;
}

export async function generateStoreAssets({ qaSheetOut = null } = {}) {
  const chromeDist = resolve('dist/chrome');
  if (!existsSync(resolve(chromeDist, 'manifest.json'))) {
    throw new Error('dist/chrome missing. Run `npm run build` first.');
  }

  const outDir = resolve('store/assets');
  const tmpDir = resolve('.tmp-store-assets');
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });

  try {
    const manifest = JSON.parse(readFileSync(resolve(chromeDist, 'manifest.json'), 'utf8'));
    const version = manifest.version;
    const contentCss = readFileSync(resolve(chromeDist, 'content.css'), 'utf8');
    const popupCss = readFileSync(resolve(chromeDist, 'popup/popup.css'), 'utf8');
    const popupHtmlRaw = readFileSync(resolve(chromeDist, 'popup/popup.html'), 'utf8');
    const popupJsBuilt = readFileSync(resolve(chromeDist, 'popup/popup.js'), 'utf8');
    const optionsCss = readFileSync(resolve(chromeDist, 'options/options.css'), 'utf8');
    const optionsHtmlRaw = readFileSync(resolve(chromeDist, 'options/options.html'), 'utf8');
    const optionsJsBuilt = readFileSync(resolve(chromeDist, 'options/options.js'), 'utf8');
    const icon32 = readFileSync(resolve(chromeDist, 'icons/icon-32.png')).toString('base64');
    const icon48 = readFileSync(resolve(chromeDist, 'icons/icon-48.png')).toString('base64');
    const icon128 = readFileSync(resolve(chromeDist, 'icons/icon-128.png')).toString('base64');

    const { rules, avatars, offsideAvatar } = makeSampleStoreData();

    const buildPopupDoc = ({ theme, uiLocale, quickLangs, activeChatState }) => {
      const themeOverride =
        theme === 'dark'
          ? `:root { color-scheme: dark; --chevron-icon: var(--chevron-dark); }`
          : `:root { color-scheme: light; --chevron-icon: var(--chevron-light); }`;
      const shim = makeChromeShim({ uiLocale, quickLangs, activeChatState, rules, avatars });
      return popupHtmlRaw
        .replace('<link rel="stylesheet" href="popup.css">', () => `<style>${popupCss}\n${themeOverride}</style>`)
        .replace('../icons/icon-32.png', () => `data:image/png;base64,${icon32}`)
        .replace('<script src="popup.js"></script>', () => `<script>${shim}\n${popupJsBuilt}</script>`);
    };

    const buildOptionsDoc = ({ theme, uiLocale, quickLangs, hash = '#channels' }) => {
      const themeOverride =
        theme === 'dark'
          ? `:root { color-scheme: dark; --chevron-icon: var(--chevron-dark); }`
          : `:root { color-scheme: light; --chevron-icon: var(--chevron-light); }`;
      const shim = makeChromeShim({ uiLocale, quickLangs, activeChatState: null, rules, avatars });
      return optionsHtmlRaw
        .replace('<link rel="stylesheet" href="options.css">', () => `<style>${optionsCss}\n${themeOverride}</style>`)
        .replace('../icons/icon-48.png', () => `data:image/png;base64,${icon48}`)
        .replace(
          '<script src="options.js"></script>',
          () => `<script>${shim}\nwindow.location.hash=${JSON.stringify(hash)};\n${optionsJsBuilt}</script>`,
        );
    };

    // Build shared UI showcase helper bundle for Pill + Catch-up + Hover + Flags.
    const widgetsEntry = resolve(tmpDir, 'widgets.ts');
    const widgetsOut = resolve(tmpDir, 'widgets.bundle.js');
    writeFileSync(
      widgetsEntry,
      `
import { setActiveUiLocale } from '${resolve('src/shared/i18n').replace(/\\/g, '/')}';
import { CatchupPanel } from '${resolve('src/content/catchup-panel').replace(/\\/g, '/')}';
import { FloatingChatPill } from '${resolve('src/content/chat-pill').replace(/\\/g, '/')}';
import { OriginalHoverPopover } from '${resolve('src/content/hover-popover').replace(/\\/g, '/')}';
import { createFlagSvg, INPUT_TARGET_LANGUAGES, InputTranslatorOverlay } from '${resolve('src/content/input-translator').replace(/\\/g, '/')}';
import { ThreadsAdapter } from '${resolve('src/content/adapters/threads').replace(/\\/g, '/')}';
import { XFeedController } from '${resolve('src/content/x-feed').replace(/\\/g, '/')}';

(window as unknown as Record<string, unknown>).CGWidgets = {
  setActiveUiLocale,
  CatchupPanel,
  FloatingChatPill,
  OriginalHoverPopover,
  createFlagSvg,
  INPUT_TARGET_LANGUAGES,
  InputTranslatorOverlay,
  ThreadsAdapter,
  XFeedController,
};
`,
    );

    await esbuild.build({
      entryPoints: [widgetsEntry],
      bundle: true,
      format: 'iife',
      outfile: widgetsOut,
      target: ['chrome120'],
      define: { __APP_VERSION__: JSON.stringify(version) },
    });
    const widgetsJs = readFileSync(widgetsOut, 'utf8').replace(/<\/script/gi, '<\\/script');

    // Frame 1 inner: Telegram Web simulation with real Pill + Hover Popover
    const tgInnerDoc = `<!doctype html>
<html lang="en" data-tgtr-surface-theme="dark">
<head>
  <meta charset="utf-8">
  <style>${contentCss}
    * { box-sizing: border-box; }
    body { margin: 0; height: 100vh; display: flex; background: #0e1621; color: #f5f5f5; font-family: "Segoe UI", system-ui, sans-serif; overflow: hidden; }
    .sb { width: 225px; background: #17212b; border-right: 1px solid #0b121a; padding: 10px; display: flex; flex-direction: column; gap: 6px; }
    .sb-search { padding: 7px 10px; border-radius: 999px; background: #242f3d; color: #94a3b8; font-size: 12px; }
    .chat-row { display: flex; align-items: center; gap: 9px; padding: 8px; border-radius: 10px; }
    .chat-row.active { background: #2b5278; }
    .chat-row img, .dot { width: 36px; height: 36px; border-radius: 999px; flex-shrink: 0; object-fit: cover; }
    .dot { display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 12px; background: #0f766e; }
    .row-meta { min-width: 0; flex: 1; }
    .row-name { font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .row-sub { font-size: 11px; color: #93a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .main { flex: 1; display: flex; flex-direction: column; background: radial-gradient(circle at 20% 20%, #11222e 0%, #0e1621 70%); position: relative; }
    .hdr { display: flex; align-items: center; gap: 10px; padding: 10px 16px; background: #17212b; border-bottom: 1px solid #0b121a; }
    .hdr img { width: 34px; height: 34px; border-radius: 999px; }
    .hdr-t { font-size: 13.5px; font-weight: 700; }
    .hdr-s { font-size: 11px; color: #7ca3c4; }
    .msgs { flex: 1; padding: 14px 18px; display: flex; flex-direction: column; gap: 10px; }
    .msg { max-width: 82%; background: #182533; border: 1px solid rgba(255,255,255,0.06); border-radius: 14px; padding: 10px 13px; font-size: 13px; line-height: 1.48; }
    .msg .meta { display: flex; justify-content: flex-end; gap: 8px; font-size: 11px; color: #7188a0; margin-top: 5px; }
    .hover-anchor { display: inline-block; }
  </style>
</head>
<body>
  <div class="sb">
    <div class="sb-search">Search</div>
    <div class="chat-row active">
      <img src="${offsideAvatar}" alt="">
      <div class="row-meta"><div class="row-name">OFFSIDE | Goals &amp; News</div><div class="row-sub">Official: Matchday lineup confirmed</div></div>
    </div>
    <div class="chat-row"><div class="dot" style="background:#1e3a8a;">BN</div><div class="row-meta"><div class="row-name">Barcelona News</div><div class="row-sub">Training session updates</div></div></div>
    <div class="chat-row"><div class="dot" style="background:#7c2d12;">AP</div><div class="row-meta"><div class="row-name">Android Patch Lab</div><div class="row-sub">New nightly build released</div></div></div>
  </div>
  <div class="main">
    <div class="hdr">
      <img src="${offsideAvatar}" alt="">
      <div><div class="hdr-t">OFFSIDE | Goals &amp; News</div><div class="hdr-s">48,210 subscribers</div></div>
    </div>
    <div class="msgs">
      <div class="msg">
        <strong>Official Update:</strong> Starting XI is locked in for tonight's quarterfinal clash under the floodlights. &#9917;
        <span class="tgtr-badge" data-tgtr-owned="true">EN</span>
        <div class="meta"><span>14.2K views</span><span>21:14</span></div>
      </div>
      <div class="msg" id="hover-target">
        <div><strong>Transfer Desk:</strong> Negotiations accelerated this morning after the club accepted a performance-linked bonus clause. <span class="tgtr-badge" data-tgtr-owned="true">EN</span></div>
        <div class="tgtr-bilingual-block" data-tgtr-owned="true" style="margin-top:6px;">Bilingual mode also lets you stack the translated line directly under the original text.</div>
        <div class="meta"><span>9.8K views</span><span>21:20</span></div>
      </div>
    </div>
  </div>
  <script>${widgetsJs}</script>
  <script>
    const { setActiveUiLocale, FloatingChatPill, OriginalHoverPopover } = window.CGWidgets;
    setActiveUiLocale('en');
    const pill = new FloatingChatPill(() => {}, undefined, () => {});
    pill.update({
      visible: true,
      dark: true,
      targetLang: 'en',
      quickLangs: ['en', 'id'],
      chatTitle: 'OFFSIDE | Goals & News',
      brandLabel: 'CG',
      showCatchup: true,
      translating: false,
      rightOffsetPx: 14,
    });
    const fakeRec = {
      message: {
        messageId: 'm1',
        textContainer: document.getElementById('hover-target'),
        bubbleElement: document.getElementById('hover-target'),
        plainText: 'عاجل: تسارعت المفاوضات صباح اليوم بعد موافقة النادي على بند المكافآت المرتبط بالأداء.',
        originalDir: 'rtl',
        surfaceKind: 'message',
      },
      hash: 'h1',
      targetLang: 'en',
      translatedText: 'Transfer Desk: Negotiations accelerated...',
      detectedSourceLang: 'ar',
      displayMode: 'replace',
      peekingOriginal: false,
      segments: [],
      originalFragment: (() => {
        const f = document.createDocumentFragment();
        const s = document.createElement('span');
        s.textContent = 'عاجل: تسارعت المفاوضات صباح اليوم بعد موافقة النادي على بند المكافآت المرتبط بالأداء.';
        f.appendChild(s);
        return f;
      })(),
      originalPlainText: 'عاجل: تسارعت المفاوضات صباح اليوم بعد موافقة النادي على بند المكافآت المرتبط بالأداء.',
    };
    const pop = new OriginalHoverPopover({
      getHoverDelayMs: () => 0,
      isDarkTheme: () => true,
      onTogglePeekOriginal: () => {},
      onAiAssist: async () => ({
        ok: true,
        mode: 'explain',
        provider: 'gemini',
        text: 'Refers to an official breaking update confirming contract add-ons tied to appearances and goals.',
      }),
      onApplyAiTranslation: () => {},
      onOpenAiSettings: () => {},
    });
    pop.show(document.getElementById('hover-target'), fakeRec);
  </script>
</body>
</html>`;

    // Frame 1 Studio (`1280x800`)
    const popupEnDoc = buildPopupDoc({
      theme: 'dark',
      uiLocale: 'en',
      quickLangs: ['en', 'id'],
      activeChatState: {
        supported: true,
        siteId: 'telegram',
        mode: 'chat',
        chatKey: 'handle:@offsideahdaff',
        title: 'أخبار الكرة و أهداف | OFFSIDE',
        client: 'telegram-web-a',
        targetLang: 'en',
        quickLangs: ['en', 'id'],
        translatedCount: 28,
        isCommentSection: false,
      },
    });

    const shot1Doc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; }
  body { margin: 0; width: 1280px; height: 800px; overflow: hidden; background: radial-gradient(circle at 18% 12%, #102a2e 0%, #071017 65%); color: #f8fafc; font-family: "Segoe UI Variable", "Segoe UI", system-ui, sans-serif; padding: 34px 44px; display: flex; flex-direction: column; gap: 22px; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand img { width: 46px; height: 46px; border-radius: 12px; box-shadow: 0 8px 24px rgba(0,0,0,0.35); }
  .title { margin: 0; font-size: 27px; font-weight: 800; letter-spacing: -0.02em; }
  .sub { margin: 4px 0 0; font-size: 14.5px; color: #94a3b8; }
  .chips { display: flex; gap: 8px; }
  .chip { padding: 6px 12px; border-radius: 999px; background: rgba(20,184,166,0.14); border: 1px solid rgba(45,212,191,0.3); color: #99f6e4; font-size: 12px; font-weight: 700; }
  .stage { flex: 1; display: grid; grid-template-columns: 1fr 348px; gap: 24px; align-items: stretch; min-height: 0; }
  .win { border-radius: 16px; overflow: hidden; border: 1px solid rgba(148,163,184,0.22); box-shadow: 0 24px 60px rgba(0,0,0,0.55); background: #0e1621; display: flex; flex-direction: column; }
  .bar { height: 30px; background: #141d26; border-bottom: 1px solid rgba(255,255,255,0.06); display: flex; align-items: center; gap: 7px; padding: 0 12px; font-size: 11px; color: #94a3b8; }
  .dot { width: 9px; height: 9px; border-radius: 999px; background: #334155; }
  .win iframe { flex: 1; width: 100%; border: 0; }
  .pop-wrap { display: flex; flex-direction: column; justify-content: center; }
  .pop-box { height: 550px; border-radius: 16px; overflow: hidden; border: 1px solid rgba(45,212,191,0.26); box-shadow: 0 24px 60px rgba(0,0,0,0.6); }
  .pop-box iframe { width: 100%; height: 100%; border: 0; }
</style></head>
<body>
  <div class="head">
    <div class="brand">
      <img src="data:image/png;base64,${icon128}" alt="">
      <div>
        <h1 class="title">Read Every Channel in Your Language</h1>
        <p class="sub">Non-destructive in-place translation on Telegram Web A &amp; K preserving emojis, links &amp; views</p>
      </div>
    </div>
    <div class="chips"><span class="chip">Telegram Web</span><span class="chip">Original RTL Peek</span><span class="chip">Local Group Avatars</span></div>
  </div>
  <div class="stage">
    <div class="win">
      <div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span style="margin-left:8px;">web.telegram.org/a/</span></div>
      <iframe id="f-tg"></iframe>
    </div>
    <div class="pop-wrap">
      <div class="pop-box"><iframe id="f-pop"></iframe></div>
    </div>
  </div>
  <script>
    document.getElementById('f-tg').srcdoc = ${JSON.stringify(tgInnerDoc).replace(/<\//g, '<\\/')};
    document.getElementById('f-pop').srcdoc = ${JSON.stringify(popupEnDoc).replace(/<\//g, '<\\/')};
  </script>
</body></html>`;

    // Frame 2: Threads DM + Compose Box Translator running live ThreadsAdapter & XFeedController!
    const dmInnerDoc = `<!doctype html>
<html lang="en" class="__fb-dark-mode">
<head>
  <meta charset="utf-8">
  <style>${contentCss}
    * { box-sizing: border-box; }
    body { margin: 0; background: #101010; color: #f5f5f5; font-family: "Segoe UI", system-ui, sans-serif; display: flex; height: 100vh; overflow: hidden; }
    .dm-inbox { width: 245px; border-right: 1px solid #262626; padding: 14px; display: flex; flex-direction: column; gap: 10px; background: #121212; }
    .dm-inbox h2 { margin: 0; font-size: 16px; }
    .dm-inbox input { padding: 7px 10px; border-radius: 10px; border: 1px solid #2d2d2d; background: #1c1c1c; color: #9ca3af; font-size: 12px; }
    .tabs { display: flex; gap: 6px; }
    .tabs button { flex: 1; padding: 6px; border-radius: 8px; border: 1px solid #2d2d2d; background: #1e1e1e; color: #e5e5e5; font-size: 11px; }
    .thread-link { display: flex; flex-direction: column; padding: 8px 10px; border-radius: 10px; background: #1d1d1d; text-decoration: none; color: #f5f5f5; font-size: 12px; gap: 2px; }
    .thread-link small { color: #8e8e8e; font-size: 11px; }
    .dm-pane { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    header { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid #262626; }
    .hdr-title { font-weight: 700; font-size: 14px; }
    .hdr-sub { font-size: 11px; color: #8e8e8e; }
    .grid { flex: 1; padding: 12px 16px 28px; display: flex; flex-direction: column; gap: 10px; overflow: hidden; justify-content: flex-end; }
    .bubble-row { display: flex; justify-content: flex-end; }
    .bubble { max-width: 78%; padding: 8px 12px; border-radius: 16px; background: #262626; font-size: 13px; line-height: 1.4; }
    .shared-card { display: block; text-decoration: none; color: #f3f4f6; background: #1b1b1b; border: 1px solid #2c2c2c; border-radius: 14px; padding: 10px 12px; max-width: 72%; font-size: 12.5px; line-height: 1.4; }
    .card-author { font-weight: 700; font-size: 12px; color: #fff; margin-right: 6px; }
    .card-time { font-size: 11px; color: #9ca3af; }
    .card-stats { display: flex; gap: 12px; margin-top: 6px; font-size: 11px; color: #9ca3af; }
    .ts { text-align: center; font-size: 11px; color: #737373; }
    .composer-shell { margin: 8px 16px 14px; padding: 10px 14px; border-radius: 20px; border: 1px solid #334155; background: #171717; }
    .composer-scroll { max-height: 94px; overflow-y: auto; font-size: 13px; }
    .composer-scroll [contenteditable] { outline: none; }
    .composer-scroll p { margin: 0; }
  </style>
</head>
<body>
  <main style="display:flex;width:100%;height:100%;">
    <div class="dm-inbox">
      <h2>Messages</h2>
      <input type="text" placeholder="Search">
      <div class="tabs"><button>Inbox</button><button>Requests</button></div>
      <a class="thread-link" href="/messages/t/1759736808467548"><span>Global Devs Chat</span><small>Shared post &middot; 2m</small></a>
      <a class="thread-link" href="/messages/t/2222"><span>kenji.tokyo</span><small>Sent a photo &middot; 1h</small></a>
    </div>
    <div class="dm-pane">
      <header>
        <div>
          <a href="/@globaldevs" style="color:#fff;text-decoration:none;"><span dir="auto" class="hdr-title">Global Devs Chat</span></a>
          <div class="hdr-sub"><span dir="auto">3 members</span></div>
        </div>
      </header>
      <div class="grid" role="grid">
        <div role="row">
          <div role="gridcell">
            <a id="shared-card-1" class="shared-card" href="/@dansanggoro/post/POST1">
              <div style="margin-bottom:4px;"><span class="card-author">dansanggoro</span><span class="card-time">1h</span></div>
              <span id="sc-cap">Ide bisnis yang bagus ini, lap lap tisu dapet duit!</span>
              <div class="card-stats"><span>9.8K</span><span>2.7K</span><span>832</span></div>
            </a>
          </div>
        </div>
        <div role="row" class="ts"><div role="gridcell"><div dir="auto">16:58</div></div></div>
        <div role="row" class="bubble-row"><div role="gridcell" class="bubble"><div dir="auto" id="b-ja">リリースビルド全部テスト通りました！</div></div></div>
        <div role="row" class="bubble-row"><div role="gridcell" class="bubble"><div dir="auto" id="b-es">Genial, entonces ya podemos publicar hoy mismo.</div></div></div>
        <div role="row" class="bubble-row"><div role="gridcell" class="bubble"><div dir="auto" id="b-ar">ممتاز، سأبدأ مراجعة النسخة الأخيرة الآن</div></div></div>
      </div>
      <div class="composer-shell">
        <div id="composer-scroller" class="composer-scroll">
          <div id="dm-lexical" role="textbox" contenteditable="true" data-lexical-editor="true"><p><span data-lexical-text="true">Siap bro, versi rilisnya langsung aku upload ke Chrome Web Store sore ini!</span></p></div>
        </div>
      </div>
    </div>
  </main>
  <script>${widgetsJs}</script>
  <script>
    const store = {
      tgtr_global_settings: {
        enabled: true, uiLocale: 'en', quickLangs: ['en', 'id'], defaultSourceFilter: 'auto',
        displayMode: 'replace', showFloatingPill: true, hoverDelayMs: 250, antiIndoBakuGuard: true,
        provider: 'google-free', enabledSites: { telegram: true, x: true, threads: true, discord: true, whatsapp: true },
        threadsFeedEnabled: true, threadsFeedTargetLang: 'en', threadsFeedAutoMode: 'all-foreign', threadsFeedUserSet: true
      }
    };
    window.chrome = {
      runtime: {
        sendMessage: (m) => {
          const text = (m && m.text) || '';
          if (text.includes('Ide bisnis')) return Promise.resolve({ ok: true, translatedText: 'What a smart side-hustle idea, turning simple daily work into profit!', detectedSourceLang: 'id', provider: 'google-free' });
          if (text.includes('リリースビルド')) return Promise.resolve({ ok: true, translatedText: 'All release builds passed every check!', detectedSourceLang: 'ja', provider: 'google-free' });
          if (text.includes('Genial')) return Promise.resolve({ ok: true, translatedText: 'Awesome, then we can ship today cleanly.', detectedSourceLang: 'es', provider: 'google-free' });
          if (text.includes('ممتاز')) return Promise.resolve({ ok: true, translatedText: 'Great, I will start reviewing the final package right now.', detectedSourceLang: 'ar', provider: 'google-free' });
          return Promise.resolve({ ok: true, translatedText: text, detectedSourceLang: 'en', provider: 'google-free' });
        }
      },
      storage: {
        local: { get: (k) => Promise.resolve(typeof k === 'string' && k in store ? { [k]: store[k] } : { ...store }), set: async () => {}, remove: async () => {} },
        sync: { get: (k) => Promise.resolve(typeof k === 'string' && k in store ? { [k]: store[k] } : { ...store }), set: async () => {}, remove: async () => {} },
        onChanged: { addListener: () => {}, removeListener: () => {} }
      }
    };
    const { ThreadsAdapter, XFeedController } = window.CGWidgets;
    (async () => {
      const ctrl = new XFeedController(new ThreadsAdapter());
      await ctrl.start();
      const box = document.getElementById('dm-lexical');
      box.focus();
      box.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      box.dispatchEvent(new Event('input', { bubbles: true }));
    })();
  </script>
</body></html>`;

    const shot2Doc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; }
  body { margin: 0; width: 1280px; height: 800px; overflow: hidden; background: radial-gradient(circle at 80% 10%, #102a2e 0%, #071017 65%); color: #f8fafc; font-family: "Segoe UI Variable", "Segoe UI", system-ui, sans-serif; padding: 34px 44px; display: flex; flex-direction: column; gap: 22px; }
  .head { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand img { width: 46px; height: 46px; border-radius: 12px; }
  .title { margin: 0; font-size: 27px; font-weight: 800; letter-spacing: -0.02em; }
  .sub { margin: 4px 0 0; font-size: 14.5px; color: #94a3b8; }
  .chips { display: flex; gap: 8px; }
  .chip { padding: 6px 12px; border-radius: 999px; background: rgba(20,184,166,0.14); border: 1px solid rgba(45,212,191,0.3); color: #99f6e4; font-size: 12px; font-weight: 700; }
  .win { flex: 1; border-radius: 16px; overflow: hidden; border: 1px solid rgba(148,163,184,0.22); box-shadow: 0 24px 60px rgba(0,0,0,0.55); display: flex; flex-direction: column; }
  .bar { height: 30px; background: #141d26; border-bottom: 1px solid rgba(255,255,255,0.06); display: flex; align-items: center; gap: 7px; padding: 0 12px; font-size: 11px; color: #94a3b8; }
  .dot { width: 9px; height: 9px; border-radius: 999px; background: #334155; }
  .win iframe { flex: 1; width: 100%; border: 0; }
</style></head>
<body>
  <div class="head">
    <div class="brand">
      <img src="data:image/png;base64,${icon128}" alt="">
      <div>
        <h1 class="title">Translate DMs, Shared Posts &amp; Outgoing Replies</h1>
        <p class="sub">Instant DM translation &amp; compose bar with 15 languages on Threads, X, Discord &amp; WhatsApp Web</p>
      </div>
    </div>
    <div class="chips"><span class="chip">Threads DM</span><span class="chip">Shared Cards</span><span class="chip">Alt+Shift+T Compose</span></div>
  </div>
  <div class="win">
    <div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span style="margin-left:8px;">threads.com/messages/t/1759736808467548</span></div>
    <iframe id="f-dm" src="/messages/t/1759736808467548"></iframe>
  </div>
</body></html>`;

    // Frame 3: Smart Catch-up & Hybrid AI showcase using real CatchupPanel + FloatingChatPill
    const catchupInnerDoc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; }
  body { margin: 0; height: 100vh; background: #0f1722; color: #f8fafc; font-family: "Segoe UI", system-ui, sans-serif; padding: 20px; display: flex; flex-direction: column; gap: 12px; overflow: hidden; }
  .stream { width: 420px; display: flex; flex-direction: column; gap: 10px; opacity: 0.9; }
  .card { background: #182230; border: 1px solid rgba(148,163,184,0.16); border-radius: 12px; padding: 12px 14px; font-size: 12.5px; line-height: 1.45; }
  .who { font-weight: 700; color: #5eead4; font-size: 11.5px; margin-bottom: 4px; }
</style></head>
<body>
  <div class="stream">
    <div class="card"><div class="who">@ai_threads</div>Antigravity 2.0 multi-agent orchestration now runs long coding workflows with live verification.</div>
    <div class="card"><div class="who">@dev_tokyo</div>ビルド速度もキャッシュ管理もかなり安定してきた。リリース準備完了！</div>
    <div class="card"><div class="who">@barca_news_ar</div>الفريق يكثف التدريبات الصباحية قبل المواجهة الأوروبية الحاسمة غداً.</div>
    <div class="card"><div class="who">@madrid_es</div>Excelente ambiente en el vestuario tras confirmar el once titular.</div>
  </div>
  <script>${widgetsJs}</script>
  <script>
    const { setActiveUiLocale, FloatingChatPill, CatchupPanel } = window.CGWidgets;
    setActiveUiLocale('en');
    const pill = new FloatingChatPill(() => {}, undefined, () => {});
    pill.update({
      visible: true, dark: true, targetLang: 'en', quickLangs: ['en', 'id'],
      chatTitle: 'Threads Feed · 24 translated', brandLabel: 'CG · Threads', showCatchup: true, translating: false, rightOffsetPx: 18,
    });
    const cu = new CatchupPanel({ onRefresh: () => {}, onChangeLang: () => {}, onClose: () => {}, onOpenSettings: () => {} });
    cu.update({
      open: true, dark: true, targetLang: 'en', quickLangs: ['en', 'id'], rightOffsetPx: 18, messageCount: 24, loading: false,
      result: {
        ok: true, mode: 'catchup', provider: 'gemini',
        sentiment: 'Upbeat & technical',
        text: 'Conversation spans developer tooling updates, release readiness from Japanese contributors, and pre-match football news across Arabic and Spanish feeds.',
        bullets: [
          'Developer community reports faster build and cache stability ahead of release.',
          'Japanese engineers confirmed all final verification checks passed cleanly.',
          'Arabic & Spanish sports channels highlighted morning training before tomorrow\\'s clash.',
          'Hover any message anytime to explain regional slang or retranslate with Gemini, Groq, OpenRouter, or local Ollama.'
        ]
      }
    });
  </script>
</body></html>`;

    const shot3Doc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; }
  body { margin: 0; width: 1280px; height: 800px; overflow: hidden; background: radial-gradient(circle at 20% 80%, #102a2e 0%, #071017 65%); color: #f8fafc; font-family: "Segoe UI Variable", "Segoe UI", system-ui, sans-serif; padding: 34px 44px; display: flex; flex-direction: column; gap: 22px; }
  .head { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand img { width: 46px; height: 46px; border-radius: 12px; }
  .title { margin: 0; font-size: 27px; font-weight: 800; letter-spacing: -0.02em; }
  .sub { margin: 4px 0 0; font-size: 14.5px; color: #94a3b8; }
  .stage { flex: 1; display: grid; grid-template-columns: 310px 1fr; gap: 22px; min-height: 0; }
  .providers { background: rgba(15,23,42,0.72); border: 1px solid rgba(148,163,184,0.2); border-radius: 16px; padding: 20px; display: flex; flex-direction: column; gap: 12px; }
  .providers h2 { margin: 0 0 4px; font-size: 15px; color: #99f6e4; }
  .prov-card { padding: 11px 13px; border-radius: 11px; background: rgba(255,255,255,0.03); border: 1px solid rgba(148,163,184,0.14); }
  .prov-card strong { display: block; font-size: 13px; margin-bottom: 2px; }
  .prov-card span { font-size: 11.5px; color: #94a3b8; }
  .win { border-radius: 16px; overflow: hidden; border: 1px solid rgba(148,163,184,0.22); box-shadow: 0 24px 60px rgba(0,0,0,0.55); display: flex; flex-direction: column; }
  .bar { height: 30px; background: #141d26; border-bottom: 1px solid rgba(255,255,255,0.06); display: flex; align-items: center; gap: 7px; padding: 0 12px; font-size: 11px; color: #94a3b8; }
  .dot { width: 9px; height: 9px; border-radius: 999px; background: #334155; }
  .win iframe { flex: 1; width: 100%; border: 0; }
</style></head>
<body>
  <div class="head">
    <div class="brand">
      <img src="data:image/png;base64,${icon128}" alt="">
      <div>
        <h1 class="title">Smart Catch-up &amp; Optional Hybrid AI</h1>
        <p class="sub">Summarize up to 45 visible posts or unpack slang on demand while daily scrolling stays 100% free</p>
      </div>
    </div>
  </div>
  <div class="stage">
    <div class="providers">
      <h2>Supported Engines</h2>
      <div class="prov-card"><strong>Google Translate Free</strong><span>Default zero-config daily scroll</span></div>
      <div class="prov-card"><strong>Google Gemini (BYOK)</strong><span>Generous free tier with AQ./AIza keys</span></div>
      <div class="prov-card"><strong>Groq &amp; OpenRouter</strong><span>Ultra-fast Llama &amp; auto free routing</span></div>
      <div class="prov-card"><strong>Local Ollama (Offline)</strong><span>100% on-device summaries &amp; zero cloud</span></div>
      <div class="prov-card"><strong>DeepL API</strong><span>Optional Pro or Free (:fx) endpoint</span></div>
    </div>
    <div class="win">
      <div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span style="margin-left:8px;">Smart Catch-up Drawer &middot; Instant Language Switch</span></div>
      <iframe id="f-cu"></iframe>
    </div>
  </div>
  <script>
    document.getElementById('f-cu').srcdoc = ${JSON.stringify(catchupInnerDoc).replace(/<\//g, '<\\/')};
  </script>
</body></html>`;

    // Frame 4: Real Options (Channels & Chats with Avatars)
    const optionsEnDoc = buildOptionsDoc({ theme: 'dark', uiLocale: 'en', quickLangs: ['en', 'id'], hash: '#channels' });
    const shot4Doc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; }
  body { margin: 0; width: 1280px; height: 800px; overflow: hidden; background: radial-gradient(circle at 50% 0%, #102a2e 0%, #071017 65%); color: #f8fafc; font-family: "Segoe UI Variable", "Segoe UI", system-ui, sans-serif; padding: 30px 44px; display: flex; flex-direction: column; gap: 18px; }
  .head { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand img { width: 44px; height: 44px; border-radius: 12px; }
  .title { margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.02em; }
  .sub { margin: 3px 0 0; font-size: 14px; color: #94a3b8; }
  .win { flex: 1; border-radius: 16px; overflow: hidden; border: 1px solid rgba(148,163,184,0.24); box-shadow: 0 24px 64px rgba(0,0,0,0.6); }
  .win iframe { width: 100%; height: 100%; border: 0; }
</style></head>
<body>
  <div class="head">
    <div class="brand">
      <img src="data:image/png;base64,${icon128}" alt="">
      <div>
        <h1 class="title">Per-Channel Rules, Group Avatars &amp; Custom Glossary</h1>
        <p class="sub">Saved rules persist across refreshes alongside locally cached circular avatars and monogram fallbacks</p>
      </div>
    </div>
  </div>
  <div class="win"><iframe id="f-opt"></iframe></div>
  <script>document.getElementById('f-opt').srcdoc = ${JSON.stringify(optionsEnDoc).replace(/<\//g, '<\\/')};</script>
</body></html>`;

    // Frame 5: Global 15+ Target Languages & 8 UI Locales + Arabic RTL
    const optionsArDoc = buildOptionsDoc({ theme: 'light', uiLocale: 'ar', quickLangs: ['ar', 'en'], hash: '#channels' });
    const popupArDoc = buildPopupDoc({
      theme: 'dark',
      uiLocale: 'ar',
      quickLangs: ['ar', 'en'],
      activeChatState: {
        supported: true,
        siteId: 'telegram',
        mode: 'chat',
        chatKey: 'handle:@offsideahdaff',
        title: 'أخبار الكرة و أهداف | OFFSIDE',
        client: 'telegram-web-a',
        targetLang: 'ar',
        quickLangs: ['ar', 'en'],
        translatedCount: 19,
        isCommentSection: false,
      },
    });
    const shot5Doc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; }
  body { margin: 0; width: 1280px; height: 800px; overflow: hidden; background: radial-gradient(circle at 80% 80%, #102a2e 0%, #071017 65%); color: #f8fafc; font-family: "Segoe UI Variable", "Segoe UI", system-ui, sans-serif; padding: 30px 44px; display: flex; flex-direction: column; gap: 18px; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand img { width: 44px; height: 44px; border-radius: 12px; }
  .title { margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.02em; }
  .sub { margin: 3px 0 0; font-size: 14px; color: #94a3b8; }
  .stage { flex: 1; display: grid; grid-template-columns: 350px 1fr; gap: 20px; min-height: 0; }
  .langs { background: rgba(15,23,42,0.72); border: 1px solid rgba(148,163,184,0.2); border-radius: 16px; padding: 18px; display: flex; flex-direction: column; gap: 12px; }
  .langs h2 { margin: 0; font-size: 14px; color: #99f6e4; }
  .flag-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .flag-pill { display: flex; align-items: center; gap: 8px; padding: 7px 9px; border-radius: 8px; background: rgba(255,255,255,0.04); border: 1px solid rgba(148,163,184,0.14); font-size: 12px; font-weight: 600; }
  .right { position: relative; border-radius: 16px; overflow: hidden; border: 1px solid rgba(148,163,184,0.24); box-shadow: 0 24px 60px rgba(0,0,0,0.55); }
  .right iframe.opt { width: 100%; height: 100%; border: 0; }
  .pop-float { position: absolute; bottom: 16px; left: 16px; width: 320px; height: 430px; border-radius: 14px; overflow: hidden; border: 1px solid rgba(45,212,191,0.35); box-shadow: 0 18px 48px rgba(0,0,0,0.55); }
  .pop-float iframe { width: 100%; height: 100%; border: 0; }
</style></head>
<body>
  <div class="brand">
    <img src="data:image/png;base64,${icon128}" alt="">
    <div>
      <h1 class="title">Global Ready: 15+ Languages &amp; 8 App UI Locales</h1>
      <p class="sub">Full bidirectional Arabic RTL interface, localized release notes, and customizable 2 Quick Slots</p>
    </div>
  </div>
  <div class="stage">
    <div class="langs">
      <h2>15+ Translation Targets</h2>
      <div id="flag-grid" class="flag-grid"></div>
      <div style="margin-top:auto;font-size:11.5px;color:#94a3b8;line-height:1.45;">
        App UI Locales: English, Indonesia, Espanol, Portugues, العربية (RTL), 简体中文, 日本語, Русский.
      </div>
    </div>
    <div class="right">
      <iframe id="f-opt-ar" class="opt"></iframe>
      <div class="pop-float"><iframe id="f-pop-ar"></iframe></div>
    </div>
  </div>
  <script>${widgetsJs}</script>
  <script>
    const { INPUT_TARGET_LANGUAGES, createFlagSvg } = window.CGWidgets;
    const grid = document.getElementById('flag-grid');
    for (const item of INPUT_TARGET_LANGUAGES) {
      const div = document.createElement('div');
      div.className = 'flag-pill';
      div.appendChild(createFlagSvg(item.code));
      const span = document.createElement('span');
      span.textContent = item.name;
      div.appendChild(span);
      grid.appendChild(div);
    }
    document.getElementById('f-opt-ar').srcdoc = ${JSON.stringify(optionsArDoc).replace(/<\//g, '<\\/')};
    document.getElementById('f-pop-ar').srcdoc = ${JSON.stringify(popupArDoc).replace(/<\//g, '<\\/')};
  </script>
</body></html>`;

    // Small Promo Tile: 440x280
    const promoSmallDoc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; }
  body { margin: 0; width: 440px; height: 280px; overflow: hidden; background: radial-gradient(circle at 85% 20%, #0f4c46 0%, #071418 72%); color: #f8fafc; font-family: "Segoe UI Variable", "Segoe UI", system-ui, sans-serif; padding: 26px; display: flex; flex-direction: column; justify-content: space-between; }
  .top { display: flex; align-items: center; gap: 14px; }
  .top img { width: 56px; height: 56px; border-radius: 14px; box-shadow: 0 10px 24px rgba(0,0,0,0.45); }
  .name-row { display: flex; align-items: center; gap: 8px; }
  .name { font-size: 26px; font-weight: 800; letter-spacing: -0.02em; }
  .ver { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: rgba(45,212,191,0.18); color: #99f6e4; border: 1px solid rgba(45,212,191,0.3); }
  .kicker { font-size: 12px; color: #99f6e4; font-weight: 600; margin-top: 2px; }
  .tagline { margin: 0; font-size: 15px; line-height: 1.42; color: #e2e8f0; font-weight: 500; }
  .foot { display: flex; flex-wrap: wrap; gap: 6px; }
  .pill { font-size: 11px; font-weight: 700; padding: 4px 9px; border-radius: 999px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.12); color: #f1f5f9; }
</style></head>
<body>
  <div class="top">
    <img src="data:image/png;base64,${icon128}" alt="">
    <div>
      <div class="name-row"><span class="name">ChatGloss</span><span class="ver">v${version}</span></div>
      <div class="kicker">Multi-Platform Translator</div>
    </div>
  </div>
  <p class="tagline">Translate Telegram, X, Threads, Discord &amp; WhatsApp cleanly in place without breaking the UI.</p>
  <div class="foot">
    <span class="pill">15+ Languages</span>
    <span class="pill">Free &amp; BYOK AI</span>
    <span class="pill">Zero Tracking</span>
  </div>
</body></html>`;

    // Marquee Promo Tile: 1400x560
    const promoMarqueeDoc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; }
  body { margin: 0; width: 1400px; height: 560px; overflow: hidden; background: radial-gradient(circle at 76% 32%, #0f4c46 0%, #071319 64%); color: #f8fafc; font-family: "Segoe UI Variable", "Segoe UI", system-ui, sans-serif; padding: 48px 58px; display: grid; grid-template-columns: 1.05fr 0.95fr; gap: 44px; align-items: center; }
  .left { display: flex; flex-direction: column; gap: 18px; }
  .brand { display: flex; align-items: center; gap: 16px; }
  .brand img { width: 64px; height: 64px; border-radius: 16px; box-shadow: 0 12px 28px rgba(0,0,0,0.45); }
  .brand-name { font-size: 24px; font-weight: 800; }
  .brand-sub { font-size: 13px; color: #99f6e4; font-weight: 600; }
  h1 { margin: 0; font-size: 42px; line-height: 1.12; font-weight: 800; letter-spacing: -0.025em; }
  p { margin: 0; font-size: 17px; line-height: 1.5; color: #cbd5e1; max-width: 56ch; }
  .chips { display: flex; flex-wrap: wrap; gap: 9px; margin-top: 4px; }
  .chip { padding: 7px 14px; border-radius: 999px; background: rgba(45,212,191,0.14); border: 1px solid rgba(45,212,191,0.32); color: #99f6e4; font-size: 13px; font-weight: 700; }
  .right { position: relative; display: flex; align-items: center; }
  .mockup { width: 100%; background: #101923; border: 1px solid rgba(148,163,184,0.24); border-radius: 18px; padding: 20px; box-shadow: 0 28px 64px rgba(0,0,0,0.55); display: flex; flex-direction: column; gap: 12px; }
  .pill-bar { align-self: flex-end; display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; background: #18232d; border: 1px solid rgba(255,255,255,0.12); font-size: 12px; font-weight: 700; }
  .pill-active { background: #0f766e; color: #fff; padding: 3px 10px; border-radius: 999px; }
  .bubble { background: #182533; border: 1px solid rgba(255,255,255,0.07); border-radius: 13px; padding: 12px 14px; font-size: 14px; line-height: 1.45; }
  .tag { display: inline-block; margin-left: 6px; padding: 1px 6px; border-radius: 5px; font-size: 10.5px; font-weight: 700; background: rgba(45,212,191,0.18); color: #99f6e4; }
  .orig { margin-top: 6px; font-size: 12.5px; color: #94a3b8; }
  .compose-mock { margin-top: 4px; display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-radius: 14px; background: #161f29; border: 1px solid rgba(45,212,191,0.35); font-size: 13.5px; }
  .compose-btn { background: rgba(15,118,110,0.35); color: #99f6e4; border: 1px solid rgba(45,212,191,0.35); padding: 4px 10px; border-radius: 7px; font-size: 12px; font-weight: 700; }
</style></head>
<body>
  <div class="left">
    <div class="brand">
      <img src="data:image/png;base64,${icon128}" alt="">
      <div><div class="brand-name">ChatGloss</div><div class="brand-sub">Chrome &amp; Firefox MV3 &middot; v${version}</div></div>
    </div>
    <h1>Translate chats &amp; feeds without breaking the UI.</h1>
    <p>Telegram Web, X, Threads, Discord Web &amp; WhatsApp Web. Preserves inline markup, emojis, and RTL layout with free daily scroll and optional Hybrid AI.</p>
    <div class="chips">
      <span class="chip">15+ Target Languages</span>
      <span class="chip">8 UI Locales + Arabic RTL</span>
      <span class="chip">Compose Box Translator</span>
      <span class="chip">Zero Tracking</span>
    </div>
  </div>
  <div class="right">
    <div class="mockup">
      <div class="pill-bar"><span>CG</span><span style="color:#94a3b8;">Original</span><span class="pill-active">EN</span><span style="color:#94a3b8;">ID</span><span style="color:#99f6e4;">Summarize</span></div>
      <div class="bubble">
        Matchday tactics discussion starts in 15 minutes with full lineup coverage. <span class="tag">EN</span>
        <div class="orig" dir="rtl">يبدأ نقاش تكتيكات يوم المباراة خلال ١٥ دقيقة مع التشكيلة الكاملة.</div>
      </div>
      <div class="bubble">
        All release checks passed across Chrome and Firefox builds! <span class="tag">EN</span>
        <div class="orig">ビルド検証は Chrome と Firefox の両方で完了しました！</div>
      </div>
      <div class="compose-mock">
        <span>Awesome, merging the release branch now!</span>
        <span class="compose-btn">Translate &middot; JA</span>
      </div>
    </div>
  </div>
</body></html>`;

    const routes = {
      '/shot1': { doc: shot1Doc, width: 1280, height: 800, file: 'screenshot-1-telegram.png', wait: 2200 },
      '/shot2': { doc: shot2Doc, width: 1280, height: 800, file: 'screenshot-2-threads-dm.png', wait: 2600 },
      '/shot3': { doc: shot3Doc, width: 1280, height: 800, file: 'screenshot-3-catchup-ai.png', wait: 2200 },
      '/shot4': { doc: shot4Doc, width: 1280, height: 800, file: 'screenshot-4-options-avatars.png', wait: 2200 },
      '/shot5': { doc: shot5Doc, width: 1280, height: 800, file: 'screenshot-5-global-rtl.png', wait: 2400 },
      '/promo-small': { doc: promoSmallDoc, width: 440, height: 280, file: 'promo-small-440x280.png', wait: 1000 },
      '/promo-marquee': { doc: promoMarqueeDoc, width: 1400, height: 560, file: 'promo-marquee-1400x560.png', wait: 1200 },
    };

    const server = createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' });
      if (urlPath in routes) {
        res.end(routes[urlPath].doc);
      } else if (urlPath.startsWith('/messages/')) {
        res.end(dmInnerDoc);
      } else {
        res.end('ok');
      }
    });

    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const { port } = server.address();
    const chrome = findChromeExecutable();

    try {
      const results = [];
      for (const [route, cfg] of Object.entries(routes)) {
        const dest = resolve(outDir, cfg.file);
        await execFileAsync(
          chrome,
          [
            '--headless=new',
            '--disable-gpu',
            '--force-device-scale-factor=1',
            '--hide-scrollbars',
            `--virtual-time-budget=${cfg.wait}`,
            `--window-size=${cfg.width},${cfg.height}`,
            `--screenshot=${dest}`,
            `http://127.0.0.1:${port}${route}`,
          ],
          { timeout: 25000 },
        );
        const dims = readPngDimensions(readFileSync(dest));
        if (dims.width !== cfg.width || dims.height !== cfg.height) {
          throw new Error(`${cfg.file}: expected ${cfg.width}x${cfg.height}, got ${dims.width}x${dims.height}`);
        }
        results.push({ file: cfg.file, width: dims.width, height: dims.height });
        console.log(`[store-assets] ${cfg.file} (${dims.width}x${dims.height})`);
      }

      if (qaSheetOut) {
        const cardsHtml = results
          .map((item) => {
            const b64 = readFileSync(resolve(outDir, item.file)).toString('base64');
            return `<div class="card"><div class="lbl">${item.file} (${item.width}x${item.height})</div><img src="data:image/png;base64,${b64}" alt=""></div>`;
          })
          .join('\n');
        routes['/qa-sheet'] = {
          doc: `<!doctype html><html><head><meta charset="utf-8"><style>
            * { box-sizing: border-box; }
            body { margin: 0; padding: 14px; background: #050a0f; color: #f1f5f9; font-family: "Segoe UI", sans-serif; display: grid; grid-template-columns: repeat(7, 1fr); gap: 10px; align-items: start; }
            .card { background: #0f172a; border: 1px solid #1e293b; border-radius: 10px; padding: 8px; }
            .lbl { font-size: 11px; font-weight: 700; color: #94a3b8; margin-bottom: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            img { width: 100%; height: auto; display: block; border-radius: 6px; }
          </style></head><body>${cardsHtml}</body></html>`,
        };
        await execFileAsync(
          chrome,
          [
            '--headless=new',
            '--disable-gpu',
            '--force-device-scale-factor=1',
            '--hide-scrollbars',
            '--virtual-time-budget=1200',
            '--window-size=2520,340',
            `--screenshot=${qaSheetOut}`,
            `http://127.0.0.1:${port}/qa-sheet`,
          ],
          { timeout: 25000 },
        );
        console.log(`[store-assets] QA sheet -> ${qaSheetOut}`);
      }
      return results;
    } finally {
      server.close();
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

const isCli =
  typeof process.argv[1] === 'string' &&
  resolve(fileURLToPath(import.meta.url)).toLowerCase() === resolve(process.argv[1]).toLowerCase();

if (isCli) {
  const sheetArg = process.argv.find((a) => a.startsWith('--qa-sheet='))?.slice('--qa-sheet='.length) ?? null;
  await generateStoreAssets({ qaSheetOut: sheetArg });
}
