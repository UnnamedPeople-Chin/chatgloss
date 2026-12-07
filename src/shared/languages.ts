export type ActiveTargetLang =
  | 'en'
  | 'id'
  | 'es'
  | 'pt'
  | 'ar'
  | 'zh-CN'
  | 'ja'
  | 'ko'
  | 'ru'
  | 'fr'
  | 'de'
  | 'tr'
  | 'vi'
  | 'th'
  | 'hi';

export type TargetLang = 'off' | ActiveTargetLang;

export interface TargetLanguageMeta {
  code: ActiveTargetLang;
  short: string;
  nativeName: string;
  englishName: string;
  aiDescription: string;
  rtl?: boolean;
}

export const SUPPORTED_TARGET_LANGUAGES: readonly TargetLanguageMeta[] = [
  { code: 'en', short: 'EN', nativeName: 'English', englishName: 'English', aiDescription: 'natural English' },
  { code: 'id', short: 'ID', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', aiDescription: 'natural Indonesian' },
  { code: 'es', short: 'ES', nativeName: 'Espa\u00f1ol', englishName: 'Spanish', aiDescription: 'natural Spanish' },
  { code: 'pt', short: 'PT', nativeName: 'Portugu\u00eas', englishName: 'Portuguese', aiDescription: 'natural Portuguese' },
  { code: 'ar', short: 'AR', nativeName: '\u0627\u0644\u0639\u0631\u0628\u064a\u0629', englishName: 'Arabic', aiDescription: 'natural Arabic', rtl: true },
  { code: 'zh-CN', short: 'ZH', nativeName: '\u7b80\u4f53\u4e2d\u6587', englishName: 'Simplified Chinese', aiDescription: 'natural Simplified Chinese' },
  { code: 'ja', short: 'JA', nativeName: '\u65e5\u672c\u8a9e', englishName: 'Japanese', aiDescription: 'natural Japanese' },
  { code: 'ko', short: 'KO', nativeName: '\ud55c\uad6d\uc5b4', englishName: 'Korean', aiDescription: 'natural Korean' },
  { code: 'ru', short: 'RU', nativeName: '\u0420\u0443\u0441\u0441\u043a\u0438\u0439', englishName: 'Russian', aiDescription: 'natural Russian' },
  { code: 'fr', short: 'FR', nativeName: 'Fran\u00e7ais', englishName: 'French', aiDescription: 'natural French' },
  { code: 'de', short: 'DE', nativeName: 'Deutsch', englishName: 'German', aiDescription: 'natural German' },
  { code: 'tr', short: 'TR', nativeName: 'T\u00fcrk\u00e7e', englishName: 'Turkish', aiDescription: 'natural Turkish' },
  { code: 'vi', short: 'VI', nativeName: 'Ti\u1ebfng Vi\u1ec7t', englishName: 'Vietnamese', aiDescription: 'natural Vietnamese' },
  { code: 'th', short: 'TH', nativeName: '\u0e44\u0e17\u0e22', englishName: 'Thai', aiDescription: 'natural Thai' },
  { code: 'hi', short: 'HI', nativeName: '\u0939\u093f\u0928\u094d\u0926\u0940', englishName: 'Hindi', aiDescription: 'natural Hindi' },
];

const BY_LOWER_CODE = new Map<string, TargetLanguageMeta>(
  SUPPORTED_TARGET_LANGUAGES.map((m) => [m.code.toLowerCase(), m]),
);

const CODE_ALIASES: Record<string, ActiveTargetLang> = {
  in: 'id',
  id: 'id',
  en: 'en',
  'en-us': 'en',
  'en-gb': 'en',
  es: 'es',
  pt: 'pt',
  'pt-br': 'pt',
  'pt-pt': 'pt',
  ar: 'ar',
  zh: 'zh-CN',
  'zh-cn': 'zh-CN',
  'zh-hans': 'zh-CN',
  'zh-tw': 'zh-CN',
  ja: 'ja',
  jp: 'ja',
  ko: 'ko',
  ru: 'ru',
  fr: 'fr',
  de: 'de',
  tr: 'tr',
  vi: 'vi',
  th: 'th',
  hi: 'hi',
};

export function isActiveTargetLang(raw: unknown): raw is ActiveTargetLang {
  if (typeof raw !== 'string') return false;
  return BY_LOWER_CODE.has(raw.trim().toLowerCase());
}

export function normalizeActiveTargetLang(
  raw: string | null | undefined,
  fallback: ActiveTargetLang = 'en',
): ActiveTargetLang {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.trim().toLowerCase();
  if (!clean) return fallback;
  const exact = BY_LOWER_CODE.get(clean);
  if (exact) return exact.code;
  const alias = CODE_ALIASES[clean];
  if (alias) return alias;
  const base = clean.split('-')[0] ?? '';
  return CODE_ALIASES[base] ?? BY_LOWER_CODE.get(base)?.code ?? fallback;
}

export function normalizeTargetLang(raw: string | null | undefined): TargetLang | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  if (!clean) return null;
  if (clean === 'off') return 'off';
  if (clean === 'zh' || clean === 'in' || clean.startsWith('zh-') || clean.startsWith('pt-') || clean.startsWith('en-')) {
    return normalizeActiveTargetLang(clean, 'en');
  }
  const exact = BY_LOWER_CODE.get(clean) ?? (CODE_ALIASES[clean] ? BY_LOWER_CODE.get(CODE_ALIASES[clean].toLowerCase()) : undefined);
  return exact ? exact.code : null;
}

export function normalizeLangBase(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  const clean = raw.trim().toLowerCase();
  if (!clean || clean === 'auto' || clean === 'und') return clean;
  if (clean === 'in' || clean.startsWith('in-')) return 'id';
  if (clean === 'zh' || clean.startsWith('zh-')) return 'zh';
  return clean.split('-')[0] ?? clean;
}

export function getTargetLangMeta(code: string): TargetLanguageMeta | undefined {
  const clean = code.trim().toLowerCase();
  return BY_LOWER_CODE.get(clean) ?? (CODE_ALIASES[clean] ? BY_LOWER_CODE.get(CODE_ALIASES[clean].toLowerCase()) : undefined);
}

export function getTargetLangShort(code: string): string {
  const meta = getTargetLangMeta(code);
  if (meta) return meta.short;
  const clean = code.trim();
  if (!clean) return 'EN';
  return (clean.split('-')[0] ?? clean).toUpperCase();
}

export function getTargetLangOptionLabel(code: string): string {
  const meta = getTargetLangMeta(code);
  if (!meta) return code.toUpperCase();
  return `${meta.nativeName} (${meta.short})`;
}

export function getTargetLangAiDescription(code: string): string {
  const meta = getTargetLangMeta(code);
  if (meta) return meta.aiDescription;
  if (code.trim().toLowerCase() === 'zh') return 'natural Chinese';
  return `natural ${code}`;
}

export function isRtlLanguage(code: string): boolean {
  return normalizeLangBase(code) === 'ar';
}

export function normalizeQuickLangs(
  raw: unknown,
  fallback: readonly [ActiveTargetLang, ActiveTargetLang] = ['en', 'id'],
): [ActiveTargetLang, ActiveTargetLang] {
  if (!Array.isArray(raw) || raw.length < 2) {
    return [fallback[0], fallback[1]];
  }
  const first = normalizeActiveTargetLang(typeof raw[0] === 'string' ? raw[0] : undefined, fallback[0]);
  let second = normalizeActiveTargetLang(typeof raw[1] === 'string' ? raw[1] : undefined, fallback[1]);
  if (second === first) {
    second = first === 'en' ? 'id' : 'en';
  }
  return [first, second];
}
