import { getActiveUiLocale, isRtlUiLocale, t } from '../shared/i18n';
import {
  getTargetLangOptionLabel,
  getTargetLangShort,
  isRtlLanguage,
  normalizeActiveTargetLang,
  normalizeQuickLangs,
} from '../shared/languages';
import type { ActiveTargetLang, AiAssistResponseMessage, PillAnchorX, PillAnchorY } from '../shared/types';

export interface CatchupAnchor {
  anchorX: PillAnchorX;
  anchorY: PillAnchorY;
  offsetX: number;
  offsetY: number;
  pillHeight?: number;
}

export interface CatchupPanelComputedPosition {
  horizontalSide: PillAnchorX;
  horizontalPx: number;
  verticalSide: PillAnchorY;
  verticalPx: number;
  origin: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
}

export function computeCatchupPanelPosition(params: {
  anchor?: CatchupAnchor;
  rightOffsetPx?: number;
  viewportWidth: number;
  viewportHeight: number;
  panelWidth?: number;
}): CatchupPanelComputedPosition {
  const vw = params.viewportWidth > 0 ? params.viewportWidth : 1280;
  const panelWidth =
    params.panelWidth && params.panelWidth > 0
      ? params.panelWidth
      : Math.min(390, Math.max(240, vw - 24));
  const maxOffsetX = Math.max(12, vw - panelWidth - 12);

  if (!params.anchor) {
    const rawRight =
      typeof params.rightOffsetPx === 'number' && Number.isFinite(params.rightOffsetPx)
        ? Math.round(params.rightOffsetPx)
        : 18;
    return {
      horizontalSide: 'right',
      horizontalPx: Math.min(maxOffsetX, Math.max(12, rawRight)),
      verticalSide: 'top',
      verticalPx: 108,
      origin: 'top-right',
    };
  }

  const { anchorX, anchorY, offsetX, offsetY } = params.anchor;
  const pillHeight =
    params.anchor.pillHeight && params.anchor.pillHeight > 0
      ? Math.round(params.anchor.pillHeight)
      : 36;
  const horizontalPx = Math.min(maxOffsetX, Math.max(12, Math.round(offsetX)));
  const vh = params.viewportHeight > 0 ? params.viewportHeight : 800;
  const maxOffsetY = Math.max(12, vh - 160);
  const verticalPx = Math.min(maxOffsetY, Math.max(12, Math.round(offsetY) + pillHeight + 8));

  return {
    horizontalSide: anchorX,
    horizontalPx,
    verticalSide: anchorY,
    verticalPx,
    origin: `${anchorY}-${anchorX}` as CatchupPanelComputedPosition['origin'],
  };
}

const CATCHUP_ID = 'tgtr-catchup-panel';
const SVG_NS = 'http://www.w3.org/2000/svg';

const CATCHUP_CSS = `
:host {
  all: initial;
  font-family: "Segoe UI Variable", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

[hidden] {
  display: none !important;
}

.panel {
  position: fixed;
  top: 108px;
  right: 18px;
  z-index: 2147483645;
  box-sizing: border-box;
  width: min(390px, calc(100vw - 24px));
  max-height: min(65vh, 520px);
  display: none;
  flex-direction: column;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--fg);
  box-shadow: var(--shadow);
  backdrop-filter: blur(14px) saturate(140%);
  direction: ltr;
  overflow: hidden;
  opacity: 0;
  transition-property: opacity, transform, display;
  transition-duration: 140ms;
  transition-timing-function: cubic-bezier(0.2, 0, 0, 1);
  transition-behavior: allow-discrete;
}

@media (prefers-reduced-motion: no-preference) {
  .panel {
    transform: translate3d(0, -6px, 0) scale(0.98);
  }
  .panel[data-origin^="bottom"] {
    transform: translate3d(0, 6px, 0) scale(0.98);
  }
}

.panel[data-origin="top-right"] {
  transform-origin: top right;
}

.panel[data-origin="top-left"] {
  transform-origin: top left;
}

.panel[data-origin="bottom-right"] {
  transform-origin: bottom right;
}

.panel[data-origin="bottom-left"] {
  transform-origin: bottom left;
}

.panel[data-open="true"] {
  display: flex;
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
  transition-duration: 180ms;
}

@media (prefers-reduced-motion: no-preference) {
  @starting-style {
    .panel[data-open="true"] {
      transform: translate3d(0, -6px, 0) scale(0.98);
    }
    .panel[data-open="true"][data-origin^="bottom"] {
      transform: translate3d(0, 6px, 0) scale(0.98);
    }
  }
}

.panel[data-theme="dark"] {
  --bg: rgba(24, 32, 38, 0.97);
  --fg: #f1f5f9;
  --muted: #94a3b8;
  --border: rgba(148, 163, 184, 0.22);
  --ctrl-bg: rgba(148, 163, 184, 0.14);
  --ctrl-hover: rgba(148, 163, 184, 0.24);
  --accent-soft: rgba(15, 118, 110, 0.28);
  --accent-fg: #99f6e4;
  --accent-solid: #0f766e;
  --danger-fg: #fca5a5;
  --focus-ring: #2dd4bf;
  --shadow: 0 18px 44px rgba(0, 0, 0, 0.52), 0 4px 12px rgba(0, 0, 0, 0.34);
}

.panel[data-theme="light"] {
  --bg: rgba(255, 255, 255, 0.98);
  --fg: #0f172a;
  --muted: #475569;
  --border: rgba(15, 23, 42, 0.14);
  --ctrl-bg: rgba(15, 23, 42, 0.06);
  --ctrl-hover: rgba(15, 23, 42, 0.12);
  --accent-soft: rgba(15, 118, 110, 0.12);
  --accent-fg: #0f766e;
  --accent-solid: #0f766e;
  --danger-fg: #b91c1c;
  --focus-ring: #0f766e;
  --shadow: 0 16px 38px rgba(15, 23, 42, 0.18), 0 4px 10px rgba(15, 23, 42, 0.08);
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 12px 9px;
  border-bottom: 1px solid var(--border);
}

.head-title-wrap {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
  padding-top: 2px;
}

.title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
}

.chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-fg);
  font-size: 10.5px;
  font-weight: 700;
}

.chip.neutral {
  background: var(--ctrl-bg);
  color: var(--muted);
}

.head-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.lang-toggle {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border-radius: 7px;
  background: var(--ctrl-bg);
  border: 1px solid var(--border);
  gap: 2px;
}

.lang-btn {
  appearance: none;
  border: none;
  border-radius: 5px;
  min-height: 20px;
  padding: 1px 7px;
  background: transparent;
  color: var(--muted);
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease-out, color 140ms ease-out;
}

@media (hover: hover) {
  .lang-btn[aria-pressed="false"]:hover {
    background: var(--ctrl-hover);
    color: var(--fg);
  }
}

.lang-btn[aria-pressed="true"] {
  background: var(--accent-solid);
  color: #ffffff;
}

.lang-btn:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 1px;
}

.body {
  padding: 12px 14px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.loading-row {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--muted);
}

.spinner {
  width: 14px;
  height: 14px;
  border-radius: 999px;
  border: 2px solid var(--border);
  border-top-color: var(--accent-fg);
  animation: cg-catchup-spin 850ms linear infinite;
  flex-shrink: 0;
}

@keyframes cg-catchup-spin {
  to {
    transform: rotate(360deg);
  }
}

.summary {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.bullets {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12.5px;
  line-height: 1.48;
  overflow-wrap: anywhere;
}

.note {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.48;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.note[data-error="true"] {
  color: var(--danger-fg);
}

.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px 10px;
  border-top: 1px solid var(--border);
}

.btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 26px;
  padding: 4px 10px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: var(--ctrl-bg);
  color: var(--fg);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease-out, scale 150ms ease-out;
}

.btn.primary {
  background: var(--accent-soft);
  color: var(--accent-fg);
  border-color: var(--border);
}

.btn.icon {
  width: 26px;
  padding: 0;
  background: transparent;
  color: var(--muted);
}

@media (hover: hover) {
  .btn.primary:hover {
    background: var(--accent-solid);
    color: #ffffff;
    border-color: transparent;
  }
  .btn:not(.primary):hover {
    background: var(--ctrl-hover);
    color: var(--fg);
  }
}

.btn:active {
  scale: 0.96;
}

.btn:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 1px;
}

@media (prefers-reduced-motion: reduce) {
  .panel,
  .btn,
  .lang-btn {
    transition: none;
  }
  .spinner {
    animation-duration: 6s;
  }
}
`;

export interface CatchupPanelState {
  open: boolean;
  dark: boolean;
  targetLang?: ActiveTargetLang;
  quickLangs?: [ActiveTargetLang, ActiveTargetLang];
  rightOffsetPx?: number;
  anchor?: CatchupAnchor;
  messageCount?: number;
  loading?: boolean;
  result?: AiAssistResponseMessage | null;
}

export interface CatchupPanelCallbacks {
  onRefresh: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
  onChangeLang?: (lang: ActiveTargetLang) => void;
}

export class CatchupPanel {
  private host: HTMLDivElement | null = null;
  private panel: HTMLDivElement | null = null;
  private titleEl: HTMLHeadingElement | null = null;
  private countChip: HTMLSpanElement | null = null;
  private sentimentChip: HTMLSpanElement | null = null;
  private langToggleEl: HTMLDivElement | null = null;
  private bodyEl: HTMLDivElement | null = null;
  private footEl: HTMLDivElement | null = null;
  private copyBtn: HTMLButtonElement | null = null;
  private refreshBtn: HTMLButtonElement | null = null;
  private closeBtn: HTMLButtonElement | null = null;
  private currentCopyText = '';
  private currentLang: ActiveTargetLang = 'en';
  private renderedToggleSig = '';
  private lastAnchor: CatchupAnchor | undefined;
  private lastRightOffsetPx: number | undefined;

  private readonly boundKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape' && this.isOpen()) {
      ev.stopPropagation();
      this.callbacks.onClose();
    }
  };

  constructor(private readonly callbacks: CatchupPanelCallbacks) {}

  isOpen(): boolean {
    return this.panel?.getAttribute('data-open') === 'true';
  }

  reposition(anchor?: CatchupAnchor, rightOffsetPx?: number): void {
    if (anchor !== undefined) this.lastAnchor = anchor;
    if (rightOffsetPx !== undefined) this.lastRightOffsetPx = rightOffsetPx;
    if (!this.panel) return;
    const measuredW = this.panel.getBoundingClientRect?.().width ?? 0;
    const pos = computeCatchupPanelPosition({
      anchor: this.lastAnchor,
      rightOffsetPx: this.lastRightOffsetPx,
      viewportWidth: typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280,
      viewportHeight: typeof window !== 'undefined' ? window.innerHeight || 800 : 800,
      panelWidth: measuredW > 0 ? measuredW : undefined,
    });
    this.panel.setAttribute('data-origin', pos.origin);
    if (pos.horizontalSide === 'left') {
      this.panel.style.left = `${pos.horizontalPx}px`;
      this.panel.style.right = 'auto';
    } else {
      this.panel.style.right = `${pos.horizontalPx}px`;
      this.panel.style.left = 'auto';
    }
    if (pos.verticalSide === 'bottom') {
      this.panel.style.bottom = `${pos.verticalPx}px`;
      this.panel.style.top = 'auto';
    } else {
      this.panel.style.top = `${pos.verticalPx}px`;
      this.panel.style.bottom = 'auto';
    }
  }

  private ensureMounted(): void {
    if (this.host?.isConnected && this.panel) return;

    document.getElementById(CATCHUP_ID)?.remove();

    const host = document.createElement('div');
    host.id = CATCHUP_ID;
    host.setAttribute('data-tgtr-owned', 'true');
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = CATCHUP_CSS;
    shadow.appendChild(style);

    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', t('catchup_aria'));
    panel.setAttribute('data-open', 'false');
    panel.setAttribute('data-theme', 'dark');
    panel.setAttribute('dir', isRtlUiLocale() ? 'rtl' : 'ltr');

    const head = document.createElement('div');
    head.className = 'head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'head-title-wrap';
    const title = document.createElement('h3');
    title.className = 'title';
    title.textContent = t('catchup_title');
    const countChip = document.createElement('span');
    countChip.className = 'chip neutral';
    countChip.hidden = true;
    const sentimentChip = document.createElement('span');
    sentimentChip.className = 'chip';
    sentimentChip.hidden = true;
    titleWrap.append(title, countChip, sentimentChip);

    const headActions = document.createElement('div');
    headActions.className = 'head-actions';

    const langToggle = document.createElement('div');
    langToggle.className = 'lang-toggle';
    langToggle.setAttribute('role', 'group');
    langToggle.setAttribute('aria-label', t('catchup_lang_toggle_aria'));
    langToggle.hidden = !this.callbacks.onChangeLang;

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'btn icon';
    refreshBtn.title = t('catchup_refresh_title');
    refreshBtn.setAttribute('aria-label', t('catchup_refresh_title'));
    const refSvg = document.createElementNS(SVG_NS, 'svg');
    refSvg.setAttribute('width', '13');
    refSvg.setAttribute('height', '13');
    refSvg.setAttribute('viewBox', '0 0 24 24');
    refSvg.setAttribute('fill', 'none');
    refSvg.setAttribute('stroke', 'currentColor');
    refSvg.setAttribute('stroke-width', '2');
    refSvg.setAttribute('stroke-linecap', 'round');
    refSvg.setAttribute('stroke-linejoin', 'round');
    const p1 = document.createElementNS(SVG_NS, 'path');
    p1.setAttribute('d', 'M21 12a9 9 0 1 1-2.64-6.36');
    const p2 = document.createElementNS(SVG_NS, 'polyline');
    p2.setAttribute('points', '21 3 21 9 15 9');
    refSvg.append(p1, p2);
    refreshBtn.appendChild(refSvg);
    refreshBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onRefresh();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn icon';
    closeBtn.title = t('catchup_close_title');
    closeBtn.setAttribute('aria-label', t('catchup_close_title'));
    closeBtn.textContent = '\u00d7';
    closeBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onClose();
    });

    headActions.append(langToggle, refreshBtn, closeBtn);
    head.append(titleWrap, headActions);

    const bodyEl = document.createElement('div');
    bodyEl.className = 'body';

    const footEl = document.createElement('div');
    footEl.className = 'foot';
    footEl.hidden = true;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn';
    copyBtn.textContent = t('catchup_copy');
    copyBtn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      if (!this.currentCopyText) return;
      try {
        await navigator.clipboard.writeText(this.currentCopyText);
        copyBtn.textContent = t('catchup_copied');
        window.setTimeout(() => {
          copyBtn.textContent = t('catchup_copy');
        }, 1400);
      } catch {
        copyBtn.textContent = t('catchup_copy_failed');
      }
    });

    footEl.appendChild(copyBtn);
    panel.append(head, bodyEl, footEl);
    shadow.appendChild(panel);
    document.documentElement.appendChild(host);
    document.addEventListener('keydown', this.boundKeyDown, true);

    this.host = host;
    this.panel = panel;
    this.titleEl = title;
    this.countChip = countChip;
    this.sentimentChip = sentimentChip;
    this.langToggleEl = langToggle;
    this.bodyEl = bodyEl;
    this.footEl = footEl;
    this.copyBtn = copyBtn;
    this.refreshBtn = refreshBtn;
    this.closeBtn = closeBtn;
    this.renderedToggleSig = '';
  }

  private syncLangButtons(lang: ActiveTargetLang, quickLangs?: [ActiveTargetLang, ActiveTargetLang]): void {
    this.currentLang = lang;
    if (!this.langToggleEl) return;
    this.langToggleEl.hidden = !this.callbacks.onChangeLang;
    this.langToggleEl.setAttribute('aria-label', t('catchup_lang_toggle_aria'));

    const quick = normalizeQuickLangs(quickLangs);
    const slots: [ActiveTargetLang, ActiveTargetLang] =
      lang !== quick[0] && lang !== quick[1] ? [quick[0], lang] : quick;
    const sig = `${getActiveUiLocale()}:${slots[0]}:${slots[1]}`;

    if (sig !== this.renderedToggleSig || this.langToggleEl.childElementCount !== 2) {
      this.renderedToggleSig = sig;
      const btns = slots.map((slotLang) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lang-btn';
        btn.dataset.lang = slotLang;
        btn.textContent = getTargetLangShort(slotLang);
        btn.title = t('catchup_switch_title', { lang: getTargetLangOptionLabel(slotLang) });
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (this.currentLang === slotLang) return;
          this.callbacks.onChangeLang?.(slotLang);
        });
        return btn;
      });
      this.langToggleEl.replaceChildren(...btns);
    }

    for (let i = 0; i < this.langToggleEl.children.length; i++) {
      const btn = this.langToggleEl.children[i] as HTMLButtonElement | undefined;
      if (btn) {
        btn.setAttribute('aria-pressed', btn.dataset.lang === lang ? 'true' : 'false');
      }
    }
  }

  update(state: CatchupPanelState): void {
    if (!state.open) {
      if (this.panel) {
        this.panel.setAttribute('data-open', 'false');
      }
      return;
    }

    this.ensureMounted();
    if (!this.panel || !this.bodyEl || !this.countChip || !this.sentimentChip || !this.footEl) return;

    const quick = normalizeQuickLangs(state.quickLangs);
    const activeLang = normalizeActiveTargetLang(state.targetLang, quick[0]);
    this.syncLangButtons(activeLang, quick);

    this.panel.setAttribute('data-theme', state.dark ? 'dark' : 'light');
    this.panel.setAttribute('dir', isRtlUiLocale() ? 'rtl' : 'ltr');
    this.panel.setAttribute('aria-label', t('catchup_aria'));
    this.panel.setAttribute('data-open', 'true');
    if (this.titleEl) this.titleEl.textContent = t('catchup_title');
    if (this.refreshBtn) {
      this.refreshBtn.title = t('catchup_refresh_title');
      this.refreshBtn.setAttribute('aria-label', t('catchup_refresh_title'));
    }
    if (this.closeBtn) {
      this.closeBtn.title = t('catchup_close_title');
      this.closeBtn.setAttribute('aria-label', t('catchup_close_title'));
    }

    this.lastAnchor = state.anchor;
    this.lastRightOffsetPx = state.rightOffsetPx;
    this.reposition(state.anchor, state.rightOffsetPx);

    if (typeof state.messageCount === 'number' && state.messageCount > 0) {
      this.countChip.hidden = false;
      this.countChip.textContent = t('catchup_count', { count: state.messageCount });
    } else {
      this.countChip.hidden = true;
    }

    this.sentimentChip.hidden = true;
    this.footEl.hidden = true;
    this.currentCopyText = '';
    this.bodyEl.replaceChildren();
    if (this.refreshBtn) this.refreshBtn.disabled = Boolean(state.loading);

    if (state.loading) {
      const row = document.createElement('div');
      row.className = 'loading-row';
      const spin = document.createElement('span');
      spin.className = 'spinner';
      spin.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.textContent = t('catchup_loading', { lang: getTargetLangOptionLabel(activeLang) });
      row.append(spin, label);
      this.bodyEl.appendChild(row);
      return;
    }

    const res = state.result;
    if (!res) return;

    if (!res.ok) {
      const note = document.createElement('p');
      note.className = 'note';
      if (res.code === 'MISSING_KEY') {
        note.textContent = t('catchup_missing_key');
        const setupBtn = document.createElement('button');
        setupBtn.type = 'button';
        setupBtn.className = 'btn primary';
        setupBtn.textContent = t('btn_setup_ai');
        setupBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.callbacks.onOpenSettings();
        });
        this.bodyEl.append(note, setupBtn);
      } else {
        note.setAttribute('data-error', 'true');
        note.textContent = res.error || t('catchup_error_fallback');
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'btn primary';
        retryBtn.textContent = t('btn_retry');
        retryBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.callbacks.onRefresh();
        });
        this.bodyEl.append(note, retryBtn);
      }
      return;
    }

    const outDir = isRtlLanguage(activeLang) ? 'rtl' : 'ltr';
    if (res.sentiment) {
      this.sentimentChip.hidden = false;
      this.sentimentChip.setAttribute('dir', outDir);
      this.sentimentChip.textContent = res.sentiment;
    }

    const partsForCopy: string[] = [];
    if (res.text) {
      const summaryEl = document.createElement('p');
      summaryEl.className = 'summary';
      summaryEl.setAttribute('dir', outDir);
      summaryEl.textContent = res.text;
      this.bodyEl.appendChild(summaryEl);
      partsForCopy.push(res.text);
    }

    if (res.bullets && res.bullets.length > 0) {
      const ul = document.createElement('ul');
      ul.className = 'bullets';
      ul.setAttribute('dir', outDir);
      for (const b of res.bullets) {
        const li = document.createElement('li');
        li.textContent = b;
        ul.appendChild(li);
        partsForCopy.push(`- ${b}`);
      }
      this.bodyEl.appendChild(ul);
    }

    this.currentCopyText = partsForCopy.join('\n');
    if (this.copyBtn) this.copyBtn.textContent = t('catchup_copy');
    this.footEl.hidden = !this.currentCopyText;
  }

  destroy(): void {
    document.removeEventListener('keydown', this.boundKeyDown, true);
    this.host?.remove();
    this.host = null;
    this.panel = null;
    this.titleEl = null;
    this.countChip = null;
    this.sentimentChip = null;
    this.langToggleEl = null;
    this.bodyEl = null;
    this.footEl = null;
    this.copyBtn = null;
    this.refreshBtn = null;
    this.closeBtn = null;
    this.renderedToggleSig = '';
  }
}
