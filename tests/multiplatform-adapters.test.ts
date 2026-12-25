import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveSiteAdapter } from '../src/content/adapters';
import { DiscordWebAdapter } from '../src/content/adapters/discord-web';
import { extractCleanMessageText } from '../src/content/adapters/sanitize';
import { ThreadsAdapter } from '../src/content/adapters/threads';
import { WhatsAppWebAdapter } from '../src/content/adapters/whatsapp-web';
import { XTwitterAdapter } from '../src/content/adapters/x-twitter';
import { renderErrorState } from '../src/content/replacer';
import {
  ComposeTextObserver,
  computeVisibleAnchorRect,
  InputTranslatorOverlay,
  readComposeText,
  writeComposeTextSafely,
} from '../src/content/input-translator';
import { TranslationCache } from '../src/content/cache';
import { XFeedController } from '../src/content/x-feed';
import { setBrowserApiForTests, type BrowserApiLike } from '../src/shared/browser-api';
import { createInMemoryStorageArea, saveGlobalSettings } from '../src/shared/storage';
import type { TranslateRequestMessage, TranslateResponseMessage } from '../src/shared/types';

describe('Multi-platform adapters (X, Discord, WhatsApp)', () => {
  let xController: XFeedController | null = null;
  let storageListeners: Array<(changes: Record<string, { newValue?: unknown }>, area: string) => void>;
  let sendMessageSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    document.body.innerHTML = '';
    document.documentElement.className = 'theme-dark';
    storageListeners = [];

    const baseSync = createInMemoryStorageArea();
    const baseLocal = createInMemoryStorageArea();
    const emit = (items: Record<string, unknown>, area: string) => {
      const changes: Record<string, { newValue?: unknown }> = {};
      for (const [k, v] of Object.entries(items)) changes[k] = { newValue: v };
      for (const l of [...storageListeners]) l(changes, area);
    };

    sendMessageSpy = vi.fn(async (raw: unknown): Promise<TranslateResponseMessage> => {
      const req = raw as TranslateRequestMessage;
      if (req.text.includes('今天打得不错')) {
        return {
          ok: true,
          translatedText: '⟦0⟧ Bermain sangat bagus hari ini',
          detectedSourceLang: 'zh',
          provider: 'google-free',
        };
      }
      if (req.text.includes('What a comeback')) {
        return {
          ok: true,
          translatedText: 'Luar biasa comeback ini!',
          detectedSourceLang: 'en',
          provider: 'google-free',
        };
      }
      if (req.text.includes('Dedic got pissed')) {
        return {
          ok: true,
          translatedText: 'Dedic kesal karena manajer mencadangkannya untuk laga derbi.',
          detectedSourceLang: 'en',
          provider: 'google-free',
        };
      }
      if (req.text.includes('Photo modal caption')) {
        return {
          ok: true,
          translatedText: 'Keterangan foto dari modal',
          detectedSourceLang: 'en',
          provider: 'google-free',
        };
      }
      if (req.text.includes('变成啥了')) {
        return {
          ok: true,
          translatedText: 'Jadi gimana tuh',
          detectedSourceLang: 'zh',
          provider: 'google-free',
        };
      }
      if (req.text.includes('为啥啊，好奇怪')) {
        return {
          ok: true,
          translatedText: 'Kenapa ya, aneh banget, udah beberapa orang yang bilang',
          detectedSourceLang: 'zh',
          provider: 'google-free',
        };
      }
      if (req.text.includes('4 Cards. 1 Screen.')) {
        return {
          ok: true,
          translatedText: '4 Kartu. 1 Layar. Bandingkan tiap statistik dan temukan pilihan terbaikmu di eFHUB™',
          detectedSourceLang: 'en',
          provider: 'google-free',
        };
      }
      if (req.text.includes('Big news for Neon!')) {
        return {
          ok: true,
          translatedText:
            'Berita besar untuk Neon! Google menaikkan semua batas rate limit Gemini API hingga tiga kali lipat hari ini.',
          detectedSourceLang: 'en',
          provider: 'google-free',
        };
      }
      if (req.text.includes('Meanwhile OpenAI and Anthropic')) {
        return {
          ok: true,
          translatedText:
            'Sementara itu OpenAI dan Anthropic sibuk memperketat kuota dan mengunci pengguna berbayar dari paket mereka sendiri.',
          detectedSourceLang: 'en',
          provider: 'google-free',
        };
      }
      if (req.text.includes('yah mandi wajib lagi')) {
        return {
          ok: true,
          translatedText:
            req.targetLang === 'ja' ? 'また沐浴しなきゃ' : 'oh gotta take a ritual bath again',
          detectedSourceLang: 'id',
          provider: 'google-free',
        };
      }
      if (req.text.includes('沒比較沒傷害')) {
        return {
          ok: true,
          translatedText: 'Tidak ada perbandingan, tidak ada rasa sakit!!',
          detectedSourceLang: 'zh-TW',
          provider: 'google-free',
        };
      }
      if (req.text.includes('はい、またシャワーは必須です')) {
        return {
          ok: true,
          translatedText: 'Ya, mandi wajib lagi',
          detectedSourceLang: 'ja',
          provider: 'google-free',
        };
      }
      if (req.text.includes('Oui, la douche est à nouveau obligatoire')) {
        return {
          ok: true,
          translatedText: 'Ya, mandi lagi memang wajib',
          detectedSourceLang: 'fr',
          provider: 'google-free',
        };
      }
      if (req.text.includes('الاستحمام إلزامي')) {
        return {
          ok: true,
          translatedText: 'Ya, mandi itu wajib lagi',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('再次强制淋浴')) {
        return {
          ok: true,
          translatedText: 'Ya, wajib mandi lagi',
          detectedSourceLang: 'zh-CN',
          provider: 'google-free',
        };
      }
      if (req.text.includes('OK, take a shower again')) {
        return {
          ok: true,
          translatedText: 'Oke, mandi lagi sana',
          detectedSourceLang: 'en',
          provider: 'google-free',
        };
      }
      if (req.text.includes('Meet you at the station')) {
        return {
          ok: true,
          translatedText: 'Ketemu kamu di stasiun',
          detectedSourceLang: 'en',
          provider: 'google-free',
        };
      }
      if (req.text.includes('Ide bisnis yang bagus ini')) {
        return {
          ok: true,
          translatedText: req.text.includes('⟦0⟧')
            ? '⟦0⟧ What a great business idea, wiping magic tissues\n⟦1⟧ earns money\n⟦2⟧ In this economy 😂 🤣'
            : 'What a great business idea, wiping magic tissues earns money in this economy 😂 🤣',
          detectedSourceLang: 'id',
          provider: 'google-free',
        };
      }
      if (req.text.includes('Onty uda 26thn')) {
        return {
          ok: true,
          translatedText: 'Auntie is already 26 years old kiddo!!!',
          detectedSourceLang: 'id',
          provider: 'google-free',
        };
      }
      return {
        ok: true,
        translatedText: req.text,
        detectedSourceLang: 'id',
        provider: 'google-free',
      };
    });

    const fakeApi: BrowserApiLike = {
      storageSync: {
        ...baseSync,
        async set(items) {
          await baseSync.set(items);
          emit(items, 'sync');
        },
      },
      storageLocal: {
        ...baseLocal,
        async set(items) {
          await baseLocal.set(items);
          emit(items, 'local');
        },
      },
      onStorageChanged(listener) {
        storageListeners.push(listener);
        return () => {
          storageListeners = storageListeners.filter((l) => l !== listener);
        };
      },
      sendMessage: sendMessageSpy as BrowserApiLike['sendMessage'],
      sendTabMessage: async () => undefined as never,
      queryActiveTab: async () => null,
      queryTelegramTabs: async () => [],
      openOptionsPage: async () => {},
      requestOriginPermission: async () => true,
    };
    setBrowserApiForTests(fakeApi);
  });

  afterEach(() => {
    xController?.destroy();
    xController = null;
    setBrowserApiForTests(null);
  });

  it('resolves adapters by site URL accurately', () => {
    expect(resolveSiteAdapter(new URL('https://x.com/home'))?.id).toBe('x-twitter');
    expect(resolveSiteAdapter(new URL('https://twitter.com/fcbarcelona'))?.id).toBe('x-twitter');
    expect(resolveSiteAdapter(new URL('https://threads.com/'))?.id).toBe('threads-web');
    expect(resolveSiteAdapter(new URL('https://www.threads.com/@realtornikeo/post/DUn8K2k'))?.id).toBe('threads-web');
    expect(resolveSiteAdapter(new URL('https://www.threads.net/@fcbarcelona'))?.id).toBe('threads-web');
    expect(resolveSiteAdapter(new URL('https://discord.com/channels/111/222'))?.id).toBe('discord-web');
    expect(resolveSiteAdapter(new URL('https://web.whatsapp.com/'))?.id).toBe('whatsapp-web');
    expect(resolveSiteAdapter(new URL('https://web.telegram.org/k/'))?.id).toBe('telegram-web-k');
  });

  it('XFeedController auto-translates non-Latin tweets, shows inline button for Latin foreign tweets, skips Indo tweets, and restores on Off', async () => {
    document.body.innerHTML = `
      <main>
        <div aria-label="Timeline: Home">
          <article data-testid="tweet">
            <a href="/user/status/1001">time</a>
            <div data-testid="tweetText" lang="zh"><a href="/barca">@Barca</a> 今天打得不错</div>
          </article>
          <article data-testid="tweet">
            <a href="/user/status/1002">time</a>
            <div data-testid="tweetText" lang="en">What a comeback from the squad tonight!</div>
          </article>
          <article data-testid="tweet">
            <a href="/user/status/1003">time</a>
            <div data-testid="tweetText" lang="in">Gacor banget mainnya malam ini bree</div>
          </article>
        </div>
      </main>
    `;

    await saveGlobalSettings({ xFeedEnabled: true, xFeedTargetLang: 'id', xFeedAutoMode: 'non-latin' });
    xController = new XFeedController(new XTwitterAdapter());
    await xController.start();
    await new Promise((r) => setTimeout(r, 80));

    const tweets = document.querySelectorAll<HTMLElement>('[data-testid="tweetText"]');
    // Chinese tweet auto-translated preserving @Barca handle
    expect(tweets[0]!.textContent).toContain('@Barca');
    expect(tweets[0]!.textContent).toContain('Bermain sangat bagus hari ini');

    // English tweet in non-latin mode shows subtle inline button instead of auto-translating
    expect(tweets[1]!.textContent).toBe('What a comeback from the squad tonight!');
    const inlineBtn = tweets[1]!.nextElementSibling?.querySelector<HTMLButtonElement>('.tgtr-x-translate-btn');
    expect(inlineBtn?.textContent).toBe('Translate (CG)');

    // Clicking inline button translates English tweet in-place
    inlineBtn!.click();
    await new Promise((r) => setTimeout(r, 60));
    expect(tweets[1]!.textContent).toContain('Luar biasa comeback ini!');

    // Indonesian tweet skipped with zero button & zero translation
    expect(tweets[2]!.nextElementSibling).toBeNull();
    expect(tweets[2]!.textContent).toBe('Gacor banget mainnya malam ini bree');

    // Floating pill displays CG · X
    const pillShadow = document.getElementById('tgtr-chat-pill')!.shadowRoot!;
    expect(pillShadow.querySelector('.brand')?.textContent).toContain('CG');

    // Flipping X Feed to 'off' restores original tweet text and removes inline wraps
    await xController.setFeedTargetLang('off');
    await new Promise((r) => setTimeout(r, 40));
    expect(tweets[0]!.textContent).toContain('今天打得不错');
    expect(tweets[1]!.textContent).toBe('What a comeback from the squad tonight!');
    expect(document.querySelector('.tgtr-x-translate-wrap')).toBeNull();
  });

  it('DiscordWebAdapter extracts messages, reply quotes, channel keys, and Slate compose safely', async () => {
    const adapter = new DiscordWebAdapter();
    Object.defineProperty(window, 'location', {
      value: new URL('https://discord.com/channels/987654321/123456789'),
      configurable: true,
    });

    document.body.innerHTML = `
      <main>
        <header><h1>general-chat</h1></header>
        <ol data-list-id="chat-messages" aria-label="general-chat">
          <li id="chat-messages-101">
            <div id="message-reply-context-101">
              <div id="message-content-100">Original quoted line</div>
            </div>
            <div id="message-content-101">
              <span>Match kicks off soon<span class="edited-123">(edited)</span></span>
            </div>
          </li>
        </ol>
        <div role="textbox" contenteditable="true" data-slate-editor="true">halo</div>
      </main>
    `;

    expect(adapter.hasOpenChatPanel()).toBe(true);
    expect(adapter.getActiveChatKey()).toBe('discord:channels/987654321/123456789');
    expect(adapter.getActiveChatTitle()).toBe('general-chat');

    const msgs = adapter.findMessages(document);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]!.plainText).toBe('Match kicks off soon');

    const quotes = adapter.findReplyQuotes(document);
    expect(quotes).toHaveLength(1);
    expect(quotes[0]!.plainText).toBe('Original quoted line');

    const slate = adapter.getComposeInputElement()!;
    expect(slate.getAttribute('data-slate-editor')).toBe('true');
    await writeComposeTextSafely(slate, 'translated draft');
    expect(slate.textContent).toBe('translated draft');
  });

  it('WhatsAppWebAdapter extracts JID chatKey, messages, reply quotes, Lexical compose, and reports closed when #main absent', () => {
    const adapter = new WhatsAppWebAdapter();
    expect(adapter.hasOpenChatPanel()).toBe(false);
    expect(adapter.getActiveChatKey()).toBeNull();

    document.body.className = 'dark';
    document.body.innerHTML = `
      <div id="main">
        <header><span title="Barca Indo Group" dir="auto">Barca Indo Group</span></header>
        <div role="application">
          <div data-id="false_120363999888@g.us_3EB0ABC123">
            <div data-testid="quoted-message">
              <span class="quoted-mention">Old quoted message</span>
            </div>
            <span class="selectable-text copyable-text">Tonight at 21:00!<span data-testid="msg-meta">20:55</span></span>
          </div>
        </div>
        <footer>
          <div role="textbox" contenteditable="true" data-lexical-editor="true">tes</div>
        </footer>
      </div>
    `;

    expect(adapter.hasOpenChatPanel()).toBe(true);
    expect(adapter.isDarkTheme()).toBe(true);
    expect(adapter.getActiveChatKey()).toBe('whatsapp:120363999888@g.us');
    expect(adapter.getActiveChatTitle()).toBe('Barca Indo Group');

    const msgs = adapter.findMessages(document);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]!.plainText).toBe('Tonight at 21:00!');

    const quotes = adapter.findReplyQuotes(document);
    expect(quotes).toHaveLength(1);
    expect(quotes[0]!.plainText).toBe('Old quoted message');
    expect(adapter.getComposeInputElement()?.getAttribute('data-lexical-editor')).toBe('true');
  });

  it('handles localized Indonesian X status pages, ignores trending sidebar, translates dialog tweets, and defaults to all-foreign', async () => {
    document.body.innerHTML = `
      <main>
        <div data-testid="primaryColumn">
          <div aria-label="Linimasa: Percakapan">
            <article data-testid="tweet">
              <a href="/TrollFootball/status/2129592343728984278">22.02</a>
              <div data-testid="tweetText" lang="en">Dedic got pissed that the manager benched him for the derby.</div>
            </article>
            <article data-testid="tweet">
              <a href="/indo_reply/status/2129592999999999999">22.05</a>
              <div data-testid="tweetText" lang="in">Wkwk pantesan kesel banget bang</div>
            </article>
          </div>
        </div>
        <div data-testid="sidebarColumn">
          <section aria-label="Timeline: Trending now">
            <article data-testid="tweet">
              <div data-testid="tweetText" lang="en">Sidebar trend must never be translated</div>
            </article>
          </section>
        </div>
      </main>
      <div role="dialog">
        <article role="article">
          <a href="/TrollFootball/status/2129592343728984278/photo/1">img</a>
          <div data-testid="tweetText" lang="en">Photo modal caption</div>
        </article>
      </div>
    `;

    // Default global settings: xFeedEnabled=true, xFeedTargetLang='id', xFeedAutoMode='all-foreign'
    await saveGlobalSettings({ xFeedEnabled: true, xFeedTargetLang: 'id' });
    xController = new XFeedController(new XTwitterAdapter());
    await xController.start();
    await new Promise((r) => setTimeout(r, 80));

    const tweets = document.querySelectorAll<HTMLElement>('[data-testid="tweetText"]');
    expect(tweets[0]!.textContent).toContain('Dedic kesal karena manajer mencadangkannya untuk laga derbi.');
    expect(tweets[1]!.textContent).toBe('Wkwk pantesan kesel banget bang');
    expect(tweets[2]!.textContent).toBe('Sidebar trend must never be translated');
    expect(tweets[3]!.textContent).toContain('Keterangan foto dari modal');
  });

  it('extracts WhatsApp nested [data-pre-plain-text] text cleanly and detects Discord theme-midnight', () => {
    const waAdapter = new WhatsAppWebAdapter();
    document.body.className = 'dark';
    document.body.innerHTML = `
      <div id="main">
        <header><span title="Real WA Group" dir="auto">Real WA Group</span></header>
        <div role="application">
          <div data-id="false_120363999888@g.us_3EB0REAL">
            <div class="message-in">
              <div class="copyable-text" data-pre-plain-text="[20:55, 12/6/2026] User: ">
                <span class="selectable-text">Hello from real WA DOM</span>
              </div>
              <span data-testid="msg-meta">20:55</span>
            </div>
          </div>
        </div>
        <footer>
          <div class="copyable-text" contenteditable="true">Ketik pesan</div>
        </footer>
      </div>
    `;
    const waMsgs = waAdapter.findMessages(document);
    expect(waMsgs).toHaveLength(1);
    expect(waMsgs[0]!.plainText).toBe('Hello from real WA DOM');
    expect(waAdapter.getComposeInputElement()?.classList.contains('copyable-text')).toBe(true);

    const discordAdapter = new DiscordWebAdapter();
    document.documentElement.className = 'theme-midnight';
    document.body.innerHTML = `
      <main>
        <header><h1>matchday</h1></header>
        <ol data-list-id="chat-messages">
          <div role="article" id="chat-messages-501">
            <div class="contents_abc">
              <div class="messageContent_xyz123">Goals galore in the second half!</div>
            </div>
          </div>
        </ol>
      </main>
    `;
    expect(discordAdapter.isDarkTheme()).toBe(true);
    const discordMsgs = discordAdapter.findMessages(document);
    expect(discordMsgs).toHaveLength(1);
    expect(discordMsgs[0]!.plainText).toBe('Goals galore in the second half!');
  });

  it('extracts and translates 2026 XDS zero-data-testid tweets (dir=auto, [lang], and non-article status cards) while skipping chrome and sidebar', async () => {
    document.body.innerHTML = `
      <header role="banner">
        <nav><span>Beranda</span><span>Obrolan</span><span>Grok</span></nav>
      </header>
      <main>
        <div>
          <article>
            <div>
              <a href="/zhuxufng154415"><span>BanXian</span><span>@zhuxufng154415</span></a>
              <a href="/zhuxufng154415/status/2001"><time>1j</time></a>
            </div>
            <div>Diterjemahkan dari Tionghoa Tampilkan yang asli</div>
            <div dir="auto">Koreksi, sepertinya bukan 0 dolar untuk mengaktifkan ultra20x, aku nggak teliti.</div>
            <div role="group"><button>34</button><button>56</button></div>
          </article>

          <article>
            <div>
              <a href="/zhuxufng154415"><span>BanXian</span><span>@zhuxufng154415</span></a>
              <a href="/zhuxufng154415/status/2002"><time>19mnt</time></a>
            </div>
            <div>Membalas <a href="/baoxiaohanly">@baoxiaohanly</a></div>
            <div dir="auto" id="tw2-body">变成啥了</div>
            <div role="group"><button>4</button></div>
          </article>

          <article>
            <div>
              <a href="/zhuxufng154415"><span>BanXian</span><span>@zhuxufng154415</span></a>
              <a href="/zhuxufng154415/status/2003"><time>14mnt</time></a>
            </div>
            <div lang="zh" id="tw3-body">为啥啊，好奇怪，好几个人说了</div>
            <div role="group"><button>156</button></div>
          </article>

          <div id="xds-non-article-card">
            <div>
              <a href="/eFHUBx"><span>eFHUB</span><span>@eFHUBx</span></a>
              <a href="/eFHUBx/status/2004"><time>21mnt</time></a>
            </div>
            <div dir="auto" id="tw4-body">4 Cards. 1 Screen. Compare every stat and find your best pick with eFHUB™</div>
            <div role="group"><button>12</button></div>
          </div>
        </div>
        <aside aria-label="Sidebar">
          <div>Sedang hangat dibicarakan</div>
          <div><span dir="auto">海老豹666</span><span>@hailaobao666</span><button>Ikuti</button></div>
        </aside>
      </main>
    `;

    await saveGlobalSettings({ xFeedEnabled: true, xFeedTargetLang: 'id', xFeedAutoMode: 'all-foreign' });
    xController = new XFeedController(new XTwitterAdapter());
    await xController.start();
    await new Promise((r) => setTimeout(r, 100));

    expect(document.getElementById('tw2-body')!.textContent).toContain('Jadi gimana tuh');
    expect(document.getElementById('tw3-body')!.textContent).toContain('Kenapa ya, aneh banget');
    expect(document.getElementById('tw4-body')!.textContent).toContain('4 Kartu. 1 Layar.');

    // Navigation, author name, reply boilerplate, Indonesian body, and sidebar remain untouched.
    expect(document.querySelector('aside')!.textContent).toContain('海老豹666');
    expect(document.body.textContent).toContain('BanXian');
    expect(document.body.textContent).toContain('Membalas @baoxiaohanly');
    expect(document.body.textContent).toContain('Koreksi, sepertinya bukan 0 dolar');

    const diag = document.documentElement.getAttribute('data-chatgloss-diag') ?? '';
    expect(diag).toContain('ok=3');
    expect(diag).toContain('t=0/1/');
  });

  it('ThreadsAdapter + SocialFeedController translates foreign Threads posts, preserves Terjemahkan & 1/2 metadata, skips Indo posts and right sidebar bios, and restores on Off', async () => {
    document.documentElement.className = '__fb-dark-mode';
    document.body.innerHTML = `
      <nav aria-label="Primary navigation">
        <a href="/">Untuk Anda</a>
        <a href="/messages">Pesan</a>
        <a href="/activity">Aktivitas</a>
      </nav>
      <main>
        <div role="textbox" contenteditable="true" data-lexical-editor="true">Apa yang baru?</div>
        <div id="threads-feed-column">
          <div data-pressable-container="true" id="th-card-1">
            <div>
              <a href="/@realtornikeo">realtornikeo</a>
              <a href="/search?q=AI+Threads">AI Threads</a>
              <a href="/@realtornikeo/post/DUn8K2k"><time>7 jam</time></a>
            </div>
            <div dir="auto" id="th1-p1">Big news for Neon! Google is tripling all Gemini API rate limits today.</div>
            <div dir="auto" id="th1-p2">Meanwhile OpenAI and Anthropic are busy tightening quotas and locking paying users out of their own plans. <span role="button">Terjemahkan</span> <span>1/2</span></div>
            <div><button>49</button><button>8</button><button>3</button></div>
          </div>

          <div data-pressable-container="true" id="th-card-2">
            <div>
              <a href="/@ilhambagasaputra">ilhambagasaputra</a>
              <a href="/@ilhambagasaputra/post/DUn8L9x"><time>4 jam</time></a>
            </div>
            <div dir="auto" id="th2-p1">kelakuan user efootball: tiap ada event cuma nyelesain challenge 1 buat ngambil koin doang <span role="button">Terjemahkan</span></div>
            <div><button>2</button></div>
          </div>
        </div>
        <div id="threads-right-suggestions">
          <div id="suggest-androiddev">
            <a href="/@androiddev">androiddev</a>
            <div dir="auto">Sharing the latest news, best practices, video demonstrations, tutorials and more!</div>
            <span>13,1 rb pengikut</span>
            <button>Ikuti</button>
          </div>
          <div id="suggest-gr8rstudio">
            <a href="/@gr8rstudio">gr8rstudio</a>
            <div dir="auto">We fix the product moments costing AI SaaS founders growth Activation.</div>
            <span>515 pengikut</span>
            <button>Ikuti</button>
          </div>
        </div>
      </main>
    `;

    const adapter = new ThreadsAdapter();
    expect(adapter.isDarkTheme()).toBe(true);
    expect(adapter.getComposeInputElement()?.getAttribute('data-lexical-editor')).toBe('true');

    await saveGlobalSettings({
      threadsFeedEnabled: true,
      threadsFeedTargetLang: 'id',
      threadsFeedAutoMode: 'all-foreign',
    });

    xController = new XFeedController(adapter);
    await xController.start();
    await new Promise((r) => setTimeout(r, 100));

    const p1 = document.getElementById('th1-p1')!;
    const p2 = document.getElementById('th1-p2')!;
    const indo = document.getElementById('th2-p1')!;
    const rightSidebar = document.getElementById('threads-right-suggestions')!;

    expect(p1.textContent).toContain('Berita besar untuk Neon!');
    expect(p2.textContent).toContain('Sementara itu OpenAI dan Anthropic');
    expect(p2.querySelector('[role="button"]')?.textContent).toBe('Terjemahkan');
    expect(p2.textContent).toContain('1/2');
    expect(indo.textContent).toContain('kelakuan user efootball');
    expect(rightSidebar.textContent).toContain('Sharing the latest news, best practices');
    expect(rightSidebar.textContent).toContain('We fix the product moments');

    const pillShadow = document.getElementById('tgtr-chat-pill')!.shadowRoot!;
    expect(pillShadow.querySelector('.brand')?.textContent).toContain('CG · Threads');

    const diag = document.documentElement.getAttribute('data-chatgloss-diag') ?? '';
    expect(diag).toContain('site=threads');
    expect(diag).toContain('ok=2');

    await xController.setFeedTargetLang('off');
    await new Promise((r) => setTimeout(r, 40));
    expect(p1.textContent).toContain('Big news for Neon!');
    expect(p2.textContent).toContain('Meanwhile OpenAI and Anthropic');
  });

  it('starts both X and Threads feeds in Asli (off) by default, runs Smart Catch-up in id first, and toggles ID <-> EN with snapshot cache', async () => {
    document.body.innerHTML = `
      <main>
        <div data-testid="primaryColumn">
          <div aria-label="Timeline: Home">
            <article data-testid="tweet">
              <a href="/user/status/9001">1h</a>
              <div data-testid="tweetText" lang="en" id="x-default-text">This X post must stay original by default</div>
            </article>
          </div>
        </div>
      </main>
    `;

    xController = new XFeedController(new XTwitterAdapter());
    await xController.start();
    await new Promise((r) => setTimeout(r, 60));

    expect(xController.getActiveChatState().targetLang).toBe('off');
    expect(document.getElementById('x-default-text')!.textContent).toBe('This X post must stay original by default');
    expect(sendMessageSpy).not.toHaveBeenCalled();
    xController.destroy();
    xController = null;

    document.body.innerHTML = `
      <main>
        <div data-pressable-container="true">
          <a href="/@u/post/9002"><time>2h</time></a>
          <div dir="auto" id="threads-default-text">Threads post stays original until user turns ID or EN on</div>
        </div>
      </main>
    `;

    let catchupCalls = 0;
    sendMessageSpy.mockImplementation(async (raw: unknown) => {
      const msg = raw as { type?: string; targetLang?: string };
      if (msg.type === 'AI_ASSIST_REQUEST') {
        catchupCalls++;
        return msg.targetLang === 'en'
          ? {
              ok: true,
              mode: 'catchup',
              provider: 'gemini',
              text: 'English catch-up summary.',
              bullets: ['English highlight'],
              sentiment: 'Informative',
            }
          : {
              ok: true,
              mode: 'catchup',
              provider: 'gemini',
              text: 'Ringkasan Bahasa Indonesia.',
              bullets: ['Poin penting'],
              sentiment: 'Santai & informatif',
            };
      }
      return {
        ok: true,
        translatedText: 'unexpected',
        detectedSourceLang: 'en',
        provider: 'google-free',
      };
    });

    xController = new XFeedController(new ThreadsAdapter());
    await xController.start();
    await new Promise((r) => setTimeout(r, 60));

    expect(xController.getActiveChatState().targetLang).toBe('off');
    expect(document.getElementById('threads-default-text')!.textContent).toBe(
      'Threads post stays original until user turns ID or EN on',
    );

    const pillShadow = document.getElementById('tgtr-chat-pill')!.shadowRoot!;
    expect(pillShadow.querySelector('.seg .btn[aria-pressed="true"]')?.textContent).toBe('Original');

    await xController.runSmartCatchup();
    const catchupShadow = document.getElementById('tgtr-catchup-panel')!.shadowRoot!;
    expect(catchupCalls).toBe(1);
    expect(catchupShadow.textContent).toContain('English catch-up summary.');
    expect(catchupShadow.querySelector('.lang-btn[data-lang="en"]')?.getAttribute('aria-pressed')).toBe('true');

    catchupShadow.querySelector<HTMLButtonElement>('.lang-btn[data-lang="id"]')!.click();
    await new Promise((r) => setTimeout(r, 40));
    expect(catchupCalls).toBe(2);
    expect(catchupShadow.textContent).toContain('Ringkasan Bahasa Indonesia.');
    expect(catchupShadow.querySelector('.lang-btn[data-lang="id"]')?.getAttribute('aria-pressed')).toBe('true');

    // Flipping back to EN uses the cached snapshot result without another AI API call.
    catchupShadow.querySelector<HTMLButtonElement>('.lang-btn[data-lang="en"]')!.click();
    await new Promise((r) => setTimeout(r, 40));
    expect(catchupCalls).toBe(2);
    expect(catchupShadow.textContent).toContain('English catch-up summary.');
    expect(catchupShadow.querySelector('.lang-btn[data-lang="en"]')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('preserves user-selected target language in InputTranslatorOverlay on Threads DM and supports 15-lang feed target', async () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://www.threads.com/messages/t/1759736808467548'),
      configurable: true,
    });

    document.body.innerHTML = `
      <main>
        <div data-pressable-container="true">
          <a href="/@mikiekie/post/ABC123"><time>1h</time></a>
          <div dir="auto">沒比較沒傷害！！</div>
        </div>
        <div id="compose-dm" role="textbox" contenteditable="true" data-lexical-editor="true"><p><span data-lexical-text="true">yah mandi wajib lagi</span></p></div>
      </main>
    `;

    await saveGlobalSettings({ threadsFeedEnabled: true, threadsFeedTargetLang: 'ja' });
    xController = new XFeedController(new ThreadsAdapter());
    await xController.start();
    await new Promise((r) => setTimeout(r, 40));

    expect(xController.getActiveChatState().targetLang).toBe('ja');

    const compose = document.getElementById('compose-dm')!;
    compose.focus();
    compose.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    compose.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));

    const overlayShadow = document.getElementById('tgtr-input-overlay')!.shadowRoot!;
    overlayShadow.querySelector<HTMLButtonElement>('.lang-trigger')!.click();
    const jaOption = overlayShadow.querySelector<HTMLButtonElement>('.lang-option[data-code="ja"]')!;
    jaOption.click();
    await new Promise((r) => setTimeout(r, 20));

    expect(overlayShadow.querySelector('.lang-trigger .lang-name')?.textContent).toBe('Japanese');
    expect(overlayShadow.querySelector('.lang-option[data-code="ja"]')?.getAttribute('aria-selected')).toBe('true');

    compose.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
    expect(overlayShadow.querySelector('.lang-trigger .lang-name')?.textContent).toBe('Japanese');
  });

  it('replaces text once without duplicating on Translate or Undo in async selection-synced Lexical editors', async () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://www.threads.com/messages/t/1759736808467548'),
      configurable: true,
    });

    document.body.innerHTML = `
      <main>
        <div id="lexical-dm" role="textbox" contenteditable="true" data-lexical-editor="true"><p><span data-lexical-text="true">yah mandi wajib lagi</span></p></div>
      </main>
    `;

    const lexicalEl = document.getElementById('lexical-dm')!;
    const span = lexicalEl.querySelector<HTMLElement>('[data-lexical-text="true"]')!;
    let internalText = 'yah mandi wajib lagi';
    let selStart = internalText.length;
    let selEnd = internalText.length;

    const syncDom = () => {
      span.textContent = internalText;
    };

    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (lexicalEl.contains(range.startContainer) && range.toString() === internalText) {
        queueMicrotask(() => {
          selStart = 0;
          selEnd = internalText.length;
        });
      }
    };
    document.addEventListener('selectionchange', onSelectionChange);

    lexicalEl.addEventListener('keydown', (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'a') {
        queueMicrotask(() => {
          selStart = 0;
          selEnd = internalText.length;
        });
      } else if (ev.key === 'Backspace') {
        ev.preventDefault();
        internalText = internalText.slice(0, selStart) + internalText.slice(selEnd);
        selEnd = selStart;
        syncDom();
      }
    });

    lexicalEl.addEventListener('beforeinput', (raw) => {
      const ev = raw as InputEvent;
      if (ev.inputType === 'deleteContentBackward') {
        ev.preventDefault();
        internalText = internalText.slice(0, selStart) + internalText.slice(selEnd);
        selEnd = selStart;
        syncDom();
      }
    });

    lexicalEl.addEventListener('paste', (ev) => {
      ev.preventDefault();
      const pasted = ev.clipboardData?.getData('text/plain') ?? '';
      internalText = internalText.slice(0, selStart) + pasted + internalText.slice(selEnd);
      selStart = selStart + pasted.length;
      selEnd = selStart;
      syncDom();
    });

    try {
      await saveGlobalSettings({ threadsFeedEnabled: false });
      xController = new XFeedController(new ThreadsAdapter());
      await xController.start();

      lexicalEl.focus();
      lexicalEl.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      lexicalEl.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 20));

      const overlayShadow = document.getElementById('tgtr-input-overlay')!.shadowRoot!;
      const waitForOverlayStatus = async (status: string, open = 'true'): Promise<void> => {
        for (let i = 0; i < 20; i++) {
          const card = overlayShadow.querySelector('.card');
          if (card?.getAttribute('data-open') === open && (!status || card?.getAttribute('data-status') === status)) {
            return;
          }
          await new Promise((r) => setTimeout(r, 15));
        }
      };

      const translateBtn = Array.from(overlayShadow.querySelectorAll<HTMLButtonElement>('.btn.primary')).find(
        (b) => !b.hidden && b.textContent === 'Translate',
      )!;
      translateBtn.click();
      await waitForOverlayStatus('done');

      expect(internalText).toBe('oh gotta take a ritual bath again');
      expect(lexicalEl.textContent).toBe('oh gotta take a ritual bath again');

      const undoBtn = Array.from(overlayShadow.querySelectorAll<HTMLButtonElement>('.btn.ghost')).find(
        (b) => !b.hidden && b.textContent === 'Undo',
      )!;
      undoBtn.click();
      await waitForOverlayStatus('ready');

      expect(internalText).toBe('yah mandi wajib lagi');
      expect(lexicalEl.textContent).toBe('yah mandi wajib lagi');

      // Re-translate directly into Japanese via the picker without duplicating
      overlayShadow.querySelector<HTMLButtonElement>('.lang-trigger')!.click();
      overlayShadow.querySelector<HTMLButtonElement>('.lang-option[data-code="ja"]')!.click();
      await waitForOverlayStatus('ready');
      const translateJaBtn = Array.from(overlayShadow.querySelectorAll<HTMLButtonElement>('.btn.primary')).find(
        (b) => !b.hidden && b.textContent === 'Translate',
      )!;
      translateJaBtn.click();
      await waitForOverlayStatus('done');

      expect(internalText).toBe('また沐浴しなきゃ');
      expect(lexicalEl.textContent).toBe('また沐浴しなきゃ');

      // Simulating Send in Lexical: DOM resets to <p><br></p> + zero-width char WITHOUT firing input or blur
      lexicalEl.innerHTML = '<p><br></p>';
      await waitForOverlayStatus('', 'false');
      expect(overlayShadow.querySelector('.card')?.getAttribute('data-open')).toBe('false');

      // Typing again re-opens cleanly in ready state (Translate visible, Undo hidden)
      lexicalEl.innerHTML = '<p><span data-lexical-text="true">pesan baru</span></p>';
      lexicalEl.dispatchEvent(new Event('input', { bubbles: true }));
      await waitForOverlayStatus('ready');
      expect(overlayShadow.querySelector('.card')?.getAttribute('data-open')).toBe('true');
      expect(overlayShadow.querySelector('.card')?.getAttribute('data-status')).toBe('ready');

      // Clearing via DOM mutation in ready state while still focused hides immediately without clicking outside
      lexicalEl.innerHTML = '<p>\uFEFF</p>';
      await waitForOverlayStatus('', 'false');
      expect(overlayShadow.querySelector('.card')?.getAttribute('data-open')).toBe('false');
    } finally {
      document.removeEventListener('selectionchange', onSelectionChange);
    }
  });

  it('readComposeText ignores placeholder nodes and zero-width markers while preserving emoji alt text', () => {
    expect(typeof ComposeTextObserver).toBe('function');

    const slate = document.createElement('div');
    slate.innerHTML = '<span data-slate-placeholder="true">Message #general</span><span>\u200B\uFEFF</span>';
    expect(readComposeText(slate)).toBe('');

    const draft = document.createElement('div');
    draft.innerHTML = '<div class="public-DraftEditorPlaceholder-root">What is happening?</div>';
    expect(readComposeText(draft)).toBe('');

    const lexicalAria = document.createElement('div');
    lexicalAria.innerHTML = '<div aria-hidden="true">Pesan...</div><p><br></p>';
    expect(readComposeText(lexicalAria)).toBe('');

    const emojiCompose = document.createElement('div');
    emojiCompose.innerHTML = '<p><span data-lexical-text="true">goal </span><img alt="⚽" src="x.png"></p>';
    expect(readComposeText(emojiCompose)).toBe('goal ⚽');
  });

  it('extracts and translates Threads DM conversation bubbles while ignoring inbox list, timestamps, handles, and composer placeholder', async () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://www.threads.com/messages/t/1759736808467548'),
      configurable: true,
    });

    document.body.innerHTML = `
      <nav role="navigation"><a href="/messages">Pesan</a></nav>
      <main>
        <div class="dm-split-layout">
          <div class="dm-inbox-pane">
            <h1>Pesan</h1>
            <input type="text" placeholder="Cari">
            <div role="tablist"><button role="tab">Kotak Masuk</button><button role="tab">Permintaan</button></div>
            <a href="/messages/t/1759736808467548"><span dir="auto">Budak Threads</span><span dir="auto">OK, take a shower again · 3 menit</span></a>
            <a href="/messages/t/999000111222"><span dir="auto">fathir9.30</span><span dir="auto">Mengirim postingan · 4 hari</span></a>
          </div>
          <div class="dm-thread-pane">
            <header>
              <a href="/@budak"><span dir="auto">Budak Threads</span></a>
              <span dir="auto">3 anggota</span>
            </header>
            <div role="grid">
              <div role="row">
                <div role="gridcell">
                  <div dir="auto">fathir9.30</div>
                  <div data-pressable-container="true">
                    <a href="/@mikiekie/post/DMPOST1"><time>1 hari</time></a>
                    <div dir="auto" id="dm-shared-post">：沒比較沒傷害！！</div>
                  </div>
                </div>
              </div>
              <div role="row"><div role="gridcell"><div dir="auto" id="dm-ts">00.40</div></div></div>
              <div role="row"><div role="gridcell"><div role="button" tabindex="0"><div dir="auto" id="dm-ja">はい、またシャワーは必須です</div></div></div></div>
              <div role="row"><div role="gridcell"><div dir="auto" id="dm-fr">Oui, la douche est à nouveau obligatoire</div></div></div>
              <div role="row"><div role="gridcell"><div dir="auto" id="dm-ar">نعم، الاستحمام إلزامي مرة أخرى</div></div></div>
              <div role="row"><div role="gridcell"><div dir="auto" id="dm-zh">是的，再次强制淋浴</div></div></div>
              <div role="row"><div role="gridcell"><div dir="auto" id="dm-en">OK, take a shower again</div></div></div>
            </div>
            <div class="dm-composer-bar">
              <div role="textbox" contenteditable="true" data-lexical-editor="true">
                <div aria-hidden="true">Pesan...</div>
                <p><br></p>
              </div>
            </div>
          </div>
        </div>
      </main>
    `;

    const adapter = new ThreadsAdapter();
    expect(adapter.getActiveChatTitle()).toBe('Budak Threads');

    const extracted = adapter.extractFeedItems(document);
    const extractedTexts = extracted.map((i) => i.plainText);
    expect(extractedTexts).toEqual([
      '：沒比較沒傷害！！',
      'はい、またシャワーは必須です',
      'Oui, la douche est à nouveau obligatoire',
      'نعم، الاستحمام إلزامي مرة أخرى',
      '是的，再次强制淋浴',
      'OK, take a shower again',
    ]);

    await saveGlobalSettings({
      threadsFeedEnabled: true,
      threadsFeedTargetLang: 'id',
      threadsFeedAutoMode: 'all-foreign',
    });
    xController = new XFeedController(adapter);
    await xController.start();
    await new Promise((r) => setTimeout(r, 80));

    expect(xController.getActiveChatState().title).toBe('Budak Threads');
    expect(document.getElementById('dm-shared-post')!.textContent).toContain('Tidak ada perbandingan');
    expect(document.getElementById('dm-ja')!.textContent).toContain('Ya, mandi wajib lagi');
    expect(document.getElementById('dm-fr')!.textContent).toContain('Ya, mandi lagi memang wajib');
    expect(document.getElementById('dm-ar')!.textContent).toContain('Ya, mandi itu wajib lagi');
    expect(document.getElementById('dm-zh')!.textContent).toContain('Ya, wajib mandi lagi');
    expect(document.getElementById('dm-en')!.textContent).toContain('Oke, mandi lagi sana');
    expect(document.getElementById('dm-ts')!.textContent).toBe('00.40');
    expect(document.querySelector('.dm-inbox-pane')?.textContent).toContain('Mengirim postingan');

    await xController.setFeedTargetLang('off');
    await new Promise((r) => setTimeout(r, 40));
    expect(document.getElementById('dm-ja')!.textContent).toBe('はい、またシャワーは必須です');
    expect(document.getElementById('dm-en')!.textContent).toBe('OK, take a shower again');
  });

  it('extracts X DM messageEntry items cleanly and prefers focused compose element', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://x.com/messages/111-222'),
      configurable: true,
    });

    document.body.innerHTML = `
      <main>
        <div data-testid="DmActivityViewport">
          <div data-testid="messageEntry">
            <div data-testid="tweetText">Meet you at the station tonight</div>
            <time>22:10</time>
          </div>
          <div data-testid="messageEntry">
            <div dir="auto">See you there</div>
          </div>
        </div>
        <div id="first-compose" role="textbox" contenteditable="true"></div>
        <div id="dm-compose" data-testid="dmComposerTextInput" role="textbox" contenteditable="true">halo</div>
      </main>
    `;

    const adapter = new XTwitterAdapter();
    const items = adapter.extractFeedItems(document);
    expect(items.map((i) => i.plainText)).toEqual(['Meet you at the station tonight', 'See you there']);

    const dmCompose = document.getElementById('dm-compose')!;
    dmCompose.focus();
    expect(adapter.getComposeInputElement()).toBe(dmCompose);
  });

  it('extracts and translates shared post cards inside Threads DM without breaking links/icons and preserves handles/stats', async () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://www.threads.com/messages/t/1759736808467548'),
      configurable: true,
    });

    document.body.innerHTML = `
      <nav role="navigation"><a href="/messages">Pesan</a></nav>
      <main>
        <div class="dm-split-layout">
          <div class="dm-inbox-pane">
            <h1>Pesan</h1>
            <input type="text" placeholder="Cari">
            <div role="tablist"><button role="tab">Kotak Masuk</button><button role="tab">Permintaan</button></div>
            <a href="/messages/t/1759736808467548"><span dir="auto">Budak Threads</span><span dir="auto">This threadds is really p... · 1 menit</span></a>
            <a href="/messages/t/1435164238040907"><span dir="auto">meta.ai</span><span dir="auto">Mengirim postingan · 3 hari</span></a>
          </div>
          <div class="dm-thread-pane">
            <header>
              <a href="/@budak"><span dir="auto">Budak Threads</span></a>
              <span dir="auto">3 anggota</span>
            </header>
            <div role="grid">
              <div role="row">
                <div role="gridcell">
                  <div dir="auto" id="dm-sender-1">fathir9.30</div>
                  <a id="shared-card-1" href="/@dansanggoro/post/POST1">
                    <img src="https://example.com/a1.jpg" alt="avatar">
                    <span id="author-1">dansanggoro</span>
                    <span id="time-1">1hari</span>
                    <span id="shared-caption-1">Ide bisnis yang bagus ini, lap lap tisu magic<br>dapet duit<br>In this economy 😂 🤣</span>
                    <div class="post-stats">
                      <span><svg><path d="M0 0"></path></svg>9,8 rb</span>
                      <span><svg><path d="M0 0"></path></svg>2,7 rb</span>
                      <span><svg><path d="M0 0"></path></svg>832</span>
                      <span><svg><path d="M0 0"></path></svg>2,3 rb</span>
                    </div>
                  </a>
                </div>
              </div>
              <div role="row"><div role="gridcell"><div dir="auto" id="dm-sep-time">SENIN 16:58</div></div></div>
              <div role="row">
                <div role="gridcell">
                  <div dir="auto" id="dm-sender-2">fathir9.30</div>
                  <div id="shared-card-2" role="button" tabindex="0">
                    <img src="https://example.com/a2.jpg" alt="avatar">
                    <span id="author-2">depitaaaa___</span>
                    <span id="time-2">1hari</span>
                    <span id="shared-caption-2">Onty uda 26thn dekkkkkkkk!!!</span>
                    <img src="https://example.com/photo.jpg" alt="photo">
                  </div>
                </div>
              </div>
              <div role="row">
                <div role="gridcell">
                  <a id="shared-card-3" href="/t/SHARED999">
                    <span id="author-3">BarcaNews</span>
                    <span id="shared-caption-3">：沒比較沒傷害！！</span>
                  </a>
                </div>
              </div>
              <div role="row">
                <div role="gridcell">
                  <div dir="auto" id="dm-regular-bubble">はい、またシャワーは必須です</div>
                </div>
              </div>
            </div>
            <div class="dm-composer-bar">
              <div role="textbox" contenteditable="true" data-lexical-editor="true">
                <div aria-hidden="true">Pesan...</div>
                <p><br></p>
              </div>
            </div>
          </div>
        </div>
      </main>
    `;

    const adapter = new ThreadsAdapter();
    const extracted = adapter.extractFeedItems(document);
    const extractedTexts = extracted.map((i) => i.plainText);

    expect(extractedTexts).toEqual([
      'Ide bisnis yang bagus ini, lap lap tisu magic\ndapet duit\nIn this economy 😂 🤣',
      'Onty uda 26thn dekkkkkkkk!!!',
      '：沒比較沒傷害！！',
      'はい、またシャワーは必須です',
    ]);

    await saveGlobalSettings({
      threadsFeedEnabled: true,
      threadsFeedTargetLang: 'en',
      threadsFeedAutoMode: 'all-foreign',
    });
    xController = new XFeedController(adapter);
    await xController.start();
    await new Promise((r) => setTimeout(r, 80));

    expect(document.getElementById('shared-caption-1')!.textContent).toContain('What a great business idea');
    expect(document.getElementById('shared-caption-2')!.textContent).toContain('Auntie is already 26 years old kiddo!!!');
    expect(document.getElementById('shared-caption-3')!.textContent).toContain('Tidak ada perbandingan');
    expect(document.getElementById('shared-card-1')!.getAttribute('href')).toBe('/@dansanggoro/post/POST1');
    expect(document.getElementById('shared-card-1')!.querySelectorAll('svg')).toHaveLength(4);
    expect(document.getElementById('shared-card-2')!.querySelector('img[alt="photo"]')).not.toBeNull();
    expect(document.getElementById('author-1')!.textContent).toBe('dansanggoro');
    expect(document.getElementById('author-2')!.textContent).toBe('depitaaaa___');
    expect(document.getElementById('author-3')!.textContent).toBe('BarcaNews');
    expect(document.getElementById('time-1')!.textContent).toBe('1hari');
    expect(document.getElementById('dm-sep-time')!.textContent).toBe('SENIN 16:58');
    expect(document.getElementById('dm-sender-1')!.textContent).toBe('fathir9.30');
    expect(document.querySelector('.dm-inbox-pane')?.textContent).toContain('Mengirim postingan');

    await xController.setFeedTargetLang('off');
    await new Promise((r) => setTimeout(r, 40));
    expect(document.getElementById('shared-caption-1')!.textContent).toContain('Ide bisnis yang bagus ini');
    expect(document.getElementById('shared-caption-2')!.textContent).toBe('Onty uda 26thn dekkkkkkkk!!!');
    expect(document.getElementById('shared-caption-3')!.textContent).toBe('：沒比較沒傷害！！');
  });

  it('clamps InputTranslatorOverlay anchor to scrollable overflow container, flips menu down near top, and tracks scroll events', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });

    const scrollBox = document.createElement('div');
    scrollBox.style.overflowY = 'auto';
    scrollBox.style.maxHeight = '150px';
    const compose = document.createElement('div');
    compose.setAttribute('contenteditable', 'true');
    compose.textContent = 'long draft content';
    scrollBox.appendChild(compose);
    document.body.appendChild(scrollBox);

    let clipRect = { top: 600, bottom: 750, left: 420, right: 1200, width: 780, height: 150 };
    scrollBox.getBoundingClientRect = () => ({
      ...clipRect,
      x: clipRect.left,
      y: clipRect.top,
      toJSON: () => ({}),
    });

    compose.getBoundingClientRect = () => ({
      top: 440,
      bottom: 750,
      left: 420,
      right: 1200,
      width: 780,
      height: 310,
      x: 420,
      y: 440,
      toJSON: () => ({}),
    });

    const visible = computeVisibleAnchorRect(compose, 1280, 800);
    expect(visible).not.toBeNull();
    expect(visible!.top).toBe(600);
    expect(visible!.bottom).toBe(750);

    const overlay = new InputTranslatorOverlay({
      onTranslate: () => {},
      onChangeTargetLang: () => {},
      onUndo: () => {},
      onDismiss: () => {},
    });

    try {
      overlay.update({
        status: 'ready',
        dark: true,
        targetLang: 'en',
        anchorEl: compose,
      });

      const card = document.getElementById('tgtr-input-overlay')!.shadowRoot!.querySelector<HTMLElement>('.card')!;
      expect(card.style.bottom).toBe('208px');
      expect(card.getAttribute('data-menu-dir')).toBe('up');

      // Moving the scroll wrapper near viewport top flips language dropdown direction downward
      clipRect = { top: 200, bottom: 350, left: 420, right: 1200, width: 780, height: 150 };
      scrollBox.dispatchEvent(new Event('scroll', { bubbles: false }));
      await new Promise((r) => setTimeout(r, 30));
      expect(card.style.bottom).toBe('608px');
      expect(card.getAttribute('data-menu-dir')).toBe('down');
    } finally {
      overlay.destroy();
    }
  });

  it('never extracts ChatGloss-owned error overlays inside Threads Tier 2 or X Tier 3 cards', () => {
    // Threads Tier 2 card without dir="auto" or [lang]
    document.body.innerHTML = `
      <main>
        <div data-pressable-container="true" id="threads-tier2-card">
          <a href="/@user/post/Q1"><time>50 menit</time></a>
          <span id="tier2-quote-text">哎哟喂呀</span>
        </div>
      </main>
    `;
    const adapter = new ThreadsAdapter();
    const tier2El = document.getElementById('tier2-quote-text')!;
    expect(adapter.extractFeedItems(document)[0]?.textContainer).toBe(tier2El);

    renderErrorState(tier2El, 'h-t2', 'Gagal menghubungi layanan terjemahan.', () => {});

    const errorLabels = tier2El.querySelectorAll<HTMLElement>('.tgtr-error > span:not(.tgtr-error-icon)');
    expect(errorLabels).toHaveLength(1);
    expect(extractCleanMessageText(errorLabels[0]!)).toBe('');

    const threadsItems = adapter.extractFeedItems(document);
    expect(threadsItems).toHaveLength(1);
    expect(threadsItems[0]!.textContainer).toBe(tier2El);
    expect(threadsItems[0]!.plainText).toBe('哎哟喂呀');

    // X Tier 3 card without [data-testid="tweetText"] or [lang]
    document.body.innerHTML = `
      <main>
        <div data-testid="primaryColumn">
          <article id="x-tier3-card">
            <a href="/user/status/777"><time>1h</time></a>
            <div><p id="x-tier3-text">Hello world from X tier three block</p></div>
          </article>
        </div>
      </main>
    `;
    const xTier3El = document.getElementById('x-tier3-text')!;
    renderErrorState(xTier3El, 'h-x3', 'Gagal menghubungi layanan terjemahan.', () => {});

    const xItems = new XTwitterAdapter().extractTweetItems(document);
    expect(xItems).toHaveLength(1);
    expect(xItems[0]!.textContainer).toBe(xTier3El);
    expect(xItems[0]!.plainText).toBe('Hello world from X tier three block');
  });

  it('TranslationCache resolves safely even when IndexedDB is unavailable or blocked', async () => {
    const cache = new TranslationCache();
    expect(await cache.get('non-existent-key')).toBeNull();
  });
});
