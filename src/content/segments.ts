import { extractLinguisticCore, hasNonLatinScript, normalizeMathAlnum, stripArabicTatweel } from './filter';
import { isExcludedElement } from './adapters/sanitize';

export type UnicodeFontStyle =
  | 'bold'
  | 'italic'
  | 'bold-italic'
  | 'sans'
  | 'sans-bold'
  | 'sans-italic'
  | 'sans-bold-italic'
  | 'mono'
  | 'script'
  | 'bold-script'
  | 'fraktur'
  | 'bold-fraktur'
  | 'double-struck'
  | 'fullwidth'
  | 'small-caps';

export interface TextSegment {
  node: Text;
  originalValue: string;
  prefix: string;
  core: string;
  suffix: string;
  translatedValue?: string;
  unicodeFont?: UnicodeFontStyle;
  hashtagMode?: 'underscore' | 'plain';
}

interface UnicodeStyleSpec {
  style: UnicodeFontStyle;
  upperStart: number;
  lowerStart: number;
  digitStart?: number;
  exceptions?: Record<string, string>;
}

const UNICODE_STYLE_SPECS: UnicodeStyleSpec[] = [
  { style: 'bold', upperStart: 0x1d400, lowerStart: 0x1d41a, digitStart: 0x1d7ce },
  {
    style: 'italic',
    upperStart: 0x1d434,
    lowerStart: 0x1d44e,
    exceptions: { h: '\u210E' },
  },
  { style: 'bold-italic', upperStart: 0x1d468, lowerStart: 0x1d482 },
  {
    style: 'script',
    upperStart: 0x1d49c,
    lowerStart: 0x1d4b6,
    exceptions: {
      B: '\u212C',
      E: '\u2130',
      F: '\u2131',
      H: '\u210B',
      I: '\u2110',
      L: '\u2112',
      M: '\u2133',
      R: '\u211B',
      e: '\u212F',
      g: '\u210A',
      o: '\u2134',
    },
  },
  { style: 'bold-script', upperStart: 0x1d4d0, lowerStart: 0x1d4ea },
  {
    style: 'fraktur',
    upperStart: 0x1d504,
    lowerStart: 0x1d51e,
    exceptions: {
      C: '\u212D',
      H: '\u210C',
      I: '\u2111',
      R: '\u211C',
      Z: '\u2128',
    },
  },
  {
    style: 'double-struck',
    upperStart: 0x1d538,
    lowerStart: 0x1d552,
    digitStart: 0x1d7d8,
    exceptions: {
      C: '\u2102',
      H: '\u210D',
      N: '\u2115',
      P: '\u2119',
      Q: '\u211A',
      R: '\u211D',
      Z: '\u2124',
    },
  },
  { style: 'bold-fraktur', upperStart: 0x1d56c, lowerStart: 0x1d586 },
  { style: 'sans', upperStart: 0x1d5a0, lowerStart: 0x1d5ba, digitStart: 0x1d7e2 },
  { style: 'sans-bold', upperStart: 0x1d5d4, lowerStart: 0x1d5ee, digitStart: 0x1d7ec },
  { style: 'sans-italic', upperStart: 0x1d608, lowerStart: 0x1d622 },
  { style: 'sans-bold-italic', upperStart: 0x1d63c, lowerStart: 0x1d656 },
  { style: 'mono', upperStart: 0x1d670, lowerStart: 0x1d68a, digitStart: 0x1d7f6 },
  { style: 'fullwidth', upperStart: 0xff21, lowerStart: 0xff41, digitStart: 0xff10 },
];

const SMALL_CAPS_LOWER_MAP: Record<string, string> = {
  a: '\u1D00',
  b: '\u0299',
  c: '\u1D04',
  d: '\u1D05',
  e: '\u1D07',
  f: '\uA730',
  g: '\u0262',
  h: '\u029C',
  i: '\u026A',
  j: '\u1D0A',
  k: '\u1D0B',
  l: '\u029F',
  m: '\u1D0D',
  n: '\u0274',
  o: '\u1D0F',
  p: '\u1D18',
  q: '\uA7AF',
  r: '\u0280',
  s: '\uA731',
  t: '\u1D1B',
  u: '\u1D1C',
  v: '\u1D20',
  w: '\u1D21',
  x: 'x',
  y: '\u028F',
  z: '\u1D22',
};

const SPEC_BY_STYLE = new Map<UnicodeFontStyle, UnicodeStyleSpec>();
const CODEPOINT_TO_STYLE = new Map<number, UnicodeFontStyle>();

for (const spec of UNICODE_STYLE_SPECS) {
  SPEC_BY_STYLE.set(spec.style, spec);
  for (let i = 0; i < 26; i++) {
    const upperChar = String.fromCharCode(65 + i);
    const lowerChar = String.fromCharCode(97 + i);
    const upperCp = spec.exceptions?.[upperChar]?.codePointAt(0) ?? spec.upperStart + i;
    const lowerCp = spec.exceptions?.[lowerChar]?.codePointAt(0) ?? spec.lowerStart + i;
    CODEPOINT_TO_STYLE.set(upperCp, spec.style);
    CODEPOINT_TO_STYLE.set(lowerCp, spec.style);
  }
}

for (const [ascii, glyph] of Object.entries(SMALL_CAPS_LOWER_MAP)) {
  if (glyph !== ascii) {
    const cp = glyph.codePointAt(0);
    if (cp !== undefined) {
      CODEPOINT_TO_STYLE.set(cp, 'small-caps');
    }
  }
}

const MATH_ALNUM_TEST_RE =
  /[\u{1D400}-\u{1D7FF}\u2102\u210A-\u2113\u2115\u2119-\u211D\u2124\u2128\u212C-\u2131\u2133-\u2134\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A\u1D00\u0299\u1D04\u1D05\u1D07\uA730\u0262\u029C\u026A\u1D0A\u1D0B\u029F\u1D0D\u0274\u1D0F\u1D18\uA7AF\u0280\uA731\u1D1B\u1D1C\u1D20\u1D21\u028F\u1D22]/u;
const LEADING_AFFIX_RE = /^([\s•·|\])}>:\-–—★]+)/;
const TRAILING_AFFIX_RE = /([\s\[({<|•·★]+)$/;
const ANY_LETTER_RE = /\p{L}/u;
const NON_TRANSLATABLE_ELEMENT_RE =
  'custom-emoji-element, .custom-emoji, .emoji, .emoji-image, .reply-icon, .tgico, .embedded-option-icon, .in-text-icon, .code-header, .code-title, .code-header-name, .code-header-button, svg, canvas, video, audio';
const PURE_TOKEN_LINK_RE =
  /^(?:https?:\/\/\S+|@[a-zA-Z0-9_]{2,64}|#[\p{Script=Latin}0-9_]+|\/[a-zA-Z0-9_]+(?:@[a-zA-Z0-9_]+)?)$/iu;
const STANDALONE_NON_LATIN_HASHTAG_RE = /^#([\p{L}\p{N}_]+)(\s*[:.,!?؛،]*)$/u;
const INLINE_NON_LATIN_HASHTAG_RE = /#([\p{L}\p{N}_]+)/gu;
const CODE_SINGLE_TOKEN_PUNCT_RE = /[._/\\:=<>(){}[\]$`~^|&;+-]/;
const CODE_MULTI_OP_RE = /=>|===|!==|&&|\|\||::|->|<\/|\/>|\$\{|\(\);|;$/;
const CODE_START_KEYWORD_RE =
  /^(?:(?:const|let|var|function|def|SELECT|npm|npx|yarn|pnpm|git|docker|curl|sudo|pip|python|node)\s+|import\s+.+\s+from\s+|export\s+(?:default|const|let|var|function|class|type|interface)\s+|class\s+[A-Z]\w*\s*[{<]|return\s+[^a-zA-Z]*[\w({['"`].*;)/;
const INLINE_FLOW_TAGS = new Set(['U', 'B', 'STRONG', 'I', 'EM', 'S', 'DEL', 'CODE', 'SPAN', 'A']);

function isLikelyCodeSnippet(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (hasNonLatinScript(trimmed)) return false;

  if (!/\s/.test(trimmed)) {
    const stripped = trimmed.replace(/[.,!?:;]+$/, '');
    if (!stripped) return false;
    return (
      CODE_SINGLE_TOKEN_PUNCT_RE.test(stripped) ||
      /[a-z][A-Z]/.test(stripped) ||
      (/^[A-Z0-9_]{3,}$/.test(stripped) && /[_0-9]/.test(stripped))
    );
  }

  if (CODE_MULTI_OP_RE.test(trimmed) || (trimmed.includes('{') && trimmed.includes('}'))) {
    return true;
  }
  return CODE_START_KEYWORD_RE.test(trimmed);
}

function readCodeTextExcludingHeaders(el: Element): string {
  const parts: string[] = [];
  function collect(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.nodeValue ?? '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const childEl = node as Element;
    if (childEl.matches('.code-header, .code-title, .code-header-name, .code-header-button')) {
      return;
    }
    if (childEl.tagName === 'BR') {
      parts.push('\n');
      return;
    }
    for (let i = 0; i < childEl.childNodes.length; i++) {
      const child = childEl.childNodes[i];
      if (child) collect(child);
    }
  }
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = el.childNodes[i];
    if (child) collect(child);
  }
  return parts.join('');
}

function isNonTranslatableCodeElement(el: Element): boolean {
  if (el.tagName !== 'CODE' && el.tagName !== 'PRE') return false;
  const text = readCodeTextExcludingHeaders(el);
  if (hasNonLatinScript(text)) return false;

  if (
    el.tagName === 'PRE' &&
    (el.querySelector('.code-header-name, .code-title')?.textContent?.trim() ||
      /\blanguage-/.test(el.className))
  ) {
    return true;
  }
  return isLikelyCodeSnippet(text);
}

function detectDominantUnicodeFont(text: string): UnicodeFontStyle | undefined {
  if (!MATH_ALNUM_TEST_RE.test(text)) return undefined;
  let totalLetters = 0;
  const counts = new Map<UnicodeFontStyle, number>();

  for (const ch of text) {
    if (!ANY_LETTER_RE.test(ch)) continue;
    totalLetters++;
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    const style = CODEPOINT_TO_STYLE.get(cp);
    if (style) {
      counts.set(style, (counts.get(style) ?? 0) + 1);
    }
  }

  if (totalLetters === 0) return undefined;
  for (const [style, count] of counts.entries()) {
    if (count / totalLetters >= 0.6) {
      return style;
    }
  }
  return undefined;
}

export function applyUnicodeFontStyle(text: string, style: UnicodeFontStyle): string {
  if (style === 'small-caps') {
    let out = '';
    for (const ch of text) {
      out += SMALL_CAPS_LOWER_MAP[ch] ?? ch;
    }
    return out;
  }

  const spec = SPEC_BY_STYLE.get(style);
  if (!spec) return text;

  let out = '';
  for (const ch of text) {
    const exception = spec.exceptions?.[ch];
    if (exception) {
      out += exception;
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      out += String.fromCodePoint(spec.upperStart + (code - 65));
    } else if (code >= 97 && code <= 122) {
      out += String.fromCodePoint(spec.lowerStart + (code - 97));
    } else if (spec.digitStart !== undefined && code >= 48 && code <= 57) {
      out += String.fromCodePoint(spec.digitStart + (code - 48));
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Separates leading/trailing whitespace and unmatched wrapper punctuation
 * around custom emojis (e.g. `"] Leeds 2-1 Ipswich ["`) from the translatable core.
 */
export function splitWrapperAffixes(raw: string): { prefix: string; core: string; suffix: string } {
  let rest = raw;
  let prefix = '';
  let suffix = '';

  const leadMatch = rest.match(LEADING_AFFIX_RE);
  if (leadMatch?.[1]) {
    prefix = leadMatch[1];
    rest = rest.slice(prefix.length);
  }

  const trailMatch = rest.match(TRAILING_AFFIX_RE);
  if (trailMatch?.[1]) {
    suffix = trailMatch[1];
    rest = rest.slice(0, rest.length - suffix.length);
  }

  return { prefix, core: rest, suffix };
}

function isPureTokenAnchor(el: Element): boolean {
  if (el.tagName !== 'A') return false;
  const text = (el.textContent ?? '').trim();
  return PURE_TOKEN_LINK_RE.test(text);
}

/**
 * Walks `container` and collects only live `#text` nodes eligible for
 * in-place translation, leaving custom emojis, Apple emojis, metadata,
 * embeds, reactions, code blocks, and token links untouched.
 */
export function collectTranslatableSegments(
  container: HTMLElement,
  extraExcludedSelector?: string,
): TextSegment[] {
  const segments: TextSegment[] = [];

  function walk(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      const originalValue = textNode.nodeValue ?? '';
      if (!originalValue.trim()) return;

      let { prefix, core: rawCore, suffix } = splitWrapperAffixes(originalValue);
      if (!rawCore || !ANY_LETTER_RE.test(rawCore)) return;

      let hashtagMode: 'underscore' | 'plain' | undefined;
      let workingCore = rawCore;
      const standaloneTag = rawCore.match(STANDALONE_NON_LATIN_HASHTAG_RE);
      if (standaloneTag?.[1] && hasNonLatinScript(standaloneTag[1])) {
        const tagBody = standaloneTag[1];
        const trailingPunct = standaloneTag[2] ?? '';
        prefix = `${prefix}#`;
        suffix = `${trailingPunct}${suffix}`;
        hashtagMode = tagBody.includes('_') ? 'underscore' : 'plain';
        workingCore = tagBody.replace(/_+/g, ' ').trim();
      } else {
        workingCore = rawCore.replace(INLINE_NON_LATIN_HASHTAG_RE, (full, body: string) =>
          hasNonLatinScript(body) ? `#${body.replace(/_+/g, ' ').trim()}` : full,
        );
      }
      workingCore = stripArabicTatweel(workingCore);
      if (!workingCore || !ANY_LETTER_RE.test(workingCore)) return;

      const unicodeFont = detectDominantUnicodeFont(workingCore);
      const core = MATH_ALNUM_TEST_RE.test(workingCore) ? normalizeMathAlnum(workingCore) : workingCore;

      const linguistic = extractLinguisticCore(core);
      if (!linguistic || !ANY_LETTER_RE.test(linguistic)) return;

      segments.push({
        node: textNode,
        originalValue,
        prefix,
        core,
        suffix,
        unicodeFont,
        hashtagMode,
      });
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;

    if (
      isExcludedElement(el, extraExcludedSelector) ||
      el.matches(NON_TRANSLATABLE_ELEMENT_RE) ||
      isNonTranslatableCodeElement(el) ||
      isPureTokenAnchor(el)
    ) {
      return;
    }

    for (let i = 0; i < el.childNodes.length; i++) {
      const child = el.childNodes[i];
      if (child) walk(child);
    }
  }

  for (let i = 0; i < container.childNodes.length; i++) {
    const child = container.childNodes[i];
    if (child) walk(child);
  }

  return segments;
}

export function encodeSegmentsForTranslation(segments: TextSegment[]): string {
  if (segments.length === 0) return '';
  if (segments.length === 1) return segments[0]!.core;
  return segments.map((seg, i) => `⟦${i}⟧ ${seg.core}`).join('\n');
}

export function decodeTranslatedSegments(translated: string, expectedCount: number): string[] | null {
  if (expectedCount <= 0) return [];
  if (expectedCount === 1) {
    const single = translated.trim();
    return single ? [single] : null;
  }

  const markerRe = /[⟦【]\s*(\d+)\s*[⟧】]/g;
  const hits: Array<{ index: number; matchStart: number; matchEnd: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = markerRe.exec(translated)) !== null) {
    hits.push({
      index: Number(match[1]),
      matchStart: match.index,
      matchEnd: match.index + match[0].length,
    });
  }

  if (hits.length > 0) {
    const byIdx = new Map<number, string>();
    if (hits[0]!.index === 1) {
      const leading = translated.slice(0, hits[0]!.matchStart).trim();
      if (leading) {
        byIdx.set(0, leading);
      }
    }
    for (let i = 0; i < hits.length; i++) {
      const cur = hits[i]!;
      const next = hits[i + 1];
      const rawSlice = translated.slice(cur.matchEnd, next ? next.matchStart : translated.length);
      const clean = rawSlice.replace(/^\s+/, '').replace(/\s+$/, '');
      if (!byIdx.has(cur.index)) {
        byIdx.set(cur.index, clean);
      }
    }

    const out: string[] = [];
    for (let i = 0; i < expectedCount; i++) {
      const val = byIdx.get(i);
      if (val === undefined) return null;
      out.push(val);
    }
    return out;
  }

  const lines = translated
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === expectedCount) {
    return lines;
  }
  return null;
}

function findFirstMeaningfulText(node: Node): string | null {
  if (node.nodeType === Node.TEXT_NODE) {
    const val = node.nodeValue ?? '';
    return val.trim().length > 0 ? val : null;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as Element;
  if (el.getAttribute('data-tgtr-owned') === 'true') return null;
  if (el.tagName === 'BR') return '\n';
  if (!INLINE_FLOW_TAGS.has(el.tagName)) return null;
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = el.childNodes[i];
    if (!child) continue;
    const hit = findFirstMeaningfulText(child);
    if (hit !== null) return hit;
  }
  return null;
}

function hasFollowingStandalonePeriod(node: Text): boolean {
  let cur: Node | null = node;
  while (cur) {
    let sibling = cur.nextSibling;
    while (sibling) {
      if (sibling.nodeType === Node.ELEMENT_NODE && (sibling as Element).tagName === 'BR') {
        return false;
      }
      const text = findFirstMeaningfulText(sibling);
      if (text !== null) {
        if (text === '\n') return false;
        return /^\s*\.(?!\.)/.test(text);
      }
      if (
        sibling.nodeType === Node.ELEMENT_NODE &&
        (sibling as Element).getAttribute('data-tgtr-owned') !== 'true' &&
        !INLINE_FLOW_TAGS.has((sibling as Element).tagName)
      ) {
        return false;
      }
      sibling = sibling.nextSibling;
    }
    const parent: Node | null = cur.parentNode;
    if (!parent || parent.nodeType !== Node.ELEMENT_NODE) break;
    if (!INLINE_FLOW_TAGS.has((parent as Element).tagName)) break;
    cur = parent;
  }
  return false;
}

export function applyTranslatedSegmentValue(seg: TextSegment, translatedCore: string): string {
  let cleanCore = translatedCore.trim();
  if (!cleanCore) return seg.originalValue;

  if (seg.hashtagMode) {
    cleanCore = cleanCore
      .replace(/^#+\s*/, '')
      .replace(/[.:،؛]+$/, '')
      .trim();
    if (!cleanCore) return seg.originalValue;
    if (seg.hashtagMode === 'underscore') {
      cleanCore = cleanCore.replace(/\s+/g, '_');
    }
  } else {
    if (!/\.{2,}/.test(seg.core)) {
      cleanCore = cleanCore.replace(/\.\s+\.$/, '.');
    }
    if (
      !seg.originalValue.trimEnd().endsWith('.') &&
      /(?<!\.)\.$/.test(cleanCore) &&
      hasFollowingStandalonePeriod(seg.node)
    ) {
      cleanCore = cleanCore.slice(0, -1);
    }
  }

  const styledCore =
    seg.unicodeFont && /[A-Za-z]/.test(cleanCore)
      ? applyUnicodeFontStyle(cleanCore, seg.unicodeFont)
      : cleanCore;
  return `${seg.prefix}${styledCore}${seg.suffix}`;
}
