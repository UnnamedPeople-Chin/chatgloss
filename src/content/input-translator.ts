import { isRtlUiLocale, t } from '../shared/i18n';

export interface InputTargetLangOption {
  code: string;
  short: string;
  name: string;
  label: string;
}

export const INPUT_TARGET_LANGUAGES: readonly InputTargetLangOption[] = [
  { code: 'ar', short: 'AR', name: 'Arabic', label: 'Arabic (AR)' },
  { code: 'en', short: 'EN', name: 'English', label: 'English (EN)' },
  { code: 'id', short: 'ID', name: 'Indonesia', label: 'Indonesia (ID)' },
  { code: 'zh-CN', short: 'ZH', name: 'Chinese', label: 'Chinese (ZH)' },
  { code: 'ja', short: 'JA', name: 'Japanese', label: 'Japanese (JA)' },
  { code: 'ko', short: 'KO', name: 'Korean', label: 'Korean (KO)' },
  { code: 'ru', short: 'RU', name: 'Russian', label: 'Russian (RU)' },
  { code: 'es', short: 'ES', name: 'Spanish', label: 'Spanish (ES)' },
  { code: 'pt', short: 'PT', name: 'Portuguese', label: 'Portuguese (PT)' },
  { code: 'fr', short: 'FR', name: 'French', label: 'French (FR)' },
  { code: 'de', short: 'DE', name: 'German', label: 'German (DE)' },
  { code: 'tr', short: 'TR', name: 'Turkish', label: 'Turkish (TR)' },
  { code: 'vi', short: 'VI', name: 'Vietnamese', label: 'Vietnamese (VI)' },
  { code: 'th', short: 'TH', name: 'Thai', label: 'Thai (TH)' },
  { code: 'hi', short: 'HI', name: 'Hindi', label: 'Hindi (HI)' },
];

export function normalizeInputTargetCode(rawCode: string | null | undefined): string {
  if (!rawCode) return 'en';
  const trimmed = rawCode.trim();
  if (!trimmed || trimmed === 'auto') return 'en';
  const lower = trimmed.toLowerCase();
  if (lower === 'zh' || lower === 'zh-cn') return 'zh-CN';
  const match = INPUT_TARGET_LANGUAGES.find((o) => o.code.toLowerCase() === lower);
  return match ? match.code : trimmed;
}

export function getShortLangLabel(code: string): string {
  const norm = normalizeInputTargetCode(code);
  const found = INPUT_TARGET_LANGUAGES.find((o) => o.code === norm);
  return found ? found.short : norm.toUpperCase();
}

export function getLangDisplayName(code: string): string {
  const norm = normalizeInputTargetCode(code);
  const found = INPUT_TARGET_LANGUAGES.find((o) => o.code === norm);
  return found ? found.name : norm.toUpperCase();
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

function appendHorizontalStripes(svg: SVGSVGElement, colors: string[]): void {
  const h = 12 / colors.length;
  colors.forEach((fill, idx) => {
    svg.appendChild(svgEl('rect', { x: 0, y: (idx * h).toFixed(2), width: 18, height: (h + 0.1).toFixed(2), fill }));
  });
}

function appendVerticalStripes(svg: SVGSVGElement, colors: string[]): void {
  const w = 18 / colors.length;
  colors.forEach((fill, idx) => {
    svg.appendChild(svgEl('rect', { x: (idx * w).toFixed(2), y: 0, width: (w + 0.1).toFixed(2), height: 12, fill }));
  });
}

/**
 * Renders a crisp inline SVG country flag (zero emoji font dependence on Windows/macOS).
 */
export function createFlagSvg(code: string): SVGSVGElement {
  const norm = normalizeInputTargetCode(code);
  const svg = svgEl('svg', {
    class: 'flag-svg',
    viewBox: '0 0 18 12',
    width: 16,
    height: 11,
    'aria-hidden': 'true',
  });

  switch (norm) {
    case 'ar': {
      svg.appendChild(svgEl('rect', { width: 18, height: 12, fill: '#006c35' }));
      svg.appendChild(svgEl('rect', { x: 4, y: 3.6, width: 10, height: 1.7, rx: 0.7, fill: '#ffffff' }));
      svg.appendChild(svgEl('rect', { x: 5.2, y: 7.1, width: 7.6, height: 1.1, rx: 0.5, fill: '#ffffff' }));
      break;
    }
    case 'en': {
      svg.appendChild(svgEl('rect', { width: 18, height: 12, fill: '#ffffff' }));
      for (const y of [0, 3.4, 6.8, 10.2]) {
        svg.appendChild(svgEl('rect', { x: 0, y, width: 18, height: 1.75, fill: '#b22234' }));
      }
      svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 8.2, height: 6.8, fill: '#1e3a8a' }));
      for (const [cx, cy] of [
        [2.2, 2],
        [5.6, 2],
        [3.9, 3.4],
        [2.2, 4.9],
        [5.6, 4.9],
      ] as const) {
        svg.appendChild(svgEl('circle', { cx, cy, r: 0.65, fill: '#ffffff' }));
      }
      break;
    }
    case 'id': {
      appendHorizontalStripes(svg, ['#ce1126', '#ffffff']);
      break;
    }
    case 'zh-CN': {
      svg.appendChild(svgEl('rect', { width: 18, height: 12, fill: '#de2910' }));
      svg.appendChild(
        svgEl('polygon', {
          points: '4.2,2.1 4.7,3.6 6.3,3.6 5,4.5 5.5,6 4.2,5.1 2.9,6 3.4,4.5 2.1,3.6 3.7,3.6',
          fill: '#ffde00',
        }),
      );
      for (const [cx, cy] of [
        [7.5, 2],
        [8.4, 3.4],
        [8.2, 5.1],
        [7.1, 6.2],
      ] as const) {
        svg.appendChild(svgEl('circle', { cx, cy, r: 0.55, fill: '#ffde00' }));
      }
      break;
    }
    case 'ja': {
      svg.appendChild(svgEl('rect', { width: 18, height: 12, fill: '#ffffff' }));
      svg.appendChild(svgEl('circle', { cx: 9, cy: 6, r: 3.3, fill: '#bc002d' }));
      break;
    }
    case 'ko': {
      svg.appendChild(svgEl('rect', { width: 18, height: 12, fill: '#ffffff' }));
      svg.appendChild(svgEl('path', { d: 'M6 6 A3 3 0 0 1 12 6 A1.5 1.5 0 0 1 9 6 A1.5 1.5 0 0 0 6 6 Z', fill: '#cd2e3a' }));
      svg.appendChild(svgEl('path', { d: 'M6 6 A3 3 0 0 0 12 6 A1.5 1.5 0 0 0 9 6 A1.5 1.5 0 0 1 6 6 Z', fill: '#0047a0' }));
      svg.appendChild(svgEl('line', { x1: 2.3, y1: 3.5, x2: 4.3, y2: 2.1, stroke: '#1e293b', 'stroke-width': 1 }));
      svg.appendChild(svgEl('line', { x1: 13.7, y1: 2.1, x2: 15.7, y2: 3.5, stroke: '#1e293b', 'stroke-width': 1 }));
      svg.appendChild(svgEl('line', { x1: 2.3, y1: 8.5, x2: 4.3, y2: 9.9, stroke: '#1e293b', 'stroke-width': 1 }));
      svg.appendChild(svgEl('line', { x1: 13.7, y1: 9.9, x2: 15.7, y2: 8.5, stroke: '#1e293b', 'stroke-width': 1 }));
      break;
    }
    case 'ru': {
      appendHorizontalStripes(svg, ['#ffffff', '#0039a6', '#d52b1e']);
      break;
    }
    case 'es': {
      svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 18, height: 3.1, fill: '#aa151b' }));
      svg.appendChild(svgEl('rect', { x: 0, y: 3, width: 18, height: 6, fill: '#f1bf00' }));
      svg.appendChild(svgEl('rect', { x: 0, y: 8.9, width: 18, height: 3.1, fill: '#aa151b' }));
      svg.appendChild(svgEl('rect', { x: 4.3, y: 4.5, width: 2.2, height: 3, rx: 0.5, fill: '#b45309' }));
      break;
    }
    case 'fr': {
      appendVerticalStripes(svg, ['#0055a4', '#ffffff', '#ef4135']);
      break;
    }
    case 'de': {
      appendHorizontalStripes(svg, ['#111827', '#dd0000', '#ffce00']);
      break;
    }
    case 'tr': {
      svg.appendChild(svgEl('rect', { width: 18, height: 12, fill: '#e30a17' }));
      svg.appendChild(svgEl('circle', { cx: 7.4, cy: 6, r: 3, fill: '#ffffff' }));
      svg.appendChild(svgEl('circle', { cx: 8.3, cy: 6, r: 2.35, fill: '#e30a17' }));
      svg.appendChild(
        svgEl('polygon', {
          points: '12.1,4.4 12.5,5.5 13.7,5.5 12.7,6.2 13.1,7.3 12.1,6.6 11.1,7.3 11.5,6.2 10.5,5.5 11.7,5.5',
          fill: '#ffffff',
        }),
      );
      break;
    }
    case 'vi': {
      svg.appendChild(svgEl('rect', { width: 18, height: 12, fill: '#da251d' }));
      svg.appendChild(
        svgEl('polygon', {
          points: '9,2.4 9.9,5 12.6,5 10.4,6.6 11.2,9.2 9,7.6 6.8,9.2 7.6,6.6 5.4,5 8.1,5',
          fill: '#ffff00',
        }),
      );
      break;
    }
    case 'th': {
      svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 18, height: 2.1, fill: '#a51931' }));
      svg.appendChild(svgEl('rect', { x: 0, y: 2, width: 18, height: 2.1, fill: '#f4f5f8' }));
      svg.appendChild(svgEl('rect', { x: 0, y: 4, width: 18, height: 4.1, fill: '#2d2a4a' }));
      svg.appendChild(svgEl('rect', { x: 0, y: 8, width: 18, height: 2.1, fill: '#f4f5f8' }));
      svg.appendChild(svgEl('rect', { x: 0, y: 10, width: 18, height: 2.1, fill: '#a51931' }));
      break;
    }
    case 'pt': {
      svg.appendChild(svgEl('rect', { width: 18, height: 12, fill: '#009c3b' }));
      svg.appendChild(svgEl('polygon', { points: '9,1.4 16.2,6 9,10.6 1.8,6', fill: '#ffdf00' }));
      svg.appendChild(svgEl('circle', { cx: 9, cy: 6, r: 2.3, fill: '#002776' }));
      break;
    }
    case 'hi': {
      appendHorizontalStripes(svg, ['#ff9933', '#ffffff', '#138808']);
      svg.appendChild(svgEl('circle', { cx: 9, cy: 6, r: 1.45, fill: 'none', stroke: '#000080', 'stroke-width': 0.8 }));
      break;
    }
    default: {
      svg.appendChild(svgEl('rect', { width: 18, height: 12, fill: 'rgba(148,163,184,0.18)' }));
      svg.appendChild(svgEl('circle', { cx: 9, cy: 6, r: 4.3, fill: 'none', stroke: 'currentColor', 'stroke-width': 1 }));
      svg.appendChild(svgEl('ellipse', { cx: 9, cy: 6, rx: 2, ry: 4.3, fill: 'none', stroke: 'currentColor', 'stroke-width': 0.9 }));
      svg.appendChild(svgEl('line', { x1: 4.8, y1: 6, x2: 13.2, y2: 6, stroke: 'currentColor', 'stroke-width': 0.9 }));
      break;
    }
  }

  return svg;
}

function isPlaceholderElement(el: Element): boolean {
  if (
    el.hasAttribute('data-slate-placeholder') ||
    el.hasAttribute('data-placeholder-node') ||
    el.classList.contains('public-DraftEditorPlaceholder-root') ||
    el.classList.contains('public-DraftEditorPlaceholder-inner')
  ) {
    return true;
  }
  if (
    el.getAttribute('aria-hidden') === 'true' &&
    el.tagName !== 'IMG' &&
    !el.hasAttribute('data-lexical-text') &&
    !el.querySelector('[data-lexical-text], img[alt]')
  ) {
    return true;
  }
  if (
    el.getAttribute('contenteditable') === 'false' &&
    el.tagName !== 'IMG' &&
    !el.querySelector('img[alt]') &&
    /placeholder/i.test(String(el.className ?? ''))
  ) {
    return true;
  }
  return false;
}

/**
 * Extracts text from a contenteditable compose input cleanly across Chrome,
 * Firefox, and Happy-DOM while preserving manual line breaks and emoji alts.
 */
export function readComposeText(inputEl: HTMLElement): string {
  if (inputEl instanceof HTMLTextAreaElement || inputEl instanceof HTMLInputElement) {
    return inputEl.value.replace(/[\u200b\u200c\u200d\ufeff]/g, '').replace(/\u00a0/g, ' ').trim();
  }

  const parts: string[] = [];

  function walk(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.nodeValue ?? '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as Element;
    if (isPlaceholderElement(el)) return;
    if (el.tagName === 'BR') {
      parts.push('\n');
      return;
    }
    if (el.tagName === 'IMG') {
      const alt = el.getAttribute('alt');
      if (alt) parts.push(alt);
      return;
    }

    const isBlock = el.tagName === 'DIV' || el.tagName === 'P';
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

  for (let i = 0; i < inputEl.childNodes.length; i++) {
    const child = inputEl.childNodes[i];
    if (child) walk(child);
  }

  return parts.join('').replace(/[\u200b\u200c\u200d\ufeff]/g, '').replace(/\u00a0/g, ' ').trim();
}

/**
 * Observes DOM/text mutations inside the active compose box so async rich-text
 * resets (Send, Select+Delete, Ctrl+Z) hide empty overlays without waiting for blur.
 */
export class ComposeTextObserver {
  private observer: MutationObserver | null = null;
  private target: HTMLElement | null = null;

  constructor(private readonly onMutate: () => void) {}

  sync(el: HTMLElement | null): void {
    if (this.target === el) return;
    this.observer?.disconnect();
    this.observer = null;
    this.target = el;
    if (!el || typeof MutationObserver === 'undefined') return;
    this.observer = new MutationObserver(() => this.onMutate());
    this.observer.observe(el, { childList: true, subtree: true, characterData: true });
  }

  disconnect(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.target = null;
  }
}

export function isComposeOverlaySessionStale(opts: {
  status: 'idle' | 'loading' | 'done' | 'error';
  composeEl: HTMLElement | null;
  session: { inputEl: HTMLElement; translatedDraft: string } | null;
}): boolean {
  if (opts.status === 'idle') return false;
  const activeCompose = opts.session?.inputEl ?? opts.composeEl;
  if (!activeCompose || !activeCompose.isConnected) return true;
  if (opts.status === 'loading') return false;
  const currentDraft = readComposeText(activeCompose);
  if (!currentDraft) return true;
  if (
    opts.status === 'done' &&
    opts.session &&
    (opts.session.inputEl !== opts.composeEl || currentDraft !== opts.session.translatedDraft)
  ) {
    return true;
  }
  return false;
}

function isRichTextFrameworkEditor(inputEl: HTMLElement): boolean {
  return (
    inputEl.hasAttribute('data-slate-editor') ||
    inputEl.hasAttribute('data-lexical-editor') ||
    Boolean(inputEl.closest('[data-slate-editor="true"], [data-lexical-editor="true"], .DraftEditor-root')) ||
    Boolean(inputEl.querySelector('[data-lexical-text="true"], [data-text="true"], [data-offset-key]')) ||
    Object.keys(inputEl).some((k) => k.startsWith('__lexical'))
  );
}

function selectAllComposeContents(inputEl: HTMLElement, triggerFrameworkShortcut: boolean): void {
  try {
    const sel = window.getSelection?.();
    if (sel && typeof document.createRange === 'function') {
      let firstText: Text | null = null;
      let lastText: Text | null = null;
      if (typeof document.createTreeWalker === 'function') {
        const walker = document.createTreeWalker(inputEl, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node) {
          const tNode = node as Text;
          if (!firstText) firstText = tNode;
          lastText = tNode;
          node = walker.nextNode();
        }
      }
      const range = document.createRange();
      if (firstText && lastText) {
        range.setStart(firstText, 0);
        range.setEnd(lastText, lastText.length);
      } else {
        range.selectNodeContents(inputEl);
      }
      sel.removeAllRanges();
      sel.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    }
  } catch {
    // Ignore selection errors in constrained test environments.
  }

  if (triggerFrameworkShortcut) {
    try {
      const isApple = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform ?? '');
      inputEl.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'a',
          code: 'KeyA',
          keyCode: 65,
          which: 65,
          ctrlKey: !isApple,
          metaKey: isApple,
          bubbles: true,
          cancelable: true,
        }),
      );
    } catch {
      // Ignore synthetic keydown errors.
    }
  }
}

function waitEditorTick(): Promise<void> {
  return Promise.resolve().then(
    () =>
      new Promise<void>((resolve) => {
        if (typeof setTimeout === 'function') {
          setTimeout(resolve, 0);
        } else {
          resolve();
        }
      }),
  );
}

function dispatchSyntheticPaste(inputEl: HTMLElement, text: string): boolean {
  if (typeof ClipboardEvent === 'undefined' || typeof DataTransfer === 'undefined') {
    return false;
  }
  try {
    const dt = new DataTransfer();
    dt.setData('text/plain', text);
    const pasteEv = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: dt,
    });
    if (!pasteEv.clipboardData || pasteEv.clipboardData.getData('text/plain') !== text) {
      try {
        Object.defineProperty(pasteEv, 'clipboardData', {
          value: dt,
          configurable: true,
        });
      } catch {
        // Ignore non-configurable clipboardData.
      }
    }
    inputEl.dispatchEvent(pasteEv);
    return pasteEv.defaultPrevented;
  } catch {
    return false;
  }
}

function writePlainDomFallback(inputEl: HTMLElement, nextText: string): void {
  inputEl.textContent = nextText;
  try {
    const sel = window.getSelection?.();
    if (sel && typeof document.createRange === 'function') {
      const range = document.createRange();
      range.selectNodeContents(inputEl);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  } catch {
    // Ignore selection errors.
  }
  if (typeof InputEvent !== 'undefined') {
    inputEl.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        cancelable: false,
        inputType: 'insertText',
        data: nextText,
      }),
    );
  } else {
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

/**
 * Updates a contenteditable compose field cleanly across Telegram Web K / A,
 * X DraftJS, Discord Slate, and Meta Lexical editors without duplicating text
 * or corrupting editor selection state.
 */
export async function writeComposeTextSafely(inputEl: HTMLElement, nextText: string): Promise<void> {
  try {
    inputEl.focus?.();
  } catch {
    // Ignore focus errors in virtualized/headless test environments.
  }

  if (inputEl instanceof HTMLTextAreaElement || inputEl instanceof HTMLInputElement) {
    const proto =
      inputEl instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) {
      setter.call(inputEl, nextText);
    } else {
      inputEl.value = nextText;
    }
    try {
      inputEl.setSelectionRange?.(nextText.length, nextText.length);
    } catch {
      // Ignore selection errors on unsupported input types.
    }
    if (typeof InputEvent !== 'undefined') {
      inputEl.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          cancelable: false,
          inputType: 'insertText',
          data: nextText,
        }),
      );
    } else {
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    }
    inputEl.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }

  const isRichFramework = isRichTextFrameworkEditor(inputEl);
  if (!isRichFramework) {
    selectAllComposeContents(inputEl, false);
    let updatedViaExec = false;
    try {
      if (typeof document.execCommand === 'function') {
        updatedViaExec = document.execCommand('insertText', false, nextText);
      }
    } catch {
      updatedViaExec = false;
    }
    if (!updatedViaExec || readComposeText(inputEl) !== nextText.trim()) {
      writePlainDomFallback(inputEl, nextText);
    }
    return;
  }

  // Wait for Lexical/Slate/DraftJS selection reconciler to mirror Select All before mutating.
  selectAllComposeContents(inputEl, true);
  await waitEditorTick();

  if (readComposeText(inputEl) !== '') {
    let deletedViaExec = false;
    try {
      if (typeof document.execCommand === 'function') {
        deletedViaExec = document.execCommand('delete', false);
      }
    } catch {
      deletedViaExec = false;
    }
    if (deletedViaExec) {
      await waitEditorTick();
    }

    if (readComposeText(inputEl) !== '') {
      if (deletedViaExec) {
        selectAllComposeContents(inputEl, true);
        await waitEditorTick();
      }
      if (typeof InputEvent !== 'undefined') {
        inputEl.dispatchEvent(
          new InputEvent('beforeinput', {
            bubbles: true,
            cancelable: true,
            inputType: 'deleteContentBackward',
          }),
        );
        await Promise.resolve();
      }
      if (readComposeText(inputEl) !== '') {
        inputEl.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Backspace',
            code: 'Backspace',
            keyCode: 8,
            which: 8,
            bubbles: true,
            cancelable: true,
          }),
        );
        await waitEditorTick();
      }
    }
  }

  const textBeforeInsert = readComposeText(inputEl);
  if (textBeforeInsert !== '') {
    selectAllComposeContents(inputEl, true);
    await waitEditorTick();
  }

  // Insert once via the highest-priority handler that responds; never run multiple insert paths.
  const pastePrevented = dispatchSyntheticPaste(inputEl, nextText);
  await Promise.resolve();
  if (readComposeText(inputEl) !== textBeforeInsert || pastePrevented) {
    return;
  }
  await waitEditorTick();
  if (readComposeText(inputEl) !== textBeforeInsert) {
    return;
  }

  let execInserted = false;
  try {
    if (typeof document.execCommand === 'function') {
      execInserted = document.execCommand('insertText', false, nextText);
    }
  } catch {
    execInserted = false;
  }
  await waitEditorTick();
  if (execInserted || readComposeText(inputEl) !== textBeforeInsert) {
    return;
  }

  if (typeof InputEvent !== 'undefined') {
    const beforeEv = new InputEvent('beforeinput', {
      bubbles: true,
      cancelable: true,
      inputType: 'insertText',
      data: nextText,
    });
    inputEl.dispatchEvent(beforeEv);
    await waitEditorTick();
    if (beforeEv.defaultPrevented || readComposeText(inputEl) !== textBeforeInsert) {
      return;
    }
  }

  if (!Object.keys(inputEl).some((k) => k.startsWith('__lexical'))) {
    writePlainDomFallback(inputEl, nextText);
  }
}

const OVERLAY_ID = 'tgtr-input-overlay';

const OVERLAY_CSS = `
:host {
  all: initial;
  font-family: "Segoe UI Variable", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

[hidden] {
  display: none !important;
}

.card {
  position: fixed;
  z-index: 2147483641;
  display: none;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--fg);
  box-shadow: var(--shadow);
  backdrop-filter: blur(12px) saturate(140%);
  direction: ltr;
  user-select: none;
  opacity: 0;
  transition-property: opacity, transform, display;
  transition-duration: 130ms;
  transition-timing-function: cubic-bezier(0.2, 0, 0, 1);
  transition-behavior: allow-discrete;
}

@media (prefers-reduced-motion: no-preference) {
  .card {
    transform: translate3d(0, 4px, 0) scale(0.97);
  }
}

.card[data-open="true"] {
  display: inline-flex;
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
  transition-duration: 170ms;
}

@media (prefers-reduced-motion: no-preference) {
  @starting-style {
    .card[data-open="true"] {
      transform: translate3d(0, 4px, 0) scale(0.97);
    }
  }
}

.card[data-theme="dark"] {
  --bg: rgba(24, 32, 38, 0.95);
  --menu-bg: #1c262e;
  --fg: #f1f5f9;
  --muted: #94a3b8;
  --border: rgba(148, 163, 184, 0.24);
  --ctrl-bg: rgba(148, 163, 184, 0.14);
  --hover-bg: rgba(148, 163, 184, 0.2);
  --accent-soft: rgba(15, 118, 110, 0.28);
  --accent-fg: #99f6e4;
  --accent-solid: #0f766e;
  --danger-fg: #fca5a5;
  --focus-ring: #2dd4bf;
  --flag-ring: rgba(255, 255, 255, 0.18);
  --shadow: 0 10px 26px rgba(0, 0, 0, 0.45), 0 2px 6px rgba(0, 0, 0, 0.3);
}

.card[data-theme="light"] {
  --bg: rgba(255, 255, 255, 0.96);
  --menu-bg: #ffffff;
  --fg: #0f172a;
  --muted: #475569;
  --border: rgba(15, 23, 42, 0.16);
  --ctrl-bg: rgba(15, 23, 42, 0.06);
  --hover-bg: rgba(15, 23, 42, 0.09);
  --accent-soft: rgba(15, 118, 110, 0.12);
  --accent-fg: #0f766e;
  --accent-solid: #0f766e;
  --danger-fg: #b91c1c;
  --focus-ring: #0f766e;
  --flag-ring: rgba(15, 23, 42, 0.16);
  --shadow: 0 10px 24px rgba(15, 23, 42, 0.15), 0 2px 6px rgba(15, 23, 42, 0.09);
}

.status-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
  padding-inline: 4px;
  white-space: nowrap;
}

.status-label[data-error="true"] {
  color: var(--danger-fg);
}

.spinner {
  width: 11px;
  height: 11px;
  border-radius: 999px;
  border: 1.5px solid var(--border);
  border-top-color: var(--accent-fg);
  animation: tgtr-input-spin 850ms linear infinite;
}

@keyframes tgtr-input-spin {
  to {
    transform: rotate(360deg);
  }
}

.btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 24px;
  padding: 3px 9px;
  border-radius: 7px;
  border: 1px solid transparent;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease-out, color 140ms ease-out, scale 150ms ease-out;
}

.btn.primary {
  background: var(--accent-soft);
  color: var(--accent-fg);
  border-color: var(--border);
}

.btn.ghost {
  background: var(--ctrl-bg);
  color: var(--fg);
}

.btn.icon-close {
  width: 24px;
  padding: 0;
  background: transparent;
  color: var(--muted);
}

.lang-picker {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.lang-trigger {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 24px;
  padding: 2px 7px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--ctrl-bg);
  color: var(--fg);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease-out, border-color 140ms ease-out, scale 150ms ease-out;
}

.flag-slot {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

.flag-svg {
  display: block;
  border-radius: 2.5px;
  outline: 1px solid var(--flag-ring);
  outline-offset: -1px;
  flex-shrink: 0;
}

.chevron {
  width: 11px;
  height: 11px;
  color: var(--muted);
  transition: transform 150ms cubic-bezier(0.2, 0, 0, 1);
  flex-shrink: 0;
}

.lang-trigger[aria-expanded="true"] .chevron {
  transform: rotate(180deg);
}

.lang-menu {
  position: absolute;
  bottom: calc(100% + 6px);
  right: 0;
  z-index: 2147483642;
  min-width: 178px;
  max-height: 268px;
  overflow-y: auto;
  padding: 4px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--menu-bg);
  box-shadow: var(--shadow);
  display: flex;
  flex-direction: column;
  gap: 2px;
  scrollbar-width: thin;
  scrollbar-color: var(--border) transparent;
}

.card[data-menu-dir="down"] .lang-menu {
  bottom: auto;
  top: calc(100% + 6px);
}

.lang-menu::-webkit-scrollbar {
  width: 6px;
}

.lang-menu::-webkit-scrollbar-track {
  background: transparent;
}

.lang-menu::-webkit-scrollbar-thumb {
  background: var(--border);
  border-radius: 999px;
}

.lang-option {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--fg);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 110ms ease-out, color 110ms ease-out;
}

.lang-option .opt-name {
  flex: 1;
  min-width: 0;
}

.lang-option .opt-code {
  font-size: 10px;
  font-weight: 700;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.lang-option[aria-selected="true"] {
  background: var(--accent-soft);
  color: var(--accent-fg);
  font-weight: 600;
}

.lang-option[aria-selected="true"] .opt-code {
  color: var(--accent-fg);
}

@media (hover: hover) {
  .btn.primary:hover {
    background: var(--accent-solid);
    color: #ffffff;
    border-color: transparent;
  }
  .btn.ghost:hover,
  .btn.icon-close:hover,
  .lang-trigger:hover {
    background: var(--hover-bg);
    color: var(--fg);
  }
  .lang-option:hover:not([aria-selected="true"]) {
    background: var(--hover-bg);
  }
}

.btn:active,
.lang-trigger:active {
  scale: 0.96;
}

.btn:focus-visible,
.lang-trigger:focus-visible,
.lang-option:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 1px;
}
`;

export interface InputTranslatorOverlayState {
  status: 'hidden' | 'ready' | 'loading' | 'done' | 'error';
  dark: boolean;
  targetLang: string;
  anchorEl: HTMLElement | null;
  errorMessage?: string;
}

export interface InputTranslatorOverlayCallbacks {
  onTranslate: (targetLang: string) => void;
  onChangeTargetLang: (targetLang: string) => void;
  onUndo: () => void;
  onDismiss: () => void;
}

export interface VisibleRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

const CLIPPING_OVERFLOW_RE = /^(auto|scroll|hidden|clip|overlay)$/i;

/**
 * Intersects an anchor element's DOMRect with clipping/scrollable ancestors and
 * the viewport so tall scrolled editors never push the floating bar upward.
 */
export function computeVisibleAnchorRect(
  anchorEl: HTMLElement,
  vw: number,
  vh: number,
): VisibleRect | null {
  if (!anchorEl.isConnected || vw <= 0 || vh <= 0) return null;
  let rect: DOMRect;
  try {
    rect = anchorEl.getBoundingClientRect();
  } catch {
    return null;
  }
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;

  let top = rect.top;
  let left = rect.left;
  let right = rect.right;
  let bottom = rect.bottom;

  let cur: Element | null = anchorEl.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    try {
      const style = typeof getComputedStyle === 'function' ? getComputedStyle(cur) : null;
      const inlineStyle = cur instanceof HTMLElement ? cur.style : null;
      const oy = style?.overflowY || inlineStyle?.overflowY || '';
      const ox = style?.overflowX || inlineStyle?.overflowX || '';
      if (CLIPPING_OVERFLOW_RE.test(oy) || CLIPPING_OVERFLOW_RE.test(ox)) {
        const cr = cur.getBoundingClientRect();
        if (cr.width > 0 && cr.height > 0) {
          if (CLIPPING_OVERFLOW_RE.test(oy)) {
            const nextTop = Math.max(top, cr.top);
            const nextBottom = Math.min(bottom, cr.bottom);
            if (nextTop < nextBottom) {
              top = nextTop;
              bottom = nextBottom;
            } else {
              top = cr.top;
              bottom = cr.bottom;
            }
          }
          if (CLIPPING_OVERFLOW_RE.test(ox)) {
            const nextLeft = Math.max(left, cr.left);
            const nextRight = Math.min(right, cr.right);
            if (nextLeft < nextRight) {
              left = nextLeft;
              right = nextRight;
            } else {
              left = cr.left;
              right = cr.right;
            }
          }
        }
      }
    } catch {
      // Ignore style/rect errors in virtualized or detached DOM trees.
    }
    cur = cur.parentElement;
  }

  top = Math.max(0, Math.min(vh, top));
  bottom = Math.max(top, Math.min(vh, bottom));
  left = Math.max(0, Math.min(vw, left));
  right = Math.max(left, Math.min(vw, right));

  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0) return null;

  return { top, left, right, bottom, width, height };
}

export class InputTranslatorOverlay {
  private host: HTMLDivElement | null = null;
  private card: HTMLDivElement | null = null;
  private langPicker: HTMLDivElement | null = null;
  private langTrigger: HTMLButtonElement | null = null;
  private langFlagSlot: HTMLSpanElement | null = null;
  private langTriggerName: HTMLSpanElement | null = null;
  private langMenu: HTMLDivElement | null = null;
  private translateBtn: HTMLButtonElement | null = null;
  private statusEl: HTMLSpanElement | null = null;
  private spinnerEl: HTMLSpanElement | null = null;
  private undoBtn: HTMLButtonElement | null = null;
  private retryBtn: HTMLButtonElement | null = null;
  private closeBtn: HTMLButtonElement | null = null;
  private extraLangCodes: string[] = [];
  private currentTargetLang = 'en';
  private menuOpen = false;
  private activeAnchorEl: HTMLElement | null = null;
  private repositionRaf: number | null = null;
  private anchorResizeObserver: ResizeObserver | null = null;
  private boundOutsidePointerDown: ((ev: PointerEvent) => void) | null = null;
  private boundScrollReposition: ((ev: Event) => void) | null = null;

  constructor(private readonly callbacks: InputTranslatorOverlayCallbacks) {}

  containsNode(node: Node | null): boolean {
    if (!node || !this.host) return false;
    if (node === this.host) return true;
    return this.host.shadowRoot?.contains(node) ?? false;
  }

  isMenuOpen(): boolean {
    return this.menuOpen;
  }

  closeMenu(): void {
    this.setMenuOpen(false);
  }

  private setMenuOpen(open: boolean): void {
    this.menuOpen = open;
    if (this.langMenu) {
      this.langMenu.hidden = !open;
    }
    if (this.langTrigger) {
      this.langTrigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
  }

  private getAllOptions(): InputTargetLangOption[] {
    const extras: InputTargetLangOption[] = this.extraLangCodes.map((code) => ({
      code,
      short: code.toUpperCase(),
      name: code.toUpperCase(),
      label: code.toUpperCase(),
    }));
    return [...INPUT_TARGET_LANGUAGES, ...extras];
  }

  private rebuildLangMenu(): void {
    if (!this.langMenu) return;
    this.langMenu.textContent = '';

    for (const opt of this.getAllOptions()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lang-option';
      btn.setAttribute('role', 'option');
      btn.setAttribute('data-code', opt.code);
      btn.setAttribute('aria-selected', opt.code === this.currentTargetLang ? 'true' : 'false');

      const flag = createFlagSvg(opt.code);
      const nameSpan = document.createElement('span');
      nameSpan.className = 'opt-name';
      nameSpan.textContent = opt.name;

      const codeSpan = document.createElement('span');
      codeSpan.className = 'opt-code';
      codeSpan.textContent = opt.short;

      btn.append(flag, nameSpan, codeSpan);
      btn.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      btn.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const chosen = opt.code;
        this.currentTargetLang = chosen;
        this.setMenuOpen(false);
        this.syncSelectedLang();
        this.callbacks.onChangeTargetLang(chosen);
      });

      this.langMenu.appendChild(btn);
    }
  }

  private syncSelectedLang(): void {
    if (this.langFlagSlot) {
      this.langFlagSlot.textContent = '';
      this.langFlagSlot.appendChild(createFlagSvg(this.currentTargetLang));
    }
    if (this.langTriggerName) {
      this.langTriggerName.textContent = getLangDisplayName(this.currentTargetLang);
    }
    if (this.langMenu) {
      const buttons = this.langMenu.querySelectorAll<HTMLButtonElement>('.lang-option');
      buttons.forEach((btn) => {
        const selected = btn.getAttribute('data-code') === this.currentTargetLang;
        btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      });
    }
  }

  private ensureMounted(): void {
    if (this.host?.isConnected && this.card) return;

    document.getElementById(OVERLAY_ID)?.remove();

    const host = document.createElement('div');
    host.id = OVERLAY_ID;
    host.setAttribute('data-tgtr-owned', 'true');
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = OVERLAY_CSS;
    shadow.appendChild(style);

    const card = document.createElement('div');
    card.className = 'card';
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', t('input_aria'));
    card.setAttribute('data-open', 'false');
    card.setAttribute('data-theme', 'dark');
    card.setAttribute('dir', isRtlUiLocale() ? 'rtl' : 'ltr');
    card.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    card.addEventListener('mousedown', (ev) => ev.stopPropagation());

    const spinnerEl = document.createElement('span');
    spinnerEl.className = 'spinner';
    spinnerEl.setAttribute('aria-hidden', 'true');
    spinnerEl.hidden = true;

    const statusEl = document.createElement('span');
    statusEl.className = 'status-label';
    statusEl.hidden = true;

    const translateBtn = document.createElement('button');
    translateBtn.type = 'button';
    translateBtn.className = 'btn primary';
    translateBtn.textContent = t('input_translate');
    translateBtn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    translateBtn.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    translateBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.setMenuOpen(false);
      this.callbacks.onTranslate(this.currentTargetLang);
    });

    const langPicker = document.createElement('div');
    langPicker.className = 'lang-picker';

    const langTrigger = document.createElement('button');
    langTrigger.type = 'button';
    langTrigger.className = 'lang-trigger';
    langTrigger.setAttribute('aria-haspopup', 'listbox');
    langTrigger.setAttribute('aria-expanded', 'false');
    langTrigger.setAttribute('aria-label', t('input_picker_aria'));

    const langFlagSlot = document.createElement('span');
    langFlagSlot.className = 'flag-slot';

    const langTriggerName = document.createElement('span');
    langTriggerName.className = 'lang-name';

    const chevronSvg = svgEl('svg', {
      class: 'chevron',
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2.3,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    });
    chevronSvg.appendChild(svgEl('polyline', { points: '6 15 12 9 18 15' }));

    langTrigger.append(langFlagSlot, langTriggerName, chevronSvg);
    langTrigger.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    langTrigger.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    langTrigger.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.setMenuOpen(!this.menuOpen);
    });

    const langMenu = document.createElement('div');
    langMenu.className = 'lang-menu';
    langMenu.setAttribute('role', 'listbox');
    langMenu.setAttribute('aria-label', t('input_menu_aria'));
    langMenu.hidden = true;
    langMenu.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    langMenu.addEventListener('mousedown', (ev) => ev.stopPropagation());

    langPicker.append(langTrigger, langMenu);

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'btn ghost';
    undoBtn.textContent = t('input_undo');
    undoBtn.hidden = true;
    undoBtn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    undoBtn.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    undoBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.setMenuOpen(false);
      this.callbacks.onUndo();
    });

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn primary';
    retryBtn.textContent = t('btn_retry');
    retryBtn.hidden = true;
    retryBtn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    retryBtn.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    retryBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.setMenuOpen(false);
      this.callbacks.onTranslate(this.currentTargetLang);
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn icon-close';
    closeBtn.setAttribute('aria-label', t('input_close_aria'));
    closeBtn.textContent = '\u00d7';
    closeBtn.hidden = true;
    closeBtn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    closeBtn.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    closeBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.setMenuOpen(false);
      this.callbacks.onDismiss();
    });

    card.append(spinnerEl, statusEl, translateBtn, langPicker, undoBtn, retryBtn, closeBtn);
    shadow.appendChild(card);
    document.documentElement.appendChild(host);

    if (!this.boundOutsidePointerDown) {
      this.boundOutsidePointerDown = (ev: PointerEvent) => {
        if (!this.menuOpen) return;
        const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [];
        const insideHost = this.host ? path.includes(this.host) : false;
        if (!insideHost && !this.containsNode(ev.target as Node | null)) {
          this.setMenuOpen(false);
        }
      };
      document.addEventListener('pointerdown', this.boundOutsidePointerDown, true);
    }

    if (!this.boundScrollReposition) {
      this.boundScrollReposition = (ev: Event) => {
        if (!this.card || this.card.getAttribute('data-open') !== 'true') return;
        const target = ev.target;
        if (target instanceof Node && this.containsNode(target)) return;
        this.scheduleReposition();
      };
      document.addEventListener('scroll', this.boundScrollReposition, { capture: true, passive: true });
    }

    this.host = host;
    this.card = card;
    this.spinnerEl = spinnerEl;
    this.statusEl = statusEl;
    this.translateBtn = translateBtn;
    this.langPicker = langPicker;
    this.langTrigger = langTrigger;
    this.langFlagSlot = langFlagSlot;
    this.langTriggerName = langTriggerName;
    this.langMenu = langMenu;
    this.undoBtn = undoBtn;
    this.retryBtn = retryBtn;
    this.closeBtn = closeBtn;

    this.rebuildLangMenu();
    this.syncSelectedLang();
  }

  private clearScheduledReposition(): void {
    if (this.repositionRaf === null) return;
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.repositionRaf);
    } else {
      window.clearTimeout(this.repositionRaf);
    }
    this.repositionRaf = null;
  }

  private scheduleReposition(): void {
    if (this.repositionRaf !== null || !this.card || this.card.getAttribute('data-open') !== 'true') {
      return;
    }
    const flush = (): void => {
      this.repositionRaf = null;
      if (!this.card || this.card.getAttribute('data-open') !== 'true') return;
      this.positionNear(this.activeAnchorEl);
    };
    if (typeof requestAnimationFrame === 'function') {
      this.repositionRaf = requestAnimationFrame(flush);
    } else {
      this.repositionRaf = window.setTimeout(flush, 0);
    }
  }

  private observeAnchorGeometry(anchorEl: HTMLElement | null): void {
    this.anchorResizeObserver?.disconnect();
    this.anchorResizeObserver = null;
    if (!anchorEl || typeof ResizeObserver === 'undefined') return;
    this.anchorResizeObserver = new ResizeObserver(() => {
      this.scheduleReposition();
    });
    this.anchorResizeObserver.observe(anchorEl);
    let cur: Element | null = anchorEl.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      try {
        const style = typeof getComputedStyle === 'function' ? getComputedStyle(cur) : null;
        const oy = style?.overflowY || (cur instanceof HTMLElement ? cur.style.overflowY : '') || '';
        if (CLIPPING_OVERFLOW_RE.test(oy)) {
          this.anchorResizeObserver.observe(cur);
          break;
        }
      } catch {
        // Ignore computed style issues.
      }
      cur = cur.parentElement;
    }
  }

  private positionNear(anchorEl: HTMLElement | null): void {
    if (!this.card) return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const rect = anchorEl ? computeVisibleAnchorRect(anchorEl, vw, vh) : null;

    if (rect) {
      const bottomOffset = Math.max(12, Math.min(vh - 48, vh - rect.top + 8));
      const minRightLimit = vw > 420 ? vw - 360 : 12;
      const rightOffset = Math.max(12, Math.min(minRightLimit, vw - rect.right));
      this.card.style.bottom = `${Math.round(bottomOffset)}px`;
      this.card.style.right = `${Math.round(rightOffset)}px`;
      this.card.style.top = '';
      this.card.style.left = '';
      this.card.setAttribute('data-menu-dir', rect.top < 290 ? 'down' : 'up');
      return;
    }

    this.card.style.bottom = '72px';
    this.card.style.right = '20px';
    this.card.style.top = '';
    this.card.style.left = '';
    this.card.setAttribute('data-menu-dir', 'up');
  }

  update(state: InputTranslatorOverlayState): void {
    if (state.status === 'hidden') {
      this.setMenuOpen(false);
      this.activeAnchorEl = null;
      this.clearScheduledReposition();
      this.anchorResizeObserver?.disconnect();
      this.anchorResizeObserver = null;
      if (this.card) {
        this.card.setAttribute('data-open', 'false');
      }
      return;
    }

    this.ensureMounted();
    if (
      !this.card ||
      !this.translateBtn ||
      !this.langPicker ||
      !this.statusEl ||
      !this.spinnerEl ||
      !this.undoBtn ||
      !this.retryBtn ||
      !this.closeBtn
    ) {
      return;
    }

    const normTarget = normalizeInputTargetCode(state.targetLang);
    this.currentTargetLang = normTarget;
    if (
      !INPUT_TARGET_LANGUAGES.some((o) => o.code === normTarget) &&
      !this.extraLangCodes.includes(normTarget)
    ) {
      this.extraLangCodes.push(normTarget);
      this.rebuildLangMenu();
    }
    this.syncSelectedLang();

    const langName = getLangDisplayName(normTarget);
    this.card.setAttribute('data-theme', state.dark ? 'dark' : 'light');
    this.card.setAttribute('dir', isRtlUiLocale() ? 'rtl' : 'ltr');
    this.card.setAttribute('aria-label', t('input_aria'));
    this.card.setAttribute('data-status', state.status);
    this.card.setAttribute('data-open', 'true');
    this.langTrigger?.setAttribute('aria-label', t('input_picker_aria'));
    this.langMenu?.setAttribute('aria-label', t('input_menu_aria'));
    this.undoBtn.textContent = t('input_undo');
    this.retryBtn.textContent = t('btn_retry');
    this.closeBtn.setAttribute('aria-label', t('input_close_aria'));
    this.activeAnchorEl = state.anchorEl;
    this.positionNear(state.anchorEl);
    this.observeAnchorGeometry(state.anchorEl);
    this.scheduleReposition();

    const showPicker = state.status === 'ready' || state.status === 'done';
    if (!showPicker) {
      this.setMenuOpen(false);
    }

    this.spinnerEl.hidden = state.status !== 'loading';
    this.translateBtn.hidden = state.status !== 'ready';
    this.langPicker.hidden = !showPicker;
    this.undoBtn.hidden = state.status !== 'done';
    this.retryBtn.hidden = state.status !== 'error';
    this.closeBtn.hidden = state.status !== 'done' && state.status !== 'error';

    if (state.status === 'ready') {
      this.statusEl.hidden = true;
      this.statusEl.removeAttribute('data-error');
      this.translateBtn.textContent = t('input_translate');
      this.translateBtn.title = t('input_translate_title', { lang: langName });
    } else if (state.status === 'loading') {
      this.statusEl.hidden = false;
      this.statusEl.removeAttribute('data-error');
      this.statusEl.textContent = t('input_translating', { lang: langName });
    } else if (state.status === 'done') {
      this.statusEl.hidden = false;
      this.statusEl.removeAttribute('data-error');
      this.statusEl.textContent = t('input_done', { lang: langName });
    } else if (state.status === 'error') {
      this.statusEl.hidden = false;
      this.statusEl.setAttribute('data-error', 'true');
      this.statusEl.textContent = state.errorMessage || t('input_failed');
    }
  }

  destroy(): void {
    this.clearScheduledReposition();
    this.anchorResizeObserver?.disconnect();
    this.anchorResizeObserver = null;
    this.activeAnchorEl = null;
    if (this.boundOutsidePointerDown) {
      document.removeEventListener('pointerdown', this.boundOutsidePointerDown, true);
      this.boundOutsidePointerDown = null;
    }
    if (this.boundScrollReposition) {
      document.removeEventListener('scroll', this.boundScrollReposition, { capture: true });
      this.boundScrollReposition = null;
    }
    this.host?.remove();
    this.host = null;
    this.card = null;
    this.langPicker = null;
    this.langTrigger = null;
    this.langFlagSlot = null;
    this.langTriggerName = null;
    this.langMenu = null;
    this.translateBtn = null;
    this.statusEl = null;
    this.spinnerEl = null;
    this.undoBtn = null;
    this.retryBtn = null;
    this.closeBtn = null;
    this.extraLangCodes = [];
    this.menuOpen = false;
  }
}
