import { getChatKeySiteId } from '../shared/hash';
import { t } from '../shared/i18n';
import type { AiAssistProviderId, ChatRule, SiteId } from '../shared/types';

export type OptionsTabId = 'channels' | 'general' | 'glossary' | 'ai' | 'guide' | 'data';

export type AiPresetId = 'gemini' | 'groq' | 'openrouter' | 'ollama' | 'custom';

export interface AiPresetDefinition {
  id: AiPresetId;
  name: string;
  tag: string;
  summary: string;
  aiAssistProvider: AiAssistProviderId;
  baseUrl: string;
  defaultModel: string;
  needsApiKey: boolean;
  apiKeyPlaceholder: string;
  docsUrl: string;
  docsLabel: string;
  steps: string[];
  note: string;
}

const HASH_TAB_MAP: Record<string, OptionsTabId> = {
  channels: 'channels',
  'sec-channels': 'channels',
  general: 'general',
  platforms: 'general',
  'sec-platforms': 'general',
  'sec-behavior': 'general',
  glossary: 'glossary',
  'sec-glossary': 'glossary',
  ai: 'ai',
  provider: 'ai',
  'sec-provider': 'ai',
  guide: 'guide',
  tutorial: 'guide',
  'sec-guide': 'guide',
  data: 'data',
  backup: 'data',
  cache: 'data',
  changelog: 'data',
  'sec-changelog': 'data',
};

export function resolveOptionsTabFromHash(hash: string): OptionsTabId {
  const normalized = hash.trim().replace(/^#/, '').toLowerCase();
  if (!normalized) return 'channels';
  return HASH_TAB_MAP[normalized] ?? 'channels';
}

export function getAiPresets(): AiPresetDefinition[] {
  return [
    {
      id: 'gemini',
      name: t('ai_preset_gemini_name'),
      tag: t('ai_preset_gemini_tag'),
      summary: t('ai_preset_gemini_summary'),
      aiAssistProvider: 'gemini',
      baseUrl: '',
      defaultModel: 'gemini-3.5-flash-lite',
      needsApiKey: true,
      apiKeyPlaceholder: t('ai_preset_gemini_placeholder'),
      docsUrl: 'https://aistudio.google.com/apikey',
      docsLabel: t('ai_preset_gemini_docs'),
      steps: [
        t('ai_preset_gemini_step1'),
        t('ai_preset_gemini_step2'),
        t('ai_preset_gemini_step3'),
        t('ai_preset_gemini_step4'),
      ],
      note: t('ai_preset_gemini_note'),
    },
    {
      id: 'groq',
      name: t('ai_preset_groq_name'),
      tag: t('ai_preset_groq_tag'),
      summary: t('ai_preset_groq_summary'),
      aiAssistProvider: 'openai-compat',
      baseUrl: 'https://api.groq.com/openai/v1',
      defaultModel: 'llama-3.3-70b-versatile',
      needsApiKey: true,
      apiKeyPlaceholder: t('ai_preset_groq_placeholder'),
      docsUrl: 'https://console.groq.com/keys',
      docsLabel: t('ai_preset_groq_docs'),
      steps: [
        t('ai_preset_groq_step1'),
        t('ai_preset_groq_step2'),
        t('ai_preset_groq_step3'),
        t('ai_preset_groq_step4'),
      ],
      note: t('ai_preset_groq_note'),
    },
    {
      id: 'openrouter',
      name: t('ai_preset_openrouter_name'),
      tag: t('ai_preset_openrouter_tag'),
      summary: t('ai_preset_openrouter_summary'),
      aiAssistProvider: 'openai-compat',
      baseUrl: 'https://openrouter.ai/api/v1',
      defaultModel: 'openrouter/free',
      needsApiKey: true,
      apiKeyPlaceholder: t('ai_preset_openrouter_placeholder'),
      docsUrl: 'https://openrouter.ai/settings/keys',
      docsLabel: t('ai_preset_openrouter_docs'),
      steps: [
        t('ai_preset_openrouter_step1'),
        t('ai_preset_openrouter_step2'),
        t('ai_preset_openrouter_step3'),
        t('ai_preset_openrouter_step4'),
      ],
      note: t('ai_preset_openrouter_note'),
    },
    {
      id: 'ollama',
      name: t('ai_preset_ollama_name'),
      tag: t('ai_preset_ollama_tag'),
      summary: t('ai_preset_ollama_summary'),
      aiAssistProvider: 'openai-compat',
      baseUrl: 'http://localhost:11434/v1',
      defaultModel: 'qwen2.5:7b',
      needsApiKey: false,
      apiKeyPlaceholder: t('ai_preset_ollama_placeholder'),
      docsUrl: 'https://ollama.com/download',
      docsLabel: t('ai_preset_ollama_docs'),
      steps: [
        t('ai_preset_ollama_step1'),
        t('ai_preset_ollama_step2'),
        t('ai_preset_ollama_step3'),
        t('ai_preset_ollama_step4'),
      ],
      note: t('ai_preset_ollama_note'),
    },
    {
      id: 'custom',
      name: t('ai_preset_custom_name'),
      tag: t('ai_preset_custom_tag'),
      summary: t('ai_preset_custom_summary'),
      aiAssistProvider: 'openai-compat',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4o-mini',
      needsApiKey: true,
      apiKeyPlaceholder: t('ai_preset_custom_placeholder'),
      docsUrl: 'https://platform.openai.com/api-keys',
      docsLabel: t('ai_preset_custom_docs'),
      steps: [
        t('ai_preset_custom_step1'),
        t('ai_preset_custom_step2'),
        t('ai_preset_custom_step3'),
      ],
      note: t('ai_preset_custom_note'),
    },
  ];
}

export const AI_PRESETS: readonly AiPresetDefinition[] = getAiPresets();

export const KNOWN_DEFAULT_MODELS: ReadonlySet<string> = new Set([
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'llama-3.3-70b-versatile',
  'openrouter/free',
  'google/gemini-2.0-flash-exp:free',
  'qwen2.5:7b',
  'gpt-4o-mini',
]);

export function getAiPresetDefinition(id: AiPresetId): AiPresetDefinition {
  const presets = getAiPresets();
  return presets.find((p) => p.id === id) ?? presets[0]!;
}

export function detectAiPreset(aiAssistProvider: AiAssistProviderId, baseUrl: string): AiPresetId {
  if (aiAssistProvider === 'gemini') return 'gemini';
  const normalized = baseUrl.trim().toLowerCase();
  if (normalized.includes('api.groq.com')) return 'groq';
  if (normalized.includes('openrouter.ai')) return 'openrouter';
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(normalized)) return 'ollama';
  return 'custom';
}

export function formatFriendlyAiError(
  code: string | undefined,
  rawError: string,
  presetId: AiPresetId,
): string {
  const cleanRaw = rawError.trim();
  switch (code) {
    case 'MISSING_KEY':
      return presetId === 'ollama' ? t('ai_err_missing_ollama') : t('ai_err_missing_key');
    case 'AUTH':
      return cleanRaw && cleanRaw.includes(':')
        ? `${cleanRaw} ${t('ai_err_auth_suffix')}`
        : t('ai_err_auth_generic');
    case 'RATE_LIMIT':
      return cleanRaw && /\(429\)/.test(cleanRaw) ? cleanRaw : t('ai_err_rate_limit');
    case 'NETWORK':
      if (/\(404\)/.test(cleanRaw)) {
        return `${cleanRaw} ${t('ai_err_404_suffix')}`;
      }
      if (/\((5\d\d|400|422)\)|Model |Server Gemini sedang padat|Endpoint AI error/.test(cleanRaw)) {
        return cleanRaw;
      }
      return presetId === 'ollama' ? t('ai_err_ollama_network') : t('ai_err_generic_network');
    default:
      return cleanRaw || t('ai_err_default');
  }
}

export function formatChannelKeyDisplay(chatKey: string): string {
  const clean = chatKey.trim();
  if (!clean) return '';
  if (clean.startsWith('comment:')) return t('ch_key_comments');
  if (clean.startsWith('handle:@')) return clean.slice('handle:'.length);
  if (clean.startsWith('peer:')) return t('ch_key_id', { id: clean.slice('peer:'.length) });
  if (clean.startsWith('discord:')) return clean.slice('discord:'.length);
  if (clean.startsWith('whatsapp:chat:')) return clean.slice('whatsapp:chat:'.length);
  if (clean.startsWith('whatsapp:')) return clean.slice('whatsapp:'.length);
  if (clean.startsWith('x:')) return clean.slice('x:'.length);
  return clean;
}

export function filterChannelRules(
  rules: readonly ChatRule[],
  opts: { query: string; site: 'all' | SiteId; includeOff: boolean },
): ChatRule[] {
  const q = opts.query.trim().toLowerCase();
  return rules.filter((rule) => {
    const siteId: SiteId = rule.siteId ?? getChatKeySiteId(rule.chatKey);
    if (opts.site !== 'all' && siteId !== opts.site) {
      return false;
    }
    if (!opts.includeOff && rule.targetLang === 'off') {
      return false;
    }
    if (q) {
      const displayKey = formatChannelKeyDisplay(rule.chatKey).toLowerCase();
      return (
        rule.title.toLowerCase().includes(q) ||
        rule.chatKey.toLowerCase().includes(q) ||
        displayKey.includes(q)
      );
    }
    return true;
  });
}

export interface DuplicateChannelGroup {
  siteId: SiteId;
  title: string;
  keep: ChatRule;
  drop: ChatRule[];
}

function scoreRulePriority(rule: ChatRule): number {
  const isActive = rule.targetLang !== 'off';
  const isHandle = rule.chatKey.startsWith('handle:@');
  if (isActive && isHandle) return 3;
  if (isHandle) return 2;
  if (isActive) return 1;
  return 0;
}

export function findDuplicateChannelGroups(rules: readonly ChatRule[]): DuplicateChannelGroup[] {
  const groups = new Map<string, { siteId: SiteId; items: ChatRule[] }>();

  for (const rule of rules) {
    if (!rule.chatKey || rule.chatKey.startsWith('comment:')) continue;
    const normalizedTitle = rule.title.trim().replace(/\s+/g, ' ').toLowerCase();
    if (!normalizedTitle) continue;
    const siteId: SiteId = rule.siteId ?? getChatKeySiteId(rule.chatKey);
    const groupKey = `${siteId}|${normalizedTitle}`;
    let bucket = groups.get(groupKey);
    if (!bucket) {
      bucket = { siteId, items: [] };
      groups.set(groupKey, bucket);
    }
    bucket.items.push(rule);
  }

  const duplicates: DuplicateChannelGroup[] = [];
  for (const { siteId, items } of groups.values()) {
    if (items.length < 2) continue;
    const sorted = [...items].sort((a, b) => {
      const rankDiff = scoreRulePriority(b) - scoreRulePriority(a);
      if (rankDiff !== 0) return rankDiff;
      const timeDiff = (b.updatedAt || 0) - (a.updatedAt || 0);
      if (timeDiff !== 0) return timeDiff;
      return a.chatKey.localeCompare(b.chatKey);
    });
    const [keep, ...drop] = sorted;
    if (keep && drop.length > 0) {
      duplicates.push({
        siteId,
        title: keep.title,
        keep,
        drop,
      });
    }
  }

  return duplicates;
}
