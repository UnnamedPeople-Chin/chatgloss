import { normalizeGlossarySource } from '../shared/glossary';
import { normalizeLangBase } from '../shared/languages';
import type { ActiveTargetLang, GlossaryEntry, SourceFilter } from '../shared/types';

const ARABIC_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const ARABIC_GLOBAL_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const NON_LATIN_LETTER_REGEX = /[\p{Script=Arabic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Thai}\p{Script=Hebrew}\p{Script=Greek}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Tamil}\p{Script=Georgian}\p{Script=Armenian}]/u;
const NON_LATIN_LETTER_GLOBAL_REGEX = /[\p{Script=Arabic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Thai}\p{Script=Hebrew}\p{Script=Greek}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Tamil}\p{Script=Georgian}\p{Script=Armenian}]/gu;
const HAN_GLOBAL_REGEX = /\p{Script=Han}/gu;
const HIRAGANA_KATAKANA_GLOBAL_REGEX = /[\p{Script=Hiragana}\p{Script=Katakana}]/gu;
const HANGUL_GLOBAL_REGEX = /\p{Script=Hangul}/gu;
const CYRILLIC_GLOBAL_REGEX = /\p{Script=Cyrillic}/gu;
const THAI_GLOBAL_REGEX = /\p{Script=Thai}/gu;
const ANY_LETTER_GLOBAL_REGEX = /\p{L}/gu;
const MATH_ALNUM_REGEX = /[\u{1D400}-\u{1D7FF}\u2102\u210A-\u2113\u2115\u2119-\u211D\u2124\u2128\u212C-\u2131\u2133-\u2134\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/gu;
const ARABIC_TATWEEL_REGEX = /\u0640+/g;
const SMALL_CAPS_TO_ASCII: Record<string, string> = {
  '\u1D00': 'a',
  '\u0299': 'b',
  '\u1D04': 'c',
  '\u1D05': 'd',
  '\u1D07': 'e',
  '\uA730': 'f',
  '\u0262': 'g',
  '\u029C': 'h',
  '\u026A': 'i',
  '\u1D0A': 'j',
  '\u1D0B': 'k',
  '\u029F': 'l',
  '\u1D0D': 'm',
  '\u0274': 'n',
  '\u1D0F': 'o',
  '\u1D18': 'p',
  '\uA7AF': 'q',
  '\u0280': 'r',
  '\uA731': 's',
  '\u1D1B': 't',
  '\u1D1C': 'u',
  '\u1D20': 'v',
  '\u1D21': 'w',
  '\u028F': 'y',
  '\u1D22': 'z',
};
const SMALL_CAPS_REGEX = /[\u1D00\u0299\u1D04\u1D05\u1D07\uA730\u0262\u029C\u026A\u1D0A\u1D0B\u029F\u1D0D\u0274\u1D0F\u1D18\uA7AF\u0280\uA731\u1D1B\u1D1C\u1D20\u1D21\u028F\u1D22]/g;
const ANY_LETTER_REGEX = /\p{L}/u;

// Tokens that should not be altered by translation or counted as prose words.
const URL_REGEX = /https?:\/\/[^\s<>()]+/gi;
// A ">" may come first because inline segments are sent as "<a1>/start ...</a1>".
const MENTION_REGEX = /(^|[\s(>])(@[a-zA-Z0-9_]{3,32})\b/g;
const HASHTAG_REGEX = /(^|[\s(|[>])(#[\p{Script=Latin}0-9_]{2,64})(?=$|[^\p{L}\p{N}_])/gu;
const COMMAND_REGEX = /(^|[\s>])(\/[a-zA-Z0-9_]{2,32}(?:@[a-zA-Z0-9_]{3,32})?)\b/g;
const INLINE_CODE_REGEX = /`[^`\n]+`/g;
// Scripts written without spaces are left out: in "请下载message.apk" only the Latin part is the name.
// "ini" and "bat" are left out as extensions because they are words ("coba.ini hasilnya").
const FILE_NAME_CHAR = '\\p{Script=Latin}\\p{Script=Cyrillic}\\p{Script=Greek}\\p{Script=Arabic}\\p{Script=Hebrew}\\p{N}_';
const FILE_NAME_REGEX = new RegExp(
  `(?<![${FILE_NAME_CHAR}./\\\\-])[${FILE_NAME_CHAR}](?:[${FILE_NAME_CHAR}.-]|\\([${FILE_NAME_CHAR}.-]*\\))*` +
    '\\.(?:txt|md|pdf|docx?|xlsx?|pptx?|csv|json|xml|ya?ml|zip|rar|7z|tar|gz|apk|apks|xapk|exe|msi|dmg|iso|js|ts|py|sh|html?|css|mp[34]|mkv|avi|mov|wav|flac|ogg|jpe?g|png|gif|webp|svg|psd|srt)' +
    `(?![${FILE_NAME_CHAR}])`,
  'giu',
);
// "sonnet 5.5" is a model, not a poem. Without a version these stay ordinary words.
const AI_MODEL_REGEX =
  /(?<![\p{L}\p{N}_])(?:(?:claude|sonnet|opus|haiku|gemini|gpt|grok|llama)[\s/-]?)+\d+(?:[./]\d+)*(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}_])fable \d+\.\d+(?![\p{L}\p{N}_])/giu;
const AI_PRODUCT_REGEX = /(?<![\p{L}\p{N}_])Antigravity(?![\p{L}\p{N}_])/gu;
const SCORE_OR_TIME_REGEX = /(?:\[\s*\d+\s*[-:]\s*\d+\s*\]|\b\d{1,2}[:.-]\d{1,2}\b)/g;
const FLAG_OR_TAG_EMOJI_REGEX =
  /\u{1F3F4}[\u{E0020}-\u{E007E}]+\u{E007F}|[\u{1F3F3}\u{1F3F4}]\uFE0F?\u200D\p{Extended_Pictographic}\uFE0F?|\p{Regional_Indicator}{2}|[\u{1F3F3}\u{1F3F4}]\uFE0F?|[\u{E0020}-\u{E007F}]+/gu;

/**
 * High-signal colloquial Indonesian words & particles that Google Translate often
 * misclassifies as Malay (ms), Javanese (jv), or Sundanese (su) and turns into
 * stiff formal Indonesian. Only applied when the message is pure Latin script and
 * targetLang === 'id'.
 */
const INDONESIAN_COLLOQUIAL_TOKENS = new Set([
  'gua', 'gue', 'gw', 'lu', 'lo', 'elu', 'elo', 'aku', 'kamu', 'kita',
  'bro', 'bang', 'mas', 'mbak', 'gan', 'cuy', 'cuk', 'cok', 'bre', 'brey',
  'wkwk', 'wkwkwk', 'wkwkwkwk', 'kwkwk', 'hehe', 'hahaha', 'anjir', 'anjay', 'bjir',
  'kek', 'kayak', 'kaya', 'kyk', 'gitu', 'gituu', 'gini', 'begini', 'begitu',
  'ntar', 'entar', 'nanti', 'skrg', 'sekarang', 'tadi', 'besok', 'kemarin',
  'pake', 'pakai', 'make', 'bikin', 'bikinin', 'bikinkan', 'nyimpen', 'pencet',
  'nggak', 'ngga', 'gak', 'ga', 'gk', 'engga', 'enggak', 'tidak', 'tdk', 'bukan',
  'yg', 'yang', 'dgn', 'dengan', 'utk', 'untuk', 'buat', 'dari', 'ke', 'di', 'dan', 'atau', 'tapi', 'tp',
  'bgt', 'banget', 'bgtu', 'sih', 'sihh', 'nih', 'nihh', 'dong', 'deh', 'kok', 'lah', 'kan', 'yak', 'yaak', 'iya', 'iyaa', 'iye',
  'kalo', 'kalau', 'kl', 'klo', 'misal', 'misalnya', 'soalnya', 'karena', 'karna', 'krn', 'biar', 'supaya', 'agar',
  'bisa', 'bs', 'gabisa', 'gbisa', 'boleh', 'bolehh', 'harus', 'wajib', 'perlu', 'mau', 'pengen', 'ingin',
  'aja', 'aje', 'saja', 'doang', 'cuma', 'cuman', 'hanya', 'malah', 'justru', 'padahal', 'tetep', 'tetap',
  'udh', 'udah', 'sudah', 'blm', 'belum', 'lagi', 'lg', 'masih', 'msh', 'emg', 'emang', 'memang',
  'dahlah', 'udahlah', 'bingung', 'penting', 'mepet', 'mirip', 'sama', 'beda', 'tiap', 'setiap', 'semua', 'banyak',
  'gimana', 'gmn', 'kenapa', 'knp', 'knapa', 'dimana', 'dmn', 'kapan', 'siapa', 'apa', 'apaa', 'mana',
  'mantep', 'mantepp', 'mantap', 'mantapp', 'oke', 'okeok', 'siap', 'sip', 'gas', 'gass', 'infoh', 'infohh',
  'cina', 'indo', 'indonesia', 'inggris', 'arab', 'bahasa', 'bahasanya', 'ubah', 'diubah', 'ketemu', 'temui',
  'sering', 'kadang', 'pokok', 'pokoknya', 'awal', 'terus', 'trs', 'trus', 'langsung', 'lgsg', 'coba', 'cobain',
  'rusak', 'ngerusak', 'timpa', 'timpaa', 'hilang', 'ilang', 'muncul', 'keluar', 'masuk', 'buka', 'tutup',
  'jangan', 'jgn', 'tolong', 'tlg', 'makasih', 'makasi', 'terima', 'kasih', 'maaf', 'sori',
  'guapake', 'metod', 'ketika', 'jugak', 'juga', 'nya', 'nyaa', 'tuh', 'tuhh', 'itu', 'ini', 'sini', 'situ', 'sana',
]);

// Words common in English that collide with Indonesian tokens should not trigger false positives alone.
const ENGLISH_COMMON_MARKERS = new Set([
  'the', 'this', 'that', 'with', 'from', 'have', 'has', 'had', 'will', 'would', 'should',
  'could', 'please', 'hello', 'thanks', 'update', 'version', 'new', 'option', 'help',
  'need', 'feature', 'fixed', 'download', 'official', 'channel', 'group', 'rules',
  'available', 'today', 'yesterday', 'tomorrow', 'match', 'goal', 'against', 'full',
]);

export function hasArabicScript(text: string): boolean {
  return ARABIC_REGEX.test(text);
}

export function hasNonLatinScript(text: string): boolean {
  return NON_LATIN_LETTER_REGEX.test(text);
}

export function stripArabicTatweel(text: string): string {
  return text.replace(ARABIC_TATWEEL_REGEX, '');
}

export function normalizeMathAlnum(text: string): string {
  return text
    .replace(MATH_ALNUM_REGEX, (ch) => ch.normalize('NFKC'))
    .replace(SMALL_CAPS_REGEX, (ch) => SMALL_CAPS_TO_ASCII[ch] ?? ch)
    .replace(ARABIC_TATWEEL_REGEX, '');
}

export function extractLinguisticCore(text: string): string {
  return normalizeMathAlnum(text)
    .replace(URL_REGEX, ' ')
    .replace(INLINE_CODE_REGEX, ' ')
    .replace(MENTION_REGEX, '$1 ')
    .replace(HASHTAG_REGEX, '$1 ')
    .replace(COMMAND_REGEX, '$1 ')
    .replace(SCORE_OR_TIME_REGEX, ' ')
    .replace(/[^\p{L}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Estimates whether a pure-Latin message is Indonesian (formal or casual slang).
 * Returns true when confident enough to skip translating to Indonesian.
 */
export function isLikelyIndonesianLatin(text: string): boolean {
  if (hasNonLatinScript(text)) return false;
  const core = extractLinguisticCore(text).toLowerCase();
  if (!core) return false;

  const words = core.split(/\s+/).filter((w) => w.length >= 2);
  if (words.length === 0) return false;

  let indoHits = 0;
  let enHits = 0;

  for (const rawWord of words) {
    // Strip common Indonesian suffixes (-nya, -kan, -lah, -kah) for stem matching.
    const word = rawWord.replace(/(nyaa?|lah|kah)$/, '');
    if (INDONESIAN_COLLOQUIAL_TOKENS.has(rawWord) || (word.length >= 2 && INDONESIAN_COLLOQUIAL_TOKENS.has(word))) {
      indoHits++;
    }
    if (ENGLISH_COMMON_MARKERS.has(rawWord)) {
      enHits++;
    }
  }

  // Strong Indonesian signal and clearly outweighs English markers.
  if (indoHits >= 2 && indoHits > enHits) return true;
  if (words.length <= 3 && indoHits >= 1 && enHits === 0) {
    // Single/short Indonesian slang phrases like "Nice infohh", "Okeok", "dahlah bingung".
    return true;
  }
  return false;
}

export interface FilterDecision {
  shouldTranslate: boolean;
  reason: 'ok' | 'empty' | 'non-linguistic' | 'script-mismatch' | 'already-indonesian';
}

export function shouldTranslateText(
  text: string,
  targetLang: ActiveTargetLang,
  sourceFilter: SourceFilter,
  antiIndoBakuGuard: boolean,
): FilterDecision {
  const trimmed = text.trim();
  if (!trimmed) {
    return { shouldTranslate: false, reason: 'empty' };
  }

  const core = extractLinguisticCore(trimmed);
  if (!core || !ANY_LETTER_REGEX.test(core)) {
    return { shouldTranslate: false, reason: 'non-linguistic' };
  }

  const nonLatin = hasNonLatinScript(core);
  if (!nonLatin && core.length < 2) {
    return { shouldTranslate: false, reason: 'non-linguistic' };
  }

  if (sourceFilter === 'ar' && !hasArabicScript(core)) {
    return { shouldTranslate: false, reason: 'script-mismatch' };
  }

  if (sourceFilter === 'non-latin' && !nonLatin) {
    return { shouldTranslate: false, reason: 'script-mismatch' };
  }

  // Pre-network anti-Indonesia-baku guard for pure-Latin Indonesian messages.
  if (targetLang === 'id' && antiIndoBakuGuard && !nonLatin && isLikelyIndonesianLatin(trimmed)) {
    return { shouldTranslate: false, reason: 'already-indonesian' };
  }

  return { shouldTranslate: true, reason: 'ok' };
}

const NON_LATIN_TARGET_BASES = new Set(['ar', 'zh', 'ja', 'ko', 'ru', 'th', 'hi']);

const NON_LATIN_CLASS = NON_LATIN_LETTER_REGEX.source.slice(1, -1);
const NON_LATIN_RUN_REGEX = new RegExp(
  `[${NON_LATIN_CLASS}](?:[${NON_LATIN_CLASS}\\p{M}\\p{N} ,'’"«»\\-–]*[${NON_LATIN_CLASS}\\p{M}])+`,
  'gu',
);

const UNSPACED_PHRASE_REGEX = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]{8,}/u;
const SPACED_PHRASE_REGEX = /\p{L}{2,}[\s,]+\p{L}{2,}/u;
const GREEK_SYMBOLS_REGEX = /^(?:\p{Script=Greek}{1,3}(?:\P{L}+|$))+$/u;

/**
 * Finds non-Latin phrases an engine copied through untouched. Google translates only the
 * dominant language, so the Russian half of an English post stays Russian. Greek symbols and
 * lone quoted words are meant to stay, and so is a lone word in a post already in the target language.
 */
export function findUntranslatedRuns(
  source: string,
  translated: string,
  targetLang: string,
  detectedLang: string,
): string[] {
  const targetBase = normalizeLangBase(targetLang);
  if (NON_LATIN_TARGET_BASES.has(targetBase ?? '')) return [];
  const alreadyTarget = normalizeLangBase(detectedLang) === targetBase;
  const runs = new Set<string>();
  for (const match of translated.matchAll(NON_LATIN_RUN_REGEX)) {
    const run = match[0];
    if (!source.includes(run) || GREEK_SYMBOLS_REGEX.test(run)) continue;
    if (!SPACED_PHRASE_REGEX.test(run) && !UNSPACED_PHRASE_REGEX.test(run)) {
      const quoted =
        /["'«„“‘「『]$/.test(translated.slice(0, match.index)) &&
        /^["'»“”’」』]/.test(translated.slice(match.index + run.length));
      if (alreadyTarget || quoted) continue;
    }
    runs.add(run);
  }
  return [...runs];
}

export function replaceUntranslatedRuns(translated: string, replacements: Map<string, string>): string {
  return translated.replace(NON_LATIN_RUN_REGEX, (run, offset: number) => {
    const value = replacements.get(run);
    if (value === undefined) return run;
    const before = /[\p{L}\p{N}]$/u.test(translated.slice(0, offset)) && /^[\p{L}\p{N}]/u.test(value) ? ' ' : '';
    const after = /^[\p{L}\p{N}]/u.test(translated.slice(offset + run.length)) && /[\p{L}\p{N}]$/u.test(value) ? ' ' : '';
    return `${before}${value}${after}`;
  });
}

function normalizeForComparison(text: string): string {
  return normalizeMathAlnum(text)
    .toLowerCase()
    .replace(/[\p{P}\p{S}\s]+/gu, ' ')
    .trim();
}

/**
 * Post-translation safety check. Rejects replacing the original text when the
 * provider detects the same target language, when Malay/Javanese/Sundanese was
 * misdetected on Indonesian slang, or when the translation is identical to original.
 */
export function shouldApplyTranslation(
  originalText: string,
  translatedText: string,
  detectedSourceLang: string,
  targetLang: ActiveTargetLang,
  antiIndoBakuGuard: boolean,
): boolean {
  const cleanTranslated = translatedText.trim();
  if (!cleanTranslated) return false;

  const normOrig = normalizeForComparison(originalText);
  const normTrans = normalizeForComparison(cleanTranslated);
  if (!normTrans || normOrig === normTrans) return false;

  const detectedBase = normalizeLangBase(detectedSourceLang);
  const targetBase = normalizeLangBase(targetLang);
  if (
    detectedBase &&
    targetBase &&
    detectedBase === targetBase &&
    (NON_LATIN_TARGET_BASES.has(targetBase) || !hasNonLatinScript(originalText))
  ) {
    return false;
  }

  const detected = detectedSourceLang.toLowerCase().split('-')[0] ?? '';
  if (targetLang === 'id' && antiIndoBakuGuard && !hasNonLatinScript(originalText)) {
    // Google Translate frequently labels casual Indonesian slang as Malay (ms),
    // Javanese (jv), or Sundanese (su) and rewrites it to formal Indonesian.
    if (detected === 'ms' || detected === 'jv' || detected === 'su') {
      return false;
    }
    if (isLikelyIndonesianLatin(originalText)) {
      return false;
    }
  }

  return true;
}

export interface ProtectedTextResult {
  maskedText: string;
  tokens: string[];
}

function escapeRegexLiteral(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildGlossaryPattern(normSource: string): RegExp {
  const chars = Array.from(normSource);
  let patternBody = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    if (ch === ' ') {
      patternBody += '\\s+';
      continue;
    }
    patternBody += escapeRegexLiteral(ch);
    if (ARABIC_REGEX.test(ch) && i + 1 < chars.length && chars[i + 1] !== ' ') {
      patternBody += '\\u0640*';
    }
  }
  const flags = hasNonLatinScript(normSource) ? 'gu' : 'giu';
  return new RegExp(`(?<![\\p{L}\\p{N}_])(${patternBody})(?![\\p{L}\\p{N}_])`, flags);
}

/**
 * Masks URLs, file names, AI model names, @mentions, #hashtags, /commands, inline code, flag emojis / Unicode tag
 * sequences, and active glossary entries before sending to external translation engines
 * so protected/custom tokens never get mangled.
 */
export function protectTokens(text: string, glossary?: GlossaryEntry[]): ProtectedTextResult {
  const tokens: string[] = [];
  const stash = (token: string): string => {
    const idx = tokens.length;
    tokens.push(token);
    return `[[TG${idx}]]`;
  };

  let masked = text;
  masked = masked.replace(INLINE_CODE_REGEX, (m) => stash(m));
  masked = masked.replace(URL_REGEX, (m) => stash(m));
  const glossarySources = new Set((glossary ?? []).map((e) => normalizeGlossarySource(e.source).toLowerCase()));
  masked = masked.replace(FILE_NAME_REGEX, (m) => (glossarySources.has(m.toLowerCase()) ? m : stash(m)));
  masked = masked.replace(MENTION_REGEX, (_full, lead: string, handle: string) => `${lead}${stash(handle)}`);
  masked = masked.replace(HASHTAG_REGEX, (_full, lead: string, tag: string) => `${lead}${stash(tag)}`);
  masked = masked.replace(COMMAND_REGEX, (_full, lead: string, cmd: string) => `${lead}${stash(cmd)}`);
  masked = masked.replace(FLAG_OR_TAG_EMOJI_REGEX, (m) => stash(m));

  if (glossary && glossary.length > 0) {
    const activeEntries = [...glossary]
      .filter((e) => e && e.enabled !== false && normalizeGlossarySource(e.source).length > 0)
      .sort(
        (a, b) => normalizeGlossarySource(b.source).length - normalizeGlossarySource(a.source).length,
      );

    for (const entry of activeEntries) {
      const normSource = normalizeGlossarySource(entry.source);
      const pattern = buildGlossaryPattern(normSource);
      const spans = masked.split(/(\[\[TG\d+\]\])/g);
      for (let i = 0; i < spans.length; i += 2) {
        const span = spans[i];
        if (!span) continue;
        spans[i] = span.replace(pattern, (matched) => {
          const replacement =
            entry.mode === 'protect' || !entry.target.trim()
              ? matched
              : entry.target.trim();
          return stash(replacement);
        });
      }
      masked = spans.join('');
    }
  }
  // After the glossary, so an entry for "sonnet" still wins.
  masked = masked.replace(AI_MODEL_REGEX, (m) => stash(m)).replace(AI_PRODUCT_REGEX, (m) => stash(m));

  return { maskedText: masked, tokens };
}

export function restoreTokens(text: string, tokens: string[]): string {
  if (tokens.length === 0) return text;
  return text.replace(/[\[［【]{2}\s*TG\s*(\d+)\s*[\]］】]{2}/gi, (full, idxStr: string) => {
    const idx = Number(idxStr);
    return tokens[idx] ?? full;
  });
}

export interface ForeignScriptAnalysis {
  totalLetters: number;
  nonLatinLetters: number;
  arabicLetters: number;
  nonLatinMessages: number;
  ratio: number;
  shouldOffer: boolean;
  dominantLabel: string;
}

export function analyzeForeignScriptRatio(texts: string[]): ForeignScriptAnalysis {
  let totalLetters = 0;
  let nonLatinLetters = 0;
  let arabicLetters = 0;
  let nonLatinMessages = 0;
  let inspected = 0;

  for (const raw of texts) {
    if (inspected >= 12) break;
    const core = extractLinguisticCore(raw);
    if (!core) continue;
    const letters = core.match(ANY_LETTER_GLOBAL_REGEX)?.length ?? 0;
    if (letters === 0) continue;

    inspected++;
    totalLetters += letters;
    const nonLatin = core.match(NON_LATIN_LETTER_GLOBAL_REGEX)?.length ?? 0;
    const arabic = core.match(ARABIC_GLOBAL_REGEX)?.length ?? 0;
    nonLatinLetters += nonLatin;
    arabicLetters += arabic;
    if (nonLatin >= 2) {
      nonLatinMessages++;
    }
  }

  const ratio = totalLetters > 0 ? nonLatinLetters / totalLetters : 0;
  const shouldOffer =
    totalLetters >= 12 &&
    (nonLatinMessages >= 2 || nonLatinLetters >= 18) &&
    ratio > 0.6;
  const dominantLabel =
    arabicLetters / Math.max(1, nonLatinLetters) >= 0.5
      ? 'Teks Arab terdeteksi'
      : 'Bahasa asing terdeteksi';

  return {
    totalLetters,
    nonLatinLetters,
    arabicLetters,
    nonLatinMessages,
    ratio,
    shouldOffer,
    dominantLabel,
  };
}

export function detectDominantOutputLangFromTexts(texts: string[]): string | null {
  let arabic = 0;
  let han = 0;
  let jaKana = 0;
  let hangul = 0;
  let cyrillic = 0;
  let thai = 0;

  for (const raw of texts.slice(0, 20)) {
    const core = extractLinguisticCore(raw);
    if (!core) continue;
    arabic += core.match(ARABIC_GLOBAL_REGEX)?.length ?? 0;
    han += core.match(HAN_GLOBAL_REGEX)?.length ?? 0;
    jaKana += core.match(HIRAGANA_KATAKANA_GLOBAL_REGEX)?.length ?? 0;
    hangul += core.match(HANGUL_GLOBAL_REGEX)?.length ?? 0;
    cyrillic += core.match(CYRILLIC_GLOBAL_REGEX)?.length ?? 0;
    thai += core.match(THAI_GLOBAL_REGEX)?.length ?? 0;
  }

  const jaTotal = jaKana >= 2 ? jaKana + han : 0;
  const candidates: Array<[string, number]> = [
    ['ar', arabic],
    ['ja', jaTotal],
    ['zh-CN', jaKana >= 2 ? 0 : han],
    ['ko', hangul],
    ['ru', cyrillic],
    ['th', thai],
  ];

  candidates.sort((a, b) => b[1] - a[1]);
  const top = candidates[0];
  return top && top[1] >= 4 ? top[0] : null;
}
