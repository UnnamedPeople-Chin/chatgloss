import { hashText, normalizeChatKey } from '../../shared/hash';
import { detectOriginalDir, extractCleanMessageText, normalizeTitleForMatch } from './sanitize';
import type { ExtractedMessage, SiteAdapter } from './types';

const WHATSAPP_META_SELECTOR = '[data-testid="msg-meta"], time, button, svg';
const WHATSAPP_QUOTE_META_SELECTOR = 'button, svg, time';
const WHATSAPP_JID_RE = /^(?:true|false)_([^_]+@(?:g\.us|c\.us|lid|newsletter|broadcast))_/i;

export class WhatsAppWebAdapter implements SiteAdapter {
  readonly id = 'whatsapp-web' as const;
  readonly siteId = 'whatsapp' as const;

  matches(url: URL): boolean {
    return url.hostname.toLowerCase() === 'web.whatsapp.com';
  }

  hasOpenChatPanel(): boolean {
    const mainEl = document.getElementById('main');
    if (!mainEl || mainEl.style.display === 'none') return false;
    return Boolean(
      mainEl.querySelector('header') &&
      mainEl.querySelector('[role="application"], [data-id], footer'),
    );
  }

  getActiveChatKey(): string | null {
    if (!this.hasOpenChatPanel()) return null;

    const dataIdEls = document.querySelectorAll<HTMLElement>('#main [data-id]');
    for (const el of dataIdEls) {
      const raw = el.getAttribute('data-id') ?? '';
      const m = raw.match(WHATSAPP_JID_RE);
      if (m && m[1]) {
        return normalizeChatKey(m[1], 'whatsapp');
      }
    }

    const title = normalizeTitleForMatch(this.getActiveChatTitle());
    if (title && title !== 'whatsapp') {
      return normalizeChatKey(`title-${hashText(title)}`, 'whatsapp');
    }
    return null;
  }

  getActiveChatTitle(): string {
    const mainHeader = document.querySelector<HTMLElement>('#main header');
    if (!mainHeader) return 'WhatsApp';
    const titleEl =
      mainHeader.querySelector<HTMLElement>('[title]') ??
      mainHeader.querySelector<HTMLElement>('span[dir="auto"]');
    const titleText =
      titleEl?.getAttribute('title')?.trim() || titleEl?.textContent?.trim() || '';
    return titleText || 'WhatsApp';
  }

  isCommentSectionOpen(): boolean {
    return false;
  }

  getMessageListContainer(): HTMLElement | null {
    if (!this.hasOpenChatPanel()) return null;
    return (
      document.querySelector<HTMLElement>('#main [role="application"]') ??
      document.querySelector<HTMLElement>('#main .copyable-area') ??
      document.getElementById('main')
    );
  }

  findMessages(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>('[data-id], .message-in, .message-out');
    const out: ExtractedMessage[] = [];
    const seenContainers = new Set<HTMLElement>();
    for (const bubble of bubbles) {
      const item = this.extractMessageFromBubble(bubble);
      if (!item || seenContainers.has(item.textContainer)) continue;
      seenContainers.add(item.textContainer);
      out.push(item);
    }
    return out;
  }

  extractMessageFromBubble(bubble: HTMLElement): ExtractedMessage | null {
    const candidates = bubble.querySelectorAll<HTMLElement>(
      '.selectable-text.copyable-text, .copyable-text .selectable-text, [data-pre-plain-text] .selectable-text',
    );
    let textContainer: HTMLElement | null = null;
    for (const candidate of candidates) {
      if (
        candidate.closest('[data-testid="quoted-message"], .quoted-mention, [contenteditable="true"]')
      ) {
        continue;
      }
      textContainer = candidate;
      break;
    }
    if (!textContainer) return null;

    const plainText = extractCleanMessageText(textContainer, WHATSAPP_META_SELECTOR);
    if (!plainText) return null;

    const messageId =
      bubble.getAttribute('data-id') ??
      bubble.closest<HTMLElement>('[data-id]')?.getAttribute('data-id') ??
      `wa_${hashText(plainText.slice(0, 64))}`;

    return {
      messageId,
      textContainer,
      bubbleElement: bubble,
      plainText,
      originalDir: detectOriginalDir(textContainer, plainText),
      preserveMetaSelector: WHATSAPP_META_SELECTOR,
    };
  }

  findReplyQuotes(root: ParentNode): ExtractedMessage[] {
    const bubbles = root.querySelectorAll<HTMLElement>('[data-id]');
    const out: ExtractedMessage[] = [];
    for (const bubble of bubbles) {
      const quote = this.extractReplyQuoteFromBubble(bubble);
      if (quote) out.push(quote);
    }
    return out;
  }

  extractReplyQuoteFromBubble(bubble: HTMLElement): ExtractedMessage | null {
    const messageId = bubble.getAttribute('data-id');
    if (!messageId) return null;
    const quoteEl = bubble.querySelector<HTMLElement>(
      '[data-testid="quoted-message"] .quoted-mention, [data-testid="quoted-message"] .selectable-text',
    );
    if (!quoteEl) return null;

    const plainText = extractCleanMessageText(quoteEl, WHATSAPP_QUOTE_META_SELECTOR);
    if (!plainText) return null;

    return {
      messageId: `${messageId}:quote`,
      textContainer: quoteEl,
      bubbleElement: quoteEl.closest<HTMLElement>('[data-testid="quoted-message"]') ?? bubble,
      plainText,
      originalDir: detectOriginalDir(quoteEl, plainText),
      preserveMetaSelector: WHATSAPP_QUOTE_META_SELECTOR,
      isReplyQuote: true,
      surfaceKind: 'reply-quote',
    };
  }

  getActiveChatAvatarElement(): HTMLElement | null {
    return (
      document.querySelector<HTMLElement>('#main header img[src]') ??
      document.querySelector<HTMLElement>('#main header img')
    );
  }

  getComposeInputElement(): HTMLElement | null {
    const candidates = document.querySelectorAll<HTMLElement>(
      '#main footer [data-lexical-editor="true"][contenteditable="true"], #main footer div[contenteditable="true"].copyable-text, #main footer div[contenteditable="true"][role="textbox"], #main footer [contenteditable="true"]',
    );
    for (const el of candidates) {
      if (el.style.display === 'none') continue;
      return el;
    }
    return null;
  }

  isDarkTheme(): boolean {
    if (document.body.classList.contains('dark') || document.documentElement.classList.contains('dark')) {
      return true;
    }
    try {
      const bg = getComputedStyle(document.body).backgroundColor;
      const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
      if (m) {
        const lum = 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
        if (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
          return lum < 128;
        }
      }
    } catch {
      // Ignore in test DOM.
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  }
}
