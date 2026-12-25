import { computeGlossarySignature } from '../shared/glossary';
import { hashText } from '../shared/hash';
import { getGlobalSettings, getSecretSettings } from '../shared/storage';
import type {
  AiAssistRequestMessage,
  AiAssistResponseMessage,
  GlobalSettings,
  RuntimeMessage,
  TranslateRequestMessage,
  TranslateResponseMessage,
} from '../shared/types';
import { runAiAssist } from './providers/ai-assist';
import { translateWithDeepL, translateWithGemini, translateWithOpenAICompat } from './providers/byok';
import { translateWithGoogleFree } from './providers/google-free';
import { ProviderError, type ProviderTranslateOutput } from './providers/types';
import { RequestQueue } from './queue';

const translationQueue = new RequestQueue(3, 50);

export async function dispatchTranslation(
  req: TranslateRequestMessage,
  settings: GlobalSettings,
  apiKey: string,
  fetchImpl?: typeof fetch,
): Promise<ProviderTranslateOutput> {
  const input = {
    text: req.text,
    targetLang: req.targetLang,
    settings,
    apiKey,
    glossary: req.glossary,
    fetchImpl,
  };

  switch (settings.provider) {
    case 'gemini':
      return translateWithGemini(input);
    case 'openai-compat':
      return translateWithOpenAICompat(input);
    case 'deepl':
      return translateWithDeepL(input);
    case 'google-free':
    default:
      return translateWithGoogleFree(input);
  }
}

async function handleTranslateRequest(req: TranslateRequestMessage): Promise<TranslateResponseMessage> {
  const [settings, secrets] = await Promise.all([getGlobalSettings(), getSecretSettings()]);
  const glossarySig = computeGlossarySignature(req.glossary ?? []);
  const dedupeKey = `${settings.provider}:${req.targetLang}:${glossarySig}:${hashText(req.text)}`;

  try {
    const result = await translationQueue.run(dedupeKey, () =>
      dispatchTranslation(req, settings, secrets.apiKey),
    );
    return {
      ok: true,
      translatedText: result.translatedText,
      detectedSourceLang: result.detectedSourceLang,
      provider: result.provider,
      ...(result.incomplete ? { incomplete: true } : {}),
    };
  } catch (err) {
    if (err instanceof ProviderError) {
      return { ok: false, error: err.message, retryable: err.retryable };
    }
    return {
      ok: false,
      error: (err as Error)?.message || 'Terjemahan gagal',
      retryable: true,
    };
  }
}

async function handleAiAssistRequest(req: AiAssistRequestMessage): Promise<AiAssistResponseMessage> {
  const [settings, secrets] = await Promise.all([getGlobalSettings(), getSecretSettings()]);
  return runAiAssist(req, settings, secrets.apiKey);
}

function registerBackgroundListeners(): void {
  const g = globalThis as unknown as {
    browser?: typeof chrome;
    chrome?: typeof chrome;
  };
  const api = g.browser ?? g.chrome;
  if (!api?.runtime?.onMessage) return;

  api.runtime.onMessage.addListener((rawMessage: unknown, _sender, sendResponse) => {
    const msg = rawMessage as RuntimeMessage | null;
    if (!msg || typeof msg !== 'object') return false;

    if (msg.type === 'TRANSLATE_REQUEST') {
      void handleTranslateRequest(msg).then(sendResponse);
      return true;
    }

    if (msg.type === 'AI_ASSIST_REQUEST') {
      void handleAiAssistRequest(msg).then(sendResponse);
      return true;
    }

    if (msg.type === 'OPEN_OPTIONS_PAGE') {
      const cleanHash = msg.hash
        ? (msg.hash.startsWith('#') ? msg.hash : `#${msg.hash}`)
        : '';
      if (cleanHash && api.runtime.getURL && api.tabs?.create) {
        void api.tabs.create({ url: api.runtime.getURL(`options/options.html${cleanHash}`) });
      } else {
        void api.runtime.openOptionsPage?.();
      }
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });

  if (api.commands?.onCommand) {
    api.commands.onCommand.addListener((command) => {
      const msgType =
        command === 'cycle-chat-language'
          ? 'CYCLE_CHAT_LANGUAGE'
          : command === 'translate-input'
            ? 'TRANSLATE_INPUT_BOX'
            : null;
      if (!msgType) return;
      void api.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
        const tabId = tabs[0]?.id;
        if (typeof tabId === 'number') {
          api.tabs.sendMessage(tabId, { type: msgType }).catch?.(() => {});
        }
      });
    });
  }
}

registerBackgroundListeners();
