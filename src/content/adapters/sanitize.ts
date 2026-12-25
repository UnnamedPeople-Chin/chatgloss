import { hasArabicScript } from '../filter';

const RTL_STRONG_REGEX = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

const BASE_EXCLUDED_SELECTORS = [
  '[data-tgtr-owned="true"]',
  '.tgtr-translated',
  '.tgtr-bilingual-block',
  '.tgtr-status',
  '.tgtr-error',
  '.MessageMeta',
  '.message-meta',
  '.time',
  '.time-inner',
  'reactions-element',
  '.Reactions',
  '.reactions',
  '.CommentButton',
  '.replies-footer',
  '.InlineButtons',
  '.reply-markup',
  '.EmbeddedMessage',
  '.reply',
  '.document-container',
  '.fact-check',
  '.message-title',
  '.ForwardedFrom',
  '.forward-title',
  '.code-header',
  '.code-title',
  '.code-header-name',
  '.code-header-button',
  'button',
  'script',
  'style',
];

const SAFE_INLINE_TAGS = new Set([
  'BR',
  'STRONG',
  'B',
  'EM',
  'I',
  'U',
  'S',
  'DEL',
  'CODE',
  'PRE',
  'SPAN',
  'A',
  'IMG',
]);

export function readOriginalElementText(el: Element | null): string {
  if (!el) return '';
  const orig = el.getAttribute('data-tgtr-orig-text');
  if (orig !== null) {
    const rendered = el.getAttribute('data-tgtr-rendered-text');
    if (rendered === null || (el.textContent ?? '') === rendered) {
      return orig.trim();
    }
  }
  return (el.textContent ?? '').trim();
}

export function normalizeTitleForMatch(raw: string): string {
  return raw.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function isExcludedElement(el: Element, extraSelector?: string): boolean {
  for (const sel of BASE_EXCLUDED_SELECTORS) {
    if (el.matches(sel)) return true;
  }
  if (extraSelector && el.matches(extraSelector)) {
    return true;
  }
  return false;
}

/**
 * Checks whether an element has a descendant matching `selector` outside ChatGloss-owned UI overlays.
 */
export function hasNonOwnedDescendant(el: Element, selector: string): boolean {
  const matches = el.querySelectorAll(selector);
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    if (match && !match.closest('[data-tgtr-owned="true"]')) {
      return true;
    }
  }
  return false;
}

function isSafeHref(href: string): boolean {
  try {
    const u = new URL(href, 'https://web.telegram.org');
    return u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function isSafeImgSrc(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/png') || trimmed.startsWith('data:image/webp') || trimmed.startsWith('data:image/gif')) {
    return true;
  }
  if (trimmed.startsWith('./') || trimmed.startsWith('/')) {
    return true;
  }
  try {
    const u = new URL(trimmed, 'https://web.telegram.org');
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Extracts clean message text from a Telegram message/caption container while
 * skipping metadata (.MessageMeta / .time), reactions, buttons, and TeleGloss
 * injected nodes, and preserving line breaks + emoji <img> alt characters.
 */
export function extractCleanMessageText(
  container: HTMLElement,
  extraExcludedSelector?: string,
): string {
  if (container.closest('[data-tgtr-owned="true"]')) {
    return '';
  }
  const parts: string[] = [];

  function walk(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.nodeValue ?? '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as Element;
    if (isExcludedElement(el, extraExcludedSelector)) return;

    if (el.matches('custom-emoji-element, .custom-emoji')) {
      const img = el.querySelector('img[alt]');
      const alt = img?.getAttribute('alt')?.trim();
      if (alt) parts.push(alt);
      return;
    }

    const tag = el.tagName;
    if (tag === 'BR') {
      parts.push('\n');
      return;
    }
    if (tag === 'IMG') {
      const alt = el.getAttribute('alt');
      if (alt) parts.push(alt);
      return;
    }

    const isBlock = tag === 'DIV' || tag === 'P' || tag === 'BLOCKQUOTE';
    if (isBlock && parts.length > 0 && !parts[parts.length - 1]?.endsWith('\n')) {
      parts.push('\n');
    }

    for (let i = 0; i < el.childNodes.length; i++) {
      const child = el.childNodes[i];
      if (child) walk(child);
    }

    if (isBlock && parts.length > 0 && !parts[parts.length - 1]?.endsWith('\n')) {
      parts.push('\n');
    }
  }

  for (let i = 0; i < container.childNodes.length; i++) {
    const child = container.childNodes[i];
    if (child) walk(child);
  }

  return parts
    .join('')
    .replace(/\u200b/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function detectOriginalDir(container: HTMLElement, plainText: string): 'rtl' | 'ltr' | 'auto' {
  const attrDir = container.getAttribute('dir')?.toLowerCase();
  if (attrDir === 'rtl' || attrDir === 'ltr') {
    return attrDir;
  }
  if (hasArabicScript(plainText) || RTL_STRONG_REGEX.test(plainText)) {
    return 'rtl';
  }
  return 'ltr';
}

/**
 * Builds an XSS-safe DocumentFragment copy of the original message formatting
 * (preserving line breaks, bold/italic/code, links, and Telegram emoji images)
 * using direct DOM element construction with zero innerHTML parsing.
 */
export function cloneSanitizedOriginal(
  container: HTMLElement,
  extraExcludedSelector?: string,
  targetDoc: Document = document,
): DocumentFragment {
  const frag = targetDoc.createDocumentFragment();

  function cloneNodeInto(source: Node, parent: Node): void {
    if (source.nodeType === Node.TEXT_NODE) {
      const val = source.nodeValue ?? '';
      if (val) parent.appendChild(targetDoc.createTextNode(val));
      return;
    }
    if (source.nodeType !== Node.ELEMENT_NODE) return;

    const el = source as Element;
    if (isExcludedElement(el, extraExcludedSelector)) return;

    if (el.matches('custom-emoji-element, .custom-emoji')) {
      const img = el.querySelector('img');
      if (img) {
        const alt = img.getAttribute('alt') ?? '';
        const src = img.getAttribute('src') ?? img.getAttribute('data-src') ?? '';
        if (src && isSafeImgSrc(src)) {
          const cloneImg = targetDoc.createElement('img');
          cloneImg.setAttribute('src', src);
          cloneImg.setAttribute('alt', alt);
          cloneImg.setAttribute('class', 'tgtr-orig-emoji');
          parent.appendChild(cloneImg);
          return;
        }
        if (alt) {
          parent.appendChild(targetDoc.createTextNode(alt));
          return;
        }
      }
      const fallback = (el.textContent ?? '').replace(/\u200b/g, '').trim();
      if (fallback && fallback.length <= 4 && !/[\p{L}]/u.test(fallback)) {
        parent.appendChild(targetDoc.createTextNode(fallback));
      }
      return;
    }

    const tag = el.tagName;
    if (!SAFE_INLINE_TAGS.has(tag)) {
      // Unwrap safe container elements (e.g. wrapper div/p) while preserving line separation.
      const isBlock = tag === 'DIV' || tag === 'P' || tag === 'BLOCKQUOTE';
      if (isBlock && parent.childNodes.length > 0) {
        parent.appendChild(targetDoc.createElement('br'));
      }
      for (let i = 0; i < el.childNodes.length; i++) {
        const child = el.childNodes[i];
        if (child) cloneNodeInto(child, parent);
      }
      return;
    }

    if (tag === 'BR') {
      parent.appendChild(targetDoc.createElement('br'));
      return;
    }

    if (tag === 'IMG') {
      const alt = el.getAttribute('alt') ?? '';
      const src = el.getAttribute('src') ?? el.getAttribute('data-src') ?? '';
      if (src && isSafeImgSrc(src)) {
        const img = targetDoc.createElement('img');
        img.setAttribute('src', src);
        img.setAttribute('alt', alt);
        img.setAttribute('class', 'tgtr-orig-emoji');
        parent.appendChild(img);
      } else if (alt) {
        parent.appendChild(targetDoc.createTextNode(alt));
      }
      return;
    }

    if (tag === 'A') {
      const href = el.getAttribute('href') ?? '';
      const targetEl = href && isSafeHref(href)
        ? targetDoc.createElement('a')
        : targetDoc.createElement('span');
      if (targetEl.tagName === 'A') {
        targetEl.setAttribute('href', href);
        targetEl.setAttribute('target', '_blank');
        targetEl.setAttribute('rel', 'noopener noreferrer');
      }
      for (let i = 0; i < el.childNodes.length; i++) {
        const child = el.childNodes[i];
        if (child) cloneNodeInto(child, targetEl);
      }
      parent.appendChild(targetEl);
      return;
    }

    const cleanEl = targetDoc.createElement(tag.toLowerCase());
    const dir = el.getAttribute('dir');
    if (dir === 'rtl' || dir === 'ltr' || dir === 'auto') {
      cleanEl.setAttribute('dir', dir);
    }
    for (let i = 0; i < el.childNodes.length; i++) {
      const child = el.childNodes[i];
      if (child) cloneNodeInto(child, cleanEl);
    }
    parent.appendChild(cleanEl);
  }

  for (let i = 0; i < container.childNodes.length; i++) {
    const child = container.childNodes[i];
    if (child) cloneNodeInto(child, frag);
  }

  return frag;
}
