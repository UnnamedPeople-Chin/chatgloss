import { normalizeChatKey } from '../../shared/hash';
import { detectOriginalDir, extractCleanMessageText } from './sanitize';
import type { ExtractedMessage, SiteAdapter } from './types';

const DISCORD_META_SELECTOR =
  'time, button, svg, [role="button"], [class*="edited"], [class*="timestamp"], [class*="mention"], pre';
const DISCORD_REPLY_META_SELECTOR = 'img, svg, time, [class*="mention"]';
const DISCORD_CHANNEL_PATH_RE = /^\/channels\/(@me|\d+)\/(\d+)/;

export class DiscordWebAdapter implements SiteAdapter {
  readonly id = 'discord-web' as const;
  readonly siteId = 'discord' as const;

  matches(url: URL): boolean {
    const h = url.hostname.toLowerCase();
    return (
      (h === 'discord.com' || h === 'ptb.discord.com' || h === 'canary.discord.com') &&
      url.pathname.startsWith('/channels')
    );
  }

  hasOpenChatPanel(): boolean {
    return Boolean(
      this.getActiveChatKey() &&
      (this.getMessageListContainer() || document.querySelector('main')),
    );
  }

  getActiveChatKey(): string | null {
    const match = window.location.pathname.match(DISCORD_CHANNEL_PATH_RE);
    if (!match || !match[1] || !match[2]) return null;
    return normalizeChatKey(`channels/${match[1]}/${match[2]}`, 'discord');
  }

  getActiveChatTitle(): string {
    const candidates = [
      'main header h1',
      'section[aria-label*="header" i] h1',
      'header h1',
      '[aria-label*="channel" i] h1',
    ];
    for (const sel of candidates) {
      const text = document.querySelector<HTMLElement>(sel)?.textContent?.trim();
      if (text) return text;
    }
    const listLabel = document.querySelector<HTMLElement>('[data-list-id="chat-messages"]')?.getAttribute('aria-label')?.trim();
    if (listLabel) return listLabel;
    return this.getActiveChatKey() ?? 'Discord';
  }

  isCommentSectionOpen(): boolean {
    return false;
  }

  getMessageListContainer(): HTMLElement | null {
    return (
      document.querySelector<HTMLElement>('[data-list-id="chat-messages"]') ??
      document.querySelector<HTMLElement>('main [role="log"]')
    );
  }

  findMessages(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>(
      'li[id^="chat-messages-"], div[role="article"][id^="chat-messages-"]',
    );
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      const item = this.extractMessageFromBubble(bubble);
      if (item) out.push(item);
    }
    return out;
  }

  extractMessageFromBubble(bubble: HTMLElement): ExtractedMessage | null {
    if (!bubble.matches('li[id^="chat-messages-"], div[role="article"][id^="chat-messages-"]')) {
      return null;
    }
    const messageId = bubble.id;
    if (!messageId) return null;

    const candidates = bubble.querySelectorAll<HTMLElement>(
      '[id^="message-content-"], [class*="messageContent_"]',
    );
    let textContainer: HTMLElement | null = null;
    for (const candidate of candidates) {
      if (candidate.closest('[id^="message-reply-context-"], [class*="repliedMessage_"]')) continue;
      textContainer = candidate;
      break;
    }
    if (!textContainer) return null;

    const plainText = extractCleanMessageText(textContainer, DISCORD_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId,
      textContainer,
      bubbleElement: bubble,
      plainText,
      originalDir: detectOriginalDir(textContainer, plainText),
      preserveMetaSelector: DISCORD_META_SELECTOR,
    };
  }

  findReplyQuotes(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>(
      'li[id^="chat-messages-"], div[role="article"][id^="chat-messages-"]',
    );
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      const quote = this.extractReplyQuoteFromBubble(bubble);
      if (quote) out.push(quote);
    }
    return out;
  }

  extractReplyQuoteFromBubble(bubble: HTMLElement): ExtractedMessage | null {
    if (!bubble.matches('li[id^="chat-messages-"], div[role="article"][id^="chat-messages-"]')) {
      return null;
    }
    const replyEl = bubble.querySelector<HTMLElement>(
      '[id^="message-reply-context-"] [id^="message-content-"], [id^="message-reply-context-"] [class*="repliedTextContent"], [class*="repliedMessage_"] [class*="repliedTextContent"]',
    );
    if (!replyEl) return null;

    const plainText = extractCleanMessageText(replyEl, DISCORD_REPLY_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId: `${bubble.id}:reply`,
      textContainer: replyEl,
      bubbleElement:
        replyEl.closest<HTMLElement>('[id^="message-reply-context-"], [class*="repliedMessage_"]') ??
        bubble,
      plainText,
      originalDir: detectOriginalDir(replyEl, plainText),
      preserveMetaSelector: DISCORD_REPLY_META_SELECTOR,
      isReplyQuote: true,
      surfaceKind: 'reply-quote',
    };
  }

  getActiveChatAvatarElement(): HTMLElement | null {
    const match = window.location.pathname.match(DISCORD_CHANNEL_PATH_RE);
    const scope = match?.[1];
    if (scope && scope !== '@me') {
      const guildImg =
        document.querySelector<HTMLElement>(`[data-list-item-id="guildsnav___${scope}"] img`) ??
        document.querySelector<HTMLElement>(`nav a[href^="/channels/${scope}/"] img`);
      if (guildImg) return guildImg;
    }
    return (
      document.querySelector<HTMLElement>('main header img[src*="avatars"], main header img[src*="channel-icons"]') ??
      document.querySelector<HTMLElement>('section[aria-label*="header" i] img, main header img')
    );
  }

  getComposeInputElement(): HTMLElement | null {
    const candidates = document.querySelectorAll<HTMLElement>(
      'main div[role="textbox"][contenteditable="true"][data-slate-editor="true"], main div[role="textbox"][contenteditable="true"]',
    );
    for (const el of candidates) {
      if (el.style.display === 'none' || el.closest('[aria-hidden="true"]')) continue;
      return el;
    }
    return null;
  }

  isDarkTheme(): boolean {
    const html = document.documentElement;
    if (html.classList.contains('theme-light')) return false;
    if (
      html.classList.contains('theme-dark') ||
      html.classList.contains('theme-darker') ||
      html.classList.contains('theme-midnight')
    ) {
      return true;
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  }
}
