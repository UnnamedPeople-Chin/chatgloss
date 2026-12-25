import {
  findUntranslatedRuns,
  protectTokens,
  replaceUntranslatedRuns,
  restoreTokens,
} from '../../content/filter';
import { ProviderError, type ProviderTranslateInput, type ProviderTranslateOutput } from './types';

const GOOGLE_ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
const TIMEOUT_MS = 12000;
const LEFTOVER_ATTEMPT_MS = 4000;
const LEFTOVER_BUDGET_MS = 7000;

// "разобрали" means "snapped up" for things that run out, but Google reads "sorted" or "deleted".
const SNAPPED_UP_REGEX =
  /(\d[^\n!?]{0,40}(?:подпис|аккаунт|билет|мест|ключ|промокод|подар|штук|товар)\p{L}*(?:<\/a\d+>)?\s+уже\s+)разобрали(?!\p{L}|\s+\p{L})/giu;
// A singular "prompt" before another word may be the adjective, so that one is left to Google.
const PROMPT_NOUN_REGEX = /\bprompt(?:s\b|\b(?![^\S\n]+\p{L}))/giu;

function matchCase(word: string, model: string): string {
  if (model === model.toUpperCase()) return word.toUpperCase();
  return /^\p{Lu}/u.test(model) ? word[0]!.toUpperCase() + word.slice(1) : word;
}

/**
 * Rewrites the few words Google Translate reliably misreads. `restore` undoes, in the
 * translation, the rewrites that were only there to steer Google.
 */
function clarifySource(maskedText: string, targetLang: string): { text: string; restore: (t: string) => string } {
  const text = maskedText
    .replace(SNAPPED_UP_REGEX, '$1расхватали')
    .replace(/\bpromts\b/gi, (typo) => matchCase('prompts', typo));
  // Indonesian uses "prompt" as is, but Google writes "petunjuk" or "perintah". Sent as "script" it
  // comes back as "skrip" in the right word order, unless the post talks about scripts as well.
  if (targetLang !== 'id' || /s[ck]ript/i.test(text) || text.search(PROMPT_NOUN_REGEX) < 0) {
    return { text, restore: (t) => t };
  }
  return {
    text: text.replace(PROMPT_NOUN_REGEX, (word) => matchCase(/s$/i.test(word) ? 'scripts' : 'script', word)),
    restore: (t) => t.replace(/\b(?:skrip|naskah|scripts?)/gi, (word) => matchCase('prompt', word)),
  };
}

export function parseGoogleFreePayload(payload: unknown): { text: string; detectedLang: string } {
  if (!Array.isArray(payload) || !Array.isArray(payload[0])) {
    throw new ProviderError('Format respons Google Translate tidak valid', true);
  }
  const segments = payload[0] as unknown[];
  const chunks: string[] = [];
  for (const seg of segments) {
    if (Array.isArray(seg) && typeof seg[0] === 'string') {
      chunks.push(seg[0]);
    }
  }
  const translated = chunks.join('');
  const detectedLang = typeof payload[2] === 'string' ? payload[2] : 'auto';
  return { text: translated, detectedLang };
}

async function requestGoogle(
  text: string,
  targetLang: string,
  fetchFn: typeof fetch,
  signal: AbortSignal,
  sourceLang = 'auto',
): Promise<{ text: string; detectedLang: string }> {
  const params = new URLSearchParams({ client: 'gtx', sl: sourceLang, tl: targetLang, dt: 't' });
  let response: Response;
  if (encodeURIComponent(text).length <= 1600) {
    params.set('q', text);
    response = await fetchFn(`${GOOGLE_ENDPOINT}?${params.toString()}`, { method: 'GET', signal });
  } else {
    response = await fetchFn(`${GOOGLE_ENDPOINT}?${params.toString()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: new URLSearchParams({ q: text }).toString(),
      signal,
    });
  }

  if (response.status === 429) {
    throw new ProviderError('Google Translate rate limit, coba lagi sebentar', true);
  }
  if (!response.ok) {
    throw new ProviderError(`Google Translate error (${response.status})`, response.status >= 500);
  }
  return parseGoogleFreePayload(await response.json());
}

const SCRIPT_LANGS: Array<[RegExp, string]> = [
  [/[іїєґ]/iu, 'uk'],
  [/\p{Script=Cyrillic}/u, 'ru'],
  [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, 'ja'],
  [/\p{Script=Han}/u, 'zh-CN'],
  [/\p{Script=Hangul}/u, 'ko'],
  [/\p{Script=Arabic}/u, 'ar'],
  [/\p{Script=Thai}/u, 'th'],
  [/\p{Script=Hebrew}/u, 'iw'],
  [/\p{Script=Greek}/u, 'el'],
  [/\p{Script=Devanagari}/u, 'hi'],
];

/** Markers, inline tags and masked tokens of a line. They must survive a translation. */
function structureOf(line: string): string {
  return (line.match(/⟦\s*\d+\s*⟧|<\s*\/?\s*a\s*\d+\s*>|\[\[\s*TG\s*\d+\s*\]\]/gi) ?? [])
    .map((m) => m.replace(/\s+/g, '').toUpperCase())
    .sort()
    .join('');
}

/**
 * Google translates a post in its dominant language and copies the rest, so the Russian in an
 * English post stays Russian. Sends each such line again, whole, with the language of its script
 * named, which also translates the English around it. If a line comes back broken, only the
 * foreign phrase in it is replaced. `incomplete` means phrases are left because requests failed.
 */
async function translateLeftovers(
  source: string,
  first: { text: string; detectedLang: string },
  targetLang: string,
  fetchFn: typeof fetch,
): Promise<{ text: string; incomplete: boolean }> {
  const deadline = Date.now() + LEFTOVER_BUDGET_MS;
  const request = async (text: string, lang: string): Promise<string[] | null> => {
    for (let attempt = 0; Date.now() < deadline; attempt++) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, 800));
      const controller = new AbortController();
      const timer = setTimeout(
        () => controller.abort(),
        Math.max(0, Math.min(LEFTOVER_ATTEMPT_MS, deadline - Date.now())),
      );
      try {
        return (await requestGoogle(text, targetLang, fetchFn, controller.signal, lang)).text.split('\n');
      } catch {
        if (attempt === 1) return null;
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  };

  let text = first.text;
  let failed = false;
  const runsIn = (t: string) => findUntranslatedRuns(source, t, targetLang, first.detectedLang);
  const langOf = (run: string) => SCRIPT_LANGS.find(([re]) => re.test(run))?.[1] ?? 'auto';
  const groupByLang = <T>(items: T[], lang: (item: T) => string): Map<string, T[]> => {
    const groups = new Map<string, T[]>();
    for (const item of items) groups.set(lang(item), [...(groups.get(lang(item)) ?? []), item]);
    return groups;
  };

  const sourceLines = source.split('\n');
  const lines = text.split('\n');
  if (lines.length === sourceLines.length) {
    const runs = runsIn(text);
    const runOnLine = (i: number) => runs.find((run) => lines[i]!.includes(run) && sourceLines[i]!.includes(run));
    const mixed = lines.map((_, i) => i).filter((i) => runOnLine(i) !== undefined);
    for (const [lang, indexes] of groupByLang(mixed, (i) => langOf(runOnLine(i)!))) {
      const reply = await request(indexes.map((i) => sourceLines[i]!).join('\n'), lang);
      if (!reply) failed = true;
      if (reply?.length !== indexes.length) continue;
      indexes.forEach((i, n) => {
        if (structureOf(reply[n]!) === structureOf(sourceLines[i]!)) lines[i] = reply[n]!;
      });
    }
    text = lines.join('\n');
  }

  if (!failed) {
    for (const [lang, runs] of groupByLang(runsIn(text), langOf)) {
      const reply = await request(runs.join('\n'), lang);
      if (!reply) failed = true;
      if (reply?.length !== runs.length) continue;
      text = replaceUntranslatedRuns(text, new Map(runs.map((run, n) => [run, reply[n]!.trim() || run])));
    }
  }
  return { text, incomplete: failed && runsIn(text).length > 0 };
}

export async function translateWithGoogleFree(
  input: ProviderTranslateInput,
): Promise<ProviderTranslateOutput> {
  const fetchFn = input.fetchImpl ?? fetch;
  const masked = protectTokens(input.text, input.glossary);
  const { tokens } = masked;
  const { text: maskedText, restore } = clarifySource(masked.maskedText, input.targetLang);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const parsed = await requestGoogle(maskedText, input.targetLang, fetchFn, controller.signal);

    const second = await translateLeftovers(maskedText, parsed, input.targetLang, fetchFn);
    parsed.text = second.text;

    const restored = restoreTokens(restore(parsed.text), tokens).trim();
    if (!restored) {
      throw new ProviderError('Hasil terjemahan kosong', true);
    }

    return {
      translatedText: restored,
      detectedSourceLang: parsed.detectedLang,
      provider: 'google-free',
      ...(second.incomplete ? { incomplete: true } : {}),
    };
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    if ((err as Error)?.name === 'AbortError') {
      throw new ProviderError('Timeout saat menghubungi Google Translate', true);
    }
    throw new ProviderError('Gagal terhubung ke Google Translate', true);
  } finally {
    clearTimeout(timer);
  }
}
