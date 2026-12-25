import {
  findUntranslatedRuns,
  protectTokens,
  replaceUntranslatedRuns,
  restoreTokens,
} from '../../content/filter';
import { ProviderError, type ProviderTranslateInput, type ProviderTranslateOutput } from './types';

const GOOGLE_ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
const TIMEOUT_MS = 12000;
const LEFTOVER_TIMEOUT_MS = 2500;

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
): Promise<{ text: string; detectedLang: string }> {
  const params = new URLSearchParams({ client: 'gtx', sl: 'auto', tl: targetLang, dt: 't' });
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

    const leftovers = findUntranslatedRuns(maskedText, parsed.text, input.targetLang, parsed.detectedLang);
    if (leftovers.length > 0) {
      const leftoverController = new AbortController();
      const leftoverTimer = setTimeout(() => leftoverController.abort(), LEFTOVER_TIMEOUT_MS);
      try {
        const second = await requestGoogle(
          leftovers.join('\n'),
          input.targetLang,
          fetchFn,
          leftoverController.signal,
        );
        const lines = second.text.split('\n').map((line) => line.trim());
        if (lines.length === leftovers.length) {
          const pairs = leftovers.map((run, i): [string, string] => [run, lines[i] || run]);
          parsed.text = replaceUntranslatedRuns(parsed.text, new Map(pairs));
        }
      } catch {
        // The first pass is still a usable translation.
      } finally {
        clearTimeout(leftoverTimer);
      }
    }

    const restored = restoreTokens(restore(parsed.text), tokens).trim();
    if (!restored) {
      throw new ProviderError('Hasil terjemahan kosong', true);
    }

    return {
      translatedText: restored,
      detectedSourceLang: parsed.detectedLang,
      provider: 'google-free',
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
