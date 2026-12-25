import { protectTokens, restoreTokens } from '../../content/filter';
import { getTargetLangAiDescription } from '../../shared/languages';
import type { GlossaryEntry } from '../../shared/types';
import {
  extractGeminiCandidateText,
  isAuthErrorStatus,
  ProviderError,
  readApiErrorMessage,
  resolveGeminiModelName,
  type GeminiGenerateContentResponse,
  type ProviderTranslateInput,
  type ProviderTranslateOutput,
} from './types';

const TIMEOUT_MS = 20000;

function buildLlmSystemPrompt(targetLang: string, glossary?: GlossaryEntry[]): string {
  const langName = getTargetLangAiDescription(targetLang);
  const parts = [
    `You translate chat and social feed messages into ${langName}.`,
    'Preserve line breaks, emojis, scores like [1-0], placeholders like [[TG0]], and numbered segment markers like ⟦0⟧, ⟦1⟧ verbatim at the start of their segments.',
    'Tags like <a1>...</a1> mark links or formatting inside a sentence: translate the whole sentence naturally, keep every tag around the matching words, and keep the tags in their original order.',
    'Translate sports/football shorthand naturally (e.g. Arabic د29 -> Menit 29 / 29\', هدف التعادل -> Gol penyeimbang / Equalizer).',
    'If the message is already in the target language or casual Indonesian slang when target is Indonesian, return the original text unchanged.',
  ];

  const activeGlossary = (glossary ?? []).filter((g) => g.enabled !== false && g.source.trim());
  if (activeGlossary.length > 0) {
    const rules = activeGlossary
      .slice(0, 40)
      .map((g) =>
        g.mode === 'protect' || !g.target.trim()
          ? `"${g.source.trim()}" => keep verbatim`
          : `"${g.source.trim()}" => "${g.target.trim()}"`,
      )
      .join('; ');
    parts.push(`Apply these exact glossary rules: ${rules}.`);
  }

  parts.push('Reply ONLY with strict JSON: {"lang":"<iso-639-1 source code>","text":"<translated text>"}');
  return parts.join(' ');
}

function parseLlmJsonOutput(raw: string): { text: string; detectedLang: string } {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] ?? trimmed).trim();
  try {
    const parsed = JSON.parse(candidate) as { lang?: unknown; text?: unknown };
    if (typeof parsed.text === 'string' && parsed.text.trim()) {
      return {
        text: parsed.text.trim(),
        detectedLang: typeof parsed.lang === 'string' && parsed.lang.trim() ? parsed.lang.trim() : 'auto',
      };
    }
  } catch {
    // Fallback to plain text if the configured local/custom model ignores JSON formatting.
  }
  return { text: trimmed, detectedLang: 'auto' };
}

export async function translateWithGemini(
  input: ProviderTranslateInput,
): Promise<ProviderTranslateOutput> {
  const apiKey = input.apiKey.trim();
  if (!apiKey) {
    throw new ProviderError('API key Gemini belum diisi di Options', false);
  }
  const fetchFn = input.fetchImpl ?? fetch;
  const model = resolveGeminiModelName(input.settings.byokModel);
  const { maskedText, tokens } = protectTokens(input.text);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildLlmSystemPrompt(input.targetLang, input.glossary) }] },
        contents: [{ role: 'user', parts: [{ text: maskedText }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const detail = await readApiErrorMessage(res);
      if (isAuthErrorStatus(res.status, detail)) {
        throw new ProviderError(
          detail ? `API key Gemini ditolak (${res.status}): ${detail}` : 'API key Gemini ditolak (cek izin/key di Options)',
          false,
        );
      }
      if (res.status === 429) {
        throw new ProviderError(
          detail ? `Kuota/rate limit Gemini tercapai (429): ${detail}` : 'Kuota/rate limit Gemini tercapai',
          true,
        );
      }
      if (res.status === 404) {
        throw new ProviderError(
          detail ? `Model Gemini "${model}" tidak tersedia (404): ${detail}` : `Model Gemini "${model}" tidak tersedia (404)`,
          false,
        );
      }
      if (res.status === 503) {
        throw new ProviderError('Server Gemini sedang padat (503). Coba lagi sebentar lagi.', true);
      }
      throw new ProviderError(
        detail ? `Gemini error (${res.status}): ${detail}` : `Gemini error (${res.status})`,
        res.status >= 500,
      );
    }

    const data = (await res.json()) as GeminiGenerateContentResponse;
    const rawText = extractGeminiCandidateText(data);
    if (!rawText.trim()) {
      throw new ProviderError('Respons Gemini kosong', true);
    }
    const parsed = parseLlmJsonOutput(rawText);
    return {
      translatedText: restoreTokens(parsed.text, tokens),
      detectedSourceLang: parsed.detectedLang,
      provider: 'gemini',
    };
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    throw new ProviderError('Gagal terhubung ke Gemini API', true);
  } finally {
    clearTimeout(timer);
  }
}

export async function translateWithOpenAICompat(
  input: ProviderTranslateInput,
): Promise<ProviderTranslateOutput> {
  const apiKey = input.apiKey.trim();
  const baseUrl = (input.settings.byokBaseUrl.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(baseUrl);
  if (!apiKey && !isLocal) {
    throw new ProviderError('API key OpenAI-compatible belum diisi di Options', false);
  }

  const fetchFn = input.fetchImpl ?? fetch;
  const model = input.settings.byokModel.trim() || 'gpt-4o-mini';
  const { maskedText, tokens } = protectTokens(input.text);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const res = await fetchFn(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.1,
        messages: [
          { role: 'system', content: buildLlmSystemPrompt(input.targetLang, input.glossary) },
          { role: 'user', content: maskedText },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const detail = await readApiErrorMessage(res);
      if (isAuthErrorStatus(res.status, detail)) {
        throw new ProviderError(
          detail
            ? `API key ditolak endpoint AI (${res.status}): ${detail}`
            : 'API key ditolak oleh endpoint OpenAI-compatible',
          false,
        );
      }
      if (res.status === 429) {
        throw new ProviderError('Rate limit endpoint AI tercapai', true);
      }
      throw new ProviderError(
        detail ? `Endpoint AI error (${res.status}): ${detail}` : `Endpoint AI error (${res.status})`,
        res.status >= 500,
      );
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = data.choices?.[0]?.message?.content ?? '';
    if (!rawText.trim()) {
      throw new ProviderError('Respons endpoint AI kosong', true);
    }

    const parsed = parseLlmJsonOutput(rawText);
    return {
      translatedText: restoreTokens(parsed.text, tokens),
      detectedSourceLang: parsed.detectedLang,
      provider: 'openai-compat',
    };
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    throw new ProviderError('Gagal terhubung ke endpoint OpenAI-compatible', true);
  } finally {
    clearTimeout(timer);
  }
}

export async function translateWithDeepL(
  input: ProviderTranslateInput,
): Promise<ProviderTranslateOutput> {
  const apiKey = input.apiKey.trim();
  if (!apiKey) {
    throw new ProviderError('API key DeepL belum diisi di Options', false);
  }
  const fetchFn = input.fetchImpl ?? fetch;
  const { maskedText, tokens } = protectTokens(input.text, input.glossary);
  const host = input.settings.deeplUsePro ? 'https://api.deepl.com' : 'https://api-free.deepl.com';
  const lowerTarget = input.targetLang.toLowerCase();
  const deeplTarget = lowerTarget.startsWith('zh')
    ? 'ZH'
    : lowerTarget === 'pt'
      ? 'PT-BR'
      : input.targetLang.split('-')[0]!.toUpperCase();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetchFn(`${host}/v2/translate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `DeepL-Auth-Key ${apiKey}`,
      },
      body: JSON.stringify({
        text: [maskedText],
        target_lang: deeplTarget,
      }),
      signal: controller.signal,
    });

    if (res.status === 401 || res.status === 403) {
      throw new ProviderError('API key DeepL tidak valid', false);
    }
    if (res.status === 429 || res.status === 456) {
      throw new ProviderError('Kuota/rate limit DeepL tercapai', true);
    }
    if (!res.ok) {
      throw new ProviderError(`DeepL error (${res.status})`, res.status >= 500);
    }

    const data = (await res.json()) as {
      translations?: Array<{ text?: string; detected_source_language?: string }>;
    };
    const first = data.translations?.[0];
    if (!first?.text) {
      throw new ProviderError('Respons DeepL kosong', true);
    }

    return {
      translatedText: restoreTokens(first.text, tokens).trim(),
      detectedSourceLang: (first.detected_source_language ?? 'auto').toLowerCase(),
      provider: 'deepl',
    };
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    throw new ProviderError('Gagal terhubung ke DeepL API', true);
  } finally {
    clearTimeout(timer);
  }
}
