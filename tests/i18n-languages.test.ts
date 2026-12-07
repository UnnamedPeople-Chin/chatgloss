import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cloneSanitizedOriginal, extractCleanMessageText } from '../src/content/adapters/sanitize';
import { TelegramWebAAdapter } from '../src/content/adapters/telegram-web-a';
import { shouldApplyTranslation } from '../src/content/filter';
import { renderTranslatedState, restoreAllMessages, type TranslatedRecord } from '../src/content/replacer';
import { collectTranslatableSegments, applyTranslatedSegmentValue } from '../src/content/segments';
import {
  UI_LOCALE_OPTIONS,
  applyDocumentI18n,
  getUiLocaleBundle,
  resolveUiLocale,
  setActiveUiLocale,
} from '../src/shared/i18n';
import {
  SUPPORTED_TARGET_LANGUAGES,
  isActiveTargetLang,
  isRtlLanguage,
  normalizeActiveTargetLang,
  normalizeQuickLangs,
  normalizeTargetLang,
} from '../src/shared/languages';
import { EN_MESSAGES, type I18nKey } from '../src/shared/locales/en';
import type { ResolvedUiLocale } from '../src/shared/types';

const UI_LOCALES: readonly ResolvedUiLocale[] = ['en', 'id', 'es', 'pt', 'ar', 'zh-CN', 'ja', 'ru'];
const WEBEXT_LOCALE_DIRS = ['en', 'id', 'es', 'pt_BR', 'ar', 'zh_CN', 'ja', 'ru'] as const;

describe('global target language catalog & helpers', () => {
  it('exposes all 15 supported target languages and normalizes aliases accurately', () => {
    expect(SUPPORTED_TARGET_LANGUAGES).toHaveLength(15);
    const codes = SUPPORTED_TARGET_LANGUAGES.map((m) => m.code);
    expect(codes).toEqual([
      'en',
      'id',
      'es',
      'pt',
      'ar',
      'zh-CN',
      'ja',
      'ko',
      'ru',
      'fr',
      'de',
      'tr',
      'vi',
      'th',
      'hi',
    ]);

    expect(isActiveTargetLang('zh-CN')).toBe(true);
    expect(isActiveTargetLang('ko')).toBe(true);
    expect(isActiveTargetLang('xx')).toBe(false);

    expect(normalizeActiveTargetLang('in')).toBe('id');
    expect(normalizeActiveTargetLang('zh-TW')).toBe('zh-CN');
    expect(normalizeActiveTargetLang('pt-BR')).toBe('pt');
    expect(normalizeActiveTargetLang('jp')).toBe('ja');
    expect(normalizeTargetLang('off')).toBe('off');
    expect(normalizeTargetLang('ko')).toBe('ko');
    expect(normalizeTargetLang('invalid-lang')).toBeNull();

    expect(isRtlLanguage('ar')).toBe(true);
    expect(isRtlLanguage('en')).toBe(false);
    expect(normalizeQuickLangs(['ja', 'ja'])).toEqual(['ja', 'en']);
    expect(normalizeQuickLangs(['en', 'en'])).toEqual(['en', 'id']);
    expect(normalizeQuickLangs(['ko', 'tr'])).toEqual(['ko', 'tr']);
  });
});

describe('UI locale bundles & WebExtension _locales parity', () => {
  beforeEach(() => {
    setActiveUiLocale('en');
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
  });

  afterEach(() => {
    setActiveUiLocale('en');
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    restoreAllMessages(document);
  });

  it('has 100% key and interpolation-var parity across all 8 UI locales with zero em dashes', () => {
    expect(UI_LOCALE_OPTIONS.some((o) => o.value === 'auto')).toBe(true);
    const expectedKeys = Object.keys(EN_MESSAGES) as I18nKey[];
    const extractVars = (str: string) => Array.from(str.matchAll(/\{([a-zA-Z0-9_]+)\}/g), (m) => m[1]).sort();

    for (const locale of UI_LOCALES) {
      const bundle = getUiLocaleBundle(locale);
      const keys = Object.keys(bundle) as I18nKey[];
      expect(keys.sort()).toEqual([...expectedKeys].sort());

      for (const key of expectedKeys) {
        const val = bundle[key];
        expect(typeof val).toBe('string');
        expect(val.trim().length).toBeGreaterThan(0);
        expect(val).not.toContain('\u2014');
        expect(extractVars(val)).toEqual(extractVars(EN_MESSAGES[key]));
      }
    }
  });

  it('ships valid assets/_locales messages.json files for all 8 extension UI locales', () => {
    const requiredKeys = [
      'extName',
      'extShortName',
      'extDescription',
      'cmdCycleLanguage',
      'cmdTranslateInput',
    ];

    for (const dir of WEBEXT_LOCALE_DIRS) {
      const raw = readFileSync(resolve('assets', '_locales', dir, 'messages.json'), 'utf8');
      expect(raw).not.toContain('\u2014');
      const parsed = JSON.parse(raw) as Record<string, { message?: string }>;
      for (const key of requiredKeys) {
        expect(parsed[key]?.message?.trim().length).toBeGreaterThan(0);
      }
      expect(parsed.extDescription!.message!.length).toBeLessThanOrEqual(132);
    }
  });

  it('resolves explicit and auto browser locales and mirrors RTL HTML direction for Arabic', () => {
    expect(resolveUiLocale('en', 'id-ID')).toBe('en');
    expect(resolveUiLocale('auto', 'id-ID')).toBe('id');
    expect(resolveUiLocale('auto', 'in')).toBe('id');
    expect(resolveUiLocale('auto', 'pt-BR')).toBe('pt');
    expect(resolveUiLocale('auto', 'zh-TW')).toBe('zh-CN');
    expect(resolveUiLocale('auto', 'ar-SA')).toBe('ar');
    expect(resolveUiLocale('auto', 'sv-SE')).toBe('en');

    document.body.innerHTML = '<h1 data-i18n="opt_page_title">ChatGloss Settings</h1>';
    applyDocumentI18n(document, 'ar');
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.querySelector('h1')?.textContent).toBe(getUiLocaleBundle('ar').opt_page_title);
  });
});

describe('multi-script same-language guard & RTL rendering', () => {
  it('skips same-language rewrites across all scripts while keeping mixed-script translations alive', () => {
    expect(shouldApplyTranslation('Hola a todos', 'Hola amigos', 'es', 'es', true)).toBe(false);
    expect(shouldApplyTranslation('Bonjour tout le monde', 'Salut tout le monde', 'fr', 'fr', true)).toBe(false);
    expect(shouldApplyTranslation('مرحبا بالجميع', 'أهلا بالجميع', 'ar', 'ar', true)).toBe(false);
    expect(shouldApplyTranslation('今日はいい天気ですね', '今日は良い天気ですね', 'ja', 'ja', true)).toBe(false);
    expect(shouldApplyTranslation('今天天气真好', '今天气候真好', 'zh-CN', 'zh-CN', true)).toBe(false);
    expect(shouldApplyTranslation('Привет всем', 'Здравствуйте всем', 'ru', 'ru', true)).toBe(false);

    expect(
      shouldApplyTranslation(
        'Photo, #المباراة_القادمة LaLiga',
        'Photo, #Next_Match LaLiga',
        'en',
        'en',
        true,
      ),
    ).toBe(true);
    expect(shouldApplyTranslation('هدف أول جميل', 'First great goal', 'ar', 'en', true)).toBe(true);
  });

  it('sets dir="rtl" when translating into Arabic and dir="ltr" when translating into English', () => {
    document.body.innerHTML = `
      <div class="Message message-list-item" data-message-id="9001">
        <div class="content-inner">
          <div class="text-content clearfix with-meta" dir="auto">Good goal tonight!<span class="MessageMeta">21:00</span></div>
        </div>
      </div>
    `;
    const adapter = new TelegramWebAAdapter();
    const msg = adapter.findMessages(document)[0]!;
    const segs = collectTranslatableSegments(msg.textContainer, msg.preserveMetaSelector);
    segs[0]!.translatedValue = applyTranslatedSegmentValue(segs[0]!, 'هدف رائع الليلة!');

    const rtlRecord: TranslatedRecord = {
      message: msg,
      hash: 'rtl-1',
      targetLang: 'ar',
      translatedText: 'هدف رائع الليلة!',
      detectedSourceLang: 'en',
      displayMode: 'replace',
      peekingOriginal: false,
      segments: segs,
      originalFragment: cloneSanitizedOriginal(msg.textContainer, msg.preserveMetaSelector),
      originalPlainText: extractCleanMessageText(msg.textContainer, msg.preserveMetaSelector),
    };

    renderTranslatedState(rtlRecord, {
      onAttachHoverTrigger: () => {},
      onTogglePeekOriginal: () => {},
    });
    expect(msg.textContainer.getAttribute('dir')).toBe('rtl');

    restoreAllMessages(document);
    const segsEn = collectTranslatableSegments(msg.textContainer, msg.preserveMetaSelector);
    segsEn[0]!.translatedValue = applyTranslatedSegmentValue(segsEn[0]!, 'Great goal tonight!');
    const ltrRecord: TranslatedRecord = {
      ...rtlRecord,
      hash: 'ltr-1',
      targetLang: 'en',
      segments: segsEn,
    };
    renderTranslatedState(ltrRecord, {
      onAttachHoverTrigger: () => {},
      onTogglePeekOriginal: () => {},
    });
    expect(msg.textContainer.getAttribute('dir')).toBe('ltr');
  });
});
