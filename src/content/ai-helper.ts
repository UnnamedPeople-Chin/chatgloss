import { getBrowserApi } from '../shared/browser-api';
import { computeGlossarySignature } from '../shared/glossary';
import { hashText } from '../shared/hash';
import type {
  ActiveTargetLang,
  AiAssistRequestMessage,
  AiAssistResponseMessage,
  GlossaryEntry,
  OpenOptionsPageMessage,
} from '../shared/types';
import {
  renderTranslatedState,
  type RenderTranslationHooks,
  type TranslatedRecord,
} from './replacer';
import { applyTranslatedSegmentValue } from './segments';

export class ContentAiBridge {
  private readonly cache = new Map<string, AiAssistResponseMessage>();

  clear(): void {
    this.cache.clear();
  }

  async requestMessageAssist(
    record: TranslatedRecord,
    mode: 'retranslate' | 'explain',
    glossary: GlossaryEntry[],
  ): Promise<AiAssistResponseMessage> {
    const glossarySig = computeGlossarySignature(glossary);
    const cacheKey = `${mode}:${record.targetLang}:${glossarySig}:${hashText(record.originalPlainText)}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.ok) {
      return cached;
    }

    try {
      const req: AiAssistRequestMessage = {
        type: 'AI_ASSIST_REQUEST',
        mode,
        text: record.originalPlainText,
        translatedText: record.translatedText,
        targetLang: record.targetLang,
        ...(glossary.length > 0 ? { glossary } : {}),
      };
      const res = await getBrowserApi().sendMessage<AiAssistResponseMessage>(req);
      if (res?.ok) {
        if (this.cache.size >= 100) {
          const oldest = this.cache.keys().next().value;
          if (oldest) this.cache.delete(oldest);
        }
        this.cache.set(cacheKey, res);
      }
      return (
        res ?? {
          ok: false,
          code: 'NETWORK',
          error: 'Gagal menghubungi layanan AI.',
          retryable: true,
        }
      );
    } catch {
      return {
        ok: false,
        code: 'NETWORK',
        error: 'Gagal menghubungi layanan AI.',
        retryable: true,
      };
    }
  }

  async requestCatchup(
    messages: string[],
    chatTitle: string,
    targetLang: ActiveTargetLang,
  ): Promise<AiAssistResponseMessage> {
    try {
      const res = await getBrowserApi().sendMessage<AiAssistResponseMessage>({
        type: 'AI_ASSIST_REQUEST',
        mode: 'catchup',
        messages,
        chatTitle,
        targetLang,
      } satisfies AiAssistRequestMessage);
      return (
        res ?? {
          ok: false,
          code: 'NETWORK',
          error: 'Gagal menghubungi layanan AI.',
          retryable: true,
        }
      );
    } catch {
      return {
        ok: false,
        code: 'NETWORK',
        error: 'Gagal menghubungi layanan AI.',
        retryable: true,
      };
    }
  }

  openAiSettings(): void {
    void getBrowserApi()
      .sendMessage({ type: 'OPEN_OPTIONS_PAGE', hash: '#sec-provider' } satisfies OpenOptionsPageMessage)
      .catch(() => {});
  }
}

export function applyAiTextToRecord(
  record: TranslatedRecord,
  aiText: string,
  callbacks: RenderTranslationHooks,
): void {
  const clean = aiText.trim();
  if (!clean || !record.message.textContainer.isConnected) return;

  if (record.segments.length === 1) {
    const seg = record.segments[0]!;
    seg.translatedValue = applyTranslatedSegmentValue(seg, clean);
  } else if (record.segments.length > 1) {
    const lines = clean.split('\n');
    if (lines.length === record.segments.length && !record.segments.some((seg) => seg.inline)) {
      record.segments.forEach((seg, idx) => {
        seg.translatedValue = applyTranslatedSegmentValue(seg, lines[idx] ?? seg.core);
      });
    } else {
      record.segments[0]!.translatedValue = applyTranslatedSegmentValue(record.segments[0]!, clean);
      for (let i = 1; i < record.segments.length; i++) {
        record.segments[i]!.translatedValue = '';
      }
    }
  }

  record.translatedText = clean;
  record.peekingOriginal = false;
  renderTranslatedState(record, callbacks);
}
