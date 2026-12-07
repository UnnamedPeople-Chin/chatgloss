import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TelegramWebAAdapter } from '../src/content/adapters/telegram-web-a';
import { TelegramWebKAdapter } from '../src/content/adapters/telegram-web-k';
import { InputTranslatorOverlay } from '../src/content/input-translator';
import { TeleGlossController } from '../src/content/index';
import { getBrowserApi, setBrowserApiForTests, type BrowserApiLike } from '../src/shared/browser-api';
import {
  createInMemoryStorageArea,
  saveGlobalSettings,
  setChatRule,
  upsertGlossaryEntry,
} from '../src/shared/storage';
import type { TranslateRequestMessage, TranslateResponseMessage } from '../src/shared/types';

describe('TeleGlossController end-to-end chat flow', () => {
  let controller: TeleGlossController;
  let sendMessageSpy: ReturnType<typeof vi.fn>;
  let storageListeners: Array<(changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, area: string) => void>;

  beforeEach(() => {
    storageListeners = [];
    const baseSyncStore = createInMemoryStorageArea();
    const baseLocalStore = createInMemoryStorageArea();
    const emitStorage = (items: Record<string, unknown>, area: string) => {
      const changes: Record<string, { newValue?: unknown }> = {};
      for (const [k, v] of Object.entries(items)) {
        changes[k] = { newValue: v };
      }
      for (const listener of [...storageListeners]) {
        listener(changes, area);
      }
    };
    const syncStore = {
      ...baseSyncStore,
      async set(items: Record<string, unknown>) {
        await baseSyncStore.set(items);
        emitStorage(items, 'sync');
      },
    };
    const localStore = {
      ...baseLocalStore,
      async set(items: Record<string, unknown>) {
        await baseLocalStore.set(items);
        emitStorage(items, 'local');
      },
    };

    sendMessageSpy = vi.fn(async (msg: unknown): Promise<TranslateResponseMessage> => {
      const req = msg as TranslateRequestMessage;
      if (req.targetLang === 'ar') {
        return {
          ok: true,
          translatedText: 'من سيلعب الليلة؟',
          detectedSourceLang: 'id',
          provider: 'google-free',
        };
      }
      if (req.text.includes('⟦0⟧') && req.text.includes('تاريخ المباراة') && req.text.includes('أندير هيريرا')) {
        // Simulate MT dropping markers on 14+ segment request -> triggers chunked fallback!
        return {
          ok: true,
          translatedText: 'Dropped markers response without indices',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (
        req.text.includes('⟦0⟧') &&
        (req.text.includes('تاريخ المباراة') ||
          req.text.includes('معلق المباراة') ||
          req.text.includes('هاشتاك المباراة') ||
          req.text.includes('أندير هيريرا'))
      ) {
        // Chunked fallback sends <= 6 segments per chunk: translate each indexed line cleanly.
        const lines = req.text.split('\n');
        const outLines = lines.map((line) => {
          const m = line.match(/^⟦(\d+)⟧\s*(.*)$/);
          if (!m) return line;
          const idx = m[1]!;
          const body = m[2]!;
          const dict: Record<string, string> = {
            'تاريخ المباراة': 'Match Date',
            'توقيت المباراة': 'Match Time',
            'القناة الناقلة': 'Broadcast Channel',
            'معلق المباراة': 'Match Commentator',
            'حكم المباراة': 'Match Referee',
            'ملعب المباراة': 'Match Stadium',
            'هاشتاك المباراة': 'Match Hashtag',
            'أندير هيريرا': 'Ander Herrera',
            'السبت 5 ديسمبر': 'Saturday 5 December',
            'الساعة 11:00 مساء': '11:00 PM',
            'قناة بي إن سبورتس': 'beIN SPORTS',
            'أحمد البلوشي': 'Ahmed Al Balushi',
            'خوسيه سانشيز': 'Jose Sanchez',
            'كامب نو - برشلونة': 'Camp Nou - Barcelona',
            'نحن سعداء جداً بمواجهة برشلونة': 'we are very happy to face Barcelona.',
          };
          return `⟦${idx}⟧ ${dict[body] ?? `En:${body}`}`;
        });
        return {
          ok: true,
          translatedText: outLines.join('\n'),
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('⟦0⟧') && req.text.includes('برشلونة نيوز') && req.text.includes('اللاليغا')) {
        return {
          ok: true,
          translatedText: '⟦0⟧ Barcelona News\n⟦1⟧ pinned "\n⟦2⟧ Photo, #Next_Match | La Liga - Round 15"',
          detectedSourceLang: 'en',
          provider: 'google-free',
        };
      }
      if (req.text.includes('⟦0⟧') && req.text.includes('ممنوع كتابة أكثر من توقع')) {
        return {
          ok: true,
          translatedText: '⟦0⟧ Barcelona vs Celta Vigo\n⟦1⟧ 1. Posting more than one prediction is prohibited',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('⟦0⟧') && req.text.includes('برشلونة نيوز')) {
        return {
          ok: true,
          translatedText: '⟦0⟧ Barcelona News',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('⟦0⟧')) {
        return {
          ok: true,
          translatedText: '⟦0⟧ End of the match:\n⟦1⟧ Leeds United 2-1 Ipswich Town\n⟦2⟧ Dominic Calvert-Lewin\n⟦3⟧ Nico Elvedi.',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('المباراة_القادمة') || req.text.includes('المباراة القادمة')) {
        return {
          ok: true,
          translatedText: 'Photo, #Next_Match La Liga Round 15',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('أخبار الكرة وأهداف')) {
        return {
          ok: true,
          translatedText: 'Football News & Goals | OFFSIDE',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('برشلونة نيوز')) {
        return {
          ok: true,
          translatedText: 'Barcelona News',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('مقطع فيديو جديد للنجم')) {
        return {
          ok: true,
          translatedText: ': New video clip for the star',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('يسربون نتيجة مباراة الليلة')) {
        return {
          ok: true,
          translatedText: 'Leaking tonight match result',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('هدف أستون فيلا الثالث كامل')) {
        return {
          ok: true,
          translatedText: 'Aston Villa third goal complete',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('هدف كوفنتري كامل')) {
        return {
          ok: true,
          translatedText: 'Coventry goal complete',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('شلون اثنين اكرههم')) {
        return {
          ok: true,
          translatedText: 'Kenapa dua orang ini aku benci',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('وحاط فيران')) {
        return {
          ok: true,
          translatedText: 'Dan pasang Ferran?',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('أداء رائع')) {
        return {
          ok: true,
          translatedText: 'Performa luar biasa dari pemain!',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('هدف بيدري كامل')) {
        const hasGlossary = Boolean(req.glossary?.some((g) => g.source === 'كامل' && g.target === 'full clip'));
        return {
          ok: true,
          translatedText: hasGlossary ? 'Pedri goal full clip' : 'Pedri goal complete',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('أفضل لاعب')) {
        return { ok: true, translatedText: 'Best player?', detectedSourceLang: 'ar', provider: 'google-free' };
      }
      if (req.text.includes('بيدري')) {
        return { ok: true, translatedText: 'Pedri', detectedSourceLang: 'ar', provider: 'google-free' };
      }
      if (req.text.includes('تصريح المدرب')) {
        return { ok: true, translatedText: 'Coach statement', detectedSourceLang: 'ar', provider: 'google-free' };
      }
      if (req.text.includes('لقطة الهدف الأول')) {
        return { ok: true, translatedText: 'First goal clip', detectedSourceLang: 'ar', provider: 'google-free' };
      }
      if (req.text.includes('القناة الرسمية')) {
        return { ok: true, translatedText: 'Official club channel', detectedSourceLang: 'ar', provider: 'google-free' };
      }
      if (req.text.includes('نحن سعداء')) {
        return {
          ok: true,
          translatedText: 'We are very happy tonight',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      if (req.text.includes('هدف أول')) {
        return {
          ok: true,
          translatedText: req.targetLang === 'id'
            ? 'Menit 29 | Gol pertama Hull City vs Bournemouth [1-0]'
            : '29m | First goal for Hull City vs Bournemouth [1-0]',
          detectedSourceLang: 'ar',
          provider: 'google-free',
        };
      }
      return {
        ok: true,
        translatedText: 'Gunakan metode Cina saudara',
        detectedSourceLang: 'ms',
        provider: 'google-free',
      };
    });

    const fakeApi: BrowserApiLike = {
      storageSync: syncStore,
      storageLocal: localStore,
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

    document.documentElement.className = 'theme-dark';
    document.body.innerHTML = `
      <div class="MiddleHeader">
        <div class="ChatInfo"><div class="fullName">Media Offside</div></div>
      </div>
      <div id="MiddleColumn">
        <div class="MessageList">
          <div class="messages-container">
            <div class="Message message-list-item" data-message-id="101">
              <div class="text-content clearfix with-meta" dir="auto">
                د29 | هدف أول لـ هال سيتي ضد بورنموث [1-0]
                <span class="MessageMeta">210 MUHAMMAD 22:34</span>
              </div>
              <button class="CommentButton">Leave a comment</button>
            </div>
            <div class="Message message-list-item" data-message-id="102">
              <div class="text-content clearfix with-meta" dir="auto">
                Pake method cina bro, mirip kek ya
                <span class="MessageMeta">22:35</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    window.location.hash = '#-1001234567890';
  });

  afterEach(() => {
    controller?.destroy();
    setBrowserApiForTests(null);
  });

  it('defaults new chats to Asli (0 network requests), translates after selecting ID, skips Indo slang, and persists across restart', async () => {
    controller = new TeleGlossController(new TelegramWebAAdapter());
    await controller.start();

    // Default state: Asli (Off) -> zero translation calls.
    expect(sendMessageSpy).not.toHaveBeenCalled();
    expect(document.querySelector('.tgtr-replaced')).toBeNull();

    // User switches Media Offside to ID.
    await controller.updateActiveChatLanguage('id');
    await new Promise((r) => setTimeout(r, 40));

    // Only the Arabic caption was sent; Indonesian slang was skipped pre-network!
    expect(sendMessageSpy).toHaveBeenCalledTimes(1);

    const arabicContainer = document.querySelector('[data-message-id="101"] .text-content')!;
    const indoContainer = document.querySelector('[data-message-id="102"] .text-content')!;
    expect(arabicContainer.classList.contains('tgtr-translated-host')).toBe(true);
    expect(arabicContainer.textContent).toContain('Gol pertama Hull City');
    expect(arabicContainer.querySelector('.MessageMeta')?.textContent).toContain('210 MUHAMMAD');
    expect(indoContainer.classList.contains('tgtr-translated-host')).toBe(false);

    // Simulate closing/reopening Telegram Web (relog): controller re-mounts and auto-translates immediately from saved rule!
    controller.destroy();
    expect(arabicContainer.classList.contains('tgtr-translated-host')).toBe(false);
    expect(arabicContainer.textContent).toContain('هدف أول');

    controller = new TeleGlossController(new TelegramWebAAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 40));

    expect(controller.getActiveChatState().targetLang).toBe('id');
    expect(arabicContainer.classList.contains('tgtr-translated-host')).toBe(true);
  });

  it('applies separate saved rules per channel when switching chats', async () => {
    await setChatRule('#-1001234567890', { title: 'Media Offside', targetLang: 'en' });
    // Chat #-1009999999999 has no rule (defaults to Asli).

    controller = new TeleGlossController(new TelegramWebAAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 40));

    const arabicContainer = document.querySelector('[data-message-id="101"] .text-content')!;
    expect(arabicContainer.textContent).toContain('First goal for Hull City');

    // Switch to Indonesian chat #-1009999999999 -> automatically restored to Asli!
    window.location.hash = '#-1009999999999';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await new Promise((r) => setTimeout(r, 20));

    expect(controller.getActiveChatState().targetLang).toBe('off');
    expect(arabicContainer.classList.contains('tgtr-translated-host')).toBe(false);
    expect(arabicContainer.textContent).toContain('هدف أول');
  });

  it('switches active list observer when Telegram Web K toggles .active between .chat.tabs-tab containers and preserves custom emojis', async () => {
    document.documentElement.className = 'night';
    window.location.hash = '#@indo_chat';
    document.body.innerHTML = `
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab active" data-type="chat" data-peer-id="-100111">
            <div class="top"><div class="chat-info"><span class="peer-title">AJA SENDIRI</span></div></div>
            <div class="bubbles">
              <div class="bubbles-remover-container"><div class="bubbles-remover bubbles-inner"></div></div>
              <div class="scrollable">
                <div class="bubbles-inner">
                  <div class="bubble" data-mid="1">
                    <div class="bubble-content">
                      <div class="message spoilers-container">tumpuk sampe ketemu<span class="time">23:46</span></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="chat tabs-tab" data-type="chat" data-peer-id="-100222">
            <div class="top"><div class="chat-info"><span class="peer-title">OFFSIDE</span></div></div>
            <div class="bubbles">
              <div class="bubbles-remover-container"><div class="bubbles-remover bubbles-inner"></div></div>
              <div class="scrollable">
                <div class="bubbles-inner">
                  <div class="bubble" data-mid="22299">
                    <div class="bubble-content">
                      <div class="message spoilers-container" dir="auto">
                        <custom-emoji-element class="custom-emoji" data-doc-id="11"></custom-emoji-element>
                        | نهاية المباراة:<br>
                        • [<custom-emoji-element class="custom-emoji" data-doc-id="12"></custom-emoji-element>] ليدز يونايتد 2-1 إبسويتش تاون [<custom-emoji-element class="custom-emoji" data-doc-id="13"></custom-emoji-element>]<br>
                        دومينيك كالفرت لوين <img class="emoji" alt="🅰️" src="https://web.telegram.org/a/e.png"> نيكو إلفيدي.
                        <reactions-element class="reactions">❤️ 5</reactions-element>
                        <span class="time">23:53</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    await setChatRule('#@Offsideahdaff', { title: 'OFFSIDE', targetLang: 'en' });
    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();

    expect(controller.getActiveChatState().targetLang).toBe('off');

    const tabs = document.querySelectorAll('.chat.tabs-tab');
    tabs[0]!.classList.remove('active');
    tabs[1]!.classList.add('active');
    window.location.hash = '#@Offsideahdaff';
    window.dispatchEvent(new HashChangeEvent('hashchange'));

    await new Promise((r) => setTimeout(r, 240));

    const offsideMsg = tabs[1]!.querySelector('.message')!;
    expect(controller.getActiveChatState().targetLang).toBe('en');
    expect(offsideMsg.classList.contains('tgtr-translated-host')).toBe(true);
    expect(offsideMsg.querySelectorAll('custom-emoji-element')).toHaveLength(3);
    expect(offsideMsg.querySelector('img.emoji[alt="🅰️"]')).not.toBeNull();
    expect(offsideMsg.textContent).toContain('Leeds United 2-1 Ipswich Town');
  });

  it('auto-translates Web K comment sections by inheriting parent channel rule and respects autoTranslateComments toggle', async () => {
    document.documentElement.className = 'night';
    window.location.hash = '#@barca_New_arab';
    document.body.innerHTML = `
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab active" data-type="chat" data-peer-id="-100999">
            <div class="top"><div class="chat-info"><span class="peer-title">برشلونة نيوز</span></div></div>
            <div class="bubbles">
              <div class="scrollable"><div class="bubbles-inner">
                <div class="bubble" data-mid="100">
                  <div class="bubble-content">
                    <div class="message spoilers-container" dir="auto">هدف أول لـ برشلونة<span class="time">23:50</span></div>
                  </div>
                </div>
              </div></div>
            </div>
          </div>
        </div>
      </div>
    `;

    await setChatRule('#@barca_New_arab', { title: 'برشلونة نيوز', targetLang: 'id' });
    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 40));

    const container = document.querySelector('#column-center .chats-container')!;
    const commentTab = document.createElement('div');
    commentTab.className = 'chat tabs-tab active';
    commentTab.setAttribute('data-type', 'discussion');
    commentTab.setAttribute('data-peer-id', '-100777888');
    commentTab.innerHTML = `
      <div class="top"><button class="sidebar-close-button"></button><div class="chat-info"><span class="peer-title">2 Comments</span></div></div>
      <div class="bubbles">
        <div class="scrollable"><div class="bubbles-inner">
          <div class="bubble" data-mid="501">
            <div class="bubble-content">
              <div class="message spoilers-container" dir="auto">أداء رائع من اللاعب!<span class="time">23:55</span></div>
            </div>
          </div>
        </div></div>
      </div>
    `;
    container.appendChild(commentTab);
    await new Promise((r) => setTimeout(r, 240));

    const commentMsg = commentTab.querySelector('.message')!;
    expect(controller.getActiveChatState().isCommentSection).toBe(true);
    expect(controller.getActiveChatState().targetLang).toBe('id');
    expect(commentMsg.classList.contains('tgtr-translated-host')).toBe(true);
    expect(commentMsg.textContent).toContain('Performa luar biasa dari pemain!');

    // Test linked discussion group with a DIFFERENT hash also inherits parent channel rule.
    window.location.hash = '#-100777888';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await new Promise((r) => setTimeout(r, 240));
    expect(controller.getActiveChatState().targetLang).toBe('id');
    expect(commentMsg.classList.contains('tgtr-translated-host')).toBe(true);

    // Override inside comment section saves to its own rule without overwriting parent channel rule.
    await controller.updateActiveChatLanguage('en');
    await new Promise((r) => setTimeout(r, 40));
    expect(controller.getActiveChatState().targetLang).toBe('en');

    // Close discussion tab back to parent channel -> parent rule ('id') remains intact.
    commentTab.remove();
    window.location.hash = '#@barca_New_arab';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await new Promise((r) => setTimeout(r, 240));
    expect(controller.getActiveChatState().isCommentSection).toBe(false);
    expect(controller.getActiveChatState().targetLang).toBe('id');

    // Disable autoTranslateComments -> fresh discussion tab stays untranslated ('off').
    await saveGlobalSettings({ autoTranslateComments: false });
    const commentTab2 = document.createElement('div');
    commentTab2.className = 'chat tabs-tab active';
    commentTab2.setAttribute('data-type', 'discussion');
    commentTab2.setAttribute('data-peer-id', '-100999');
    commentTab2.innerHTML = `
      <div class="top"><button class="sidebar-close-button"></button><div class="chat-info"><span class="peer-title">1 Comment</span></div></div>
      <div class="bubbles">
        <div class="scrollable"><div class="bubbles-inner">
          <div class="bubble" data-mid="502">
            <div class="bubble-content">
              <div class="message spoilers-container" dir="auto">أداء رائع من اللاعب!<span class="time">23:58</span></div>
            </div>
          </div>
        </div></div>
      </div>
    `;
    container.appendChild(commentTab2);
    await new Promise((r) => setTimeout(r, 240));
    expect(controller.getActiveChatState().isCommentSection).toBe(true);
    expect(controller.getActiveChatState().targetLang).toBe('off');
    expect(commentTab2.querySelector('.message')!.classList.contains('tgtr-translated-host')).toBe(false);
  });

  it('recovers parent rule when hashchange to discussion ID fires before Web K discussion DOM mounts, translates reply quotes, and survives reload on discussion hash', async () => {
    document.documentElement.className = 'night';
    window.location.hash = '#@barca_New_arab';
    document.body.innerHTML = `
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab active" data-type="chat">
            <div class="sidebar-header topbar">
              <div class="chat-info"><span class="peer-title" data-peer-id="-100999">برشلونة نيوز</span></div>
            </div>
            <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">
              <div class="bubble" data-mid="100">
                <div class="bubble-content">
                  <div class="message spoilers-container" dir="auto">هدف أول لـ برشلونة<span class="time">23:50</span></div>
                </div>
              </div>
            </div></div></div>
          </div>
        </div>
      </div>
    `;

    await setChatRule('#@barca_New_arab', { title: 'برشلونة نيوز', targetLang: 'id' });
    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 40));
    expect(controller.getActiveChatState().targetLang).toBe('id');

    // Simulate real Web K ordering: URL hash switches to #-2140669347 BEFORE discussion tab mounts.
    window.location.hash = '#-2140669347';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await new Promise((r) => setTimeout(r, 10));

    const container = document.querySelector('#column-center .chats-container')!;
    const commentTab = document.createElement('div');
    commentTab.className = 'chat tabs-tab active';
    commentTab.setAttribute('data-type', 'discussion');
    commentTab.innerHTML = `
      <div class="sidebar-header topbar">
        <button class="btn-icon sidebar-close-button"></button>
        <div class="chat-info"><span class="peer-title" data-peer-id="-2140669347">66 Comments</span></div>
      </div>
      <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">
        <div class="bubble" data-mid="601">
          <div class="bubble-content">
            <div class="reply">
              <div class="reply-content">
                <div class="reply-title">ن</div>
                <div class="reply-subtitle" dir="auto">شلون اثنين اكرههم<img class="emoji" alt="❤️" src="https://web.telegram.org/k/e.png"></div>
              </div>
            </div>
            <div class="message spoilers-container" dir="auto">وحاط فيران؟<span class="time">00:29</span></div>
          </div>
        </div>
      </div></div></div>
    `;
    container.appendChild(commentTab);

    await new Promise((r) => setTimeout(r, 200));

    const replySubtitle = commentTab.querySelector('.reply-subtitle')!;
    const replyTitle = commentTab.querySelector('.reply-title')!;
    const commentMsg = commentTab.querySelector('.message')!;

    expect(controller.getActiveChatState().isCommentSection).toBe(true);
    expect(controller.getActiveChatState().targetLang).toBe('id');
    expect(commentMsg.classList.contains('tgtr-translated-host')).toBe(true);
    expect(commentMsg.textContent).toContain('Dan pasang Ferran?');
    expect(replySubtitle.classList.contains('tgtr-reply-quote')).toBe(true);
    expect(replySubtitle.textContent).toBe('Kenapa dua orang ini aku benci');
    expect(replyTitle.textContent).toBe('ن');

    // Simulate page reload directly on discussion URL #-2140669347 -> discussion link persists in storage!
    controller.destroy();
    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 80));

    expect(controller.getActiveChatState().isCommentSection).toBe(true);
    expect(controller.getActiveChatState().targetLang).toBe('id');
    expect(commentMsg.textContent).toContain('Dan pasang Ferran?');
    expect(replySubtitle.textContent).toBe('Kenapa dua orang ini aku benci');
  });

  it('translates monospace code rules, pinned banner, active header title, and left sidebar rows only for configured channels while keeping Indo chats untouched', async () => {
    document.documentElement.className = 'night';
    window.location.hash = '#@barca_New_arab';
    document.body.innerHTML = `
      <div id="column-left">
        <div class="chatlist-parts">
          <ul class="chatlist">
            <li class="chatlist-chat" data-peer-id="-100111">
              <div class="dialog-title"><span class="peer-title">AJA SENDIRI</span></div>
              <div class="dialog-subtitle"><span class="user-last-message"><span class="peer-title">evans.</span>: cek jam dibilang</span></div>
            </li>
            <li class="chatlist-chat active" data-peer-id="-100999">
              <div class="dialog-title"><span class="peer-title">برشلونة نيوز <img class="emoji" alt="🔵"></span></div>
              <div class="dialog-subtitle"><span class="user-last-message"><span class="peer-title">صالح</span>: مقطع فيديو جديد للنجم</span></div>
            </li>
            <li class="chatlist-chat" data-peer-id="-100222">
              <div class="dialog-title"><span class="peer-title">أخبار الكرة وأهداف | OFFSIDE</span></div>
              <div class="dialog-subtitle"><span class="user-last-message">هدف أستون فيلا الثالث كامل</span></div>
            </li>
            <li class="chatlist-chat" data-peer-id="-100333">
              <div class="dialog-title"><span class="peer-title">Media Offside</span></div>
              <div class="dialog-subtitle"><span class="user-last-message">هدف كوفنتري كامل</span></div>
            </li>
          </ul>
        </div>
      </div>
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab active" data-type="chat">
            <div class="sidebar-header topbar">
              <div class="chat-info-container">
                <div class="chat-info">
                  <span class="peer-title" data-peer-id="-100999"><img class="emoji" alt="🔴"> برشلونة نيوز <img class="emoji" alt="🔵"></span>
                </div>
              </div>
              <div class="pinned-container pinned-message">
                <div class="pinned-message-title">Pinned Message</div>
                <div class="pinned-container-subtitle pinned-message-subtitle" dir="auto">Photo, #المباراة_القادمة الليغا</div>
              </div>
            </div>
            <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">
              <div class="bubble" data-mid="101">
                <div class="bubble-content">
                  <div class="message spoilers-container" dir="auto">
                    برشلونه ضد سلتا فيغو<br>
                    <code class="monospace-text">1. ممنوع كتابة أكثر من توقع</code>
                    <span class="time">22:20</span>
                  </div>
                </div>
              </div>
            </div></div></div>
          </div>
        </div>
      </div>
    `;

    await setChatRule('#@barca_New_arab', { title: 'برشلونة نيوز', targetLang: 'en' });
    await setChatRule('#@Offsideahdaff', { title: 'أخبار الكرة وأهداف | OFFSIDE', targetLang: 'en' });
    await setChatRule('#-100333', { title: 'Media Offside', targetLang: 'en' });

    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 80));

    // Monospace <code> Arabic rule translated in-place preserving <code>
    const monoEl = document.querySelector<HTMLElement>('.message code.monospace-text')!;
    expect(monoEl.textContent).toBe('1. Posting more than one prediction is prohibited');

    // Pinned banner translated without touching "Pinned Message" title
    expect(document.querySelector('.pinned-message-title')?.textContent).toBe('Pinned Message');
    expect(document.querySelector('.pinned-message-subtitle')?.textContent).toBe(
      'Photo, #Next_Match La Liga Round 15',
    );

    // Header title translated keeping canonical title intact in controller state
    const headerTitleEl = document.querySelector<HTMLElement>('.topbar .peer-title')!;
    expect(headerTitleEl.textContent?.trim()).toBe('Barcelona News');
    expect(headerTitleEl.querySelectorAll('img.emoji')).toHaveLength(2);
    expect(controller.getActiveChatState().title).toBe('برشلونة نيوز');

    // Left sidebar: Barca (peerId alias) + OFFSIDE (title match) translated; Media Offside keeps Latin title + translates Arabic preview; AJA SENDIRI untouched
    const rows = Array.from(document.querySelectorAll<HTMLElement>('#column-left .chatlist-chat'));
    expect(rows[0]!.querySelector('.peer-title')?.textContent).toBe('AJA SENDIRI');
    expect(rows[0]!.querySelector('.user-last-message')?.textContent).toBe('evans.: cek jam dibilang');
    expect(rows[0]!.querySelector('[data-tgtr-state]')).toBeNull();

    expect(rows[1]!.querySelector('.dialog-title .peer-title')?.textContent?.trim()).toBe('Barcelona News');
    expect(rows[1]!.querySelector('.user-last-message')?.textContent).toContain('New video clip for the star');
    expect(rows[1]!.querySelector('.user-last-message .peer-title')?.textContent).toBe('صالح');

    expect(rows[2]!.querySelector('.dialog-title .peer-title')?.textContent).toBe('Football News & Goals | OFFSIDE');
    expect(rows[2]!.querySelector('.user-last-message')?.textContent).toBe('Aston Villa third goal complete');

    expect(rows[3]!.querySelector('.dialog-title .peer-title')?.textContent).toBe('Media Offside');
    expect(rows[3]!.querySelector('.user-last-message')?.textContent).toBe('Coventry goal complete');

    // Live sidebar update re-translates new incoming Arabic preview
    const barcaPreview = rows[1]!.querySelector<HTMLElement>('.user-last-message')!;
    const textNode = Array.from(barcaPreview.childNodes).find((n) => n.nodeType === Node.TEXT_NODE)!;
    textNode.nodeValue = 'يسربون نتيجة مباراة الليلة';
    await new Promise((r) => setTimeout(r, 120));
    expect(barcaPreview.textContent).toContain('Leaking tonight match result');

    // Switching @barca_New_arab back to Asli restores its post, pinned banner, header title, and sidebar row while keeping OFFSIDE translated
    await controller.updateActiveChatLanguage('off');
    await new Promise((r) => setTimeout(r, 40));
    expect(monoEl.textContent).toBe('1. ممنوع كتابة أكثر من توقع');
    expect(document.querySelector('.pinned-message-subtitle')?.textContent).toBe('Photo, #المباراة_القادمة الليغا');
    expect(headerTitleEl.textContent?.trim()).toBe('برشلونة نيوز');
    expect(rows[1]!.querySelector('.dialog-title .peer-title')?.textContent?.trim()).toBe('برشلونة نيوز');
    expect(rows[2]!.querySelector('.dialog-title .peer-title')?.textContent).toBe('Football News & Goals | OFFSIDE');
  });

  it('translates Arabic hashtags, long 15+ segment posts via chunked fallback, service pinned bubbles, avoids double periods, and prevents peerAliases race on hashchange', async () => {
    document.documentElement.className = 'night';
    window.location.hash = '#@barca_New_arab';
    document.body.innerHTML = `
      <div id="column-left">
        <div class="chatlist-parts">
          <ul class="chatlist">
            <li class="chatlist-chat" data-peer-id="-100111">
              <div class="dialog-title"><span class="peer-title">AJA SENDIRI</span></div>
              <div class="dialog-subtitle"><span class="user-last-message">tumpuk sampe ketemu</span></div>
            </li>
            <li class="chatlist-chat active" data-peer-id="-100999">
              <div class="dialog-title"><span class="peer-title">برشلونة نيوز</span></div>
              <div class="dialog-subtitle"><span class="user-last-message">هدف</span></div>
            </li>
          </ul>
        </div>
      </div>
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab active" data-type="chat">
            <div class="sidebar-header topbar">
              <div class="chat-info"><span class="peer-title" data-peer-id="-100999">برشلونة نيوز</span></div>
            </div>
            <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">
              <div class="bubble service" data-mid="501">
                <div class="bubble-content">
                  <div class="service-msg" dir="rtl"><span class="peer-title">برشلونة نيوز</span> pinned "<span>Photo, #المباراة_القادمة | اللاليغا - الجولة 15</span>"</div>
                </div>
              </div>
              <div class="bubble" data-mid="502">
                <div class="bubble-content">
                  <div class="message spoilers-container" dir="auto">
                    <a class="anchor-hashtag" href="#تاريخ_المباراة">#تاريخ_المباراة</a> : <b>السبت 5 ديسمبر</b><br>
                    <a class="anchor-hashtag" href="#توقيت_المباراة">#توقيت_المباراة</a> : <b>الساعة 11:00 مساء</b><br>
                    <a class="anchor-hashtag" href="#القناة_الناقلة">#القناة_الناقلة</a> : <b>قناة بي إن سبورتس</b><br>
                    <a class="anchor-hashtag" href="#معلق_المباراة">#معلق_المباراة</a> : <b>أحمد البلوشي</b><br>
                    <a class="anchor-hashtag" href="#حكم_المباراة">#حكم_المباراة</a> : <b>خوسيه سانشيز</b><br>
                    <a class="anchor-hashtag" href="#ملعب_المباراة">#ملعب_المباراة</a> : <b>كامب نو - برشلونة</b><br>
                    <a class="anchor-hashtag" href="#هاشتاك_المباراة">#هاشتاك_المباراة</a> <a class="anchor-hashtag" href="#BarçaCelta">#BarçaCelta</a><br>
                    <a class="anchor-hashtag" href="#أندير_هيريرا">#أندير_هيريرا</a> <u>نحن سعداء جداً بمواجهة برشلونة</u> .
                    <span class="time">21:45</span>
                  </div>
                </div>
              </div>
            </div></div></div>
          </div>
        </div>
      </div>
    `;

    await setChatRule('#@barca_New_arab', { title: 'برشلونة نيوز', targetLang: 'en' });
    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 120));

    // Service message translated in-place preserving center layout without badge
    const svcEl = document.querySelector('.bubble.service .service-msg')!;
    expect(svcEl.textContent).toContain('Barcelona News');
    expect(svcEl.textContent).toContain('Photo, #Next_Match | La Liga - Round 15');
    expect(svcEl.querySelector('.tgtr-badge')).toBeNull();

    // Long 15-segment post translated via chunked fallback + hashtags preserved as <a> + no double periods on <u> .
    const postMsg = document.querySelector('[data-mid="502"] .message')!;
    expect(postMsg.querySelector('a.anchor-hashtag[href="#تاريخ_المباراة"]')?.textContent).toBe('#Match_Date');
    expect(postMsg.querySelector('a.anchor-hashtag[href="#هاشتاك_المباراة"]')?.textContent).toBe('#Match_Hashtag');
    expect(postMsg.querySelector('a.anchor-hashtag[href="#أندير_هيريرا"]')?.textContent).toBe('#Ander_Herrera');
    expect(postMsg.querySelector('a.anchor-hashtag[href="#BarçaCelta"]')?.textContent).toBe('#BarçaCelta');
    expect(postMsg.querySelector('u')?.textContent).toBe('we are very happy to face Barcelona');
    expect(postMsg.textContent).not.toContain('Barcelona. .');

    // Race check: switch hash BEFORE DOM updates to an unconfigured Indonesian chat -> Barca's peerId (-100999) must NOT poison or unbind Barca!
    window.location.hash = '#@indo_chat';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await new Promise((r) => setTimeout(r, 40));

    // Sidebar Barca row MUST stay translated under its original handle rule, and AJA SENDIRI stays untouched
    const sidebarRows = Array.from(document.querySelectorAll('#column-left .chatlist-chat'));
    expect(sidebarRows[0]!.querySelector('.peer-title')?.textContent).toBe('AJA SENDIRI');
    expect(sidebarRows[1]!.querySelector('.dialog-title .peer-title')?.textContent).toBe('Barcelona News');
  });

  it('translates V1.5 blind spots (Poll, Link Preview, Media Caption, Profile Bio), applies custom glossary updates, triggers/dismisses auto-offer, and translates/undoes Input Box', async () => {
    document.documentElement.className = 'night';
    window.location.hash = '#@new_arab_club';
    document.body.innerHTML = `
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab active" data-type="chat" data-peer-id="-100888">
            <div class="sidebar-header topbar">
              <div class="chat-info"><span class="peer-title" data-peer-id="-100888">نادي برشلونة</span></div>
            </div>
            <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">
              <div class="bubble" data-mid="10">
                <div class="bubble-content">
                  <div class="message"><span class="translatable-message">هدف بيدري كامل<span class="time">20:00</span></span></div>
                  <div class="poll-element">
                    <div class="poll-question">أفضل لاعب؟</div>
                    <div class="poll-answer"><span class="poll-answer-text">بيدري</span><span class="poll-answer-percents">80%</span></div>
                  </div>
                  <div class="webpage">
                    <div class="webpage-name">SPORT</div>
                    <div class="webpage-title">تصريح المدرب</div>
                  </div>
                </div>
              </div>
              <div class="bubble" data-mid="11">
                <div class="bubble-content">
                  <div class="message"><span class="translatable-message">نحن سعداء بهذه النتيجة الرائعة<span class="time">20:05</span></span></div>
                </div>
              </div>
            </div></div></div>
            <div class="input-message-input" contenteditable="true"></div>
          </div>
        </div>
      </div>
      <div id="column-right">
        <div class="profile-content">
          <div class="row"><div class="row-title pre-wrap">القناة الرسمية للنادي</div><div class="row-subtitle">Bio</div></div>
        </div>
      </div>
      <div class="media-viewer-whole">
        <div class="media-viewer-caption"><span class="translatable-message">لقطة الهدف الأول</span></div>
      </div>
    `;

    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 80));

    // Unconfigured foreign channel triggers non-intrusive auto-offer on pill
    const pillShadow = document.getElementById('tgtr-chat-pill')!.shadowRoot!;
    const offerCard = pillShadow.querySelector<HTMLElement>('.offer-card')!;
    expect(offerCard.getAttribute('data-open')).toBe('true');
    expect(offerCard.textContent).toContain('Teks Arab terdeteksi');

    // Accepting EN via controller translates all 4 blind spots while leaving .webpage-name & .poll-answer-percents untouched
    await controller.updateActiveChatLanguage('en');
    await new Promise((r) => setTimeout(r, 80));

    expect(offerCard.getAttribute('data-open')).toBe('false');
    expect(document.querySelector('[data-mid="10"] .translatable-message')?.textContent).toContain('Pedri goal complete');
    expect(document.querySelector('.poll-question')?.textContent).toBe('Best player?');
    expect(document.querySelector('.poll-answer-text')?.textContent).toBe('Pedri');
    expect(document.querySelector('.poll-answer-percents')?.textContent).toBe('80%');
    expect(document.querySelector('.webpage-name')?.textContent).toBe('SPORT');
    expect(document.querySelector('.webpage-title')?.textContent).toBe('Coach statement');
    expect(document.querySelector('.media-viewer-caption')?.textContent).toBe('First goal clip');
    expect(document.querySelector('#column-right .row-title')?.textContent).toBe('Official club channel');

    // Adding a scoped glossary rule updates cacheEpoch & re-translates message with custom target
    await upsertGlossaryEntry({
      id: 'gl-clip',
      source: 'كامل',
      target: 'full clip',
      mode: 'replace',
      scope: '#@new_arab_club',
      targetLang: 'all',
      enabled: true,
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(document.querySelector('[data-mid="10"] .translatable-message')?.textContent).toContain('Pedri goal full clip');

    // Input Box Translator translates Indonesian draft -> Arabic matching channel language & Undo restores original draft
    const inputEl = document.querySelector<HTMLElement>('.input-message-input')!;
    inputEl.textContent = 'Siapa yang main malam ini?';
    await controller.translateActiveInputBox();
    expect(inputEl.textContent).toBe('من سيلعب الليلة؟');

    const inputOverlayShadow = document.getElementById('tgtr-input-overlay')!.shadowRoot!;
    const undoBtn = Array.from(inputOverlayShadow.querySelectorAll('button')).find(
      (b) => b.textContent === 'Undo',
    )!;
    expect(undoBtn.hidden).toBe(false);
    undoBtn.click();
    expect(inputEl.textContent).toBe('Siapa yang main malam ini?');

    // Dismissing auto-offer on another foreign channel persists across reload
    window.location.hash = '#@another_arab_channel';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await new Promise((r) => setTimeout(r, 80));
    expect(offerCard.getAttribute('data-open')).toBe('true');
    const closeOfferBtn = pillShadow.querySelector<HTMLButtonElement>('.offer-close')!;
    closeOfferBtn.click();
    await new Promise((r) => setTimeout(r, 40));
    expect(offerCard.getAttribute('data-open')).toBe('false');

    controller.destroy();
    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 80));
    const pillShadowAfter = document.getElementById('tgtr-chat-pill')!.shadowRoot!;
    expect(pillShadowAfter.querySelector('.offer-card')?.getAttribute('data-open')).toBe('false');
  });

  it('hides input chip automatically in Indonesian Asli DMs, ignores ms misdetection, allows Alt+Shift+T, and avoids duplicate options with SVG flags', async () => {
    document.documentElement.className = 'night';
    window.location.hash = '#@seven_indo_dm';
    document.body.innerHTML = `
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab active" data-type="chat" data-peer-id="777111">
            <div class="sidebar-header topbar">
              <div class="chat-info"><span class="peer-title" data-peer-id="777111">evans.</span></div>
            </div>
            <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">
              <div class="bubble" data-mid="1">
                <div class="bubble-content">
                  <div class="message"><span class="translatable-message">Pada greedy cuk kwkwk<span class="time">10:00</span></span></div>
                </div>
              </div>
              <div class="bubble" data-mid="2">
                <div class="bubble-content">
                  <div class="message"><span class="translatable-message">lu liat aja nah pro itu dihitamkan<span class="time">10:02</span></span></div>
                </div>
              </div>
            </div></div></div>
            <div class="input-message-input" contenteditable="true" tabindex="0"></div>
          </div>
        </div>
      </div>
    `;

    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 80));

    const inputEl = document.querySelector<HTMLElement>('.input-message-input')!;
    inputEl.textContent = 'gokill sihh';
    inputEl.focus();
    inputEl.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 40));

    // Indonesian DM in Asli mode must NOT auto-popup floating input chip
    const mountedBefore = document.getElementById('tgtr-input-overlay');
    if (mountedBefore) {
      expect(mountedBefore.shadowRoot?.querySelector('.card')?.getAttribute('data-open')).toBe('false');
    }

    // Even if Google previously misdetected Latin message in that chat as Malay ('ms'),
    // manual Alt+Shift+T defaults to 'en' (never 'ms' or 'ar')
    sendMessageSpy.mockClear();
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'T', altKey: true, shiftKey: true, bubbles: true, cancelable: true }),
    );
    await new Promise((r) => setTimeout(r, 60));

    expect(sendMessageSpy).toHaveBeenCalledTimes(1);
    const reqArg = sendMessageSpy.mock.calls[0]![0] as TranslateRequestMessage;
    expect(reqArg.targetLang).toBe('en');

    const overlayShadow = document.getElementById('tgtr-input-overlay')!.shadowRoot!;
    expect(overlayShadow.querySelector('.card')?.getAttribute('data-open')).toBe('true');

    // Direct InputTranslatorOverlay checks: crisp SVG flags, readable names, zero duplicate custom options
    const onChangeSpy = vi.fn();
    const standalone = new InputTranslatorOverlay({
      onTranslate: () => {},
      onChangeTargetLang: onChangeSpy,
      onUndo: () => {},
      onDismiss: () => {},
    });

    for (let i = 0; i < 5; i++) {
      standalone.update({
        status: 'ready',
        dark: true,
        targetLang: 'pt',
        anchorEl: inputEl,
      });
    }

    const standaloneShadow = document.getElementById('tgtr-input-overlay')!.shadowRoot!;
    const trigger = standaloneShadow.querySelector<HTMLButtonElement>('.lang-trigger')!;
    const menu = standaloneShadow.querySelector<HTMLElement>('.lang-menu')!;
    expect(trigger.querySelector('.flag-svg')).not.toBeNull();
    expect(menu.hidden).toBe(true);

    // Repeating custom code must appear exactly once, alongside readable options
    expect(menu.querySelectorAll('[data-code="pt"]')).toHaveLength(1);
    const arOpt = menu.querySelector<HTMLButtonElement>('[data-code="ar"]')!;
    expect(arOpt.querySelector('.flag-svg')).not.toBeNull();
    expect(arOpt.textContent).toContain('Arab');

    trigger.click();
    expect(menu.hidden).toBe(false);
    expect(standalone.isMenuOpen()).toBe(true);

    const idOpt = menu.querySelector<HTMLButtonElement>('[data-code="id"]')!;
    expect(idOpt.textContent).toContain('Indonesia');
    idOpt.click();
    expect(onChangeSpy).toHaveBeenCalledWith('id');
    expect(menu.hidden).toBe(true);

    standalone.destroy();
  });

  it('hides floating pill on empty Web K home screen and toggles cleanly when opening/closing a chat panel', async () => {
    document.documentElement.className = 'night';
    window.location.hash = '';
    document.body.innerHTML = `
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab" data-type="chat" data-peer-id="-100999">
            <div class="top"><div class="chat-info"><span class="peer-title" data-peer-id="-100999">برشلونة نيوز</span></div></div>
            <div class="bubbles"><div class="scrollable"><div class="bubbles-inner"></div></div></div>
          </div>
          <div class="empty-chat-tips">Appearance · Color theme</div>
        </div>
      </div>
    `;

    await setChatRule('#-100999', { title: 'برشلونة نيوز', targetLang: 'en' });
    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 60));

    // Empty home screen: pill MUST NOT show even with a cached inactive .chat tab in DOM!
    expect(controller.getActiveChatState().chatKey).toBeNull();
    const pillEl = document.getElementById('tgtr-chat-pill');
    if (pillEl) {
      expect(pillEl.shadowRoot?.querySelector('.wrap')?.getAttribute('data-hidden')).toBe('true');
    }

    // Open a chat panel -> pill becomes visible
    const chatTab = document.querySelector<HTMLElement>('.chat.tabs-tab')!;
    chatTab.classList.add('active');
    window.location.hash = '#-100999';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await new Promise((r) => setTimeout(r, 60));

    expect(controller.getActiveChatState().chatKey).toBe('peer:-100999');
    expect(document.getElementById('tgtr-chat-pill')?.shadowRoot?.querySelector('.wrap')?.getAttribute('data-hidden')).toBe('false');

    // Return to empty screen (chat closed / .active removed) -> pill hides immediately
    chatTab.classList.remove('active');
    window.location.hash = '';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await new Promise((r) => setTimeout(r, 60));

    expect(controller.getActiveChatState().chatKey).toBeNull();
    expect(document.getElementById('tgtr-chat-pill')?.shadowRoot?.querySelector('.wrap')?.getAttribute('data-hidden')).toBe('true');
  });

  it('wipes legacy poisoned peer aliases, prevents private DM sidebar leaks, and blocks cross-chat alias poisoning during fast switches', async () => {
    document.documentElement.className = 'night';
    window.location.hash = '#@bon_dm';
    await getBrowserApi().storageLocal.set({
      tgtr_peer_aliases: { 'peer:555001': 'handle:@barca_new_arab' },
    });
    await setChatRule('#@barca_New_arab', { title: 'برشلونة نيوز', targetLang: 'en' });

    document.body.innerHTML = `
      <div id="column-left">
        <div class="chatlist-parts">
          <ul class="chatlist">
            <li class="chatlist-chat active" data-peer-id="555001">
              <div class="dialog-title"><span class="peer-title">bon</span></div>
              <div class="dialog-subtitle"><span class="user-last-message">نحن سعداء جداً</span></div>
            </li>
            <li class="chatlist-chat" data-peer-id="-100999">
              <div class="dialog-title"><span class="peer-title">🔴 برشلونة نيوز 🔵</span></div>
              <div class="dialog-subtitle"><span class="user-last-message">هدف كوفنتري كامل</span></div>
            </li>
          </ul>
        </div>
      </div>
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab active" data-type="chat" data-peer-id="555001">
            <div class="sidebar-header topbar">
              <div class="chat-info"><span class="peer-title" data-peer-id="555001">bon</span></div>
            </div>
            <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">
              <div class="bubble" data-mid="1"><div class="bubble-content"><div class="message">bisa, mungkin bisa<span class="time">21:33</span></div></div></div>
            </div></div></div>
          </div>
        </div>
      </div>
    `;

    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 80));

    // Legacy poisoned alias was automatically removed
    const legacyCheck = await getBrowserApi().storageLocal.get('tgtr_peer_aliases');
    expect(legacyCheck.tgtr_peer_aliases).toBeUndefined();

    // Private DM "bon" MUST NOT inherit Barca rule even though its preview contains Arabic script
    const rows = Array.from(document.querySelectorAll('#column-left .chatlist-chat'));
    expect(rows[0]!.querySelector('.user-last-message')?.textContent).toBe('نحن سعداء جداً');
    expect(rows[0]!.querySelector('[data-tgtr-state]')).toBeNull();

    // Simulate fast hash switch to #@barca_New_arab while active DOM header still shows bon (peer:555001)
    window.location.hash = '#@barca_New_arab';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await new Promise((r) => setTimeout(r, 40));

    const v2Check = await getBrowserApi().storageLocal.get('tgtr_peer_aliases_v2');
    const aliasMap = (v2Check.tgtr_peer_aliases_v2 ?? {}) as Record<string, string>;
    expect(aliasMap['peer:555001']).toBeUndefined();
    expect(rows[0]!.querySelector('.user-last-message')?.textContent).toBe('نحن سعداء جداً');
  });

  it('auto-hides InputTranslatorOverlay immediately when Telegram compose box becomes empty while still focused', async () => {
    document.documentElement.className = 'night';
    window.location.hash = '#-100999';
    document.body.innerHTML = `
      <div id="column-center">
        <div class="chat tabs-tab active" data-type="chat" data-peer-id="-100999">
          <div class="top"><div class="chat-info"><span class="peer-title" data-peer-id="-100999">Offside</span></div></div>
          <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">
            <div class="bubble" data-mid="1"><div class="bubble-content"><div class="message"><span class="translatable-message">هدف رائع</span></div></div></div>
          </div></div></div>
          <div id="tg-compose" class="input-message-input" contenteditable="true">halo</div>
        </div>
      </div>
    `;

    await setChatRule('#-100999', { title: 'Offside', targetLang: 'en' });
    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 40));

    const compose = document.getElementById('tg-compose')!;
    compose.focus();
    compose.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    compose.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));

    const overlayShadow = document.getElementById('tgtr-input-overlay')!.shadowRoot!;
    expect(overlayShadow.querySelector('.card')?.getAttribute('data-open')).toBe('true');

    // Simulate translating then sending (compose emptied via DOM mutation without blur or input event)
    overlayShadow.querySelector<HTMLButtonElement>('.btn.primary')!.click();
    await new Promise((r) => setTimeout(r, 40));
    expect(overlayShadow.querySelector('.card')?.getAttribute('data-status')).toBe('done');

    compose.innerHTML = '<br>';
    await new Promise((r) => setTimeout(r, 40));
    expect(overlayShadow.querySelector('.card')?.getAttribute('data-open')).toBe('false');
  });
});
