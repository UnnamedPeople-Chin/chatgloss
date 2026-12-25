import { normalizeChatKey } from '../../shared/hash';
import { detectOriginalDir, extractCleanMessageText, readOriginalElementText } from './sanitize';
import type { ExtractedMessage, SidebarChatRow, SiteAdapter } from './types';

const WEB_K_META_SELECTOR =
  '.time, .time-inner, reactions-element, .reactions, .replies-footer, .webpage, .document-container, .poll-element, .fact-check, .bubble-service-message';
const WEB_K_SERVICE_META_SELECTOR = '.time, .time-inner, reactions-element, .reactions, button';
const WEB_K_REPLY_META_SELECTOR = '.reply-icon, .tgico, .reply-media';
const WEB_K_POLL_META_SELECTOR =
  '.poll-answer-percents, .poll-answer-selected, .poll-type, .poll-desc, .poll-footer, .poll-time, .time, button, svg';
const WEB_K_WEBPAGE_META_SELECTOR =
  '.webpage-name, .webpage-media, .webpage-button, .time, button, svg';
const WEB_K_MEDIA_CAPTION_META_SELECTOR = '.time, button, svg';
const WEB_K_BUTTON_META_SELECTOR = '.tgico, .icon, svg';
const WEB_K_NESTED_MESSAGE_SELECTOR = '.reply, .replies-footer, .reply-markup, .webpage, .poll-element';
const WEB_K_BIO_META_SELECTOR = '.row-subtitle, .tgico, .icon, button, svg';
const WEB_K_BIO_SKIP_SUBTITLE_RE =
  /\b(username|link|tautan|phone|nomor|telepon|invite|undangan|share link|id)\b|اسم المستخدم|رقم الهاتف|رابط/i;
const WEB_K_PINNED_META_SELECTOR =
  '.pinned-message-title, .pinned-container-title, .pinned-container-close, .pinned-message-media, .tgico, button';
const WEB_K_TITLE_META_SELECTOR =
  '.verified-icon, .premium-icon, .emoji-status, .dialog-title-details, .message-time, .tgico';
const WEB_K_SIDEBAR_PREVIEW_META_SELECTOR =
  '.dialog-subtitle-badge, .badge, .dialog-subtitle-ico, .dialog-subtitle-media, .dialog-subtitle-media-play, .tgico, .peer-title, .message-time, .sending-status-icon';
const WEB_K_BUBBLE_SELECTOR = '.bubble[data-mid]:not(.is-date):not(.service)';
const WEB_K_SERVICE_BUBBLE_SELECTOR = '.bubble.service[data-mid]:not(.is-date):not(.is-sticky)';
const WEB_K_TITLE_SELECTOR =
  '.topbar .chat-info .peer-title, .topbar .chat-info .user-title, .sidebar-header .chat-info .peer-title, .sidebar-header .chat-info .user-title, .top .chat-info .peer-title';
const WEB_K_INFO_SELECTOR = '.topbar .chat-info, .sidebar-header .chat-info, .top .chat-info';
const WEB_K_BACK_BTN_SELECTOR =
  '.topbar .sidebar-close-button, .sidebar-header .sidebar-close-button, .top .sidebar-close-button, .topbar .btn-icon.tgico-left, .top .btn-icon.tgico-left';
const WEB_K_COMMENT_HEADER_RE = /\b(comments?|komentar|تعليقات|комментар)/i;
const WEB_K_COMMENT_INPUT_SELECTOR =
  '.input-message-input[data-placeholder*="Comment" i], .input-message-input[data-placeholder*="Komentar" i], .input-message-input[data-placeholder*="تعليق"]';

export class TelegramWebKAdapter implements SiteAdapter {
  readonly id = 'telegram-web-k' as const;
  readonly siteId = 'telegram' as const;

  matches(url: URL): boolean {
    return url.hostname === 'web.telegram.org' && url.pathname.startsWith('/k');
  }

  private getActiveChatElement(): HTMLElement | null {
    const activeChats = Array.from(
      document.querySelectorAll<HTMLElement>(
        '#column-center .chat.active:not(.is-hiding):not(.hide), .chat.tabs-tab.active:not(.is-hiding):not(.hide)',
      ),
    ).filter((el) => el.style.display !== 'none' && !el.closest('.hide, #column-left'));
    if (activeChats.length > 0) {
      const discussion = [...activeChats].reverse().find((el) => el.dataset.type === 'discussion');
      if (discussion) return discussion;
      return activeChats[activeChats.length - 1] ?? null;
    }
    return null;
  }

  hasOpenChatPanel(): boolean {
    return this.getActiveChatElement() !== null;
  }

  private readTitleFrom(scope: ParentNode | null): string | null {
    if (!scope) return null;
    const text = readOriginalElementText(scope.querySelector(WEB_K_TITLE_SELECTOR));
    return text || null;
  }

  getActiveChatPeerId(): string | null {
    const activeChat = this.getActiveChatElement();
    if (!activeChat) return null;
    const rawPeerId =
      activeChat.getAttribute('data-peer-id') ??
      activeChat
        .querySelector<HTMLElement>(
          '.topbar .chat-info .peer-title[data-peer-id], .sidebar-header .chat-info .peer-title[data-peer-id], .top .chat-info .peer-title[data-peer-id], .chat-info [data-peer-id]',
        )
        ?.getAttribute('data-peer-id');
    return normalizeChatKey(rawPeerId);
  }

  getActiveChatKey(): string | null {
    const fromHash = normalizeChatKey(window.location.hash);
    if (fromHash) return fromHash;
    return this.getActiveChatPeerId();
  }

  getActiveChatTitle(): string {
    const activeChat = this.getActiveChatElement();
    if (!activeChat) return this.getActiveChatKey() ?? 'Chat Telegram';
    const scoped = this.readTitleFrom(activeChat);
    if (scoped) return scoped;
    return this.getActiveChatKey() ?? 'Chat Telegram';
  }

  isCommentSectionOpen(): boolean {
    const activeChat = this.getActiveChatElement();
    if (!activeChat) return false;
    if (activeChat.dataset.type === 'discussion') return true;
    if (activeChat.querySelector(WEB_K_COMMENT_INPUT_SELECTOR)) return true;

    const hasBackBtn = Boolean(activeChat.querySelector(WEB_K_BACK_BTN_SELECTOR));
    if (!hasBackBtn) return false;

    const titleText = activeChat.querySelector<HTMLElement>(WEB_K_INFO_SELECTOR)?.textContent ?? '';
    return WEB_K_COMMENT_HEADER_RE.test(titleText);
  }

  getParentChannelHints(): { chatKey?: string | null; title?: string | null } | null {
    const activeChat = this.getActiveChatElement();
    const chats = Array.from(
      document.querySelectorAll<HTMLElement>('#column-center .chats-container > .chat, #column-center .chat'),
    );
    const parentCandidate = [...chats]
      .reverse()
      .find((el) => el !== activeChat && el.dataset.type !== 'discussion');

    if (parentCandidate) {
      const rawPeerId =
        parentCandidate.getAttribute('data-peer-id') ??
        parentCandidate.querySelector<HTMLElement>('.peer-title[data-peer-id], [data-peer-id]')?.getAttribute('data-peer-id');
      const chatKey = normalizeChatKey(rawPeerId);
      const title = this.readTitleFrom(parentCandidate);
      if (chatKey || title) {
        return { chatKey, title };
      }
    }

    const sidebarActive = document.querySelector<HTMLElement>('.chatlist-chat.active, .chatlist-chat.is-active');
    if (sidebarActive) {
      const chatKey = normalizeChatKey(sidebarActive.getAttribute('data-peer-id'));
      const title =
        readOriginalElementText(sidebarActive.querySelector('.peer-title, .user-title')) || null;
      if (chatKey || title) {
        return { chatKey, title };
      }
    }

    return null;
  }

  getMessageListContainer(): HTMLElement | null {
    const activeChat = this.getActiveChatElement();
    if (!activeChat) return null;
    return (
      activeChat.querySelector<HTMLElement>('.scrollable .bubbles-inner:not(.bubbles-remover)') ??
      activeChat.querySelector<HTMLElement>('.bubbles-inner:not(.bubbles-remover)') ??
      activeChat.querySelector<HTMLElement>('.bubbles')
    );
  }

  findMessages(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>(WEB_K_BUBBLE_SELECTOR);
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      const extracted = this.extractMessageFromBubble(bubble);
      if (extracted) out.push(extracted);
    }
    return out;
  }

  extractMessageFromBubble(bubble: HTMLElement): ExtractedMessage | null {
    if (!bubble.matches(WEB_K_BUBBLE_SELECTOR)) return null;
    if (bubble.closest('.bubbles-remover, .bubbles-remover-container')) return null;
    const messageId = bubble.getAttribute('data-mid');
    if (!messageId) return null;

    // Prefer .translatable-message outside embedded reply/webpage blocks so a reply never hides the main text.
    // Files keep their caption in .document-message, inside the .document-container that the meta selector skips.
    let messageEl: HTMLElement | undefined;
    for (const selector of ['.message .translatable-message', '.document-message', '.message']) {
      messageEl = Array.from(bubble.querySelectorAll<HTMLElement>(`.bubble-content ${selector}`)).find(
        (el) => !el.closest(WEB_K_NESTED_MESSAGE_SELECTOR),
      );
      if (messageEl) break;
    }
    if (!messageEl) return null;

    const plainText = extractCleanMessageText(messageEl, WEB_K_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId,
      textContainer: messageEl,
      bubbleElement: bubble,
      plainText,
      originalDir: detectOriginalDir(messageEl, plainText),
      preserveMetaSelector: WEB_K_META_SELECTOR,
    };
  }

  findExtraItems(root: ParentNode): ExtractedMessage[] {
    return Array.from(root.querySelectorAll<HTMLElement>(WEB_K_BUBBLE_SELECTOR)).flatMap((bubble) =>
      this.extractExtraItemsFromBubble(bubble),
    );
  }

  extractExtraItemsFromBubble(bubble: HTMLElement): ExtractedMessage[] {
    if (!bubble.matches(WEB_K_BUBBLE_SELECTOR)) return [];
    if (bubble.closest('.bubbles-remover, .bubbles-remover-container')) return [];
    const bubbleId = bubble.getAttribute('data-mid');
    if (!bubbleId) return [];

    const out: ExtractedMessage[] = [];
    const add = (
      messageId: string,
      textContainer: HTMLElement,
      preserveMetaSelector: string,
      surfaceKind?: ExtractedMessage['surfaceKind'],
    ): void => {
      const plainText = extractCleanMessageText(textContainer, preserveMetaSelector);
      if (!plainText) return;
      out.push({
        messageId,
        textContainer,
        bubbleElement: bubble,
        plainText,
        originalDir: detectOriginalDir(textContainer, plainText),
        preserveMetaSelector,
        surfaceKind,
      });
    };

    const primary = this.extractMessageFromBubble(bubble)?.textContainer;
    bubble.querySelectorAll<HTMLElement>('.bubble-content .document-message').forEach((docEl) => {
      if (docEl.closest(WEB_K_NESTED_MESSAGE_SELECTOR)) return;
      const textEl = docEl.querySelector<HTMLElement>('.translatable-message') ?? docEl;
      if (textEl === primary) return;
      const docId = docEl.closest('.document-container')?.getAttribute('data-mid') ?? bubbleId;
      add(docId, textEl, WEB_K_META_SELECTOR);
    });

    bubble.querySelectorAll<HTMLElement>('.reply-markup .reply-markup-button-text').forEach((btnEl, idx) => {
      add(`${bubbleId}:btn-${idx}`, btnEl, WEB_K_BUTTON_META_SELECTOR, 'button');
    });
    return out;
  }

  findReplyQuotes(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>(WEB_K_BUBBLE_SELECTOR);
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      const extracted = this.extractReplyQuoteFromBubble(bubble);
      if (extracted) out.push(extracted);
    }
    return out;
  }

  extractReplyQuoteFromBubble(bubble: HTMLElement): ExtractedMessage | null {
    if (!bubble.matches(WEB_K_BUBBLE_SELECTOR)) return null;
    if (bubble.closest('.bubbles-remover, .bubbles-remover-container')) return null;
    const messageId = bubble.getAttribute('data-mid');
    if (!messageId) return null;

    const subtitleEl = bubble.querySelector<HTMLElement>(
      '.bubble-content .reply .reply-subtitle, .reply .reply-subtitle',
    );
    if (!subtitleEl) return null;
    if (subtitleEl.closest('.replies-footer, .reply-markup')) return null;

    const plainText = extractCleanMessageText(subtitleEl, WEB_K_REPLY_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId: `${messageId}:reply`,
      textContainer: subtitleEl,
      bubbleElement: bubble,
      plainText,
      originalDir: detectOriginalDir(subtitleEl, plainText),
      preserveMetaSelector: WEB_K_REPLY_META_SELECTOR,
      isReplyQuote: true,
      surfaceKind: 'reply-quote',
    };
  }

  findServiceMessages(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>(WEB_K_SERVICE_BUBBLE_SELECTOR);
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      const extracted = this.extractServiceMessageFromBubble(bubble);
      if (extracted) out.push(extracted);
    }
    return out;
  }

  extractServiceMessageFromBubble(bubble: HTMLElement): ExtractedMessage | null {
    if (!bubble.matches(WEB_K_SERVICE_BUBBLE_SELECTOR)) return null;
    if (bubble.closest('.bubbles-remover, .bubbles-remover-container')) return null;
    const messageId = bubble.getAttribute('data-mid');
    if (!messageId) return null;

    const serviceEl = bubble.querySelector<HTMLElement>('.service-msg, .bubble-service-message');
    if (!serviceEl) return null;

    const plainText = extractCleanMessageText(serviceEl, WEB_K_SERVICE_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId: `${messageId}:service`,
      textContainer: serviceEl,
      bubbleElement: bubble,
      plainText,
      originalDir: detectOriginalDir(serviceEl, plainText),
      preserveMetaSelector: WEB_K_SERVICE_META_SELECTOR,
      surfaceKind: 'service',
    };
  }

  findPollItems(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>(WEB_K_BUBBLE_SELECTOR);
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      out.push(...this.extractPollItemsFromBubble(bubble));
    }
    return out;
  }

  extractPollItemsFromBubble(bubble: HTMLElement): ExtractedMessage[] {
    if (!bubble.matches(WEB_K_BUBBLE_SELECTOR)) return [];
    if (bubble.closest('.bubbles-remover, .bubbles-remover-container')) return [];
    const messageId = bubble.getAttribute('data-mid');
    if (!messageId) return [];

    const pollEl = Array.from(
      bubble.querySelectorAll<HTMLElement>('poll-element, .poll-element, .poll'),
    ).find((el) => !el.closest('.reply, .replies-footer'));
    if (!pollEl) return [];

    const items: ExtractedMessage[] = [];
    const qEl = pollEl.querySelector<HTMLElement>('.poll-question');
    if (qEl) {
      const plainText = extractCleanMessageText(qEl, WEB_K_POLL_META_SELECTOR);
      if (plainText) {
        items.push({
          messageId: `${messageId}:poll-q`,
          textContainer: qEl,
          bubbleElement: bubble,
          plainText,
          originalDir: detectOriginalDir(qEl, plainText),
          preserveMetaSelector: WEB_K_POLL_META_SELECTOR,
          surfaceKind: 'poll',
        });
      }
    }

    const optEls = pollEl.querySelectorAll<HTMLElement>('.poll-answer-text, .poll-option-text');
    let optIndex = 0;
    for (const optEl of optEls) {
      const plainText = extractCleanMessageText(optEl, WEB_K_POLL_META_SELECTOR);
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
        preserveMetaSelector: WEB_K_POLL_META_SELECTOR,
        surfaceKind: 'poll',
      });
      optIndex++;
    }

    return items;
  }

  findLinkPreviewItems(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>(WEB_K_BUBBLE_SELECTOR);
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      out.push(...this.extractLinkPreviewItemsFromBubble(bubble));
    }
    return out;
  }

  extractLinkPreviewItemsFromBubble(bubble: HTMLElement): ExtractedMessage[] {
    if (!bubble.matches(WEB_K_BUBBLE_SELECTOR)) return [];
    if (bubble.closest('.bubbles-remover, .bubbles-remover-container')) return [];
    const messageId = bubble.getAttribute('data-mid');
    if (!messageId) return [];

    const webpageEl = Array.from(bubble.querySelectorAll<HTMLElement>('.webpage')).find(
      (el) => !el.closest('.reply, .replies-footer'),
    );
    if (!webpageEl) return [];

    const items: ExtractedMessage[] = [];
    const titleEl = webpageEl.querySelector<HTMLElement>('.webpage-title');
    if (titleEl) {
      const plainText = extractCleanMessageText(titleEl, WEB_K_WEBPAGE_META_SELECTOR);
      if (plainText) {
        items.push({
          messageId: `${messageId}:webpage-title`,
          textContainer: titleEl,
          bubbleElement: bubble,
          plainText,
          originalDir: detectOriginalDir(titleEl, plainText),
          preserveMetaSelector: WEB_K_WEBPAGE_META_SELECTOR,
          surfaceKind: 'link-preview',
        });
      }
    }

    const descEl = webpageEl.querySelector<HTMLElement>('.webpage-text');
    if (descEl) {
      const plainText = extractCleanMessageText(descEl, WEB_K_WEBPAGE_META_SELECTOR);
      if (plainText) {
        items.push({
          messageId: `${messageId}:webpage-desc`,
          textContainer: descEl,
          bubbleElement: bubble,
          plainText,
          originalDir: detectOriginalDir(descEl, plainText),
          preserveMetaSelector: WEB_K_WEBPAGE_META_SELECTOR,
          surfaceKind: 'link-preview',
        });
      }
    }

    return items;
  }

  findMediaViewerCaption(): ExtractedMessage | null {
    const viewer = document.querySelector<HTMLElement>('.media-viewer-whole:not(.hide)');
    if (!viewer || viewer.style.display === 'none') return null;

    const captionWrap = viewer.querySelector<HTMLElement>('.media-viewer-caption');
    if (!captionWrap || captionWrap.classList.contains('hide') || captionWrap.style.display === 'none') {
      return null;
    }

    const textContainer = captionWrap.querySelector<HTMLElement>('.translatable-message') ?? captionWrap;
    const plainText = extractCleanMessageText(textContainer, WEB_K_MEDIA_CAPTION_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId: 'media-caption',
      textContainer,
      bubbleElement: captionWrap,
      plainText,
      originalDir: detectOriginalDir(textContainer, plainText),
      preserveMetaSelector: WEB_K_MEDIA_CAPTION_META_SELECTOR,
      surfaceKind: 'media-caption',
    };
  }

  findProfileBioItems(): ExtractedMessage[] {
    const rightCol = document.querySelector<HTMLElement>('#column-right:not(.hide), .sidebar-right:not(.hide)');
    if (!rightCol || rightCol.style.display === 'none') return [];

    const hasActiveTab = Boolean(rightCol.querySelector('.tabs-tab.active'));
    const candidates = rightCol.querySelectorAll<HTMLElement>(
      '.profile-content .row-title.pre-wrap, .sidebar-right .row-title.pre-wrap, .profile-about .row-title, .bio-text',
    );
    const seen = new Set<HTMLElement>();
    const out: ExtractedMessage[] = [];
    let idx = 0;

    for (const el of candidates) {
      if (seen.has(el)) continue;
      seen.add(el);
      if (el.closest('.hide')) continue;
      if (hasActiveTab) {
        const tab = el.closest('.tabs-tab');
        if (tab && !tab.classList.contains('active')) continue;
      }

      const row = el.closest<HTMLElement>('.row');
      const subtitleText = row?.querySelector<HTMLElement>('.row-subtitle')?.textContent ?? '';
      if (subtitleText && WEB_K_BIO_SKIP_SUBTITLE_RE.test(subtitleText)) {
        continue;
      }

      const plainText = extractCleanMessageText(el, WEB_K_BIO_META_SELECTOR);
      if (!plainText) continue;

      out.push({
        messageId: `profile-bio:${idx++}`,
        textContainer: el,
        bubbleElement: row ?? el,
        plainText,
        originalDir: detectOriginalDir(el, plainText),
        preserveMetaSelector: WEB_K_BIO_META_SELECTOR,
        surfaceKind: 'profile-bio',
      });
    }

    return out;
  }

  getComposeInputElement(): HTMLElement | null {
    const activeChat = this.getActiveChatElement();
    if (!activeChat) return null;
    const candidates = activeChat.querySelectorAll<HTMLElement>(
      '.input-message-input[contenteditable="true"]:not(.input-field-input-fake), .input-message-input:not(.input-field-input-fake)',
    );
    for (const el of candidates) {
      if (el.classList.contains('hide') || el.style.display === 'none' || el.closest('.hide')) {
        continue;
      }
      return el;
    }
    return null;
  }

  findPinnedMessage(): ExtractedMessage | null {
    const activeChat = this.getActiveChatElement();
    if (!activeChat) return null;
    const pinnedEl = activeChat.querySelector<HTMLElement>('.pinned-container.pinned-message, .pinned-message');
    if (!pinnedEl || pinnedEl.classList.contains('hide') || pinnedEl.style.display === 'none') {
      return null;
    }

    const activeAnimatedRows = Array.from(
      pinnedEl.querySelectorAll<HTMLElement>('.pinned-message-subtitle .animated-super-row:not(.is-hiding):not(.hide)'),
    );
    const textContainer =
      (activeAnimatedRows.length > 0 ? activeAnimatedRows[activeAnimatedRows.length - 1] : null) ??
      pinnedEl.querySelector<HTMLElement>('.pinned-message-subtitle, .pinned-container-subtitle');
    if (!textContainer) return null;

    const plainText = extractCleanMessageText(textContainer, WEB_K_PINNED_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId: 'pinned',
      textContainer,
      bubbleElement: pinnedEl,
      plainText,
      originalDir: detectOriginalDir(textContainer, plainText),
      preserveMetaSelector: WEB_K_PINNED_META_SELECTOR,
      surfaceKind: 'pinned',
    };
  }

  findActiveHeaderTitle(): ExtractedMessage | null {
    if (this.isCommentSectionOpen()) return null;
    const activeChat = this.getActiveChatElement();
    if (!activeChat) return null;
    const peerEl = activeChat.querySelector<HTMLElement>(
      '.topbar .chat-info .peer-title, .sidebar-header .chat-info .peer-title, .top .chat-info .peer-title',
    );
    const userTitleEl =
      peerEl ??
      activeChat.querySelector<HTMLElement>(
        '.topbar .chat-info .user-title, .sidebar-header .chat-info .user-title, .top .chat-info .user-title',
      );
    const textContainer = userTitleEl?.querySelector<HTMLElement>('.peer-title') ?? userTitleEl;
    if (!textContainer) return null;

    const headerBubble =
      textContainer.closest<HTMLElement>('.topbar, .sidebar-header, .top, .chat-info') ?? textContainer;
    const plainText = extractCleanMessageText(textContainer, WEB_K_TITLE_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId: 'header-title',
      textContainer,
      bubbleElement: headerBubble,
      plainText,
      originalDir: detectOriginalDir(textContainer, plainText),
      preserveMetaSelector: WEB_K_TITLE_META_SELECTOR,
      surfaceKind: 'header-title',
    };
  }

  getActiveChatAvatarElement(): HTMLElement | null {
    const activeChat = this.getActiveChatElement();
    if (activeChat) {
      const direct = activeChat.querySelector<HTMLElement>(
        '.topbar .chat-info avatar-element, .topbar .chat-info .avatar, .sidebar-header .chat-info avatar-element, .sidebar-header .chat-info .avatar, .top .chat-info avatar-element, .top .chat-info .avatar',
      );
      if (direct) return direct;
    }
    const parentCandidate = Array.from(
      document.querySelectorAll<HTMLElement>('#column-center .chat:not([data-type="discussion"])'),
    )
      .reverse()
      .find((el) => el !== activeChat);
    const parentAvatar = parentCandidate?.querySelector<HTMLElement>(
      '.topbar .chat-info avatar-element, .sidebar-header .chat-info avatar-element, .top .chat-info avatar-element, .avatar',
    );
    if (parentAvatar) return parentAvatar;
    return document.querySelector<HTMLElement>('.chatlist-chat.active avatar-element, .chatlist-chat.is-active avatar-element');
  }

  getSidebarContainer(): HTMLElement | null {
    const chatlists = document.querySelectorAll('#column-left .chatlist');
    if (chatlists.length > 1) {
      return (
        document.querySelector<HTMLElement>('#column-left #folders-container') ??
        document.querySelector<HTMLElement>('#column-left')
      );
    }
    return (
      document.querySelector<HTMLElement>('#column-left .chatlist') ??
      document.querySelector<HTMLElement>('#folders-container .chatlist') ??
      document.querySelector<HTMLElement>('.chatlist-parts .chatlist') ??
      document.querySelector<HTMLElement>('#column-left')
    );
  }

  findSidebarRows(root?: ParentNode): SidebarChatRow[] {
    const scope = root ?? this.getSidebarContainer();
    if (!scope) return [];

    const rows = scope.querySelectorAll<HTMLElement>('.chatlist-chat');
    const out: SidebarChatRow[] = [];

    for (const row of rows) {
      const keySet = new Set<string>();
      const primaryPeerAttr =
        row.getAttribute('data-peer-id') ??
        row.querySelector<HTMLElement>('.dialog-title [data-peer-id], .user-title [data-peer-id]')?.getAttribute('data-peer-id');
      const rawKeys = [primaryPeerAttr, row.getAttribute('href')];
      for (const raw of rawKeys) {
        const normalized = normalizeChatKey(raw);
        if (normalized) keySet.add(normalized);
      }
      if (keySet.size === 0) continue;

      const chatKeys = [...keySet];
      const primaryKey = chatKeys[0]!;
      const titleEl =
        row.querySelector<HTMLElement>('.dialog-title .peer-title, .user-title .peer-title') ??
        row.querySelector<HTMLElement>('.dialog-title .user-title, .user-title');
      const originalTitle = readOriginalElementText(titleEl);

      let titleItem: ExtractedMessage | null = null;
      if (titleEl) {
        const titlePlain = extractCleanMessageText(titleEl, WEB_K_TITLE_META_SELECTOR);
        if (titlePlain) {
          titleItem = {
            messageId: `sidebar-title:${primaryKey}`,
            textContainer: titleEl,
            bubbleElement: row,
            plainText: titlePlain,
            originalDir: detectOriginalDir(titleEl, titlePlain),
            preserveMetaSelector: WEB_K_TITLE_META_SELECTOR,
            surfaceKind: 'sidebar-title',
          };
        }
      }

      const previewEl = row.querySelector<HTMLElement>(
        '.dialog-subtitle .user-last-message, .dialog-subtitle .row-subtitle, .user-last-message',
      );
      let previewItem: ExtractedMessage | null = null;
      if (previewEl) {
        const previewPlain = extractCleanMessageText(previewEl, WEB_K_SIDEBAR_PREVIEW_META_SELECTOR);
        if (previewPlain) {
          previewItem = {
            messageId: `sidebar-preview:${primaryKey}`,
            textContainer: previewEl,
            bubbleElement: row,
            plainText: previewPlain,
            originalDir: detectOriginalDir(previewEl, previewPlain),
            preserveMetaSelector: WEB_K_SIDEBAR_PREVIEW_META_SELECTOR,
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
        avatarElement: row.querySelector<HTMLElement>('avatar-element, .dialog-avatar, .avatar'),
      });
    }

    return out;
  }

  isDarkTheme(): boolean {
    const html = document.documentElement;
    if (html.classList.contains('night')) return true;
    if (html.classList.contains('day')) return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  }
}
