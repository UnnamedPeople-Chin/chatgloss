import type { GlobalSettings, GlossaryEntry, ProviderId, TranslationTargetCode } from '../../shared/types';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export interface ProviderTranslateInput {
  text: string;
  targetLang: TranslationTargetCode;
  settings: GlobalSettings;
  apiKey: string;
  glossary?: GlossaryEntry[];
  fetchImpl?: typeof fetch;
}

export interface ProviderTranslateOutput {
  translatedText: string;
  detectedSourceLang: string;
  provider: ProviderId;
  /** Part of the text is still in its source language because a request failed; do not cache. */
  incomplete?: boolean;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    public readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

export function resolveGeminiModelName(rawModel: string): string {
  const clean = rawModel.trim();
  if (clean && /gemini/i.test(clean) && clean !== 'gemini-2.5-flash') {
    return clean;
  }
  return DEFAULT_GEMINI_MODEL;
}

export async function readApiErrorMessage(res: Response): Promise<string> {
  try {
    const raw = await res.text();
    if (!raw) return '';
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: unknown }; message?: unknown };
      const msg =
        typeof parsed?.error?.message === 'string'
          ? parsed.error.message
          : typeof parsed?.message === 'string'
            ? parsed.message
            : '';
      if (msg.trim()) {
        return msg.replace(/\s+/g, ' ').trim().slice(0, 220);
      }
    } catch {
      // Plain text error body fallback.
    }
    return raw.replace(/\s+/g, ' ').trim().slice(0, 220);
  } catch {
    return '';
  }
}

export function isAuthErrorStatus(status: number, detail: string): boolean {
  if (status === 401 || status === 403) return true;
  if (status === 400 && /api[\s_-]?key|credentials|unauthenticated|permission/i.test(detail)) {
    return true;
  }
  return false;
}

export interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>;
    };
  }>;
}

export function extractGeminiCandidateText(data: GeminiGenerateContentResponse): string {
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const answerPart =
    parts.find((p) => !p.thought && typeof p.text === 'string' && p.text.trim().length > 0) ??
    parts.find((p) => typeof p.text === 'string' && p.text.trim().length > 0) ??
    parts[0];
  return answerPart?.text ?? '';
}
