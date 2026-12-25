import { hashText } from '../../shared/hash';
import { hasNonLatinScript } from '../filter';
import { detectOriginalDir, extractCleanMessageText, hasNonOwnedDescendant } from './sanitize';
import type { ExtractedFeedItem, ExtractedMessage, FeedSiteAdapter } from './types';

const THREADS_META_SELECTOR = 'button, [role="button"], svg, time';
const THREADS_EXCLUDED_CHROME_SELECTOR =
  'nav, [role="navigation"], aside, [role="complementary"], header[role="banner"], [role="tablist"], [contenteditable="true"], [role="textbox"], [data-tgtr-owned="true"]';
const THREADS_NON_LANGUAGE_CODES = new Set(['und', 'qme', 'zxx', 'art', 'qht', 'qam']);
const THREADS_POST_ID_RE = /\/(?:post|t)\/([^/?#]+)/;

const THREADS_BOILERPLATE_RE =
  /^(?:terjemahkan|translate|see\s+translation|lihat\s+terjemahan|tampilkan\s+(?:yang\s+asli|lebih\s+banyak)|show\s+(?:original|more)|ikuti|follow|mengikuti|following|balas|reply|kirim|post|suka|like|disematkan|pinned|diposting\s+ulang|reposted|penulis|author|apa\s+yang\s+baru\??|what'?s\s+new\??)$/i;
const THREADS_COUNT_OR_HANDLE_RE =
  /^(?:@[a-zA-Z0-9_.]{1,64}|\d+\s*\/\s*\d+|[\d.,\s]+(?:rb|jt|k|m|b|j|d|h|s|mnt|jam|hari|detik|menit)?(?:\s+(?:pengikut|followers|tayangan|views|balasan|replies|suka|likes))?|\d{1,2}\s+[a-z]{3,9}(?:\s+\d{2,4})?|[·•>|/\-\s]+)$/i;
const THREADS_DM_TIMESTAMP_RE =
  /^(?:\d{1,2}[.:]\d{2}(?:\s*[ap]m)?|kemarin|yesterday|hari\s+ini|today|(?:senin|selasa|rabu|kamis|jumat|sabtu|minggu|mon|tue|wed|thu|fri|sat|sun)(?:,?\s+\d{1,2}[.:]\d{2}(?:\s*[ap]m)?)?|\d{1,2}\s+(?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)(?:\s+\d{2,4})?(?:,?\s+\d{1,2}[.:]\d{2})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{1,2}(?:,\s*\d{4})?(?:\s+\d{1,2}[.:]\d{2}(?:\s*[ap]m)?)?|\d+\s*(?:detik|menit|jam|hari|minggu|bulan|tahun|sec|secs|min|mins|hr|hrs|day|days|wk|wks|mnt|d|h|m|s|w)(?:\s+(?:yang\s+lalu|lalu|ago))?)$/i;
const THREADS_DM_SYSTEM_RE =
  /^(?:pesan\.{0,3}|messages?\.{0,3}|tulis\s+pesan\.{0,3}|write\s+a\s+message\.{0,3}|kotak\s+masuk|permintaan|inbox|requests|cari|search|\d+\s+(?:anggota|members?|orang|people)|seen(?:\s+by.*)?|dilihat(?:\s+oleh.*)?|sent|terkirim|delivered|tersampaikan|edited|diedit|active\s+.*|aktif\s+.*|(?:mengirim|anda\s+mengirim|you\s+sent|sent\s+(?:a|an))\s+(?:postingan|post|gif|foto|photo|video|stiker|sticker|audio|voice|attachment|lampiran).*|membalas\s+.*|replied\s+to\s+.*|unsent\s+a\s+message|batal\s+mengirim\s+pesan|lihat\s+profil|view\s+profile)$/i;
const THREADS_DM_HANDLE_RE = /^@?(?=.*[._\d])[a-z0-9._-]{2,32}$/i;
const SINGLE_TOKEN_ASCII_HANDLE_RE = /^[a-zA-Z0-9._-]{2,32}$/;

function isThreadsMessagesRoute(): boolean {
  return typeof window !== 'undefined' && /^\/messages(?:\/|$)/i.test(window.location.pathname);
}

function isInboxPane(el: Element): boolean {
  if (el.querySelector('[role="tablist"]')) return true;
  if (el.querySelector('input:not([type="file"]):not([type="hidden"])')) return true;
  return el.querySelectorAll('a[href*="/messages/t/"]').length >= 2;
}

function isInsideInboxAncestor(el: Element): boolean {
  let cur: Element | null = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    if (cur.matches('nav, [role="navigation"], [role="tablist"]')) return true;
    if (!cur.querySelector('[role="grid"], [role="log"], [contenteditable="true"]') && isInboxPane(cur)) {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

function findComposerContainer(composeEl: HTMLElement | null, boundary: Element | null): HTMLElement | null {
  if (!composeEl) return null;
  let cur: HTMLElement | null = composeEl;
  let wrapper: HTMLElement = composeEl;
  while (cur.parentElement && cur.parentElement !== boundary && cur.parentElement !== document.body) {
    const parent: HTMLElement = cur.parentElement;
    if (
      parent.querySelector('[role="grid"], [role="log"], header, a[href*="/post/"]') ||
      parent.querySelectorAll('[role="row"]').length >= 1
    ) {
      break;
    }
    wrapper = parent;
    cur = parent;
  }
  return wrapper;
}

function findThreadsDmContainers(root: ParentNode): {
  pane: HTMLElement | null;
  messageScope: ParentNode | null;
  composerWrap: HTMLElement | null;
} {
  if (root instanceof HTMLElement) {
    if (
      isInsideExcludedChrome(root) ||
      root.matches('header, [role="banner"], nav, [role="navigation"], aside') ||
      isInsideInboxAncestor(root)
    ) {
      return { pane: null, messageScope: null, composerWrap: null };
    }
    if (
      root.matches('[role="row"], [role="gridcell"]') ||
      (root.closest('[role="grid"], [role="log"]') && !root.querySelector('[role="tablist"]'))
    ) {
      return { pane: root, messageScope: root, composerWrap: null };
    }
    if (
      root !== document.body &&
      root !== document.documentElement &&
      !isInboxPane(root) &&
      !root.querySelector('[role="tablist"], [contenteditable="true"], header, [role="banner"]') &&
      root.closest('main, [role="main"]')
    ) {
      return { pane: root, messageScope: root, composerWrap: null };
    }
  }

  const composeCandidates = root.querySelectorAll<HTMLElement>(
    '[contenteditable="true"][data-lexical-editor="true"], [role="textbox"][contenteditable="true"], [contenteditable="true"]',
  );
  let composeEl: HTMLElement | null = null;
  const rootIsDialog = root instanceof Element && Boolean(root.closest('[role="dialog"]'));
  for (const el of composeCandidates) {
    if (el.style.display === 'none' || el.closest('[hidden]')) continue;
    if (!rootIsDialog && el.closest('[role="dialog"]')) continue;
    composeEl = el;
    break;
  }

  let bestPane: HTMLElement | null = null;
  if (composeEl) {
    let cur: HTMLElement | null = composeEl.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (root instanceof Element && !root.contains(cur) && cur !== root) break;
      if (cur.querySelector('nav, [role="navigation"]') || isInboxPane(cur)) break;
      bestPane = cur;
      if (cur === root) break;
      cur = cur.parentElement;
    }
  }

  if (bestPane) {
    const gridOrLog = bestPane.querySelector<HTMLElement>('[role="grid"], [role="log"]');
    const composerWrap = findComposerContainer(composeEl, bestPane);
    return {
      pane: bestPane,
      messageScope: gridOrLog ?? bestPane,
      composerWrap,
    };
  }

  const grids = root.querySelectorAll<HTMLElement>('[role="grid"], [role="log"]');
  for (const grid of grids) {
    if (isInsideExcludedChrome(grid) || isInboxPane(grid)) continue;
    const paneCandidate = grid.closest<HTMLElement>('section, div') ?? grid;
    return {
      pane: paneCandidate,
      messageScope: grid,
      composerWrap: null,
    };
  }

  return { pane: null, messageScope: null, composerWrap: null };
}

function isInsideExcludedChrome(el: Element): boolean {
  return Boolean(el.closest(THREADS_EXCLUDED_CHROME_SELECTOR));
}

function normalizeLangAttr(raw: string | null): string | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (!clean || THREADS_NON_LANGUAGE_CODES.has(clean)) return null;
  return clean;
}

function extractCanonicalPostId(href: string): string {
  const m = href.match(THREADS_POST_ID_RE);
  if (m?.[1]) return m[1];
  return href.split('?')[0] ?? href;
}

function isSharedPostCardAnchor(anchor: HTMLAnchorElement): boolean {
  const rawHref = (anchor.getAttribute('href') ?? '').trim();
  if (!rawHref || rawHref === '#' || rawHref.startsWith('javascript:')) return false;
  if (/\/messages\/t\//i.test(rawHref)) return false;

  let pathname = rawHref;
  if (/^https?:\/\//i.test(rawHref)) {
    try {
      const u = new URL(rawHref);
      const h = u.hostname.toLowerCase();
      if (h && !h.includes('threads.')) return false;
      pathname = u.pathname;
    } catch {
      return false;
    }
  } else {
    pathname = rawHref.split(/[?#]/)[0] ?? rawHref;
  }

  if (/^\/?(?:messages|activity|search|settings|following|ghost-posts)?\/?$/i.test(pathname)) {
    return false;
  }
  if (/^\/@[^/?#]+\/?$/i.test(pathname)) {
    return false;
  }

  const hasCardStructure =
    Boolean(anchor.querySelector('img, video, svg')) ||
    anchor.querySelectorAll('div, p, span').length >= 2;
  if (!hasCardStructure) return false;

  const textLen = (anchor.textContent ?? '').replace(/\s+/g, ' ').trim().length;
  if (/\/post\//i.test(pathname) || /^\/t\/[^/?#]+/i.test(pathname)) {
    return textLen >= 2;
  }

  if (
    isThreadsMessagesRoute() &&
    !isInsideExcludedChrome(anchor) &&
    !isInsideInboxAncestor(anchor) &&
    !anchor.closest('header, [role="banner"]')
  ) {
    return textLen >= 8;
  }

  return false;
}

function isInteractiveActionButton(btn: Element): boolean {
  if (btn.hasAttribute('aria-haspopup')) return true;
  if (
    btn.querySelector('svg') &&
    !btn.querySelector('img, video') &&
    (btn.textContent?.trim().length ?? 0) < 24
  ) {
    const clean =
      btn instanceof HTMLElement
        ? extractCleanMessageText(btn, THREADS_META_SELECTOR).replace(/\s+/g, ' ').trim()
        : (btn.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!clean) return true;
    if (hasNonLatinScript(clean)) return false;
    if (/\s/.test(clean) && clean.length >= 6) return false;
    return true;
  }
  return false;
}

function countDistinctPostIds(el: Element): number {
  const sel = isThreadsMessagesRoute() ? 'a[href*="/post/"], a[href*="/t/"]' : 'a[href*="/post/"]';
  const links = el.querySelectorAll<HTMLAnchorElement>(sel);
  const ids = new Set<string>();
  for (const l of links) {
    const href = l.getAttribute('href') ?? '';
    if (!href || /\/messages\/t\//i.test(href) || isInsideInboxAncestor(l)) continue;
    ids.add(extractCanonicalPostId(href));
  }
  return ids.size;
}

function looksLikeSuggestedProfileCard(el: Element): boolean {
  if (el.querySelector('a[href*="/post/"]')) return false;
  const text = (el.textContent ?? '').toLowerCase();
  return /\bpengikut\b|\bfollowers\b/.test(text) && /\bikuti\b|\bfollow\b/.test(text);
}

function isThreadsBoilerplate(plainText: string): boolean {
  const clean = plainText.replace(/\s+/g, ' ').trim();
  if (!clean) return true;
  if (THREADS_BOILERPLATE_RE.test(clean)) return true;
  if (THREADS_COUNT_OR_HANDLE_RE.test(clean)) return true;
  return false;
}

function isInsideInteractiveChildOfCard(el: Element, card: HTMLElement): boolean {
  const inDmRoute = isThreadsMessagesRoute();
  let cur: Element | null = el;
  while (cur && cur !== card) {
    const tag = cur.tagName;
    const role = cur.getAttribute('role');
    if (tag === 'A') {
      if (!(inDmRoute && isSharedPostCardAnchor(cur as HTMLAnchorElement))) {
        return true;
      }
    } else if (tag === 'BUTTON' || tag === 'TIME' || tag === 'NAV' || tag === 'ASIDE' || tag === 'HEADER') {
      return true;
    } else if (role === 'button' && !cur.hasAttribute('data-pressable-container')) {
      if (!(inDmRoute && !isInteractiveActionButton(cur))) {
        return true;
      }
    }
    cur = cur.parentElement;
  }
  return false;
}

function findThreadsPostCards(root: ParentNode): HTMLElement[] {
  const cards: HTMLElement[] = [];
  const cardSet = new Set<HTMLElement>();
  const inDmRoute = isThreadsMessagesRoute();
  const isDetailPostPage =
    typeof window !== 'undefined' && /\/post\//.test(window.location.pathname);

  const tryAddCard = (el: HTMLElement): void => {
    if (cardSet.has(el) || isInsideExcludedChrome(el)) return;
    if (inDmRoute && (isInsideInboxAncestor(el) || isInboxPane(el))) return;
    cardSet.add(el);
    cards.push(el);
  };

  // Primary discovery via post permalinks (/post/<id> and /t/<id> inside Threads DM).
  const postLinks = root.querySelectorAll<HTMLAnchorElement>(
    inDmRoute ? 'a[href*="/post/"], a[href*="/t/"]' : 'a[href*="/post/"]',
  );
  for (const link of postLinks) {
    const href = link.getAttribute('href') ?? '';
    if (/\/messages\/t\//i.test(href) || isInsideExcludedChrome(link)) continue;
    if (inDmRoute && isInsideInboxAncestor(link)) continue;

    const pressable = link.closest<HTMLElement>(
      '[data-pressable-container="true"], article, [role="article"]',
    );
    if (
      pressable &&
      !isInsideExcludedChrome(pressable) &&
      !(inDmRoute && (isInsideInboxAncestor(pressable) || pressable.querySelector('[role="row"], [role="grid"]')))
    ) {
      const distinctIds = countDistinctPostIds(pressable);
      const isPressableDirect = pressable.getAttribute('data-pressable-container') === 'true';
      if (distinctIds <= 1 || (isPressableDirect && distinctIds <= 2)) {
        tryAddCard(pressable);
        continue;
      }
    }

    if (inDmRoute && isSharedPostCardAnchor(link)) {
      tryAddCard(link);
      continue;
    }

    let cur: HTMLElement | null = link.parentElement;
    let bestCard: HTMLElement | null = null;
    for (let depth = 0; depth < 7 && cur; depth++) {
      if (
        cur === root ||
        cur === document.body ||
        cur === document.documentElement ||
        cur.matches('main, section, header, nav, aside, [role="row"], [role="gridcell"], [role="grid"], [role="log"]') ||
        cur.getAttribute('role') === 'main' ||
        isInsideExcludedChrome(cur) ||
        (inDmRoute &&
          (isInsideInboxAncestor(cur) ||
            isInboxPane(cur) ||
            Boolean(cur.querySelector('[role="row"], [role="grid"], [role="log"]'))))
      ) {
        break;
      }
      const distinctIds = countDistinctPostIds(cur);
      const isPressableWrapper =
        cur.matches('[data-pressable-container="true"], article, [role="article"]') &&
        distinctIds <= 2;
      if (distinctIds > 1 && !isPressableWrapper) {
        break;
      }
      bestCard = cur;
      cur = cur.parentElement;
    }

    if (bestCard) {
      tryAddCard(bestCard);
    } else if (isSharedPostCardAnchor(link)) {
      tryAddCard(link);
    }
  }

  // Secondary check for explicit post/article containers that belong to posts (not sidebar bios).
  const explicitCards = root.querySelectorAll<HTMLElement>(
    '[data-pressable-container="true"], article, [role="article"]',
  );
  for (const el of explicitCards) {
    if (cardSet.has(el) || isInsideExcludedChrome(el)) continue;
    if (looksLikeSuggestedProfileCard(el)) continue;
    if (inDmRoute && (isInsideInboxAncestor(el) || isInboxPane(el) || el.querySelector('[role="row"], [role="grid"]'))) {
      continue;
    }
    const hasPostAnchor = Boolean(
      el.querySelector(inDmRoute ? 'a[href*="/post/"], a[href*="/t/"]' : 'a[href*="/post/"]'),
    );
    const hasDetailTime = isDetailPostPage && Boolean(el.querySelector('time'));
    if (!hasPostAnchor && !hasDetailTime) continue;
    const distinctIds = countDistinctPostIds(el);
    if (distinctIds > 2) continue;
    tryAddCard(el);
  }

  return cards;
}

export class ThreadsAdapter implements FeedSiteAdapter {
  readonly id = 'threads-web' as const;
  readonly siteId = 'threads' as const;
  readonly feedBrandLabel = 'CG \u00b7 Threads';
  readonly feedKey = 'threads:feed';
  readonly feedTitle = 'Threads Feed';

  matches(url: URL): boolean {
    const h = url.hostname.toLowerCase();
    return (
      h === 'threads.com' ||
      h === 'www.threads.com' ||
      h === 'threads.net' ||
      h === 'www.threads.net'
    );
  }

  hasOpenChatPanel(): boolean {
    return true;
  }

  getActiveChatKey(): string {
    return this.feedKey;
  }

  getActiveChatTitle(): string {
    if (isThreadsMessagesRoute()) {
      const { pane } = findThreadsDmContainers(document);
      const header =
        pane?.querySelector<HTMLElement>('header, [role="banner"]') ??
        document.querySelector<HTMLElement>('main header');
      const headerScope: ParentNode | null = header ?? pane;
      if (headerScope) {
        const titleCandidates = headerScope.querySelectorAll<HTMLElement>(
          'h1, h2, [role="heading"], a[href^="/@"] span, a[href^="/@"], span[dir="auto"], div[dir="auto"]',
        );
        for (const el of titleCandidates) {
          if (el.closest('[role="grid"], [role="log"], [data-pressable-container="true"], [contenteditable="true"]')) {
            continue;
          }
          if (el.querySelector('h1, h2, [role="heading"], span[dir="auto"], div[dir="auto"]')) continue;
          const txt = el.textContent?.replace(/\s+/g, ' ').trim() ?? '';
          if (!txt || THREADS_DM_SYSTEM_RE.test(txt) || THREADS_DM_TIMESTAMP_RE.test(txt)) continue;
          return txt;
        }
      }
      return 'Threads Messages';
    }
    return this.feedTitle;
  }

  isCommentSectionOpen(): boolean {
    return false;
  }

  getMessageListContainer(): HTMLElement | null {
    return document.querySelector<HTMLElement>('main, [role="main"]') ?? document.body;
  }

  extractFeedItems(root: ParentNode): ExtractedFeedItem[] {
    const out: ExtractedFeedItem[] = [];
    const seen = new Set<HTMLElement>();
    const cards = findThreadsPostCards(root);

    const isNestedOverlap = (candidate: HTMLElement): boolean => {
      if (seen.has(candidate)) return true;
      for (const existing of seen) {
        if (existing.contains(candidate) || candidate.contains(existing)) {
          return true;
        }
      }
      return false;
    };

    const pushCandidate = (
      textEl: HTMLElement,
      bubble: HTMLElement,
      baseId: string,
      subIdx: number,
      tier: 1 | 2 | 3,
    ): boolean => {
      if (isNestedOverlap(textEl) || isInsideExcludedChrome(textEl)) return false;
      const plainText = extractCleanMessageText(textEl, THREADS_META_SELECTOR);
      if (!plainText || isThreadsBoilerplate(plainText)) return false;
      seen.add(textEl);
      out.push({
        messageId: `${baseId}:${subIdx}`,
        textContainer: textEl,
        bubbleElement: bubble,
        plainText,
        originalDir: detectOriginalDir(textEl, plainText),
        preserveMetaSelector: THREADS_META_SELECTOR,
        surfaceKind: 'message',
        tweetLang: normalizeLangAttr(textEl.getAttribute('lang')),
        tier,
      });
      return true;
    };

    const inDmRoute = isThreadsMessagesRoute();
    const handledCards = new Set<HTMLElement>();

    cards.forEach((card, cardIdx) => {
      const postHref =
        card.querySelector<HTMLAnchorElement>('a[href*="/post/"], a[href*="/t/"]')?.getAttribute('href') ??
        (card.matches('a[href]') ? card.getAttribute('href') ?? '' : '');
      const baseId = postHref
        ? `th_${hashText(extractCanonicalPostId(postHref))}`
        : `th_${cardIdx}_${hashText((card.textContent ?? '').slice(0, 64))}`;

      const isDmMetaOrHandle = (clean: string): boolean =>
        inDmRoute &&
        (THREADS_DM_TIMESTAMP_RE.test(clean) ||
          THREADS_DM_SYSTEM_RE.test(clean) ||
          THREADS_DM_HANDLE_RE.test(clean) ||
          SINGLE_TOKEN_ASCII_HANDLE_RE.test(clean));

      let cardHits = 0;

      // Tier 1: Semantic dir="auto" / [lang] text elements excluding interactive children.
      const tier1Candidates = card.querySelectorAll<HTMLElement>(
        'span[dir="auto"], div[dir="auto"], p[dir="auto"], [lang]',
      );
      for (const el of tier1Candidates) {
        if (isInsideExcludedChrome(el) || isInsideInteractiveChildOfCard(el, card)) continue;
        if (el.querySelector('article, [role="article"], [data-pressable-container="true"], [role="group"], time')) {
          continue;
        }
        const hasDeeperValidBlock = Array.from(
          el.querySelectorAll<HTMLElement>('span[dir="auto"], div[dir="auto"], p[dir="auto"], [lang]'),
        ).some((desc) => {
          if (isInsideInteractiveChildOfCard(desc, card)) return false;
          const descText = extractCleanMessageText(desc, THREADS_META_SELECTOR);
          return descText.length > 0 && !isThreadsBoilerplate(descText) && !isDmMetaOrHandle(descText);
        });
        if (hasDeeperValidBlock) continue;

        const clean = extractCleanMessageText(el, THREADS_META_SELECTOR).replace(/\s+/g, ' ').trim();
        if (!clean || isThreadsBoilerplate(clean) || isDmMetaOrHandle(clean)) continue;
        const valid =
          hasNonLatinScript(clean) ||
          (/\s/.test(clean) && clean.length >= (inDmRoute ? 2 : 8)) ||
          (inDmRoute && /[!?]/.test(clean) && clean.length >= 4);
        if (!valid) continue;

        if (pushCandidate(el, card, baseId, cardHits, 2)) cardHits++;
      }

      if (cardHits > 0) {
        handledCards.add(card);
        return;
      }

      // Tier 2 fallback: Plain leaf text blocks inside card if Meta strips dir="auto".
      const tier2Candidates = card.querySelectorAll<HTMLElement>('p, span, div');
      for (const el of tier2Candidates) {
        if (isInsideExcludedChrome(el) || isInsideInteractiveChildOfCard(el, card)) continue;
        if (
          hasNonOwnedDescendant(
            el,
            'div, p, article, [role="article"], [data-pressable-container="true"], [role="group"], time, button, [role="button"], svg',
          )
        ) {
          continue;
        }
        if (
          inDmRoute &&
          Array.from(el.querySelectorAll<HTMLElement>('span, p, div')).some((desc) => {
            const dText = extractCleanMessageText(desc, THREADS_META_SELECTOR).replace(/\s+/g, ' ').trim();
            return dText.length > 0 && (isThreadsBoilerplate(dText) || isDmMetaOrHandle(dText));
          })
        ) {
          continue;
        }
        const clean = extractCleanMessageText(el, THREADS_META_SELECTOR).replace(/\s+/g, ' ').trim();
        if (!clean || isThreadsBoilerplate(clean) || isDmMetaOrHandle(clean)) continue;
        const valid =
          hasNonLatinScript(clean) ||
          (/\s/.test(clean) && clean.length >= (inDmRoute ? 6 : 12)) ||
          (inDmRoute && /[!?]/.test(clean) && clean.length >= 4);
        if (!valid) continue;

        if (pushCandidate(el, card, baseId, cardHits, 3)) cardHits++;
      }

      if (cardHits > 0) {
        handledCards.add(card);
      }
    });

    if (inDmRoute) {
      const { messageScope, composerWrap } = findThreadsDmContainers(root);
      if (messageScope) {
        const isValidDmText = (clean: string, el: HTMLElement): boolean => {
          if (!clean) return false;
          if (
            isThreadsBoilerplate(clean) ||
            THREADS_DM_TIMESTAMP_RE.test(clean) ||
            THREADS_DM_SYSTEM_RE.test(clean) ||
            THREADS_DM_HANDLE_RE.test(clean)
          ) {
            return false;
          }
          const validShape =
            hasNonLatinScript(clean) ||
            (/\s/.test(clean) && clean.length >= 2) ||
            (/[A-Z\u00C0-\u024F!?.,'"]/.test(clean) && clean.length >= 2);
          if (!validShape) return false;

          // Single-token ASCII words inside shared post wrappers or bubble rows are author handles.
          if (SINGLE_TOKEN_ASCII_HANDLE_RE.test(clean)) {
            const mediaOrCardAncestor = el.closest(
              'a[href], [role="link"], [role="button"], [data-pressable-container="true"]',
            );
            if (mediaOrCardAncestor && mediaOrCardAncestor.querySelector('img, video, svg')) {
              return false;
            }
            if (/^[a-z0-9._-]{2,32}$/.test(clean)) {
              const row = el.closest('[role="row"], [role="gridcell"]');
              if (row && (row.querySelector('a[href*="/post/"], a[href*="/t/"], img, video') || row.querySelectorAll('[dir="auto"]').length > 1)) {
                return false;
              }
            }
          }
          return true;
        };

        const isExcludedDmNode = (el: Element): boolean => {
          if (isInsideExcludedChrome(el)) return true;
          if (composerWrap && (composerWrap === el || composerWrap.contains(el))) return true;
          if (
            el.closest(
              'header, [role="banner"], h1, h2, h3, h4, h5, h6, [role="heading"], time, button, [role="toolbar"], [role="menu"], nav, [role="navigation"], [role="tablist"], svg',
            )
          ) {
            return true;
          }
          const anchorAncestor = el.closest<HTMLAnchorElement>('a[href]');
          if (anchorAncestor && !isSharedPostCardAnchor(anchorAncestor)) return true;

          const btnAncestor = el.closest('[role="button"]');
          if (btnAncestor && isInteractiveActionButton(btnAncestor)) return true;

          for (const card of handledCards) {
            if (card === el || card.contains(el)) return true;
          }
          return false;
        };

        const dmCandidates: HTMLElement[] = [];
        if (
          messageScope instanceof HTMLElement &&
          messageScope.matches('span[dir="auto"], div[dir="auto"], p[dir="auto"], [lang]')
        ) {
          dmCandidates.push(messageScope);
        }
        dmCandidates.push(
          ...Array.from(
            messageScope.querySelectorAll<HTMLElement>('div[dir="auto"], span[dir="auto"], p[dir="auto"], [lang]'),
          ),
        );

        let dmIdx = 0;
        for (const el of dmCandidates) {
          if (isNestedOverlap(el) || isExcludedDmNode(el)) continue;
          if (el.querySelector('article, [role="article"], [data-pressable-container="true"], [role="row"]')) continue;
          const hasDeeper = Array.from(
            el.querySelectorAll<HTMLElement>('div[dir="auto"], span[dir="auto"], p[dir="auto"], [lang]'),
          ).some((desc) => !isExcludedDmNode(desc) && isValidDmText(extractCleanMessageText(desc, THREADS_META_SELECTOR).replace(/\s+/g, ' ').trim(), desc));
          if (hasDeeper) continue;

          const clean = extractCleanMessageText(el, THREADS_META_SELECTOR).replace(/\s+/g, ' ').trim();
          if (!isValidDmText(clean, el)) continue;

          const row = el.closest<HTMLElement>('[role="row"], [role="gridcell"]') ?? el;
          const rowId = row.getAttribute('data-id') || row.id;
          const baseId = rowId ? `th_dm_${hashText(rowId)}` : `th_dm_${dmIdx}_${hashText(clean.slice(0, 64))}`;
          if (pushCandidate(el, row, baseId, 0, 2)) dmIdx++;
        }

        // Also scan strict leaf blocks so shared post cards wrapped in plain span/role="button"
        // (without dir="auto") still translate even when regular DM bubbles exist above/below them.
        const leafCandidates = messageScope.querySelectorAll<HTMLElement>('p, span, div');
        for (const el of leafCandidates) {
          if (isNestedOverlap(el) || isExcludedDmNode(el)) continue;
          if (hasNonOwnedDescendant(el, 'div, p, span, a, button, [role="button"], time, svg')) continue;
          const clean = extractCleanMessageText(el, THREADS_META_SELECTOR).replace(/\s+/g, ' ').trim();
          if (!isValidDmText(clean, el)) continue;
          if (
            dmIdx > 0 &&
            !(hasNonLatinScript(clean) || (/\s/.test(clean) && clean.length >= 6) || (/[!?]/.test(clean) && clean.length >= 4))
          ) {
            continue;
          }
          const row = el.closest<HTMLElement>('[role="row"], [role="gridcell"]') ?? el;
          const baseId = `th_dm_${dmIdx}_${hashText(clean.slice(0, 64))}`;
          if (pushCandidate(el, row, baseId, 0, 3)) dmIdx++;
        }
      }

      if (out.length > 1) {
        out.sort((a, b) => {
          const pos = a.textContainer.compareDocumentPosition(b.textContainer);
          if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
          if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
          return 0;
        });
      }
    }

    return out;
  }

  findMessages(root: ParentNode): ExtractedMessage[] {
    return this.extractFeedItems(root);
  }

  extractMessageFromBubble(bubble: HTMLElement): ExtractedMessage | null {
    return this.extractFeedItems(bubble)[0] ?? null;
  }

  getComposeInputElement(): HTMLElement | null {
    const activeEl = document.activeElement instanceof Element ? document.activeElement : null;
    const activeCompose = activeEl?.closest<HTMLElement>('[contenteditable="true"]');
    if (activeCompose && activeCompose.style.display !== 'none' && !activeCompose.closest('[hidden]')) {
      return activeCompose;
    }
    const candidates = document.querySelectorAll<HTMLElement>(
      '[role="dialog"] [contenteditable="true"], [contenteditable="true"][data-lexical-editor="true"], [role="textbox"][contenteditable="true"], div[contenteditable="true"]',
    );
    for (const el of candidates) {
      if (el.style.display === 'none' || el.closest('[hidden]')) continue;
      return el;
    }
    return null;
  }

  isDarkTheme(): boolean {
    const rootCls = document.documentElement?.classList;
    if (rootCls?.contains('__fb-dark-mode')) return true;
    if (rootCls?.contains('__fb-light-mode')) return false;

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
      // Ignore computed style issues in headless/unit tests.
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  }
}
