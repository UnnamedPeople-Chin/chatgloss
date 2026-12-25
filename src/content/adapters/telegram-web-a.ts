import { normalizeChatKey } from '../../shared/hash';
import { detectOriginalDir, extractCleanMessageText, readOriginalElementText } from './sanitize';
import type { ExtractedMessage, SidebarChatRow, SiteAdapter } from './types';

const WEB_A_META_SELECTOR = '.MessageMeta, .message-meta, .WebPage, .Poll';
const WEB_A_SERVICE_META_SELECTOR = '.MessageMeta, .message-meta, .Reactions, button';
const WEB_A_REPLY_META_SELECTOR = '.embedded-option-icon, .in-text-icon, .message-title, .embedded-sender';
const WEB_A_POLL_META_SELECTOR =
  '.poll-option-share, .poll-option-chosen, .poll-type, .poll-voters-count, .MessageMeta, button, svg';
const WEB_A_WEBPAGE_META_SELECTOR = '.site-name, .media-inner, .MessageMeta, button, svg';
const WEB_A_MEDIA_CAPTION_META_SELECTOR = '.MessageMeta, button, svg';
const WEB_A_BIO_META_SELECTOR = '.subtitle, .icon, button, svg';
const WEB_A_BIO_SKIP_SUBTITLE_RE =
  /\b(username|link|tautan|phone|nomor|telepon|invite|undangan|share link|id)\b|اسم المستخدم|رقم الهاتف|رابط/i;
const WEB_A_PINNED_META_SELECTOR = '.title, button, .icon';
const WEB_A_TITLE_META_SELECTOR = '.VerifiedIcon, .PremiumIcon, .LastMessageMeta, .time, button';
const WEB_A_SIDEBAR_PREVIEW_META_SELECTOR =
  '.sender-name, .colon, .ChatBadge, .Badge, .LastMessageMeta, .icon, .media-preview';
const WEB_A_BUBBLE_SELECTOR = '.Message.message-list-item[data-message-id], .Message[data-message-id]';
const WEB_A_SERVICE_BUBBLE_SELECTOR =
  '.Message[data-message-id], .ActionMessage[data-message-id]';

// Class names of these buttons are hashed in production, so the test id is the only stable hook.
// The excluded types carry labels that Telegram already shows in the interface language.
const WEB_A_BUTTON_TEXT_SELECTOR =
  '[data-testid^="inline-button-"]:not([data-testid$="-suggestedMessage"], [data-testid$="-openThread"]) > span';
const WEB_A_BUTTON_META_SELECTOR = '.icon, svg';

export class TelegramWebAAdapter implements SiteAdapter {
  readonly id = 'telegram-web-a' as const;
  readonly siteId = 'telegram' as const;

  matches(url: URL): boolean {
    return url.hostname === 'web.telegram.org' && url.pathname.startsWith('/a');
  }

  private getVisibleMiddleHeader(): HTMLElement | null {
    const header = document.querySelector<HTMLElement>('#MiddleColumn .MiddleHeader, .MiddleHeader');
    if (!header || header.style.display === 'none' || header.closest('.hide')) {
      return null;
    }
    return header;
  }

  hasOpenChatPanel(): boolean {
    return Boolean(this.getVisibleMiddleHeader() ?? this.getMessageListContainer());
  }

  getActiveChatPeerId(): string | null {
    const header = this.getVisibleMiddleHeader();
    const headerPeerHolder = header?.querySelector<HTMLElement>('[data-peer-id], [data-chat-id]');
    const listPeerHolder = document.querySelector<HTMLElement>('#MiddleColumn .MessageList[data-chat-id]');
    const rawId =
      headerPeerHolder?.getAttribute('data-peer-id') ??
      headerPeerHolder?.getAttribute('data-chat-id') ??
      listPeerHolder?.getAttribute('data-chat-id');
    return normalizeChatKey(rawId);
  }

  getActiveChatKey(): string | null {
    const fromHash = normalizeChatKey(window.location.hash);
    if (fromHash) return fromHash;

    return this.getActiveChatPeerId();
  }

  getActiveChatTitle(): string {
    const candidates = [
      '.MiddleHeader .ChatInfo .fullName',
      '.MiddleHeader .info .title h3',
      '.MiddleHeader .info .title',
      '.MiddleHeader h3',
    ];
    for (const sel of candidates) {
      const text = readOriginalElementText(document.querySelector(sel));
      if (text) return text;
    }
    return this.getActiveChatKey() ?? 'Chat Telegram';
  }

  isCommentSectionOpen(): boolean {
    const backBtn = document.querySelector('.MiddleHeader .back-button');
    if (!backBtn) return false;
    const headerTitle =
      document.querySelector<HTMLElement>('.MiddleHeader .info .title, .MiddleHeader .ChatInfo, .MiddleHeader h3')
        ?.textContent ?? '';
    if (/\b(comments?|komentar|replies|balasan|تعليقات)\b/i.test(headerTitle)) {
      return true;
    }
    const hash = window.location.hash;
    return /^#-?\d+_\d+/.test(hash) || /[?&]thread=/.test(hash);
  }

  getMessageListContainer(): HTMLElement | null {
    const el =
      document.querySelector<HTMLElement>('#MiddleColumn .MessageList .messages-container') ??
      document.querySelector<HTMLElement>('.MessageList .messages-container') ??
      document.querySelector<HTMLElement>('.MessageList');
    if (!el || el.style.display === 'none' || el.closest('.hide')) return null;
    return el;
  }

  findMessages(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>(WEB_A_BUBBLE_SELECTOR);
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      const extracted = this.extractMessageFromBubble(bubble);
      if (extracted) out.push(extracted);
    }
    return out;
  }

  extractMessageFromBubble(bubble: HTMLElement): ExtractedMessage | null {
    if (!bubble.matches(WEB_A_BUBBLE_SELECTOR)) return null;
    // Skip service/action messages (e.g. "Channel created", pinned notices).
    if (bubble.classList.contains('ActionMessage') || bubble.querySelector('.ActionMessage')) {
      return null;
    }

    const messageId = bubble.getAttribute('data-message-id');
    if (!messageId) return null;

    // Only pick the primary message/caption text container, never EmbeddedMessage reply quotes or buttons.
    const textContainers = bubble.querySelectorAll<HTMLElement>('.text-content');
    let textContainer: HTMLElement | null = null;
    for (const candidate of textContainers) {
      if (candidate.closest('.EmbeddedMessage, .CommentButton, .InlineButtons, .Reactions')) {
        continue;
      }
      textContainer = candidate;
      break;
    }
    if (!textContainer) return null;

    const plainText = extractCleanMessageText(textContainer, WEB_A_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId,
      textContainer,
      bubbleElement: bubble,
      plainText,
      originalDir: detectOriginalDir(textContainer, plainText),
      preserveMetaSelector: WEB_A_META_SELECTOR,
    };
  }

  findExtraItems(root: ParentNode): ExtractedMessage[] {
    return Array.from(root.querySelectorAll<HTMLElement>(WEB_A_BUBBLE_SELECTOR)).flatMap((bubble) =>
      this.extractExtraItemsFromBubble(bubble),
    );
  }

  extractExtraItemsFromBubble(bubble: HTMLElement): ExtractedMessage[] {
    // Buttons on service messages (gift offers and the like) are labelled by Telegram too.
    if (!bubble.matches(WEB_A_BUBBLE_SELECTOR)) return [];
    if (bubble.classList.contains('ActionMessage') || bubble.querySelector('.ActionMessage')) return [];
    const messageId = bubble.getAttribute('data-message-id');
    if (!messageId) return [];

    const out: ExtractedMessage[] = [];
    bubble.querySelectorAll<HTMLElement>(WEB_A_BUTTON_TEXT_SELECTOR).forEach((textContainer, idx) => {
      const plainText = extractCleanMessageText(textContainer, WEB_A_BUTTON_META_SELECTOR);
      if (!plainText) return;
      out.push({
        messageId: `${messageId}:btn-${idx}`,
        textContainer,
        bubbleElement: bubble,
        plainText,
        originalDir: detectOriginalDir(textContainer, plainText),
        preserveMetaSelector: WEB_A_BUTTON_META_SELECTOR,
        surfaceKind: 'button',
      });
    });
    return out;
  }

  findReplyQuotes(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>(WEB_A_BUBBLE_SELECTOR);
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      const extracted = this.extractReplyQuoteFromBubble(bubble);
      if (extracted) out.push(extracted);
    }
    return out;
  }

  extractReplyQuoteFromBubble(bubble: HTMLElement): ExtractedMessage | null {
    if (!bubble.matches(WEB_A_BUBBLE_SELECTOR)) return null;
    if (bubble.classList.contains('ActionMessage') || bubble.querySelector('.ActionMessage')) {
      return null;
    }

    const messageId = bubble.getAttribute('data-message-id');
    if (!messageId) return null;

    const quoteEl = bubble.querySelector<HTMLElement>(
      '.EmbeddedMessage .embedded-text-wrapper, .EmbeddedMessage .text-content',
    );
    if (!quoteEl || quoteEl.closest('.CommentButton, .InlineButtons')) return null;

    const plainText = extractCleanMessageText(quoteEl, WEB_A_REPLY_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId: `${messageId}:reply`,
      textContainer: quoteEl,
      bubbleElement: bubble,
      plainText,
      originalDir: detectOriginalDir(quoteEl, plainText),
      preserveMetaSelector: WEB_A_REPLY_META_SELECTOR,
      isReplyQuote: true,
      surfaceKind: 'reply-quote',
    };
  }

  findServiceMessages(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>(WEB_A_SERVICE_BUBBLE_SELECTOR);
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      const extracted = this.extractServiceMessageFromBubble(bubble);
      if (extracted) out.push(extracted);
    }
    return out;
  }

  extractServiceMessageFromBubble(bubble: HTMLElement): ExtractedMessage | null {
    if (!bubble.matches(WEB_A_SERVICE_BUBBLE_SELECTOR)) return null;
    if (bubble.classList.contains('sticky-date')) return null;
    if (bubble.matches('.ActionMessage') && bubble.parentElement?.closest('.Message[data-message-id]')) {
      return null;
    }
    const isAction = bubble.classList.contains('ActionMessage') || Boolean(bubble.querySelector('.ActionMessage'));
    if (!isAction) return null;

    const messageId = bubble.getAttribute('data-message-id');
    if (!messageId) return null;

    const textContainer =
      bubble.querySelector<HTMLElement>('.ActionMessage .action-message-content, .action-message-content, .ActionMessage') ??
      (bubble.classList.contains('ActionMessage') ? bubble : null);
    if (!textContainer) return null;

    const plainText = extractCleanMessageText(textContainer, WEB_A_SERVICE_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId: `${messageId}:service`,
      textContainer,
      bubbleElement: bubble,
      plainText,
      originalDir: detectOriginalDir(textContainer, plainText),
      preserveMetaSelector: WEB_A_SERVICE_META_SELECTOR,
      surfaceKind: 'service',
    };
  }

  findPollItems(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>(WEB_A_BUBBLE_SELECTOR);
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      out.push(...this.extractPollItemsFromBubble(bubble));
    }
    return out;
  }

  extractPollItemsFromBubble(bubble: HTMLElement): ExtractedMessage[] {
    if (!bubble.matches(WEB_A_BUBBLE_SELECTOR)) return [];
    if (bubble.classList.contains('ActionMessage') || bubble.querySelector('.ActionMessage')) {
      return [];
    }
    const messageId = bubble.getAttribute('data-message-id');
    if (!messageId) return [];

    const pollEl = Array.from(bubble.querySelectorAll<HTMLElement>('.Poll')).find(
      (el) => !el.closest('.EmbeddedMessage, .CommentButton'),
    );
    if (!pollEl) return [];

    const items: ExtractedMessage[] = [];
    const qEl = pollEl.querySelector<HTMLElement>('.poll-question');
    if (qEl) {
      const plainText = extractCleanMessageText(qEl, WEB_A_POLL_META_SELECTOR);
      if (plainText) {
        items.push({
          messageId: `${messageId}:poll-q`,
          textContainer: qEl,
          bubbleElement: bubble,
          plainText,
          originalDir: detectOriginalDir(qEl, plainText),
          preserveMetaSelector: WEB_A_POLL_META_SELECTOR,
          surfaceKind: 'poll',
        });
      }
    }

    const optEls = pollEl.querySelectorAll<HTMLElement>(
      '.PollOption .poll-option-text, .PollOption .option-text, .poll-answers .poll-option-answer',
    );
    let optIndex = 0;
    for (const optEl of optEls) {
      const plainText = extractCleanMessageText(optEl, WEB_A_POLL_META_SELECTOR);
      if (!plainText) {
        optIndex++;
        continue;
      }
      items.push({
        messageId: `${messageId}:poll-opt-${optIndex}`,
        textContainer: optEl,
        bubbleElement: bubble,
        plainText,
        originalDir: detectOriginalDir(optEl, plainText),
        preserveMetaSelector: WEB_A_POLL_META_SELECTOR,
        surfaceKind: 'poll',
      });
      optIndex++;
    }

    return items;
  }

  findLinkPreviewItems(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>(WEB_A_BUBBLE_SELECTOR);
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      out.push(...this.extractLinkPreviewItemsFromBubble(bubble));
    }
    return out;
  }

  extractLinkPreviewItemsFromBubble(bubble: HTMLElement): ExtractedMessage[] {
    if (!bubble.matches(WEB_A_BUBBLE_SELECTOR)) return [];
    if (bubble.classList.contains('ActionMessage') || bubble.querySelector('.ActionMessage')) {
      return [];
    }
    const messageId = bubble.getAttribute('data-message-id');
    if (!messageId) return [];

    const webPageEl = Array.from(bubble.querySelectorAll<HTMLElement>('.WebPage')).find(
      (el) => !el.closest('.EmbeddedMessage, .CommentButton'),
    );
    if (!webPageEl) return [];

    const items: ExtractedMessage[] = [];
    const titleEl = webPageEl.querySelector<HTMLElement>('.site-title');
    if (titleEl) {
      const plainText = extractCleanMessageText(titleEl, WEB_A_WEBPAGE_META_SELECTOR);
      if (plainText) {
        items.push({
          messageId: `${messageId}:webpage-title`,
          textContainer: titleEl,
          bubbleElement: bubble,
          plainText,
          originalDir: detectOriginalDir(titleEl, plainText),
          preserveMetaSelector: WEB_A_WEBPAGE_META_SELECTOR,
          surfaceKind: 'link-preview',
        });
      }
    }

    const descEl = webPageEl.querySelector<HTMLElement>('.site-description');
    if (descEl) {
      const plainText = extractCleanMessageText(descEl, WEB_A_WEBPAGE_META_SELECTOR);
      if (plainText) {
        items.push({
          messageId: `${messageId}:webpage-desc`,
          textContainer: descEl,
          bubbleElement: bubble,
          plainText,
          originalDir: detectOriginalDir(descEl, plainText),
          preserveMetaSelector: WEB_A_WEBPAGE_META_SELECTOR,
          surfaceKind: 'link-preview',
        });
      }
    }

    return items;
  }

  findMediaViewerCaption(): ExtractedMessage | null {
    const viewer = document.querySelector<HTMLElement>('#MediaViewer, .MediaViewer');
    if (!viewer || viewer.style.display === 'none') return null;

    const captionEl =
      viewer.querySelector<HTMLElement>('.MediaViewerFooter .caption, .caption');
    if (!captionEl || captionEl.style.display === 'none') return null;

    const plainText = extractCleanMessageText(captionEl, WEB_A_MEDIA_CAPTION_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId: 'media-caption',
      textContainer: captionEl,
      bubbleElement: captionEl,
      plainText,
      originalDir: detectOriginalDir(captionEl, plainText),
      preserveMetaSelector: WEB_A_MEDIA_CAPTION_META_SELECTOR,
      surfaceKind: 'media-caption',
    };
  }

  findProfileBioItems(): ExtractedMessage[] {
    const rightCol = document.querySelector<HTMLElement>('#RightColumn, .RightColumn');
    if (!rightCol || rightCol.style.display === 'none') return [];

    const candidates = rightCol.querySelectorAll<HTMLElement>(
      '.ProfileInfo .multiline-item .title, .ChatExtra .multiline-item .title, .RightColumn .multiline-item .title, .multiline-item .title',
    );
    const seen = new Set<HTMLElement>();
    const out: ExtractedMessage[] = [];
    let idx = 0;

    for (const el of candidates) {
      if (seen.has(el)) continue;
      seen.add(el);

      const itemWrap = el.closest<HTMLElement>('.multiline-item');
      const subtitleText = itemWrap?.querySelector<HTMLElement>('.subtitle')?.textContent ?? '';
      if (subtitleText && WEB_A_BIO_SKIP_SUBTITLE_RE.test(subtitleText)) {
        continue;
      }

      const plainText = extractCleanMessageText(el, WEB_A_BIO_META_SELECTOR);
      if (!plainText) continue;

      out.push({
        messageId: `profile-bio:${idx++}`,
        textContainer: el,
        bubbleElement: itemWrap ?? el,
        plainText,
        originalDir: detectOriginalDir(el, plainText),
        preserveMetaSelector: WEB_A_BIO_META_SELECTOR,
        surfaceKind: 'profile-bio',
      });
    }

    return out;
  }

  getComposeInputElement(): HTMLElement | null {
    const candidates = document.querySelectorAll<HTMLElement>(
      '#editable-message-text[contenteditable="true"], .Composer .input-scroller [contenteditable="true"], #MiddleColumn [contenteditable="true"][role="textbox"]',
    );
    for (const el of candidates) {
      if (el.style.display === 'none') continue;
      return el;
    }
    return null;
  }

  findPinnedMessage(): ExtractedMessage | null {
    const pinnedEl = document.querySelector<HTMLElement>('.MiddleHeader .HeaderPinnedMessageWrapper');
    if (!pinnedEl) return null;
    const textContainer = pinnedEl.querySelector<HTMLElement>('p.shared-canvas-container, .summary, .subtitle');
    if (!textContainer) return null;

    const plainText = extractCleanMessageText(textContainer, WEB_A_PINNED_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId: 'pinned',
      textContainer,
      bubbleElement: pinnedEl,
      plainText,
      originalDir: detectOriginalDir(textContainer, plainText),
      preserveMetaSelector: WEB_A_PINNED_META_SELECTOR,
      surfaceKind: 'pinned',
    };
  }

  findActiveHeaderTitle(): ExtractedMessage | null {
    if (this.isCommentSectionOpen()) return null;
    const textContainer = document.querySelector<HTMLElement>(
      '.MiddleHeader .ChatInfo .fullName, .MiddleHeader .info .title h3',
    );
    if (!textContainer) return null;

    const headerBubble = textContainer.closest<HTMLElement>('.MiddleHeader, .ChatInfo') ?? textContainer;
    const plainText = extractCleanMessageText(textContainer, WEB_A_TITLE_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId: 'header-title',
      textContainer,
      bubbleElement: headerBubble,
      plainText,
      originalDir: detectOriginalDir(textContainer, plainText),
      preserveMetaSelector: WEB_A_TITLE_META_SELECTOR,
      surfaceKind: 'header-title',
    };
  }

  getActiveChatAvatarElement(): HTMLElement | null {
    const header = this.getVisibleMiddleHeader() ?? document.querySelector<HTMLElement>('.MiddleHeader');
    return (
      header?.querySelector<HTMLElement>('.ChatInfo .Avatar, .Avatar, .avatar-media') ??
      document.querySelector<HTMLElement>('.ListItem.Chat.selected .Avatar, .ListItem.Chat.active .Avatar')
    );
  }

  getSidebarContainer(): HTMLElement | null {
    return (
      document.querySelector<HTMLElement>('#LeftColumn .chat-list') ??
      document.querySelector<HTMLElement>('.LeftColumn .chat-list') ??
      document.querySelector<HTMLElement>('#LeftColumn')
    );
  }

  findSidebarRows(root?: ParentNode): SidebarChatRow[] {
    const scope = root ?? this.getSidebarContainer();
    if (!scope) return [];

    const rows = scope.querySelectorAll<HTMLElement>('.ListItem.Chat');
    const out: SidebarChatRow[] = [];

    for (const row of rows) {
      const keySet = new Set<string>();
      const rawKeys = [
        row.querySelector<HTMLAnchorElement>('a[href^="#"]')?.getAttribute('href'),
        row.getAttribute('href'),
        row.getAttribute('data-peer-id'),
        row.getAttribute('data-testid')?.replace(/^chat-item-/i, ''),
      ];
      for (const raw of rawKeys) {
        const normalized = normalizeChatKey(raw);
        if (normalized) keySet.add(normalized);
      }
      if (keySet.size === 0) continue;

      const chatKeys = [...keySet];
      const primaryKey = chatKeys[0]!;
      const titleEl = row.querySelector<HTMLElement>('.info .fullName, .fullName');
      const originalTitle = readOriginalElementText(titleEl);

      let titleItem: ExtractedMessage | null = null;
      if (titleEl) {
        const titlePlain = extractCleanMessageText(titleEl, WEB_A_TITLE_META_SELECTOR);
        if (titlePlain) {
          titleItem = {
            messageId: `sidebar-title:${primaryKey}`,
            textContainer: titleEl,
            bubbleElement: row,
            plainText: titlePlain,
            originalDir: detectOriginalDir(titleEl, titlePlain),
            preserveMetaSelector: WEB_A_TITLE_META_SELECTOR,
            surfaceKind: 'sidebar-title',
          };
        }
      }

      const previewEl = row.querySelector<HTMLElement>('.subtitle .last-message, .last-message');
      let previewItem: ExtractedMessage | null = null;
      if (previewEl) {
        const previewPlain = extractCleanMessageText(previewEl, WEB_A_SIDEBAR_PREVIEW_META_SELECTOR);
        if (previewPlain) {
          previewItem = {
            messageId: `sidebar-preview:${primaryKey}`,
            textContainer: previewEl,
            bubbleElement: row,
            plainText: previewPlain,
            originalDir: detectOriginalDir(previewEl, previewPlain),
            preserveMetaSelector: WEB_A_SIDEBAR_PREVIEW_META_SELECTOR,
            surfaceKind: 'sidebar-preview',
          };
        }
      }

      out.push({
        rowElement: row,
        chatKeys,
        originalTitle,
        titleItem,
        previewItem,
        avatarElement: row.querySelector<HTMLElement>('.Avatar'),
      });
    }

    return out;
  }

  isDarkTheme(): boolean {
    const html = document.documentElement;
    if (html.classList.contains('theme-dark')) return true;
    if (html.classList.contains('theme-light')) return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  }
}
