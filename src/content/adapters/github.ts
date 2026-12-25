import { hashText } from '../../shared/hash';
import { detectOriginalDir, extractCleanMessageText } from './sanitize';
import type { ExtractedFeedItem, ExtractedMessage, FeedSiteAdapter } from './types';

const GITHUB_RESERVED_TOP_ROUTES = new Set([
  'settings',
  'notifications',
  'explore',
  'marketplace',
  'sponsors',
  'login',
  'signup',
  'search',
  'pulls',
  'issues',
  'topics',
  'trending',
  'collections',
  'events',
  'features',
  'enterprise',
  'pricing',
  'about',
  'orgs',
  'users',
  'sessions',
  'password_reset',
]);

const GITHUB_INLINE_EXCLUDE =
  'pre, code, kbd, samp, var, .highlight, .snippet-clipboard-content, .zeroclipboard-container, clipboard-copy, a.anchor, .octicon, svg, math, .math-inline, .math-display, script, style, button, input, textarea, select, img, picture, video, audio, canvas';
const GITHUB_NESTED_BLOCK_SELECTOR =
  'h1, h2, h3, h4, h5, h6, p, ul, ol, pre, blockquote, table, details, .highlight, .snippet-clipboard-content, .markdown-alert';
const GITHUB_PROSE_BLOCK_SELECTOR =
  'h1, h2, h3, h4, h5, h6, p, li, blockquote, td, th, summary, dt, dd, figcaption';
const GITHUB_CODE_ANCESTOR_SELECTOR =
  'pre, code, kbd, samp, var, .highlight, .snippet-clipboard-content, svg, math, .math-inline, .math-display, script, style, template, [data-tgtr-owned="true"]';
const GITHUB_ISSUE_TITLE_SELECTOR = '.js-issue-title, [data-testid="issue-title"], h1 .markdown-title';
const GITHUB_COMPOSE_SELECTOR =
  'textarea.js-comment-field, textarea[name="comment[body]"], textarea[name="issue[body]"], textarea[name="pull_request[body]"], textarea[name="discussion[body]"], textarea[data-testid="markdown-editor-textarea"], textarea.CommentBox-input';

const ANY_LETTER_RE = /\p{L}/u;

function isElementVisible(el: HTMLElement): boolean {
  if (el.style.display === 'none' || el.style.visibility === 'hidden') return false;
  return !el.closest('[hidden], .d-none, [aria-hidden="true"], template');
}

function isInsideClosedDetails(el: Element): boolean {
  const closestClosed = el.closest('details:not([open])');
  if (!closestClosed) return false;
  if (el.tagName === 'SUMMARY' && el.parentElement === closestClosed) {
    return Boolean(closestClosed.parentElement?.closest('details:not([open])'));
  }
  return true;
}

function parseRepoFromPathname(pathname: string): { owner: string; repo: string } | null {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0]!;
  const repo = parts[1]!;
  if (GITHUB_RESERVED_TOP_ROUTES.has(owner.toLowerCase())) return null;
  if (!/^[a-zA-Z0-9_.-]+$/.test(owner) || !/^[a-zA-Z0-9_.-]+$/.test(repo)) return null;
  return { owner, repo };
}

function isTextareaEligible(el: HTMLElement): el is HTMLTextAreaElement {
  if (!(el instanceof HTMLTextAreaElement)) return false;
  if (el.disabled || el.readOnly) return false;
  if (!isElementVisible(el)) return false;
  if (el.closest('.cm-editor, .monaco-editor')) return false;
  return true;
}

export class GitHubAdapter implements FeedSiteAdapter {
  readonly id = 'github-web' as const;
  readonly siteId = 'github' as const;
  readonly feedBrandLabel = 'CG · GitHub';
  readonly feedKey = 'github:markdown';
  readonly feedTitle = 'GitHub Markdown';

  matches(url: URL): boolean {
    const host = url.hostname.toLowerCase();
    return host === 'github.com' || host === 'www.github.com';
  }

  getActiveChatKey(): string {
    if (typeof window === 'undefined') return this.feedKey;
    const repoInfo = parseRepoFromPathname(window.location.pathname);
    if (!repoInfo) return this.feedKey;
    return `github:${repoInfo.owner.toLowerCase()}/${repoInfo.repo.toLowerCase()}`;
  }

  getActiveChatTitle(): string {
    if (typeof window === 'undefined') return this.feedTitle;
    const repoInfo = parseRepoFromPathname(window.location.pathname);
    return repoInfo ? `${repoInfo.owner}/${repoInfo.repo}` : this.feedTitle;
  }

  isCommentSectionOpen(): boolean {
    return false;
  }

  getMessageListContainer(): HTMLElement | null {
    return document.querySelector<HTMLElement>('main, #js-repo-pjax-container, [data-turbo-body]') ?? document.body;
  }

  shouldShowFloatingPill(): boolean {
    const markdownRoots = document.querySelectorAll<HTMLElement>('.markdown-body');
    for (const md of markdownRoots) {
      if (isElementVisible(md)) return true;
    }
    const titleEls = document.querySelectorAll<HTMLElement>(GITHUB_ISSUE_TITLE_SELECTOR);
    for (const titleEl of titleEls) {
      if (!titleEl.closest('header, nav, .AppHeader') && isElementVisible(titleEl)) {
        return true;
      }
    }
    return this.getComposeInputElement() !== null;
  }

  extractFeedItems(root: ParentNode): ExtractedFeedItem[] {
    const out: ExtractedFeedItem[] = [];
    const seen = new Set<HTMLElement>();

    const titleEls: HTMLElement[] = [];
    if (root instanceof HTMLElement && root.matches(GITHUB_ISSUE_TITLE_SELECTOR)) {
      titleEls.push(root);
    }
    root.querySelectorAll<HTMLElement>(GITHUB_ISSUE_TITLE_SELECTOR).forEach((el) => titleEls.push(el));

    titleEls.forEach((titleEl, idx) => {
      if (seen.has(titleEl)) return;
      if (titleEl.closest('header, nav, .AppHeader, [data-tgtr-owned="true"]')) return;
      if (!isElementVisible(titleEl)) return;
      if (titleEl.querySelector(GITHUB_ISSUE_TITLE_SELECTOR)) return;

      const plainText = extractCleanMessageText(titleEl, GITHUB_INLINE_EXCLUDE);
      if (!plainText || !ANY_LETTER_RE.test(plainText)) return;

      seen.add(titleEl);
      out.push({
        messageId: `gh-title-${hashText(`${plainText}:${idx}`)}`,
        textContainer: titleEl,
        bubbleElement: titleEl.closest<HTMLElement>('h1, .gh-header-title, [data-testid="issue-header"]') ?? titleEl,
        plainText,
        originalDir: detectOriginalDir(titleEl, plainText),
        preserveMetaSelector: GITHUB_INLINE_EXCLUDE,
        tweetLang: null,
        tier: 1,
      });
    });

    const markdownRoots: HTMLElement[] = [];
    if (root instanceof HTMLElement && root.matches('.markdown-body')) {
      markdownRoots.push(root);
    }
    root.querySelectorAll<HTMLElement>('.markdown-body').forEach((el) => markdownRoots.push(el));

    let blockIdx = 0;
    for (const markdownBody of markdownRoots) {
      if (!isElementVisible(markdownBody)) continue;

      const candidates = markdownBody.querySelectorAll<HTMLElement>(GITHUB_PROSE_BLOCK_SELECTOR);
      for (const el of candidates) {
        if (seen.has(el)) continue;
        if (!isElementVisible(el)) continue;
        if (el.closest(GITHUB_CODE_ANCESTOR_SELECTOR)) continue;
        if (isInsideClosedDetails(el)) continue;

        const closestMd = el.closest<HTMLElement>('.markdown-body');
        if (closestMd && closestMd !== markdownBody) continue;

        const hasNestedBlocks = Boolean(el.querySelector(GITHUB_NESTED_BLOCK_SELECTOR));
        const preserveMetaSelector = hasNestedBlocks
          ? `${GITHUB_INLINE_EXCLUDE}, ${GITHUB_NESTED_BLOCK_SELECTOR}`
          : GITHUB_INLINE_EXCLUDE;

        const plainText = extractCleanMessageText(el, preserveMetaSelector);
        if (!plainText || !ANY_LETTER_RE.test(plainText)) continue;

        seen.add(el);
        out.push({
          messageId: `gh-${hashText(`${plainText}:${blockIdx}`)}`,
          textContainer: el,
          bubbleElement: markdownBody,
          plainText,
          originalDir: detectOriginalDir(el, plainText),
          preserveMetaSelector,
          tweetLang: null,
          tier: 1,
        });
        blockIdx++;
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
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (active && active.matches(GITHUB_COMPOSE_SELECTOR) && isTextareaEligible(active)) {
      return active;
    }
    const candidates = document.querySelectorAll<HTMLElement>(GITHUB_COMPOSE_SELECTOR);
    for (const el of candidates) {
      if (isTextareaEligible(el)) return el;
    }
    return null;
  }

  isDarkTheme(): boolean {
    const mode = document.documentElement?.getAttribute('data-color-mode')?.toLowerCase();
    if (mode === 'dark') return true;
    if (mode === 'light') return false;
    if (mode === 'auto') {
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    }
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
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  }
}
