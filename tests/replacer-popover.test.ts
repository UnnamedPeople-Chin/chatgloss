import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloneSanitizedOriginal, extractCleanMessageText } from '../src/content/adapters/sanitize';
import { TelegramWebAAdapter } from '../src/content/adapters/telegram-web-a';
import { TelegramWebKAdapter } from '../src/content/adapters/telegram-web-k';
import { makeCacheKey, TranslationCache } from '../src/content/cache';
import { CatchupPanel, computeCatchupPanelPosition } from '../src/content/catchup-panel';
import {
  computeDraggedPillLayout,
  FloatingChatPill,
  getDefaultSitePillLayout,
  resolveEffectivePillLayout,
} from '../src/content/chat-pill';
import { OriginalHoverPopover } from '../src/content/hover-popover';
import {
  isRecordIntact,
  renderErrorState,
  renderLoadingState,
  renderTranslatedState,
  restoreAllMessages,
  type TranslatedRecord,
} from '../src/content/replacer';
import {
  applyTranslatedSegmentValue,
  applyUnicodeFontStyle,
  collectTranslatableSegments,
  decodeTranslatedSegments,
  encodeSegmentsForTranslation,
  splitWrapperAffixes,
} from '../src/content/segments';

describe('TranslationCache', () => {
  it('stores and retrieves translations from memory LRU and invalidates on epoch bump', async () => {
    const cache = new TranslationCache();
    const key = makeCacheKey('google-free', 'id', 'إعادة الهدف.', 1);

    expect(await cache.get(key)).toBeNull();
    await cache.set({
      key,
      translatedText: 'Tayangan ulang gol.',
      detectedSourceLang: 'ar',
      provider: 'google-free',
    });

    const hit = await cache.get(key);
    expect(hit?.translatedText).toBe('Tayangan ulang gol.');

    cache.setEpoch(Date.now() + 1000);
    expect(await cache.get(key)).toBeNull();
  });
});

describe('segment codec & wrapper affixes', () => {
  it('preserves leading/trailing unmatched brackets around custom emojis', () => {
    expect(splitWrapperAffixes('] ليدز يونايتد 2-1 إبسويتش تاون [')).toEqual({
      prefix: '] ',
      core: 'ليدز يونايتد 2-1 إبسويتش تاون',
      suffix: ' [',
    });
    expect(splitWrapperAffixes('• [')).toEqual({
      prefix: '• ',
      core: '',
      suffix: '[',
    });
  });

  it('encodes and decodes numbered multi-segment strings even without space after marker', () => {
    const decoded = decodeTranslatedSegments(
      '⟦0⟧ End of match:\n⟦1⟧Leeds United 2-1 Ipswich Town\n⟦2⟧ Dominic Calvert-Lewin',
      3,
    );
    expect(decoded).toEqual([
      'End of match:',
      'Leeds United 2-1 Ipswich Town',
      'Dominic Calvert-Lewin',
    ]);
    expect(decodeTranslatedSegments('⟦0⟧ Only one', 3)).toBeNull();
    expect(decodeTranslatedSegments('First chunk\n【1】 Second chunk\n⟦2⟧ Third chunk', 3)).toEqual([
      'First chunk',
      'Second chunk',
      'Third chunk',
    ]);
  });
});

describe('in-place segment translation preserving custom animated emojis & hover popover', () => {
  const adapter = new TelegramWebAAdapter();
  let popover: OriginalHoverPopover;

  beforeEach(() => {
    document.body.innerHTML = `
      <div class="Message message-list-item" data-message-id="9001">
        <div class="content-inner">
          <div class="ForwardedFrom">Forwarded from OFFSIDE</div>
          <div class="text-content clearfix with-meta" dir="auto">
            <custom-emoji-element class="custom-emoji" data-doc-id="5001"><img class="emoji" alt="🚨" src="https://web.telegram.org/k/e1.png"></custom-emoji-element>
            | نهاية المباراة [الدوري الإنجليزي الممتاز]:<br>
            • [<custom-emoji-element class="custom-emoji" data-doc-id="5002"><canvas class="custom-emoji-canvas"></canvas></custom-emoji-element>] ليدز يونايتد 2-1 إبسويتش تاون [<custom-emoji-element class="custom-emoji" data-doc-id="5003"></custom-emoji-element>]<br>
            دومينيك كالفرت لوين <img class="emoji" alt="🅰️" src="https://web.telegram.org/a/img-apple-64/1f170.png"> نيكو إلفيدي.
            <span class="MessageMeta" dir="ltr">385 Mohamed 23:53</span>
          </div>
        </div>
        <button class="CommentButton">Leave a comment</button>
      </div>
    `;
    popover = new OriginalHoverPopover({
      getHoverDelayMs: () => 0,
      isDarkTheme: () => true,
      onTogglePeekOriginal: () => {},
    });
  });

  afterEach(() => {
    popover.destroy();
    restoreAllMessages(document);
  });

  it('translates #text nodes in-place while keeping custom-emoji-element, img.emoji, .MessageMeta, and buttons live and visible', () => {
    const msg = adapter.findMessages(document)[0]!;
    const originalMetaNode = msg.textContainer.querySelector('.MessageMeta')!;
    const sirenCustomEmoji = msg.textContainer.querySelector('custom-emoji-element[data-doc-id="5001"]')!;
    const leedsCustomEmoji = msg.textContainer.querySelector('custom-emoji-element[data-doc-id="5002"]')!;
    const ipswichCustomEmoji = msg.textContainer.querySelector('custom-emoji-element[data-doc-id="5003"]')!;
    const assistEmoji = msg.textContainer.querySelector('img.emoji[alt="🅰️"]')!;
    const commentBtn = document.querySelector('.CommentButton')!;

    const originalPlainText = extractCleanMessageText(msg.textContainer, msg.preserveMetaSelector);
    const originalFragment = cloneSanitizedOriginal(msg.textContainer, msg.preserveMetaSelector);
    const segments = collectTranslatableSegments(msg.textContainer, msg.preserveMetaSelector);
    expect(segments.length).toBe(4);
    expect(encodeSegmentsForTranslation(segments)).toContain('⟦0⟧ نهاية المباراة [الدوري الإنجليزي الممتاز]:');

    const decoded = [
      'End of match [English Premier League]:',
      'Leeds United 2-1 Ipswich Town',
      'Dominic Calvert-Lewin',
      'Nico Elvedi.',
    ];
    segments.forEach((seg, i) => {
      seg.translatedValue = applyTranslatedSegmentValue(seg, decoded[i]!);
    });

    renderLoadingState(msg.textContainer, 'h1');
    const loadingEl = msg.textContainer.querySelector('.tgtr-status')!;
    expect(loadingEl).not.toBeNull();
    expect(loadingEl.getAttribute('role')).toBe('status');
    expect(loadingEl.querySelector('.tgtr-spinner')).not.toBeNull();
    expect(loadingEl.textContent).toContain('Translating\u2026');

    const record: TranslatedRecord = {
      message: msg,
      hash: 'h1',
      targetLang: 'en',
      translatedText: decoded.join('\n'),
      detectedSourceLang: 'ar',
      displayMode: 'replace',
      peekingOriginal: false,
      segments,
      originalFragment,
      originalPlainText,
    };

    renderTranslatedState(record, {
      onAttachHoverTrigger: (containerEl, badgeEl, rec, signal) =>
        popover.attachTrigger(containerEl, badgeEl, rec, signal),
      onTogglePeekOriginal: () => {},
    });

    expect(msg.textContainer.classList.contains('tgtr-translated-host')).toBe(true);
    expect(msg.textContainer.getAttribute('dir')).toBe('ltr');
    expect(isRecordIntact(record)).toBe(true);

    // Every custom logo, Apple emoji, metadata node, and button stays the exact live DOM element & unhidden!
    expect(msg.textContainer.contains(sirenCustomEmoji)).toBe(true);
    expect(msg.textContainer.contains(leedsCustomEmoji)).toBe(true);
    expect(msg.textContainer.contains(ipswichCustomEmoji)).toBe(true);
    expect(msg.textContainer.contains(assistEmoji)).toBe(true);
    expect(msg.textContainer.contains(originalMetaNode)).toBe(true);
    expect(document.body.contains(commentBtn)).toBe(true);
    expect(getComputedStyle(leedsCustomEmoji).display).not.toBe('none');
    expect(getComputedStyle(assistEmoji).display).not.toBe('none');

    // Brackets around custom emojis remain intact and words are translated
    expect(msg.textContainer.textContent).toContain('| End of match [English Premier League]:');
    expect(msg.textContainer.textContent).toContain('] Leeds United 2-1 Ipswich Town [');
    expect(msg.textContainer.textContent).toContain('Dominic Calvert-Lewin');
    expect(msg.textContainer.textContent).toContain('Nico Elvedi.');

    // Hover popover still shows original Arabic RTL text from snapshot (NOT the mutated English text)
    const badge = msg.textContainer.querySelector<HTMLButtonElement>('.tgtr-badge')!;
    expect(badge.tagName).toBe('BUTTON');
    expect(badge.type).toBe('button');

    // Clicking the native badge pins/opens the dialog and allows clicking a second time to close.
    badge.click();
    expect(popover.isOpen()).toBe(true);
    const portal = document.getElementById('tgtr-hover-portal')!;
    const card = portal.shadowRoot!.querySelector('.card')!;
    expect(card.getAttribute('role')).toBe('dialog');
    expect(card.getAttribute('data-pinned')).toBe('true');

    const buttons = Array.from(portal.shadowRoot!.querySelectorAll<HTMLButtonElement>('button.btn'));
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(['Copy', 'View original']);

    const body = portal.shadowRoot!.querySelector('.body')!;
    expect(body.getAttribute('dir')).toBe('rtl');
    expect(body.textContent).toContain('نهاية المباراة [الدوري الإنجليزي الممتاز]');
    expect(body.textContent).not.toContain('End of match');
    expect(body.textContent).not.toContain('385 Mohamed');

    // Escape closes the dialog immediately.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(popover.isOpen()).toBe(false);

    // Re-open by click, then click again to toggle unpin close.
    badge.click();
    expect(popover.isOpen()).toBe(true);
    badge.click();
    expect(popover.isOpen()).toBe(false);

    // Kill switch restores original Arabic #text values and original dir
    restoreAllMessages(document);
    expect(msg.textContainer.classList.contains('tgtr-translated-host')).toBe(false);
    expect(msg.textContainer.getAttribute('dir')).toBe('auto');
    expect(msg.textContainer.querySelector('[data-tgtr-owned="true"]')).toBeNull();
    expect(msg.textContainer.textContent).toContain('ليدز يونايتد 2-1 إبسويتش تاون');
    expect(msg.textContainer.contains(leedsCustomEmoji)).toBe(true);
  });

  it('renders bilingual mode without mutating original text', () => {
    const msg = adapter.findMessages(document)[0]!;
    const segments = collectTranslatableSegments(msg.textContainer, msg.preserveMetaSelector);
    const record: TranslatedRecord = {
      message: msg,
      hash: 'h2',
      targetLang: 'en',
      translatedText: 'Leeds United 2-1 Ipswich Town',
      detectedSourceLang: 'ar',
      displayMode: 'bilingual',
      peekingOriginal: false,
      segments,
      originalFragment: cloneSanitizedOriginal(msg.textContainer, msg.preserveMetaSelector),
      originalPlainText: extractCleanMessageText(msg.textContainer, msg.preserveMetaSelector),
    };

    renderTranslatedState(record, {
      onAttachHoverTrigger: () => {},
      onTogglePeekOriginal: () => {},
    });

    expect(msg.textContainer.classList.contains('tgtr-translated-host')).toBe(false);
    expect(msg.textContainer.textContent).toContain('ليدز يونايتد');
    expect(msg.textContainer.querySelector('.tgtr-bilingual-block')?.textContent).toContain(
      'Leeds United 2-1 Ipswich Town',
    );
  });

  it('shows retry button on error without breaking original text', () => {
    const msg = adapter.findMessages(document)[0]!;
    const onRetry = vi.fn();
    renderErrorState(msg.textContainer, 'h3', 'Rate limit', onRetry);

    const retryBtn = msg.textContainer.querySelector<HTMLButtonElement>('.tgtr-inline-btn')!;
    expect(retryBtn.textContent).toBe('Retry');
    retryBtn.click();
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(msg.textContainer.classList.contains('tgtr-translated-host')).toBe(false);
  });

  it('FloatingChatPill renders sliding thumb, updates translating spinner attribute, and syncs pressed buttons', () => {
    const onSelect = vi.fn();
    const pill = new FloatingChatPill(onSelect);
    pill.update({
      visible: true,
      dark: true,
      targetLang: 'id',
      chatTitle: 'Media Offside',
      translating: true,
    });

    const host = document.getElementById('tgtr-chat-pill')!;
    expect(host).not.toBeNull();
    const wrap = host.shadowRoot!.querySelector('.wrap')!;
    expect(wrap.getAttribute('data-hidden')).toBe('false');
    expect(wrap.getAttribute('data-translating')).toBe('true');
    expect(wrap.getAttribute('data-active')).toBe('true');
    expect(host.shadowRoot!.querySelector('.seg-thumb')).not.toBeNull();

    const btns = Array.from(host.shadowRoot!.querySelectorAll<HTMLButtonElement>('button.btn'));
    expect(btns.find((b) => b.textContent === 'ID')?.getAttribute('aria-pressed')).toBe('true');
    expect(btns.find((b) => b.textContent === 'EN')?.getAttribute('aria-pressed')).toBe('false');

    btns.find((b) => b.textContent === 'EN')?.click();
    expect(onSelect).toHaveBeenCalledWith('en');

    pill.update({
      visible: false,
      dark: true,
      targetLang: 'off',
      chatTitle: 'Media Offside',
      translating: false,
    });
    expect(wrap.getAttribute('data-hidden')).toBe('true');
    expect(wrap.getAttribute('data-translating')).toBe('false');

    pill.destroy();
    expect(document.getElementById('tgtr-chat-pill')).toBeNull();
  });

  it('FloatingChatPill applies per-site smart defaults, supports minimize/expand, pointer/keyboard drag, reset, and adaptive CatchupPanel opening', () => {
    const prevW = window.innerWidth;
    const prevH = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });

    try {
      expect(getDefaultSitePillLayout('threads')).toEqual({
        anchorX: 'right',
        anchorY: 'bottom',
        offsetX: 18,
        offsetY: 76,
        collapsed: false,
        customPosition: false,
      });
      expect(getDefaultSitePillLayout('x')).toEqual({
        anchorX: 'right',
        anchorY: 'bottom',
        offsetX: 80,
        offsetY: 18,
        collapsed: false,
        customPosition: false,
      });
      expect(getDefaultSitePillLayout('github')).toEqual({
        anchorX: 'right',
        anchorY: 'bottom',
        offsetX: 18,
        offsetY: 18,
        collapsed: false,
        customPosition: false,
      });
      expect(getDefaultSitePillLayout('telegram', 320)).toEqual({
        anchorX: 'right',
        anchorY: 'top',
        offsetX: 320,
        offsetY: 64,
        collapsed: false,
        customPosition: false,
      });
      expect(
        resolveEffectivePillLayout({
          siteId: 'telegram',
          rightOffsetPx: 1400,
          viewportWidth: 1280,
          viewportHeight: 800,
          pillWidth: 260,
          pillHeight: 36,
        }).offsetX,
      ).toBe(1008);

      const layoutEvents: Array<ReturnType<typeof getDefaultSitePillLayout> | null> = [];
      const pill = new FloatingChatPill(
        () => {},
        () => {},
        () => {},
        (next) => layoutEvents.push(next),
      );
      pill.update({
        visible: true,
        dark: true,
        targetLang: 'id',
        siteId: 'threads',
        chatTitle: 'Threads · Feed Mode',
        brandLabel: 'CG · Threads',
        autoOffer: { label: 'Bahasa asing terdeteksi' },
      });

      const host = document.getElementById('tgtr-chat-pill')!;
      const dock = host.shadowRoot!.querySelector<HTMLElement>('.dock')!;
      const wrap = host.shadowRoot!.querySelector<HTMLElement>('.wrap')!;
      const brandBtn = host.shadowRoot!.querySelector<HTMLButtonElement>('button.brand')!;
      const miniLang = host.shadowRoot!.querySelector<HTMLElement>('.mini-lang')!;
      const collapseBtn = host.shadowRoot!.querySelector<HTMLButtonElement>('button.collapse-btn')!;

      // Smart default on Threads docks at bottom-right clear of search panel & FABs
      expect(dock.getAttribute('data-anchor-x')).toBe('right');
      expect(dock.getAttribute('data-anchor-y')).toBe('bottom');
      expect(dock.style.bottom).toBe('76px');
      expect(dock.style.right).toBe('18px');

      // Minimize collapses toolbar into compact CG + lang chip without marking customPosition
      collapseBtn.click();
      expect(wrap.getAttribute('data-collapsed')).toBe('true');
      expect(collapseBtn.getAttribute('aria-expanded')).toBe('false');
      expect(miniLang.hidden).toBe(false);
      expect(miniLang.textContent).toBe('ID');
      expect(layoutEvents.at(-1)).toMatchObject({
        anchorX: 'right',
        anchorY: 'bottom',
        collapsed: true,
        customPosition: false,
      });

      // Clicking collapsed brand handle expands back cleanly
      brandBtn.click();
      expect(wrap.getAttribute('data-collapsed')).toBe('false');
      expect(collapseBtn.getAttribute('aria-expanded')).toBe('true');
      expect(miniLang.hidden).toBe(true);
      expect(layoutEvents.at(-1)).toBeNull();

      // Pointer drag across to bottom-left quadrant snaps left/bottom and sets customPosition: true
      vi.spyOn(dock, 'getBoundingClientRect').mockReturnValue({
        left: 980,
        top: 688,
        width: 260,
        height: 36,
        right: 1240,
        bottom: 724,
        x: 980,
        y: 688,
        toJSON: () => ({}),
      });
      brandBtn.dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 1000, clientY: 700 }) as unknown as PointerEvent,
      );
      window.dispatchEvent(
        new MouseEvent('pointermove', { bubbles: true, clientX: 60, clientY: 710 }) as unknown as PointerEvent,
      );
      expect(dock.getAttribute('data-dragging')).toBe('true');
      window.dispatchEvent(
        new MouseEvent('pointerup', { bubbles: true, clientX: 60, clientY: 710 }) as unknown as PointerEvent,
      );
      expect(dock.getAttribute('data-dragging')).toBeNull();
      expect(dock.getAttribute('data-anchor-x')).toBe('left');
      expect(dock.getAttribute('data-anchor-y')).toBe('bottom');
      expect(layoutEvents.at(-1)).toEqual({
        anchorX: 'left',
        anchorY: 'bottom',
        offsetX: 40,
        offsetY: 66,
        collapsed: false,
        customPosition: true,
      });

      // CatchupPanel adapts to bottom-left anchor and opens upward
      const cu = new CatchupPanel({
        onRefresh: () => {},
        onClose: () => {},
        onOpenSettings: () => {},
      });
      cu.update({
        open: true,
        dark: true,
        targetLang: 'id',
        anchor: pill.getAnchorForCatchup(),
      });
      const cuPanel = document
        .getElementById('tgtr-catchup-panel')!
        .shadowRoot!.querySelector<HTMLElement>('.panel')!;
      expect(cuPanel.getAttribute('data-origin')).toBe('bottom-left');
      expect(cuPanel.style.left).toBe('40px');
      expect(cuPanel.style.bottom).toBe('110px');
      expect(cuPanel.style.top).toBe('auto');

      expect(
        computeCatchupPanelPosition({
          anchor: { anchorX: 'right', anchorY: 'top', offsetX: 20, offsetY: 64, pillHeight: 36 },
          viewportWidth: 1280,
          viewportHeight: 800,
        }),
      ).toEqual({
        horizontalSide: 'right',
        horizontalPx: 20,
        verticalSide: 'top',
        verticalPx: 108,
        origin: 'top-right',
      });

      // Keyboard drag moves left/up cleanly, and Home resets to site smart default
      brandBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      expect(layoutEvents.at(-1)?.customPosition).toBe(true);
      brandBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
      expect(layoutEvents.at(-1)).toBeNull();
      expect(dock.getAttribute('data-anchor-x')).toBe('right');
      expect(dock.getAttribute('data-anchor-y')).toBe('bottom');

      // Drag helper sanity check
      expect(
        computeDraggedPillLayout({
          left: -50,
          top: -30,
          pillWidth: 260,
          pillHeight: 36,
          viewportWidth: 1280,
          viewportHeight: 800,
        }),
      ).toEqual({
        anchorX: 'left',
        anchorY: 'top',
        offsetX: 12,
        offsetY: 12,
        collapsed: false,
        customPosition: true,
      });

      cu.destroy();
      pill.destroy();
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: prevW });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: prevH });
    }
  });

  it('translates compact reply quote in-place without adding a badge and shows Kutipan asli in hovercard', () => {
    const kAdapter = new TelegramWebKAdapter();
    document.body.innerHTML = `
      <div class="chat tabs-tab active">
        <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">
          <div class="bubble" data-mid="812">
            <div class="bubble-content">
              <div class="reply">
                <div class="reply-content">
                  <div class="reply-title">ن</div>
                  <div class="reply-subtitle" dir="auto">شلون اثنين اكرههم<img class="emoji" alt="❤️" src="https://web.telegram.org/k/e.png"></div>
                </div>
              </div>
              <div class="message" dir="auto">وحاط فيران؟<span class="time">00:29</span></div>
            </div>
          </div>
        </div></div></div>
      </div>
    `;

    const quoteMsg = kAdapter.findReplyQuotes(document)[0]!;
    const segments = collectTranslatableSegments(quoteMsg.textContainer, quoteMsg.preserveMetaSelector);
    segments[0]!.translatedValue = applyTranslatedSegmentValue(segments[0]!, 'Kenapa dua orang ini aku benci');

    const record: TranslatedRecord = {
      message: quoteMsg,
      hash: 'rq1',
      targetLang: 'id',
      translatedText: 'Kenapa dua orang ini aku benci',
      detectedSourceLang: 'ar',
      displayMode: 'replace',
      peekingOriginal: false,
      segments,
      originalFragment: cloneSanitizedOriginal(quoteMsg.textContainer, quoteMsg.preserveMetaSelector),
      originalPlainText: extractCleanMessageText(quoteMsg.textContainer, quoteMsg.preserveMetaSelector),
    };

    renderTranslatedState(record, {
      onAttachHoverTrigger: (containerEl, badgeEl, rec, signal) =>
        popover.attachTrigger(containerEl, badgeEl, rec, signal),
      onTogglePeekOriginal: () => {},
    });

    expect(isRecordIntact(record)).toBe(true);
    expect(quoteMsg.textContainer.classList.contains('tgtr-reply-quote')).toBe(true);
    expect(quoteMsg.textContainer.querySelector('.tgtr-badge')).toBeNull();
    expect(quoteMsg.textContainer.textContent).toBe('Kenapa dua orang ini aku benci');
    expect(quoteMsg.textContainer.querySelector('img.emoji[alt="❤️"]')).not.toBeNull();

    const replyBox = document.querySelector<HTMLElement>('.reply')!;
    popover.show(replyBox, record);
    const portal = document.getElementById('tgtr-hover-portal')!;
    expect(portal.shadowRoot!.querySelector('.meta')?.textContent).toContain('Original quote (AR)');
    expect(portal.shadowRoot!.querySelector('.body')?.textContent).toContain('شلون اثنين اكرههم');
    const btns = Array.from(portal.shadowRoot!.querySelectorAll<HTMLButtonElement>('button.btn'));
    const peekBtn = btns.find((b) => b.textContent?.includes('View original'));
    expect(peekBtn?.hidden).toBe(true);

    restoreAllMessages(document);
    expect(quoteMsg.textContainer.classList.contains('tgtr-reply-quote')).toBe(false);
    expect(quoteMsg.textContainer.textContent).toBe('شلون اثنين اكرههم');
  });

  it('translates monospace Arabic <code> preserving code element, skips pure-Latin JS <pre>, restyles Unicode fancy fonts, and renders compact pinned hovercard', () => {
    const kAdapter = new TelegramWebKAdapter();
    document.body.innerHTML = `
      <div class="chat tabs-tab active">
        <div class="topbar">
          <div class="pinned-container pinned-message">
            <div class="pinned-message-title">Pinned Message</div>
            <div class="pinned-container-subtitle pinned-message-subtitle" dir="auto">Photo, #المباراة_القادمة الليغا</div>
          </div>
        </div>
        <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">
          <div class="bubble" data-mid="901">
            <div class="bubble-content">
              <div class="message" dir="auto">
                <img class="emoji" alt="1️⃣" src="https://web.telegram.org/k/1.png">
                <code class="monospace-text">ممنوع كتابة أكثر من توقع</code><br>
                <b>𝐁𝐫𝐞𝐚𝐤𝐢𝐧𝐠 𝐧𝐞𝐰𝐬</b><br>
                <pre class="quote-like code"><div class="code-header"><span class="code-header-name">js</span><button>Copy</button></div><code class="code-code">const total = 42;</code></pre>
                <span class="time">22:20</span>
              </div>
            </div>
          </div>
        </div></div></div>
      </div>
    `;

    const msg = kAdapter.findMessages(document)[0]!;
    const codeEl = msg.textContainer.querySelector('code.monospace-text')!;
    const segments = collectTranslatableSegments(msg.textContainer, msg.preserveMetaSelector);
    expect(segments).toHaveLength(2);
    expect(segments[0]!.core).toBe('ممنوع كتابة أكثر من توقع');
    expect(segments[1]!.core).toBe('Breaking news');
    expect(segments[1]!.unicodeFont).toBe('bold');

    const encoded = encodeSegmentsForTranslation(segments);
    expect(encoded).toContain('Breaking news');
    expect(encoded).not.toContain('const total = 42');
    expect(encoded).not.toContain('Copy');

    segments[0]!.translatedValue = applyTranslatedSegmentValue(segments[0]!, 'Dilarang menulis lebih dari satu prediksi');
    segments[1]!.translatedValue = applyTranslatedSegmentValue(segments[1]!, 'Berita terbaru');
    expect(segments[1]!.translatedValue).toBe(applyUnicodeFontStyle('Berita terbaru', 'bold'));

    const record: TranslatedRecord = {
      message: msg,
      hash: 'mono1',
      targetLang: 'id',
      translatedText: 'Dilarang menulis lebih dari satu prediksi\nBerita terbaru',
      detectedSourceLang: 'ar',
      displayMode: 'replace',
      peekingOriginal: false,
      segments,
      originalFragment: cloneSanitizedOriginal(msg.textContainer, msg.preserveMetaSelector),
      originalPlainText: extractCleanMessageText(msg.textContainer, msg.preserveMetaSelector),
    };
    renderTranslatedState(record, {
      onAttachHoverTrigger: (containerEl, badgeEl, rec, signal) =>
        popover.attachTrigger(containerEl, badgeEl, rec, signal),
      onTogglePeekOriginal: () => {},
    });

    // Green monospace <code> stays alive with translated content; JS code block untouched
    expect(msg.textContainer.contains(codeEl)).toBe(true);
    expect(codeEl.textContent).toBe('Dilarang menulis lebih dari satu prediksi');
    expect(msg.textContainer.querySelector('.code-code')?.textContent).toBe('const total = 42;');
    expect(msg.textContainer.querySelector('b')?.textContent).toBe(applyUnicodeFontStyle('Berita terbaru', 'bold'));

    // Pinned compact overlay renders without badge and shows Pesan disematkan asli header
    const pinnedMsg = kAdapter.findPinnedMessage()!;
    const pinSegs = collectTranslatableSegments(pinnedMsg.textContainer, pinnedMsg.preserveMetaSelector);
    pinSegs[0]!.translatedValue = applyTranslatedSegmentValue(pinSegs[0]!, 'Foto, La Liga');
    const pinRecord: TranslatedRecord = {
      message: pinnedMsg,
      hash: 'pin1',
      targetLang: 'id',
      translatedText: 'Foto, La Liga',
      detectedSourceLang: 'ar',
      displayMode: 'replace',
      peekingOriginal: false,
      segments: pinSegs,
      originalFragment: cloneSanitizedOriginal(pinnedMsg.textContainer, pinnedMsg.preserveMetaSelector),
      originalPlainText: extractCleanMessageText(pinnedMsg.textContainer, pinnedMsg.preserveMetaSelector),
    };
    renderTranslatedState(pinRecord, {
      onAttachHoverTrigger: (containerEl, badgeEl, rec, signal) =>
        popover.attachTrigger(containerEl, badgeEl, rec, signal),
      onTogglePeekOriginal: () => {},
    });

    expect(isRecordIntact(pinRecord)).toBe(true);
    expect(pinnedMsg.textContainer.classList.contains('tgtr-pinned-text')).toBe(true);
    expect(pinnedMsg.textContainer.querySelector('.tgtr-badge')).toBeNull();
    expect(document.querySelector('.pinned-message-title')?.textContent).toBe('Pinned Message');

    popover.show(document.querySelector<HTMLElement>('.pinned-message')!, pinRecord);
    const portal = document.getElementById('tgtr-hover-portal')!;
    expect(portal.shadowRoot!.querySelector('.meta')?.textContent).toContain('Original pinned message (AR)');
    const btns = Array.from(portal.shadowRoot!.querySelectorAll<HTMLButtonElement>('button.btn'));
    expect(btns.find((b) => b.textContent?.includes('View original'))?.hidden).toBe(true);

    restoreAllMessages(document);
    expect(codeEl.textContent).toBe('ممنوع كتابة أكثر من توقع');
    expect(msg.textContainer.querySelector('b')?.textContent).toBe('𝐁𝐫𝐞𝐚𝐤𝐢𝐧𝐠 𝐧𝐞𝐰𝐬');
    expect(pinnedMsg.textContainer.textContent).toBe('Photo, #المباراة_القادمة الليغا');
  });

  it('translates Arabic hashtag anchors in-place preserving <a>, prevents double periods across <u>, handles Fullwidth/SmallCaps/Tatweel, and translates non-code <code> headers', () => {
    const kAdapter = new TelegramWebKAdapter();
    document.body.innerHTML = `
      <div class="chat tabs-tab active">
        <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">
          <div class="bubble service" data-mid="910">
            <div class="bubble-content">
              <div class="service-msg" dir="rtl"><span class="peer-title">برشلونة نيوز</span> pinned "<span>اللاليغا</span>"</div>
            </div>
          </div>
          <div class="bubble" data-mid="911">
            <div class="bubble-content">
              <div class="message" dir="auto">
                <a class="anchor-hashtag" href="#تاريخ_المباراة">#تاريخ_المباراة</a> :
                <a class="anchor-hashtag" href="#BarçaCelta">#BarçaCelta</a><br>
                <u>سعداء جداً باللحظة التي نعيشها</u> .<br>
                <code>OFFICIAL</code> <code>const x = 1;</code> <code>MAX_RETRIES</code><br>
                <b>Ｂｒｅａｋｉｎｇ</b> <i>Bʀᴇᴀᴋɪɴɢ Nᴇᴡꜱ</i> عــــاجــــل
                <span class="time">22:30</span>
              </div>
            </div>
          </div>
        </div></div></div>
      </div>
    `;

    const msg = kAdapter.findMessages(document)[0]!;
    const segs = collectTranslatableSegments(msg.textContainer, msg.preserveMetaSelector);
    const cores = segs.map((s) => s.core);
    expect(cores).toContain('تاريخ المباراة');
    expect(cores).not.toContain('#BarçaCelta');
    expect(cores).toContain('OFFICIAL');
    expect(cores).not.toContain('const x = 1;');
    expect(cores).not.toContain('MAX_RETRIES');
    expect(cores).toContain('Breaking');
    expect(cores).toContain('Breaking News');
    expect(cores).toContain('عاجل');

    const hashtagSeg = segs.find((s) => s.hashtagMode === 'underscore')!;
    expect(applyTranslatedSegmentValue(hashtagSeg, '#Match Date.')).toBe('#Match_Date');

    const underSeg = segs.find((s) => s.core.includes('سعداء'))!;
    expect(applyTranslatedSegmentValue(underSeg, 'we feel more joy.')).toBe('we feel more joy');

    const fwSeg = segs.find((s) => s.unicodeFont === 'fullwidth')!;
    expect(applyTranslatedSegmentValue(fwSeg, 'Resmi')).toBe(applyUnicodeFontStyle('Resmi', 'fullwidth'));

    const scSeg = segs.find((s) => s.unicodeFont === 'small-caps')!;
    expect(applyTranslatedSegmentValue(scSeg, 'Berita Terbaru')).toBe(applyUnicodeFontStyle('Berita Terbaru', 'small-caps'));

    // Preserve <a> tag & href when hashtag segment is applied
    hashtagSeg.node.nodeValue = applyTranslatedSegmentValue(hashtagSeg, 'Match Date');
    const anchor = msg.textContainer.querySelector<HTMLAnchorElement>('a.anchor-hashtag[href="#تاريخ_المباراة"]')!;
    expect(anchor.textContent).toBe('#Match_Date');
    expect(msg.textContainer.querySelector('a.anchor-hashtag[href="#BarçaCelta"]')?.textContent).toBe('#BarçaCelta');

    // Service message renders in-place without badge or forced dir="ltr", then restores cleanly
    const svc = kAdapter.findServiceMessages(document)[0]!;
    const svcSegs = collectTranslatableSegments(svc.textContainer, svc.preserveMetaSelector);
    svcSegs[0]!.translatedValue = 'Barcelona News';
    svcSegs[1]!.translatedValue = 'pinned "';
    svcSegs[2]!.translatedValue = 'La Liga';
    const svcRecord: TranslatedRecord = {
      message: svc,
      hash: 'svc1',
      targetLang: 'en',
      translatedText: 'Barcelona News\npinned "\nLa Liga',
      detectedSourceLang: 'en',
      displayMode: 'replace',
      peekingOriginal: false,
      segments: svcSegs,
      originalFragment: cloneSanitizedOriginal(svc.textContainer, svc.preserveMetaSelector),
      originalPlainText: extractCleanMessageText(svc.textContainer, svc.preserveMetaSelector),
    };
    renderTranslatedState(svcRecord, {
      onAttachHoverTrigger: () => {},
      onTogglePeekOriginal: () => {},
    });
    expect(svc.textContainer.classList.contains('tgtr-service-text')).toBe(true);
    expect(svc.textContainer.getAttribute('dir')).toBe('rtl');
    expect(svc.textContainer.querySelector('.tgtr-badge')).toBeNull();
    expect(svc.textContainer.textContent).toContain('Barcelona News');
    expect(svc.textContainer.textContent).toContain('La Liga');

    restoreAllMessages(document);
    expect(svc.textContainer.classList.contains('tgtr-service-text')).toBe(false);
    expect(svc.textContainer.textContent).toContain('برشلونة نيوز');
    expect(svc.textContainer.textContent).toContain('اللاليغا');
  });
});
