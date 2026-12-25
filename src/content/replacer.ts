import { t } from '../shared/i18n';
import { getTargetLangShort, isRtlLanguage } from '../shared/languages';
import type { ActiveTargetLang, DisplayMode } from '../shared/types';
import type { ExtractedMessage } from './adapters/types';
import type { TextSegment } from './segments';

export interface TranslatedRecord {
  message: ExtractedMessage;
  hash: string;
  targetLang: ActiveTargetLang;
  translatedText: string;
  detectedSourceLang: string;
  displayMode: DisplayMode;
  peekingOriginal: boolean;
  segments: TextSegment[];
  originalFragment: DocumentFragment;
  originalPlainText: string;
  hoverAbort?: AbortController;
}

const URL_SPLIT_REGEX = /(https?:\/\/[^\s<>()]+)/gi;
const META_CHILD_SELECTOR =
  '.MessageMeta, .message-meta, .time, .time-inner, reactions-element, .reactions, .Reactions';
const LI_NESTED_CHILD_SELECTOR =
  'ul, ol, pre, .highlight, .snippet-clipboard-content, table, blockquote, details, .markdown-alert';

const expectedTextNodeValues = new WeakMap<Text, string>();
const activeRecordsByContainer = new WeakMap<HTMLElement, TranslatedRecord>();

function writeTextNodeSafely(node: Text, nextValue: string): void {
  if (node.nodeValue === nextValue) return;
  expectedTextNodeValues.set(node, nextValue);
  node.nodeValue = nextValue;
}

/**
 * Returns true if the latest `characterData` mutation on `node` matches the exact
 * value TeleGloss wrote, so MutationObserver can ignore its own writes.
 */
export function isOwnTextMutation(node: Node): boolean {
  if (node.nodeType !== Node.TEXT_NODE) return false;
  const textNode = node as Text;
  return expectedTextNodeValues.get(textNode) === textNode.nodeValue;
}

function saveOriginalDirIfNeeded(container: HTMLElement): void {
  if (!container.hasAttribute('data-tgtr-orig-dir')) {
    container.setAttribute('data-tgtr-orig-dir', container.getAttribute('dir') ?? '__none__');
  }
}

function restoreOriginalDir(container: HTMLElement): void {
  const savedDir = container.getAttribute('data-tgtr-orig-dir');
  if (savedDir !== null) {
    if (savedDir === '__none__') {
      container.removeAttribute('dir');
    } else {
      container.setAttribute('dir', savedDir);
    }
    container.removeAttribute('data-tgtr-orig-dir');
  }
}

function insertBeforeMetaOrAppend(container: HTMLElement, el: HTMLElement): void {
  const isListItem = container.tagName === 'LI';
  for (let i = 0; i < container.children.length; i++) {
    const child = container.children[i];
    if (
      child &&
      (child.matches(META_CHILD_SELECTOR) || (isListItem && child.matches(LI_NESTED_CHILD_SELECTOR)))
    ) {
      container.insertBefore(el, child);
      return;
    }
  }
  container.appendChild(el);
}

function appendFormattedTranslatedText(target: HTMLElement, text: string): void {
  const lines = text.split('\n');
  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      target.appendChild(document.createElement('br'));
    }
    const segments = line.split(URL_SPLIT_REGEX);
    for (const seg of segments) {
      if (!seg) continue;
      if (/^https?:\/\//i.test(seg)) {
        const a = document.createElement('a');
        a.className = 'tgtr-link';
        a.href = seg;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = seg;
        a.addEventListener('click', (e) => e.stopPropagation());
        target.appendChild(a);
      } else {
        target.appendChild(document.createTextNode(seg));
      }
    }
  });
}

function hasDirectOwnedChild(container: HTMLElement): boolean {
  for (let i = 0; i < container.children.length; i++) {
    if (container.children[i]?.getAttribute('data-tgtr-owned') === 'true') {
      return true;
    }
  }
  return false;
}

function removeOwnedChildren(container: HTMLElement): void {
  for (let i = container.children.length - 1; i >= 0; i--) {
    const child = container.children[i];
    if (child?.getAttribute('data-tgtr-owned') === 'true') {
      child.remove();
    }
  }
}

export function isCompactSurface(msg: ExtractedMessage): boolean {
  return Boolean(msg.isReplyQuote || (msg.surfaceKind && msg.surfaceKind !== 'message'));
}

export function isRecordIntact(record: TranslatedRecord): boolean {
  const { textContainer } = record.message;
  if (!textContainer.isConnected) return false;
  if (textContainer.getAttribute('data-tgtr-state') !== 'translated') return false;
  const compact = isCompactSurface(record.message);
  if (!compact && !hasDirectOwnedChild(textContainer)) return false;

  if (compact && !record.peekingOriginal) {
    const expectedRendered = textContainer.getAttribute('data-tgtr-rendered-text');
    if (expectedRendered !== null && (textContainer.textContent ?? '') !== expectedRendered) {
      return false;
    }
  }

  for (const seg of record.segments) {
    if (!seg.node.isConnected) return false;
    const expected =
      (compact || record.displayMode === 'replace') && !record.peekingOriginal
        ? (seg.translatedValue ?? seg.originalValue)
        : seg.originalValue;
    if (seg.node.nodeValue !== expected) return false;
  }
  return true;
}

export function renderLoadingState(container: HTMLElement, hash: string): void {
  if (container.getAttribute('data-tgtr-state') === 'translated' && container.getAttribute('data-tgtr-hash') === hash) {
    return;
  }
  activeRecordsByContainer.get(container)?.hoverAbort?.abort();
  removeOwnedChildren(container);
  restoreOriginalDir(container);
  container.classList.remove('tgtr-translated-host');
  container.setAttribute('data-tgtr-state', 'loading');
  container.setAttribute('data-tgtr-hash', hash);

  const chip = document.createElement('span');
  chip.className = 'tgtr-status';
  chip.setAttribute('data-tgtr-owned', 'true');
  chip.setAttribute('role', 'status');

  const spinner = document.createElement('span');
  spinner.className = 'tgtr-spinner';
  spinner.setAttribute('aria-hidden', 'true');

  const text = document.createElement('span');
  text.textContent = t('replacer_translating');

  chip.append(spinner, text);
  insertBeforeMetaOrAppend(container, chip);
}

function createAlertGlyph(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');

  const circle = document.createElementNS(ns, 'circle');
  circle.setAttribute('cx', '12');
  circle.setAttribute('cy', '12');
  circle.setAttribute('r', '9');

  const line = document.createElementNS(ns, 'line');
  line.setAttribute('x1', '12');
  line.setAttribute('y1', '8');
  line.setAttribute('x2', '12');
  line.setAttribute('y2', '12');

  const dot = document.createElementNS(ns, 'line');
  dot.setAttribute('x1', '12');
  dot.setAttribute('y1', '16');
  dot.setAttribute('x2', '12.01');
  dot.setAttribute('y2', '16');

  svg.append(circle, line, dot);
  return svg;
}

export function renderErrorState(
  container: HTMLElement,
  hash: string,
  errorText: string,
  onRetry?: () => void,
): void {
  activeRecordsByContainer.get(container)?.hoverAbort?.abort();
  removeOwnedChildren(container);
  restoreOriginalDir(container);
  container.classList.remove('tgtr-translated-host');
  container.setAttribute('data-tgtr-state', 'error');
  container.setAttribute('data-tgtr-hash', hash);

  const bar = document.createElement('span');
  bar.className = 'tgtr-error';
  bar.setAttribute('data-tgtr-owned', 'true');
  bar.setAttribute('role', 'status');

  const icon = document.createElement('span');
  icon.className = 'tgtr-error-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.appendChild(createAlertGlyph());

  const label = document.createElement('span');
  label.textContent = errorText || t('replacer_failed');
  bar.append(icon, label);

  if (onRetry) {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'tgtr-inline-btn';
    retryBtn.textContent = t('btn_retry');
    retryBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      onRetry();
    });
    bar.appendChild(retryBtn);
  }

  insertBeforeMetaOrAppend(container, bar);
}

export interface RenderTranslationHooks {
  onAttachHoverTrigger: (
    containerEl: HTMLElement,
    badgeEl: HTMLElement | null,
    record: TranslatedRecord,
    signal?: AbortSignal,
  ) => void;
  onTogglePeekOriginal: (record: TranslatedRecord) => void;
}

/**
 * Renders the translated message non-destructively in-place across `#text` nodes,
 * leaving `<custom-emoji-element>`, Apple `<img class="emoji">`, links, metadata,
 * reactions, and interactive buttons completely intact inside Telegram's DOM.
 */
export function renderTranslatedState(
  record: TranslatedRecord,
  hooks: RenderTranslationHooks,
): void {
  const { textContainer } = record.message;
  activeRecordsByContainer.get(textContainer)?.hoverAbort?.abort();
  record.hoverAbort?.abort();
  record.hoverAbort = undefined;
  removeOwnedChildren(textContainer);

  activeRecordsByContainer.set(textContainer, record);
  if (!textContainer.hasAttribute('data-tgtr-orig-text')) {
    textContainer.setAttribute('data-tgtr-orig-text', textContainer.textContent ?? '');
  }
  textContainer.setAttribute('data-tgtr-state', 'translated');
  textContainer.setAttribute('data-tgtr-hash', record.hash);
  textContainer.setAttribute('data-tgtr-lang', record.targetLang);

  if (record.peekingOriginal) {
    for (const seg of record.segments) {
      if (seg.node.isConnected) {
        writeTextNodeSafely(seg.node, seg.originalValue);
      }
    }
    restoreOriginalDir(textContainer);
    textContainer.classList.remove('tgtr-translated-host');
    textContainer.removeAttribute('data-tgtr-rendered-text');

    const bar = document.createElement('span');
    bar.className = 'tgtr-peek-bar';
    bar.setAttribute('data-tgtr-owned', 'true');

    const info = document.createElement('span');
    info.textContent = t('replacer_peek_showing');
    bar.appendChild(info);

    const code = getTargetLangShort(record.targetLang);
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'tgtr-inline-btn';
    backBtn.textContent = t('replacer_peek_back', { code });
    backBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      hooks.onTogglePeekOriginal(record);
    });
    bar.appendChild(backBtn);

    insertBeforeMetaOrAppend(textContainer, bar);
    return;
  }

  const targetDir = isRtlLanguage(record.targetLang) ? 'rtl' : 'ltr';

  if (isCompactSurface(record.message)) {
    const surfaceKind = record.message.surfaceKind ?? (record.message.isReplyQuote ? 'reply-quote' : 'message');
    if (surfaceKind !== 'service') {
      saveOriginalDirIfNeeded(textContainer);
      textContainer.setAttribute('dir', targetDir);
    }
    textContainer.classList.add('tgtr-translated-host');
    if (surfaceKind === 'reply-quote') {
      textContainer.classList.add('tgtr-reply-quote');
    } else if (surfaceKind === 'pinned') {
      textContainer.classList.add('tgtr-pinned-text');
    } else if (surfaceKind === 'service') {
      textContainer.classList.add('tgtr-service-text');
    } else {
      textContainer.classList.add('tgtr-chrome-text');
    }

    for (const seg of record.segments) {
      if (seg.node.isConnected) {
        writeTextNodeSafely(seg.node, seg.translatedValue ?? seg.originalValue);
      }
    }
    textContainer.setAttribute('data-tgtr-rendered-text', textContainer.textContent ?? '');

    if (
      surfaceKind === 'reply-quote' ||
      surfaceKind === 'pinned' ||
      surfaceKind === 'poll' ||
      surfaceKind === 'link-preview' ||
      surfaceKind === 'media-caption' ||
      surfaceKind === 'profile-bio'
    ) {
      const abort = new AbortController();
      record.hoverAbort = abort;
      const hoverTarget =
        surfaceKind === 'reply-quote'
          ? (textContainer.closest<HTMLElement>('.reply, .EmbeddedMessage') ?? textContainer)
          : surfaceKind === 'pinned'
            ? (textContainer.closest<HTMLElement>('.pinned-message, .HeaderPinnedMessageWrapper') ?? textContainer)
            : textContainer;
      hooks.onAttachHoverTrigger(hoverTarget, null, record, abort.signal);
    }
    return;
  }

  if (record.displayMode === 'replace') {
    saveOriginalDirIfNeeded(textContainer);
    textContainer.setAttribute('dir', targetDir);
    textContainer.classList.add('tgtr-translated-host');

    for (const seg of record.segments) {
      if (seg.node.isConnected) {
        writeTextNodeSafely(seg.node, seg.translatedValue ?? seg.originalValue);
      }
    }

    const code = getTargetLangShort(record.targetLang);
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'tgtr-badge';
    badge.setAttribute('data-tgtr-owned', 'true');
    badge.setAttribute('aria-label', t('replacer_badge_aria', { code }));
    badge.textContent = code;
    insertBeforeMetaOrAppend(textContainer, badge);

    const abort = new AbortController();
    record.hoverAbort = abort;
    hooks.onAttachHoverTrigger(textContainer, badge, record, abort.signal);
    return;
  }

  // Optional Bilingual mode: original text and animated emojis remain untouched on top, translation below.
  for (const seg of record.segments) {
    if (seg.node.isConnected) {
      writeTextNodeSafely(seg.node, seg.originalValue);
    }
  }
  restoreOriginalDir(textContainer);
  textContainer.classList.remove('tgtr-translated-host');

  const block = document.createElement('span');
  block.className = 'tgtr-bilingual-block';
  block.setAttribute('data-tgtr-owned', 'true');
  block.setAttribute('dir', targetDir);

  const head = document.createElement('span');
  head.className = 'tgtr-bilingual-head';

  const badge = document.createElement('span');
  badge.className = 'tgtr-badge tgtr-badge-static';
  badge.textContent = getTargetLangShort(record.targetLang);
  head.appendChild(badge);
  block.appendChild(head);

  const body = document.createElement('span');
  body.className = 'tgtr-bilingual-body';
  appendFormattedTranslatedText(body, record.translatedText);
  block.appendChild(body);

  insertBeforeMetaOrAppend(textContainer, block);
}

/**
 * Detaches TeleGloss overlays/listeners on a container without overwriting
 * Telegram's current `#text` values (used when Telegram itself edited a message).
 */
export function clearOwnedStateOnly(container: HTMLElement): void {
  const record = activeRecordsByContainer.get(container);
  if (record) {
    record.hoverAbort?.abort();
    record.hoverAbort = undefined;
    activeRecordsByContainer.delete(container);
  }
  restoreOriginalDir(container);
  removeOwnedChildren(container);
  container.classList.remove(
    'tgtr-translated-host',
    'tgtr-reply-quote',
    'tgtr-pinned-text',
    'tgtr-service-text',
    'tgtr-chrome-text',
  );
  container.removeAttribute('data-tgtr-state');
  container.removeAttribute('data-tgtr-hash');
  container.removeAttribute('data-tgtr-lang');
  container.removeAttribute('data-tgtr-orig-text');
  container.removeAttribute('data-tgtr-rendered-text');
}

/**
 * Restores a single message container and all mutated `#text` nodes back to 100% original Telegram DOM.
 */
export function restoreMessage(container: HTMLElement): void {
  const record = activeRecordsByContainer.get(container);
  if (record) {
    record.hoverAbort?.abort();
    record.hoverAbort = undefined;
    for (const seg of record.segments) {
      if (seg.node.isConnected) {
        writeTextNodeSafely(seg.node, seg.originalValue);
      }
    }
    activeRecordsByContainer.delete(container);
  }
  restoreOriginalDir(container);
  removeOwnedChildren(container);
  container.classList.remove(
    'tgtr-translated-host',
    'tgtr-reply-quote',
    'tgtr-pinned-text',
    'tgtr-service-text',
    'tgtr-chrome-text',
  );
  container.removeAttribute('data-tgtr-state');
  container.removeAttribute('data-tgtr-hash');
  container.removeAttribute('data-tgtr-lang');
  container.removeAttribute('data-tgtr-orig-text');
  container.removeAttribute('data-tgtr-rendered-text');
}

/**
 * Global kill switch cleanup: restores all `#text` nodes, original `dir`, and removes TeleGloss elements.
 */
export function restoreAllMessages(root: ParentNode = document): void {
  const touched = root.querySelectorAll<HTMLElement>(
    '.tgtr-translated-host, [data-tgtr-state]',
  );
  for (const el of touched) {
    restoreMessage(el);
  }
  const stray = root.querySelectorAll(
    '[data-tgtr-owned="true"]:not(#tgtr-chat-pill):not(#tgtr-hover-portal):not(#tgtr-input-overlay):not(#tgtr-catchup-panel)',
  );
  for (const node of stray) {
    node.remove();
  }
}
