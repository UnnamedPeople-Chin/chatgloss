import { hashText } from '../../shared/hash';
import { hasNonLatinScript } from '../filter';
import { detectOriginalDir, extractCleanMessageText, hasNonOwnedDescendant } from './sanitize';
import type { ExtractedFeedItem, ExtractedMessage, FeedSiteAdapter } from './types';

const X_META_SELECTOR = 'button, svg, time';
const X_NON_LANGUAGE_CODES = new Set(['und', 'qme', 'zxx', 'art', 'qht', 'qam']);
const X_EXCLUDED_CHROME_SELECTOR =
  '[data-testid="sidebarColumn"], aside, [role="complementary"], nav, header[role="banner"], [role="tablist"], [contenteditable="true"], [role="textbox"], [data-tgtr-owned="true"]';
const X_UI_BOILERPLATE_RE =
  /^(?:membalas\s+@|replying\s+to\s+@|diterjemahkan\s+dari|translated\s+from|tampilkan\s+(?:terjemahan|yang\s+asli|lebih\s+banyak|utas\s+ini)|show\s+(?:translation|original|more|this\s+thread)|terakhir\s+diedit|last\s+edited|lihat\s+statistik|view\s+post\s+engagements|diposting\s+ulang|reposted|disematkan|pinned|promosi|promoted|berlangganan|subscribe|apa\s+yang\s+sedang\s+terjadi|what\s+is\s+happening)/i;
const X_STANDALONE_CTA_RE =
  /^(?:ikuti|follow|mengikuti|following|berlangganan|subscribe|posting|post|balas|reply)$/i;
const X_HANDLE_OR_COUNT_RE =
  /^(?:@[a-zA-Z0-9_]{1,64}|[\d.,\s]+(?:k|m|b|rb|jt|mnt|j|d|h|s|detik|menit|jam)?|\d{1,2}\s+[a-z]{3,9}(?:\s+\d{2,4})?|[·•|/\-\s]+)$/i;
const X_STATUS_ID_RE = /\/status\/(\d+)/;

function isInsideExcludedChrome(el: Element): boolean {
  return Boolean(el.closest(X_EXCLUDED_CHROME_SELECTOR));
}

function normalizeTweetLang(raw: string | null): string | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (!clean || X_NON_LANGUAGE_CODES.has(clean)) return null;
  return clean;
}

function isUiBoilerplateOrCount(plainText: string): boolean {
  const clean = plainText.replace(/\s+/g, ' ').trim();
  if (!clean) return true;
  if (X_UI_BOILERPLATE_RE.test(clean)) return true;
  if (X_STANDALONE_CTA_RE.test(clean)) return true;
  if (X_HANDLE_OR_COUNT_RE.test(clean)) return true;
  return false;
}

function extractCanonicalStatusId(href: string): string {
  const match = href.match(X_STATUS_ID_RE);
  if (match?.[1]) return match[1];
  return href.split('?')[0] ?? href;
}

function hasSubstantialDirectText(el: Element): boolean {
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = el.childNodes[i];
    if (child?.nodeType === Node.TEXT_NODE && (child.nodeValue?.trim().length ?? 0) > 4) {
      return true;
    }
  }
  return false;
}

function findAuthorHeaderEl(card: HTMLElement): HTMLElement | null {
  const handleRe = /^@[a-zA-Z0-9_]{1,64}$/;
  const spans = card.querySelectorAll<HTMLElement>('span, a');
  for (const el of spans) {
    if (isInsideExcludedChrome(el) || el.closest('[role="group"], [data-testid="tweetText"], [lang]')) {
      continue;
    }
    const text = el.textContent?.trim() ?? '';
    if (!handleRe.test(text)) continue;
    // Ignore inline @mentions sitting inside running sentence text nodes.
    if (el.parentElement && hasSubstantialDirectText(el.parentElement)) continue;

    let cur: HTMLElement | null = el.parentElement;
    let best: HTMLElement | null = null;
    for (let depth = 0; depth < 3 && cur && cur !== card; depth++) {
      if (
        cur.querySelector('[role="group"]') ||
        cur.querySelector('[data-testid="tweetText"]') ||
        cur.matches('[lang]') ||
        hasSubstantialDirectText(cur) ||
        cur.querySelectorAll('[dir="auto"]').length > 3
      ) {
        break;
      }
      best = cur;
      cur = cur.parentElement;
    }
    if (best) return best;
  }
  return null;
}

function findTweetCards(root: ParentNode): HTMLElement[] {
  const cards: HTMLElement[] = [];
  const cardSet = new Set<HTMLElement>();

  const explicit = root.querySelectorAll<HTMLElement>(
    'article[data-testid="tweet"], article[role="article"], article, [role="article"]',
  );
  for (const el of explicit) {
    if (isInsideExcludedChrome(el)) continue;
    if (!cardSet.has(el)) {
      cardSet.add(el);
      cards.push(el);
    }
  }

  // Zero-<article> XDS/TanStack fallback using /status/<id> anchors + engagement/time landmarks.
  const statusLinks = root.querySelectorAll<HTMLAnchorElement>('a[href*="/status/"]');
  for (const link of statusLinks) {
    if (isInsideExcludedChrome(link)) continue;
    if (cards.some((c) => c.contains(link))) continue;

    let cur: HTMLElement | null = link.parentElement;
    let bestCard: HTMLElement | null = null;
    for (let depth = 0; depth < 6 && cur; depth++) {
      if (
        cur === root ||
        cur === document.body ||
        cur === document.documentElement ||
        cur.matches('main, section') ||
        cur.getAttribute('role') === 'region' ||
        isInsideExcludedChrome(cur)
      ) {
        break;
      }
      const linksInCur = cur.querySelectorAll<HTMLAnchorElement>('a[href*="/status/"]');
      const distinctStatusIds = new Set<string>();
      for (const l of linksInCur) {
        const href = l.getAttribute('href') ?? '';
        if (href) distinctStatusIds.add(extractCanonicalStatusId(href));
      }
      if (distinctStatusIds.size > 1) {
        break;
      }
      if (cur.querySelector('[role="group"]') || cur.querySelector('time')) {
        bestCard = cur;
      }
      cur = cur.parentElement;
    }

    if (bestCard && !cardSet.has(bestCard) && !cards.some((c) => c.contains(bestCard!))) {
      cardSet.add(bestCard);
      cards.push(bestCard);
    }
  }

  return cards;
}

export interface ExtractedTweetMessage extends ExtractedFeedItem {}

export class XTwitterAdapter implements FeedSiteAdapter {
  readonly id = 'x-twitter' as const;
  readonly siteId = 'x' as const;
  readonly feedBrandLabel = 'CG \u00b7 X';
  readonly feedKey = 'x:feed';
  readonly feedTitle = 'X / Twitter Feed';

  matches(url: URL): boolean {
    const h = url.hostname.toLowerCase();
    return h === 'x.com' || h === 'www.x.com' || h === 'twitter.com' || h === 'www.twitter.com';
  }

  hasOpenChatPanel(): boolean {
    return true;
  }

  getActiveChatKey(): string {
    return 'x:feed';
  }

  getActiveChatTitle(): string {
    return 'X / Twitter Feed';
  }

  isCommentSectionOpen(): boolean {
    return false;
  }

  getMessageListContainer(): HTMLElement | null {
    return (
      document.querySelector<HTMLElement>('main [data-testid="primaryColumn"]') ??
      document.querySelector<HTMLElement>('main') ??
      document.body
    );
  }

  extractTweetItems(root: ParentNode): ExtractedTweetMessage[] {
    const out: ExtractedTweetMessage[] = [];
    const seen = new Set<HTMLElement>();
    const cards = findTweetCards(root);

    const pushCandidate = (
      textEl: HTMLElement,
      bubble: HTMLElement,
      baseId: string,
      subIdx: number,
      tier: 1 | 2 | 3,
    ): boolean => {
      if (seen.has(textEl) || isInsideExcludedChrome(textEl)) return false;
      seen.add(textEl);
      const plainText = extractCleanMessageText(textEl, X_META_SELECTOR);
      if (!plainText) return false;
      const tweetLang = normalizeTweetLang(textEl.getAttribute('lang'));
      out.push({
        messageId: `${baseId}:${subIdx}`,
        textContainer: textEl,
        bubbleElement: bubble,
        plainText,
        originalDir: detectOriginalDir(textEl, plainText),
        preserveMetaSelector: X_META_SELECTOR,
        surfaceKind: 'message',
        tweetLang,
        tier,
      });
      return true;
    };

    cards.forEach((card, cardIdx) => {
      const statusHref =
        card.querySelector<HTMLAnchorElement>('a[href*="/status/"]')?.getAttribute('href') ?? '';
      const baseId = statusHref
        ? `tw_${hashText(statusHref)}`
        : `tw_${cardIdx}_${hashText((card.textContent ?? '').slice(0, 64))}`;

      // Tier 1: classic X selector [data-testid="tweetText"]
      const tier1Els = card.querySelectorAll<HTMLElement>('[data-testid="tweetText"]');
      let cardHitCount = 0;
      tier1Els.forEach((el, subIdx) => {
        if (pushCandidate(el, card, baseId, subIdx, 1)) cardHitCount++;
      });
      if (cardHitCount > 0) return;

      const authorHeaderEl = findAuthorHeaderEl(card);

      // Tier 2: post-data-testid [lang] text elements
      const tier2Els = card.querySelectorAll<HTMLElement>('div[lang], p[lang], span[lang]');
      for (const el of tier2Els) {
        if (
          isInsideExcludedChrome(el) ||
          el.closest('button, [role="button"], a, time, [role="group"], [data-testid="User-Name"], [data-testid="socialContext"]') ||
          authorHeaderEl?.contains(el)
        ) {
          continue;
        }
        if (el.querySelector('div[lang], p[lang], span[lang]')) continue;
        const preview = extractCleanMessageText(el, X_META_SELECTOR);
        if (isUiBoilerplateOrCount(preview)) continue;
        if (pushCandidate(el, card, baseId, cardHitCount, 2)) cardHitCount++;
      }
      if (cardHitCount > 0) return;

      // Tier 3: zero-data-testid AND zero-[lang] XDS leaf text blocks
      const tier3Els = card.querySelectorAll<HTMLElement>('div[dir="auto"], p[dir="auto"], p');
      for (const el of tier3Els) {
        if (
          isInsideExcludedChrome(el) ||
          el.closest(
            'button, [role="button"], a, time, [role="group"], [data-testid="User-Name"], [data-testid="socialContext"], [data-testid="card.wrapper"]',
          ) ||
          authorHeaderEl?.contains(el)
        ) {
          continue;
        }
        if (hasNonOwnedDescendant(el, 'article, [role="article"], [role="group"], time, button, [data-testid="User-Name"]')) {
          continue;
        }
        const hasChildTextCandidate = Array.from(
          el.querySelectorAll<HTMLElement>('div[dir="auto"], p[dir="auto"], p'),
        ).some((desc) => extractCleanMessageText(desc, X_META_SELECTOR).length > 0);
        if (hasChildTextCandidate) continue;

        const preview = extractCleanMessageText(el, X_META_SELECTOR);
        if (isUiBoilerplateOrCount(preview)) continue;
        const clean = preview.replace(/\s+/g, ' ').trim();
        const validNonLatin = hasNonLatinScript(clean) && clean.length >= 1;
        const validLatinProse = /\s/.test(clean) && clean.length >= 8;
        if (!validNonLatin && !validLatinProse) continue;

        if (pushCandidate(el, card, baseId, cardHitCount, 3)) cardHitCount++;
      }
    });

    // Tier 4: standalone [data-testid="tweetText"] fragments without card wrapper, then [lang] orphan fallback.
    const orphanTexts = root.querySelectorAll<HTMLElement>('[data-testid="tweetText"]');
    orphanTexts.forEach((textEl, idx) => {
      if (seen.has(textEl) || isInsideExcludedChrome(textEl)) return;
      const bubble = textEl.closest<HTMLElement>('article, [role="article"]') ?? textEl;
      if (isInsideExcludedChrome(bubble)) return;
      pushCandidate(textEl, bubble, `tw_orphan_${idx}`, 0, 1);
    });

    if (out.length === 0) {
      const orphanLangEls = root.querySelectorAll<HTMLElement>('div[lang]');
      orphanLangEls.forEach((textEl, idx) => {
        if (seen.has(textEl) || isInsideExcludedChrome(textEl)) return;
        if (
          textEl.closest('button, [role="button"], a, time, [role="group"], [data-testid="User-Name"], [data-testid="socialContext"]')
        ) {
          return;
        }
        if (textEl.querySelector('div[lang], p[lang]')) return;
        const preview = extractCleanMessageText(textEl, X_META_SELECTOR);
        if (isUiBoilerplateOrCount(preview)) return;
        const bubble = textEl.closest<HTMLElement>('article, [role="article"]') ?? textEl;
        pushCandidate(textEl, bubble, `tw_lang_orphan_${idx}`, 0, 2);
      });
    }

    // Tier 5: X DM message entries
    const dmEntries: HTMLElement[] = [];
    if (root instanceof HTMLElement && root.matches('[data-testid="messageEntry"]')) {
      dmEntries.push(root);
    }
    dmEntries.push(...Array.from(root.querySelectorAll<HTMLElement>('[data-testid="messageEntry"]')));
    dmEntries.forEach((entry, idx) => {
      if (isInsideExcludedChrome(entry)) return;
      const textEls = entry.querySelectorAll<HTMLElement>(
        '[data-testid="tweetText"], div[dir="auto"], span[dir="auto"], p[dir="auto"]',
      );
      let subIdx = 0;
      for (const el of textEls) {
        if (seen.has(el) || isInsideExcludedChrome(el)) continue;
        if (el.closest('button, [role="button"], time, svg, a[href*="/messages/"]')) continue;
        if (el.querySelector('div[dir="auto"], span[dir="auto"], p[dir="auto"], [data-testid="tweetText"]')) {
          continue;
        }
        const preview = extractCleanMessageText(el, X_META_SELECTOR).replace(/\s+/g, ' ').trim();
        if (!preview || isUiBoilerplateOrCount(preview)) continue;
        if (pushCandidate(el, entry, `x_dm_${idx}_${hashText(preview.slice(0, 64))}`, subIdx, 2)) {
          subIdx++;
        }
      }
    });

    return out;
  }

  extractFeedItems(root: ParentNode): ExtractedFeedItem[] {
    return this.extractTweetItems(root);
  }

  findMessages(root: ParentNode): ExtractedMessage[] {
    return this.extractTweetItems(root);
  }

  extractMessageFromBubble(bubble: HTMLElement): ExtractedMessage | null {
    return this.extractTweetItems(bubble)[0] ?? null;
  }

  getComposeInputElement(): HTMLElement | null {
    const activeEl = document.activeElement instanceof Element ? document.activeElement : null;
    const activeCompose = activeEl?.closest<HTMLElement>('[contenteditable="true"]');
    if (activeCompose && activeCompose.style.display !== 'none' && !activeCompose.closest('[hidden]')) {
      return activeCompose;
    }
    const candidates = document.querySelectorAll<HTMLElement>(
      '[data-testid="dmComposerTextInput"][contenteditable="true"], [data-testid="tweetTextarea_0"][contenteditable="true"], [data-testid="tweetTextarea_0"] [contenteditable="true"], [role="textbox"][contenteditable="true"], [contenteditable="true"][aria-multiline="true"]',
    );
    for (const el of candidates) {
      if (el.style.display === 'none' || el.closest('[hidden]')) continue;
      return el;
    }
    return null;
  }

  isDarkTheme(): boolean {
    try {
      for (const el of [document.body, document.documentElement]) {
        if (!el) continue;
        const bg = getComputedStyle(el).backgroundColor;
        const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?/i);
        if (m) {
          const alpha = m[4] !== undefined ? Number(m[4]) : 1;
          if (bg !== 'transparent' && alpha > 0.05) {
            const lum = 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
            return lum < 128;
          }
        }
      }
    } catch {
      // Ignore style read issues in test DOM.
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  }
}
