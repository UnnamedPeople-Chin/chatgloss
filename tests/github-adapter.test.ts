import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveSiteAdapter } from '../src/content/adapters';
import { GitHubAdapter } from '../src/content/adapters/github';
import { extractCleanMessageText } from '../src/content/adapters/sanitize';
import { readComposeText, writeComposeTextSafely } from '../src/content/input-translator';
import { renderErrorState } from '../src/content/replacer';
import { XFeedController } from '../src/content/x-feed';
import { setBrowserApiForTests, type BrowserApiLike } from '../src/shared/browser-api';
import { createInMemoryStorageArea, getGlobalSettings, saveGlobalSettings } from '../src/shared/storage';
import type {
  AiAssistRequestMessage,
  AiAssistResponseMessage,
  TranslateRequestMessage,
  TranslateResponseMessage,
} from '../src/shared/types';

function translateStubText(raw: string): string {
  const dict: Record<string, string> = {
    '中文标题：支持快速翻译': 'Judul Tiongkok: Mendukung terjemahan cepat',
    '快速开始指南': 'Panduan Memulai Cepat',
    '使用': 'Gunakan',
    '来安装依赖并运行项目。': 'untuk memasang dependensi dan menjalankan proyek.',
    '主要功能': 'Fitur Utama',
    '支持代码高亮与表格保护': 'Mendukung penyorotan kode dan proteksi tabel',
    '请按': 'Silakan tekan',
    '打开命令面板。': 'untuk membuka palet perintah.',
    '重要提示：不要在生产环境中泄露密钥。': 'Catatan penting: Jangan bocorkan kunci di lingkungan produksi.',
    '功能名称': 'Nama Fitur',
    '支持状态': 'Status Dukungan',
    '自动过滤非拉丁文本': 'Filter otomatis teks non-Latin',
    '已支持': 'Didukung',
    '点击展开高级配置': 'Klik untuk membuka konfigurasi lanjutan',
    '这里是默认折叠的高级设置说明。': 'Ini adalah penjelasan pengaturan lanjutan yang tersembunyi.',
    'Привет мир! Это комментарий на русском языке.':
      'Halo dunia! Ini adalah komentar dalam bahasa Rusia.',
    'This tool translates documentation cleanly without touching code.':
      'Alat ini menerjemahkan dokumentasi dengan rapi tanpa menyentuh kode.',
    'Install dependencies and run tests before opening a pull request.':
      'Pasang dependensi dan jalankan pengujian sebelum membuka pull request.',
    'Issue Title in Chinese': 'Judul Issue Bahasa Mandarin',
    '问题追踪：构建脚本报错': 'Pelacakan Masalah: Kesalahan skrip build',
    '我在运行构建时遇到了报错，请查看。': 'Saya menemui error saat menjalankan build, silakan cek.',
    'Halo bang, ini saya ketik pakai bahasa Indonesia':
      'Hello bro, I typed this in Indonesian',
  };

  if (raw.includes('⟦')) {
    return raw
      .split('\n')
      .map((line) => {
        const m = line.match(/^⟦(\d+)⟧\s*(.*)$/);
        if (!m) return line;
        const idx = m[1]!;
        const body = m[2]!.trim();
        if (/<a\d+>/.test(body)) {
          return `⟦${idx}⟧ ${body
            .split(/(<a\d+>.*?<\/a\d+>)/)
            .map((part) => (part.startsWith('<a') ? part : (dict[part.trim()] ?? `[ID] ${part.trim()}`)))
            .join(' ')}`;
        }
        return `⟦${idx}⟧ ${dict[body] ?? `[ID] ${body}`}`;
      })
      .join('\n');
  }
  const trimmed = raw.trim();
  return dict[trimmed] ?? `[ID] ${trimmed}`;
}

describe('GitHub Markdown & Discussions adapter', () => {
  let controller: XFeedController | null = null;
  let storageListeners: Array<(changes: Record<string, { newValue?: unknown }>, area: string) => void>;
  let runtimeCalls: Array<TranslateRequestMessage | AiAssistRequestMessage>;

  beforeEach(() => {
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-color-mode');
    document.documentElement.className = '';
    storageListeners = [];
    runtimeCalls = [];

    const baseSync = createInMemoryStorageArea();
    const baseLocal = createInMemoryStorageArea();
    const emit = (items: Record<string, unknown>, area: string) => {
      const changes: Record<string, { newValue?: unknown }> = {};
      for (const [k, v] of Object.entries(items)) changes[k] = { newValue: v };
      for (const l of [...storageListeners]) l(changes, area);
    };

    const fakeApi: BrowserApiLike = {
      storageSync: {
        get: baseSync.get,
        set: async (items) => {
          await baseSync.set(items);
          emit(items, 'sync');
        },
        remove: baseSync.remove,
      },
      storageLocal: {
        get: baseLocal.get,
        set: async (items) => {
          await baseLocal.set(items);
          emit(items, 'local');
        },
        remove: baseLocal.remove,
      },
      onStorageChanged: (cb) => {
        storageListeners.push(cb);
        return () => {
          storageListeners = storageListeners.filter((l) => l !== cb);
        };
      },
      sendMessage: vi.fn(async (raw: unknown) => {
        const req = raw as TranslateRequestMessage | AiAssistRequestMessage;
        runtimeCalls.push(req);
        if (req.type === 'AI_ASSIST_REQUEST') {
          return {
            ok: true,
            mode: req.mode,
            provider: 'gemini',
            text: 'Summary ready',
            bullets: ['Point 1', 'Point 2'],
          } satisfies AiAssistResponseMessage;
        }
        return {
          ok: true,
          translatedText: translateStubText(req.text),
          detectedSourceLang: 'zh',
          provider: 'google-free',
        } satisfies TranslateResponseMessage;
      }) as BrowserApiLike['sendMessage'],
      queryActiveTab: async () => null,
      queryTelegramTabs: async () => [],
      sendTabMessage: async () => undefined as never,
      openOptionsPage: async () => {},
      requestOriginPermission: async () => true,
    };

    setBrowserApiForTests(fakeApi);
  });

  afterEach(() => {
    controller?.destroy();
    controller = null;
    setBrowserApiForTests(null);
    document.documentElement.removeAttribute('data-color-mode');
    try {
      window.history.replaceState(null, '', '/');
    } catch {
      // Ignore history restore errors.
    }
  });

  it('matches GitHub URLs, derives repo keys safely, and skips reserved routes', () => {
    expect(resolveSiteAdapter(new URL('https://github.com/torvalds/linux'))?.id).toBe('github-web');
    expect(resolveSiteAdapter(new URL('https://www.github.com/owner/repo/issues/12'))?.id).toBe('github-web');
    expect(resolveSiteAdapter(new URL('https://github.com/owner/repo/discussions/5'))?.id).toBe('github-web');
    expect(resolveSiteAdapter(new URL('https://gist.github.com/user/123'))).toBeNull();
    expect(resolveSiteAdapter(new URL('https://gitlab.com/owner/repo'))).toBeNull();

    const adapter = new GitHubAdapter();
    window.history.replaceState(null, '', '/UnnamedPeople-Chin/chatgloss/issues/42');
    expect(adapter.getActiveChatKey()).toBe('github:unnamedpeople-chin/chatgloss');
    expect(adapter.getActiveChatTitle()).toBe('UnnamedPeople-Chin/chatgloss');

    window.history.replaceState(null, '', '/settings/profile');
    expect(adapter.getActiveChatKey()).toBe('github:markdown');
    expect(adapter.getActiveChatTitle()).toBe('GitHub Markdown');

    window.history.replaceState(null, '', '/explore');
    expect(adapter.getActiveChatKey()).toBe('github:markdown');
  });

  it('extracts code-safe Markdown prose, nested lists without duplication, closed details summaries, and Issue titles', () => {
    document.body.innerHTML = `
      <header class="AppHeader">
        <span class="js-issue-title">Header noise should not translate</span>
      </header>
      <main>
        <div class="gh-header-title">
          <h1><bdi class="js-issue-title">问题追踪：构建脚本报错</bdi></h1>
        </div>
        <article class="markdown-body">
          <h1><a class="anchor" href="#start"><svg class="octicon"><path d="M0 0"></path></svg></a>快速开始指南</h1>
          <p><a href="https://ci.example"><img src="https://img.shields.io/badge/build-passing-green" alt="build"></a></p>
          <p><code>only-inline-code-123</code></p>
          <p>使用 <code>npm install chatgloss</code> 来安装依赖并运行项目。</p>
          <div class="highlight highlight-source-shell">
            <pre><code>npm run build && git status</code></pre>
            <p>Should not extract inside highlight</p>
          </div>
          <ul>
            <li id="outer-li">主要功能<ul><li id="inner-li">支持代码高亮与表格保护</li></ul></li>
          </ul>
          <p>请按 <kbd>Ctrl</kbd>+<kbd>K</kbd> 打开命令面板。</p>
          <blockquote><p>重要提示：不要在生产环境中泄露密钥。</p></blockquote>
          <table>
            <thead><tr><th>功能名称</th><th>100%</th><th>支持状态</th></tr></thead>
            <tbody><tr><td>自动过滤非拉丁文本</td><td>2026</td><td>已支持</td></tr></tbody>
          </table>
          <details id="closed-det">
            <summary>点击展开高级配置</summary>
            <p id="hidden-det-p">这里是默认折叠的高级设置说明。</p>
          </details>
        </article>
      </main>
    `;

    const adapter = new GitHubAdapter();
    const items = adapter.extractFeedItems(document);
    const plainTexts = items.map((i) => i.plainText);

    expect(plainTexts).not.toContain('Header noise should not translate');
    expect(plainTexts).not.toContain('only-inline-code-123');
    expect(plainTexts).not.toContain('npm run build && git status');
    expect(plainTexts).not.toContain('Should not extract inside highlight');
    expect(plainTexts).not.toContain('100%');
    expect(plainTexts).not.toContain('2026');
    expect(plainTexts).not.toContain('这里是默认折叠的高级设置说明。');

    expect(plainTexts).toContain('问题追踪：构建脚本报错');
    expect(plainTexts).toContain('快速开始指南');
    expect(plainTexts).toContain('主要功能');
    expect(plainTexts).toContain('支持代码高亮与表格保护');
    expect(plainTexts).toContain('重要提示：不要在生产环境中泄露密钥。');
    expect(plainTexts).toContain('功能名称');
    expect(plainTexts).toContain('支持状态');
    expect(plainTexts).toContain('自动过滤非拉丁文本');
    expect(plainTexts).toContain('已支持');
    expect(plainTexts).toContain('点击展开高级配置');

    // Outer list item extracts ONLY its own prose, never swallowing nested inner <li>
    const outerLiItem = items.find((i) => i.textContainer.id === 'outer-li');
    expect(outerLiItem?.plainText).toBe('主要功能');
  });

  it('defaults to Original (opt-in), shows pill only on Markdown/Issue pages, and translates Non-Latin safely in non-latin mode', async () => {
    window.history.replaceState(null, '', '/settings/profile');
    document.body.innerHTML = `<main><div>Account settings form</div></main>`;
    document.documentElement.setAttribute('data-color-mode', 'dark');

    const adapter = new GitHubAdapter();
    expect(adapter.isDarkTheme()).toBe(true);
    document.documentElement.setAttribute('data-color-mode', 'light');
    expect(adapter.isDarkTheme()).toBe(false);

    controller = new XFeedController(adapter);
    await controller.start();
    await new Promise((r) => setTimeout(r, 40));

    // Pill stays unmounted/hidden on non-Markdown GitHub pages like /settings
    expect(document.getElementById('tgtr-chat-pill')).toBeNull();
    expect(runtimeCalls).toHaveLength(0);

    // Navigate via Turbo SPA event to a repo README
    window.history.replaceState(null, '', '/acme/awesome-zh');
    document.body.innerHTML = `
      <main>
        <div class="gh-header-title"><h1><bdi class="js-issue-title">问题追踪：构建脚本报错</bdi></h1></div>
        <article class="markdown-body">
          <h1 id="zh-h1">快速开始指南</h1>
          <p id="zh-code-p">使用 <code>npm install chatgloss</code> 来安装依赖并运行项目。</p>
          <pre id="raw-pre"><code>git clone https://github.com/acme/awesome-zh</code></pre>
          <ul>
            <li id="outer-li">主要功能<ul id="nested-ul"><li id="inner-li">支持代码高亮与表格保护</li></ul></li>
          </ul>
          <p id="zh-kbd-p">请按 <kbd>Ctrl</kbd>+<kbd>K</kbd> 打开命令面板。</p>
          <p id="en-para">This tool translates documentation cleanly without touching code.</p>
          <p id="ru-comment">Привет мир! Это комментарий на русском языке.</p>
          <details id="closed-det">
            <summary id="det-sum">点击展开高级配置</summary>
            <p id="det-body">这里是默认折叠的高级设置说明。</p>
          </details>
        </article>
      </main>
    `;
    document.dispatchEvent(new Event('turbo:load'));
    await new Promise((r) => setTimeout(r, 50));

    const pillHost = document.getElementById('tgtr-chat-pill')!;
    const wrap = pillHost.shadowRoot!.querySelector<HTMLElement>('.wrap')!;
    expect(wrap.getAttribute('data-hidden')).toBe('false');
    expect(pillHost.shadowRoot!.querySelector('.brand')?.textContent).toBe('CG · GitHub');
    // Default opt-in: still in Original until user enables ID
    expect(runtimeCalls.filter((c) => c.type === 'TRANSLATE_REQUEST')).toHaveLength(0);

    // User enables non-latin mode and selects ID from pill
    expect((await getGlobalSettings()).githubFeedAutoMode).toBe('all-foreign');
    await saveGlobalSettings({ githubFeedAutoMode: 'non-latin' });
    await controller.setFeedTargetLang('id');
    await new Promise((r) => setTimeout(r, 80));

    expect(document.getElementById('zh-h1')?.textContent).toContain('Panduan Memulai Cepat');
    expect(document.getElementById('zh-code-p')?.querySelector('code')?.textContent).toBe('npm install chatgloss');
    expect(document.getElementById('raw-pre')?.textContent).toBe('git clone https://github.com/acme/awesome-zh');
    expect(document.getElementById('zh-kbd-p')?.querySelector('kbd')?.textContent).toBe('Ctrl');
    expect(document.getElementById('ru-comment')?.textContent).toContain('Halo dunia!');

    // Nested <li> badge must be placed BEFORE the nested <ul>, not after it
    const outerLi = document.getElementById('outer-li')!;
    expect(outerLi.textContent).toContain('Fitur Utama');
    const badgeEl = Array.from(outerLi.children).find((c) => c.classList.contains('tgtr-badge'));
    const nestedUl = document.getElementById('nested-ul')!;
    expect(badgeEl).toBeTruthy();
    expect(Boolean(badgeEl!.compareDocumentPosition(nestedUl) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);

    // English paragraph in non-latin mode is skipped WITH ZERO inline button spam
    const enPara = document.getElementById('en-para')!;
    expect(enPara.textContent).toBe('This tool translates documentation cleanly without touching code.');
    expect(enPara.nextElementSibling?.classList.contains('tgtr-x-translate-wrap')).toBe(false);

    // Opening <details> translates previously collapsed content automatically
    const closedDet = document.getElementById('closed-det')!;
    closedDet.setAttribute('open', '');
    closedDet.dispatchEvent(new Event('toggle'));
    await new Promise((r) => setTimeout(r, 80));
    expect(document.getElementById('det-body')?.textContent).toContain(
      'Ini adalah penjelasan pengaturan lanjutan yang tersembunyi.',
    );

    // Switching back to Original restores DOM cleanly
    await controller.setFeedTargetLang('off');
    expect(document.getElementById('zh-h1')?.textContent).toBe('快速开始指南');
    expect(document.getElementById('zh-code-p')?.textContent).toBe(
      '使用 npm install chatgloss 来安装依赖并运行项目。',
    );
  });

  it('translates English README in all-foreign mode, shows one bar per .markdown-body in manual mode, and handles Smart Catch-up & textarea input translation', async () => {
    window.history.replaceState(null, '', '/acme/awesome-en/issues/1');

    // Create long README (80 paragraphs) + Issue comment textarea
    const longParagraphs = Array.from({ length: 80 }, (_, idx) => {
      if (idx === 0) return '<p id="top-p">Install dependencies and run tests before opening a pull request.</p>';
      if (idx === 79) return '<p id="footer-p">MIT License footer paragraph at the very end.</p>';
      return `<p>Section ${idx}: Documentation item number ${idx} explaining module usage.</p>`;
    }).join('\n');

    document.body.innerHTML = `
      <main>
        <article class="markdown-body" id="readme-md">
          ${longParagraphs}
        </article>
        <textarea name="comment[body]" id="gh-comment-box">Halo bang, ini saya ketik pakai bahasa Indonesia</textarea>
      </main>
    `;

    // 1. all-foreign mode translates English docs
    await saveGlobalSettings({
      githubFeedEnabled: true,
      githubFeedTargetLang: 'id',
      githubFeedAutoMode: 'all-foreign',
    });
    controller = new XFeedController(new GitHubAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 80));

    expect(document.getElementById('top-p')?.textContent).toContain(
      'Pasang dependensi dan jalankan pengujian sebelum membuka pull request.',
    );

    // 2. Smart Catch-up slices from the TOP of README (not footer)
    await controller.runSmartCatchup({ lang: 'id' });
    const catchupReq = runtimeCalls.find((c): c is AiAssistRequestMessage => c.type === 'AI_ASSIST_REQUEST');
    expect(catchupReq).toBeDefined();
    expect(catchupReq!.messages![0]).toContain('Install dependencies and run tests');
    expect(catchupReq!.messages!.join('\n')).not.toContain('MIT License footer paragraph');

    // 3. manual mode puts ONE translate bar at top of .markdown-body and restores on Off
    await saveGlobalSettings({
      githubFeedEnabled: true,
      githubFeedTargetLang: 'id',
      githubFeedAutoMode: 'manual',
    });
    await new Promise((r) => setTimeout(r, 80));

    const manualBars = document.querySelectorAll('.tgtr-gh-manual-bar');
    expect(manualBars).toHaveLength(1);
    const manualBtn = manualBars[0]!.querySelector<HTMLButtonElement>('.tgtr-x-translate-btn')!;
    manualBtn.click();
    await new Promise((r) => setTimeout(r, 80));

    expect(document.querySelectorAll('.tgtr-gh-manual-bar')).toHaveLength(0);
    expect(document.getElementById('top-p')?.textContent).toContain(
      'Pasang dependensi dan jalankan pengujian sebelum membuka pull request.',
    );

    // 4. Textarea compose translation + undo
    const textarea = document.getElementById('gh-comment-box') as HTMLTextAreaElement;
    let sawInput = false;
    let sawChange = false;
    textarea.addEventListener('input', () => {
      sawInput = true;
    });
    textarea.addEventListener('change', () => {
      sawChange = true;
    });
    textarea.focus();
    await controller.translateActiveInputBox('en');
    expect(textarea.value).toBe('Hello bro, I typed this in Indonesian');
    expect(readComposeText(textarea)).toBe('Hello bro, I typed this in Indonesian');
    expect(sawInput).toBe(true);
    expect(sawChange).toBe(true);

    // Direct writeComposeTextSafely undo verification
    await writeComposeTextSafely(textarea, 'Halo bang, ini saya ketik pakai bahasa Indonesia');
    expect(textarea.value).toBe('Halo bang, ini saya ketik pakai bahasa Indonesia');
  });

  it('skips [data-tgtr-owned="true"] nodes in GitHubAdapter and stops scanning cleanly on Extension context invalidated', async () => {
    window.history.replaceState(null, '', '/acme/reloaded-repo');
    document.body.innerHTML = `
      <main>
        <article class="markdown-body">
          <p id="p1">First paragraph that hits invalidated runtime context.</p>
          <p id="p2">Second paragraph added later should not invoke runtime.</p>
        </article>
      </main>
    `;

    // 1. GitHubAdapter ignores owned overlays inside .markdown-body
    const p1 = document.getElementById('p1')!;
    renderErrorState(p1, 'h-gh', 'Translation failed', () => {});
    const ownedErrorSpan = p1.querySelector<HTMLElement>('.tgtr-error > span:not(.tgtr-error-icon)')!;
    expect(extractCleanMessageText(ownedErrorSpan)).toBe('');
    const extracted = new GitHubAdapter().extractFeedItems(document);
    expect(extracted.every((item) => !item.textContainer.closest('[data-tgtr-owned="true"]'))).toBe(true);
    p1.querySelector('[data-tgtr-owned="true"]')?.remove();

    // 2. Mock sendMessage rejecting with Chrome's "Extension context invalidated."
    let sendCalls = 0;
    const baseSync = createInMemoryStorageArea();
    const baseLocal = createInMemoryStorageArea();
    setBrowserApiForTests({
      storageSync: baseSync,
      storageLocal: baseLocal,
      onStorageChanged: () => () => {},
      sendMessage: (async () => {
        sendCalls++;
        throw new Error('Extension context invalidated.');
      }) as BrowserApiLike['sendMessage'],
      sendTabMessage: async () => undefined as never,
      queryActiveTab: async () => null,
      queryTelegramTabs: async () => [],
      openOptionsPage: async () => {},
      requestOriginPermission: async () => true,
    });

    await saveGlobalSettings({
      githubFeedEnabled: true,
      githubFeedTargetLang: 'id',
      githubFeedAutoMode: 'all-foreign',
    });

    controller = new XFeedController(new GitHubAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 80));

    expect(sendCalls).toBeGreaterThanOrEqual(1);
    const errBar = p1.querySelector('.tgtr-error');
    expect(errBar).not.toBeNull();
    expect(errBar!.textContent).toContain('Extension was reloaded. Refresh this tab.');
    // Reloaded-tab notice renders without a futile Retry button
    expect(errBar!.querySelector('.tgtr-inline-btn')).toBeNull();

    // Further DOM additions do NOT trigger more TRANSLATE_REQUEST calls
    const callsAfterInvalidation = sendCalls;
    const extraP = document.createElement('p');
    extraP.textContent = 'Third paragraph appended after context invalidation.';
    document.querySelector('.markdown-body')!.appendChild(extraP);
    await new Promise((r) => setTimeout(r, 120));
    expect(sendCalls).toBe(callsAfterInvalidation);
  });
});
