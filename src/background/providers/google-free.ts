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
  const { maskedText, tokens } = protectTokens(input.text, input.glossary);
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

    const restored = restoreTokens(parsed.text, tokens).trim();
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
