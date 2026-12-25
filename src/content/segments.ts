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
  /** Shares a sentence with a neighbouring segment, so it is translated together with it. */
  inline?: boolean;
  /** Sits in a link or deeper formatting than its container, so its text must keep its own tag. */
  styled?: boolean;
  /** Set when this segment continues the previous one: the untouched text between them ('' if adjacent). */
  gap?: string;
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
const SENTENCE_BREAK_RE = /\n|[.!?:;](?:\s|$)|[\u3002\uFF01\uFF1F]/;
const INLINE_TAG_RE = /<\s*\/?\s*a\s*\d+\s*>/i;
const CJK_OR_THAI_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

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
  const depths: number[] = [];
  const linked: boolean[] = [];
  // Untranslated text seen since the last segment, or null once a line, block or emoji ended the sentence.
  let gap: string | null = null;

  const skipText = (text: string, breaksSentence: boolean): void => {
    if (gap !== null) gap = breaksSentence ? null : gap + text;
  };

  function walk(node: Node, depth: number, inLink: boolean): void {
    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      const originalValue = textNode.nodeValue ?? '';
      const countBefore = segments.length;
      collectTextNode(textNode, originalValue, depth, inLink);
      if (segments.length === countBefore) {
        skipText(originalValue, SENTENCE_BREAK_RE.test(originalValue));
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;

    if (el.matches(NON_TRANSLATABLE_ELEMENT_RE)) {
      gap = null;
      return;
    }
    if (isPureTokenAnchor(el) || (el.tagName === 'CODE' && isNonTranslatableCodeElement(el))) {
      const literal = el.textContent ?? '';
      skipText(literal, literal.includes('\n'));
      return;
    }
    if (isExcludedElement(el, extraExcludedSelector) || isNonTranslatableCodeElement(el)) {
      gap = null;
      return;
    }

    const isInline = INLINE_FLOW_TAGS.has(el.tagName);
    if (!isInline) gap = null;
    for (let i = 0; i < el.childNodes.length; i++) {
      const child = el.childNodes[i];
      if (child) walk(child, depth + 1, inLink || el.tagName === 'A');
    }
    if (!isInline) gap = null;
  }

  function collectTextNode(textNode: Text, originalValue: string, depth: number, inLink: boolean): void {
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

    const seg: TextSegment = {
      node: textNode,
      originalValue,
      prefix,
      core,
      suffix,
      unicodeFont,
      hashtagMode,
    };
    depths.push(depth);
    linked.push(inLink);
    const prev = segments[segments.length - 1];
    if (prev && gap !== null && !hashtagMode && !prefix.includes('\n')) {
      seg.gap = gap;
      seg.inline = true;
      prev.inline = true;
    }
    segments.push(seg);
    gap = hashtagMode || suffix.includes('\n') ? null : '';
  }

  for (let i = 0; i < container.childNodes.length; i++) {
    const child = container.childNodes[i];
    if (child) walk(child, 0, false);
  }

  for (const run of groupSentenceRuns(segments)) {
    if (run.length < 2) continue;
    const baseDepth = Math.min(...run.map((i) => depths[i]!));
    for (const i of run) {
      segments[i]!.styled = linked[i]! || depths[i]! > baseDepth;
    }
  }
  return segments;
}

/** Groups segment indices that belong to the same sentence. */
function groupSentenceRuns(segments: TextSegment[]): number[][] {
  const runs: number[][] = [];
  segments.forEach((seg, i) => {
    if (i > 0 && seg.gap !== undefined) runs[runs.length - 1]!.push(i);
    else runs.push([i]);
  });
  return runs;
}

/** A piece of a sentence. `seg` is null for fixed text (mention, inline code) that is only sent as context. */
interface SentenceSlot {
  seg: number | null;
  text: string;
  tagged: boolean;
}

/**
 * Splits a sentence into slots. Two untagged slots never touch, so untagged text in a
 * translation always has exactly one slot it can belong to.
 */
function buildSentenceSlots(segments: TextSegment[], run: number[]): SentenceSlot[] {
  const slots: SentenceSlot[] = [];
  run.forEach((segIdx, pos) => {
    const seg = segments[segIdx]!;
    if (pos > 0 && seg.gap?.trim()) {
      slots.push({ seg: null, text: seg.gap, tagged: true });
    }
    const lead = pos === 0 ? '' : seg.prefix;
    const tail = pos === run.length - 1 ? '' : seg.suffix;
    const before = slots[slots.length - 1];
    const spacer = pos > 0 && seg.gap && !seg.gap.trim() ? ' ' : '';
    slots.push({
      seg: segIdx,
      text: `${spacer}${lead}${seg.core}${tail}`,
      tagged: Boolean(seg.styled) || (before !== undefined && !before.tagged),
    });
  });
  return slots;
}

/**
 * Encodes one sentence per line. A sentence cut up by links or formatting stays whole and
 * marks the cuts as `<a1>...</a1>`, because engines translate the loose fragments wrongly
 * ("В этом" alone becomes "in this case"). `flat` sends every fragment on its own line.
 */
export function encodeSegmentsForTranslation(segments: TextSegment[], flat = false): string {
  if (segments.length === 0) return '';
  if (segments.length === 1) return segments[0]!.core;
  if (flat) return segments.map((seg, i) => `⟦${i}⟧ ${seg.core}`).join('\n');
  return groupSentenceRuns(segments)
    .map((run) => {
      const first = run[0]!;
      if (run.length === 1) return `⟦${first}⟧ ${segments[first]!.core}`;
      const line = buildSentenceSlots(segments, run)
        .map(({ text, tagged }, n) => {
          if (!tagged) return text;
          const inner = text.trim();
          const start = text.indexOf(inner);
          return `${text.slice(0, start)}<a${n}>${inner}</a${n}>${text.slice(start + inner.length)}`;
        })
        .join('');
      return `⟦${first}⟧ ${line.trim()}`;
    })
    .join('\n');
}

/**
 * Adds the space an engine dropped next to a tag, where the source had one or is written in a
 * script without spaces. `values` holds one entry per index in `run`.
 */
function repairSpacing(segments: TextSegment[], run: number[], values: string[]): void {
  const wordEnd = (s: string) => /[\p{L}\p{N}]$/u.test(s) && !CJK_OR_THAI_RE.test(s.slice(-1));
  const wordStart = (s: string) => /^[\p{L}\p{N}]/u.test(s) && !CJK_OR_THAI_RE.test(s[0]!);
  for (let pos = 1; pos < run.length; pos++) {
    const seg = segments[run[pos]!]!;
    const prevEdge = segments[run[pos - 1]!]!.originalValue.slice(-1);
    const nextEdge = seg.originalValue.slice(0, 1);
    const fixed = seg.gap ?? '';
    const before = values[pos - 1]!;
    const after = values[pos]!;
    if (fixed.trim()) {
      if (/\s/.test(prevEdge) && wordEnd(before)) values[pos - 1] = `${before} `;
      if (/\s/.test(nextEdge) && wordStart(after)) values[pos] = ` ${after}`;
    } else if (
      !fixed &&
      (/\s/.test(prevEdge + nextEdge) || CJK_OR_THAI_RE.test(prevEdge + nextEdge)) &&
      wordEnd(before) &&
      wordStart(after)
    ) {
      // Keep the space outside a link or bold part.
      if (seg.styled) values[pos - 1] = `${before} `;
      else values[pos] = ` ${after}`;
    }
  }
}

/** Maps a translated sentence back onto its slots, or returns null if tags were lost or reordered. */
function decodeSentence(segments: TextSegment[], run: number[], line: string): string[] | null {
  const slots = buildSentenceSlots(segments, run);
  const values = slots.map(() => '');
  const tagRe = /<\s*(\/?)\s*a\s*(\d+)\s*>/gi;
  let lastTagged = -1;
  let open = -1;
  let cursor = 0;

  const placeLoose = (text: string, nextTagged: number): boolean => {
    if (!text) return true;
    if (lastTagged + 1 < nextTagged) {
      values[lastTagged + 1] += text;
    } else if (lastTagged >= 0 && slots[lastTagged]!.seg !== null) {
      values[lastTagged] += text;
    } else if (nextTagged < slots.length && slots[nextTagged]!.seg !== null) {
      values[nextTagged] = text + values[nextTagged];
    } else {
      return !text.trim();
    }
    return true;
  };

  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(line)) !== null) {
    const text = line.slice(cursor, match.index);
    const n = Number(match[2]);
    cursor = match.index + match[0].length;
    if (match[1]) {
      if (open !== n || (!text.trim() && slots[n]!.seg !== null)) return null;
      values[n] += text;
      lastTagged = n;
      open = -1;
      continue;
    }
    const expected = slots.findIndex((s, i) => i > lastTagged && s.tagged);
    if (open !== -1 || n !== expected || !placeLoose(text, n)) return null;
    open = n;
  }
  if (open !== -1 || slots.some((s, i) => s.tagged && i > lastTagged)) return null;
  if (!placeLoose(line.slice(cursor), slots.length)) return null;

  const out: string[] = [];
  slots.forEach((slot, n) => {
    if (slot.seg === null) return;
    const pos = out.length;
    const seg = segments[slot.seg]!;
    const nextSeg = pos < run.length - 1 ? segments[run[pos + 1]!]! : null;
    let value = values[n]!;
    if (pos === 0 || /\s$/.test(seg.gap ?? '')) value = value.trimStart();
    if (!nextSeg || /^\s/.test(nextSeg.gap ?? '')) value = value.trimEnd();
    out.push(value);
  });
  if (out.every((v) => !v.trim())) return null;

  repairSpacing(segments, run, out);
  out[0] = `${segments[run[0]!]!.prefix}${out[0]!}`;
  out[out.length - 1] = `${out[out.length - 1]!}${segments[run[run.length - 1]!]!.suffix}`;
  return out;
}

/**
 * Decodes a reply to `encodeSegmentsForTranslation(segments)`. Entries stay undefined for
 * sentences that came back unusable, so callers can re-request just those.
 */
export function decodeSegmentsPartially(
  translated: string,
  segments: TextSegment[],
): Array<string | undefined> {
  const runs = groupSentenceRuns(segments);
  const out: Array<string | undefined> = segments.map(() => undefined);
  if (runs.every((run) => run.length === 1)) {
    return decodeTranslatedSegments(translated, segments.length) ?? out;
  }

  const lines = splitByMarkers(translated);
  for (const [r, run] of runs.entries()) {
    const line = lines.get(run[0]!) ?? (runs.length === 1 && lines.size === 0 ? translated.trim() : undefined);
    if (line === undefined) continue;
    // If the next marker is gone, this line also holds the next sentence.
    const next = runs[r + 1];
    if (next && !lines.has(next[0]!)) continue;
    if (run.length === 1 && INLINE_TAG_RE.test(line)) continue;
    const decoded = run.length === 1 ? [line] : decodeSentence(segments, run, line);
    decoded?.forEach((value, i) => {
      out[run[i]!] = value;
    });
  }
  return out;
}

/** Fills `values` for the `missing` segments from fragments that were translated one by one. */
export function fillFromFlatTranslation(
  segments: TextSegment[],
  values: Array<string | undefined>,
  missing: TextSegment[],
  pieces: string[],
): void {
  missing.forEach((seg, i) => {
    const piece = pieces[i] ?? seg.core;
    values[segments.indexOf(seg)] = seg.inline ? `${seg.prefix}${piece.trim()}${seg.suffix}` : piece;
  });
  for (const run of groupSentenceRuns(segments)) {
    if (run.length < 2 || !missing.includes(segments[run[0]!]!)) continue;
    const spaced = run.map((i) => values[i]!);
    repairSpacing(segments, run, spaced);
    run.forEach((i, pos) => (values[i] = spaced[pos]));
  }
}

/**
 * Text the cache key is built from. Decoded sentences carry their own bullets and spacing, so
 * two messages share an entry only when those match as well.
 */
export function segmentsCacheText(segments: TextSegment[]): string {
  const layout = segments.filter((seg) => seg.inline).map((seg) => [seg.gap ?? '', seg.originalValue]);
  const encoded = encodeSegmentsForTranslation(segments);
  return layout.length > 0 ? `${encoded}\n${JSON.stringify(layout)}` : encoded;
}

/** Joins decoded segments into readable text: one line per sentence, fixed text included. */
export function joinTranslatedSegments(segments: TextSegment[], decoded: string[]): string {
  return groupSentenceRuns(segments)
    .map((run) => run.map((i, pos) => `${pos > 0 ? segments[i]!.gap : ''}${decoded[i] ?? ''}`).join('').trim())
    .join('\n');
}

export function decodeTranslatedSegments(translated: string, expectedCount: number): string[] | null {
  if (expectedCount <= 0) return [];
  if (expectedCount === 1) {
    const single = translated.trim();
    return single ? [single] : null;
  }

  const byIdx = splitByMarkers(translated);
  if (byIdx.size > 0) {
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

function splitByMarkers(translated: string): Map<number, string> {
  // Some engines turn ⟦0⟧ into 【0】, but posts also number their headings that way, so next to
  // real markers a 【0】 only counts at the start of a line.
  const markerRe = /⟦\s*\d+\s*⟧/.test(translated)
    ? /(?:⟦|^[ \t]*【)\s*(\d+)\s*[⟧】]/gm
    : /[⟦【]\s*(\d+)\s*[⟧】]/g;
  const hits: Array<{ index: number; matchStart: number; matchEnd: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = markerRe.exec(translated)) !== null) {
    hits.push({
      index: Number(match[1]),
      matchStart: match.index,
      matchEnd: match.index + match[0].length,
    });
  }

  const byIdx = new Map<number, string>();
  if (hits.length > 0) {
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
  }
  return byIdx;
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
  if (seg.inline) {
    const value =
      !seg.originalValue.trimEnd().endsWith('.') &&
      /(?<!\.)\.\s*$/.test(translatedCore) &&
      hasFollowingStandalonePeriod(seg.node)
        ? translatedCore.replace(/\.(\s*)$/, '$1')
        : translatedCore;
    return seg.unicodeFont && /[A-Za-z]/.test(value) ? applyUnicodeFontStyle(value, seg.unicodeFont) : value;
  }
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
