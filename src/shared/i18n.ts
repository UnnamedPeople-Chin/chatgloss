import { EN_MESSAGES, type I18nKey } from './locales/en';
import { ID_MESSAGES } from './locales/id';
import { WORLD_LOCALE_MESSAGES } from './locales/world';
import type { ResolvedUiLocale, UiLocale } from './types';

export type { I18nKey } from './locales/en';

export interface UiLocaleOption {
  value: UiLocale;
  label: string;
  rtl?: boolean;
}

export const UI_LOCALE_OPTIONS: readonly UiLocaleOption[] = [
  { value: 'en', label: 'English (Default)' },
  { value: 'auto', label: 'Auto (Browser)' },
  { value: 'id', label: 'Bahasa Indonesia' },
  { value: 'es', label: 'Espa\u00f1ol' },
  { value: 'pt', label: 'Portugu\u00eas (Brasil)' },
  { value: 'ar', label: '\u0627\u0644\u0639\u0631\u0628\u064a\u0629', rtl: true },
  { value: 'zh-CN', label: '\u7b80\u4f53\u4e2d\u6587' },
  { value: 'ja', label: '\u65e5\u672c\u8a9e' },
  { value: 'ru', label: '\u0420\u0443\u0441\u0441\u043a\u0438\u0439' },
];

const RESOLVED_LOCALE_SET = new Set<ResolvedUiLocale>([
  'en',
  'id',
  'es',
  'pt',
  'ar',
  'zh-CN',
  'ja',
  'ru',
]);

const LOCALE_BUNDLES: Record<ResolvedUiLocale, Record<I18nKey, string>> = {
  en: EN_MESSAGES,
  id: ID_MESSAGES,
  ...WORLD_LOCALE_MESSAGES,
};

let activeUiLocale: ResolvedUiLocale = 'en';

export function isUiLocale(raw: unknown): raw is UiLocale {
  if (raw === 'auto') return true;
  return typeof raw === 'string' && RESOLVED_LOCALE_SET.has(raw as ResolvedUiLocale);
}

export function resolveUiLocale(pref?: UiLocale, browserLang?: string): ResolvedUiLocale {
  if (pref && pref !== 'auto' && RESOLVED_LOCALE_SET.has(pref)) {
    return pref;
  }
  if (pref === 'auto') {
    const raw = (
      browserLang ??
      (typeof navigator !== 'undefined' ? navigator.language : '') ??
      ''
    )
      .trim()
      .toLowerCase();
    if (raw.startsWith('id') || raw.startsWith('in')) return 'id';
    if (raw.startsWith('es')) return 'es';
    if (raw.startsWith('pt')) return 'pt';
    if (raw.startsWith('ar')) return 'ar';
    if (raw.startsWith('zh')) return 'zh-CN';
    if (raw.startsWith('ja')) return 'ja';
    if (raw.startsWith('ru')) return 'ru';
  }
  return 'en';
}

export function setActiveUiLocale(locale: ResolvedUiLocale): void {
  activeUiLocale = RESOLVED_LOCALE_SET.has(locale) ? locale : 'en';
}

export function getActiveUiLocale(): ResolvedUiLocale {
  return activeUiLocale;
}

export function isRtlUiLocale(locale: ResolvedUiLocale = activeUiLocale): boolean {
  return locale === 'ar';
}

export function getUiLocaleBundle(locale: ResolvedUiLocale = activeUiLocale): Record<I18nKey, string> {
  return LOCALE_BUNDLES[locale] ?? EN_MESSAGES;
}

export function t(
  key: I18nKey,
  vars?: Record<string, string | number>,
  locale: ResolvedUiLocale = activeUiLocale,
): string {
  const bundle = getUiLocaleBundle(locale);
  const template = bundle[key] ?? EN_MESSAGES[key] ?? String(key);
  if (!vars) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (full, name: string) =>
    name in vars ? String(vars[name]) : full,
  );
}

export function applyDocumentI18n(
  root: ParentNode,
  locale: ResolvedUiLocale = activeUiLocale,
): void {
  if (typeof document !== 'undefined' && root === document && document.documentElement) {
    document.documentElement.lang = locale;
    document.documentElement.dir = isRtlUiLocale(locale) ? 'rtl' : 'ltr';
  }

  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-i18n]'))) {
    const key = el.getAttribute('data-i18n') as I18nKey | null;
    if (key && key in EN_MESSAGES) {
      el.textContent = t(key, undefined, locale);
    }
  }

  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-i18n-placeholder]'))) {
    const key = el.getAttribute('data-i18n-placeholder') as I18nKey | null;
    if (key && key in EN_MESSAGES) {
      el.setAttribute('placeholder', t(key, undefined, locale));
    }
  }

  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-i18n-title]'))) {
    const key = el.getAttribute('data-i18n-title') as I18nKey | null;
    if (key && key in EN_MESSAGES) {
      el.setAttribute('title', t(key, undefined, locale));
    }
  }

  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-i18n-aria]'))) {
    const key = el.getAttribute('data-i18n-aria') as I18nKey | null;
    if (key && key in EN_MESSAGES) {
      el.setAttribute('aria-label', t(key, undefined, locale));
    }
  }
}
