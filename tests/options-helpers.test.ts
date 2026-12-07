import { afterEach, describe, expect, it } from 'vitest';
import {
  AI_PRESETS,
  detectAiPreset,
  filterChannelRules,
  findDuplicateChannelGroups,
  formatChannelKeyDisplay,
  formatFriendlyAiError,
  getAiPresets,
  resolveOptionsTabFromHash,
} from '../src/options/options-helpers';
import {
  createAvatarElement,
  extractAvatarInitials,
  resolveRuleAvatar,
} from '../src/shared/avatar-ui';
import { setActiveUiLocale } from '../src/shared/i18n';
import type { ChatRule } from '../src/shared/types';

afterEach(() => {
  setActiveUiLocale('en');
});

const SAMPLE_RULES: ChatRule[] = [
  {
    chatKey: 'handle:@barca_new_arab',
    siteId: 'telegram',
    title: 'برشلونة نيوز',
    targetLang: 'en',
    updatedAt: 1000,
  },
  {
    chatKey: 'peer:-1001782011066',
    siteId: 'telegram',
    title: 'برشلونة نيوز',
    targetLang: 'en',
    updatedAt: 2000,
  },
  {
    chatKey: 'comment:peer:-1001782011066',
    siteId: 'telegram',
    title: 'برشلونة نيوز (Komentar)',
    targetLang: 'en',
    updatedAt: 2500,
  },
  {
    chatKey: 'handle:@sevenvans',
    siteId: 'telegram',
    title: 'evans.',
    targetLang: 'off',
    updatedAt: 1500,
  },
  {
    chatKey: 'discord:channels/111/222',
    siteId: 'discord',
    title: '#matchday',
    targetLang: 'id',
    updatedAt: 3000,
  },
  {
    chatKey: 'whatsapp:chat:grup-bola',
    siteId: 'whatsapp',
    title: 'Grup Bola Arab',
    targetLang: 'id',
    updatedAt: 4000,
  },
];

describe('options hash tab routing', () => {
  it('maps canonical, legacy, and unknown hashes to the right tab', () => {
    expect(resolveOptionsTabFromHash('')).toBe('channels');
    expect(resolveOptionsTabFromHash('#channels')).toBe('channels');
    expect(resolveOptionsTabFromHash('#sec-platforms')).toBe('general');
    expect(resolveOptionsTabFromHash('#sec-behavior')).toBe('general');
    expect(resolveOptionsTabFromHash('#glossary')).toBe('glossary');
    expect(resolveOptionsTabFromHash('#sec-provider')).toBe('ai');
    expect(resolveOptionsTabFromHash('#guide')).toBe('guide');
    expect(resolveOptionsTabFromHash('#tutorial')).toBe('guide');
    expect(resolveOptionsTabFromHash('#sec-changelog')).toBe('data');
    expect(resolveOptionsTabFromHash('#backup')).toBe('data');
    expect(resolveOptionsTabFromHash('#unknown-hash')).toBe('channels');
  });
});

describe('Hybrid AI presets & friendly error formatting', () => {
  it('defines all 5 presets with valid docs URLs and steps without em dashes', () => {
    expect(AI_PRESETS.map((p) => p.id)).toEqual([
      'gemini',
      'groq',
      'openrouter',
      'ollama',
      'custom',
    ]);
    for (const preset of AI_PRESETS) {
      expect(preset.docsUrl).toMatch(/^https:\/\//);
      expect(preset.defaultModel.length).toBeGreaterThan(0);
      expect(preset.steps.length).toBeGreaterThanOrEqual(3);
      expect(preset.summary).not.toContain('—');
      expect(preset.note).not.toContain('—');
    }
    expect(AI_PRESETS.find((p) => p.id === 'gemini')?.defaultModel).toBe('gemini-3.5-flash-lite');
    expect(AI_PRESETS.find((p) => p.id === 'ollama')?.needsApiKey).toBe(false);
    expect(AI_PRESETS.find((p) => p.id === 'openrouter')?.defaultModel).toBe('openrouter/free');
  });

  it('detects the right preset from provider + baseUrl', () => {
    expect(detectAiPreset('gemini', 'https://api.openai.com/v1')).toBe('gemini');
    expect(detectAiPreset('openai-compat', 'https://api.groq.com/openai/v1')).toBe('groq');
    expect(detectAiPreset('openai-compat', 'https://openrouter.ai/api/v1')).toBe('openrouter');
    expect(detectAiPreset('openai-compat', 'http://localhost:11434/v1')).toBe('ollama');
    expect(detectAiPreset('openai-compat', 'http://127.0.0.1:11434/v1')).toBe('ollama');
    expect(detectAiPreset('openai-compat', 'https://api.openai.com/v1')).toBe('custom');
  });

  it('formats actionable recovery messages per error code and preset in active UI locale', () => {
    expect(formatFriendlyAiError('MISSING_KEY', '', 'gemini')).toContain('API key is not set');
    expect(formatFriendlyAiError('MISSING_KEY', '', 'ollama')).toContain('Local Ollama');
    expect(formatFriendlyAiError('AUTH', '', 'groq')).toContain('rejected');
    expect(formatFriendlyAiError('NETWORK', '', 'ollama')).toContain('OLLAMA_ORIGINS=*');
    expect(formatFriendlyAiError('RATE_LIMIT', '', 'openrouter')).toContain('rate limit');
    expect(formatFriendlyAiError('NETWORK', 'Model "gemini-2.5-flash" tidak tersedia (404).', 'gemini')).toContain('(404)');
    expect(formatFriendlyAiError('NETWORK', 'Server Gemini sedang padat (503). Coba lagi sebentar lagi.', 'gemini')).toContain('(503)');

    setActiveUiLocale('id');
    expect(getAiPresets()[0]!.name).toBe('Gemini Gratis');
    expect(formatFriendlyAiError('MISSING_KEY', '', 'gemini')).toContain('API key belum diisi');
    expect(formatChannelKeyDisplay('comment:peer:-1001782011066')).toBe('Komentar');
  });
});

describe('channel manager formatting, filtering, and duplicate detection', () => {
  it('formats chatKey identifiers into readable labels', () => {
    expect(formatChannelKeyDisplay('handle:@barca_new_arab')).toBe('@barca_new_arab');
    expect(formatChannelKeyDisplay('peer:-1001782011066')).toBe('ID -1001782011066');
    expect(formatChannelKeyDisplay('discord:channels/111/222')).toBe('channels/111/222');
    expect(formatChannelKeyDisplay('whatsapp:chat:grup-bola')).toBe('grup-bola');
    expect(formatChannelKeyDisplay('comment:peer:-1001782011066')).toBe('Comments');
  });

  it('filters by platform, off state, and search query', () => {
    const activeOnly = filterChannelRules(SAMPLE_RULES, {
      query: '',
      site: 'all',
      includeOff: false,
    });
    expect(activeOnly.some((r) => r.targetLang === 'off')).toBe(false);
    expect(activeOnly).toHaveLength(5);

    const withOff = filterChannelRules(SAMPLE_RULES, {
      query: '',
      site: 'all',
      includeOff: true,
    });
    expect(withOff).toHaveLength(6);

    const discordOnly = filterChannelRules(SAMPLE_RULES, {
      query: 'matchday',
      site: 'discord',
      includeOff: false,
    });
    expect(discordOnly).toHaveLength(1);
    expect(discordOnly[0]?.chatKey).toBe('discord:channels/111/222');

    const byHandle = filterChannelRules(SAMPLE_RULES, {
      query: '@sevenvans',
      site: 'telegram',
      includeOff: true,
    });
    expect(byHandle).toHaveLength(1);
    expect(byHandle[0]?.title).toBe('evans.');
  });

  it('detects duplicate titles per site while preferring handle:@ and ignoring comments', () => {
    const groups = findDuplicateChannelGroups(SAMPLE_RULES);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.siteId).toBe('telegram');
    expect(groups[0]?.keep.chatKey).toBe('handle:@barca_new_arab');
    expect(groups[0]?.drop.map((d) => d.chatKey)).toEqual(['peer:-1001782011066']);
  });
});

describe('avatar UI helpers (monogram initials, rule resolution, image fallback)', () => {
  it('extracts crisp initials across Latin, Arabic, CJK, symbols, and comment suffixes', () => {
    expect(extractAvatarInitials('HANO Patch 4U')).toBe('HP');
    expect(extractAvatarInitials('NAR')).toBe('NA');
    expect(extractAvatarInitials('برشلونة نيوز (Komentar)')).toBe('ب');
    expect(extractAvatarInitials('🔴 برشلونة نيوز 🔵')).toBe('ب');
    expect(extractAvatarInitials('Offside (Comments)')).toBe('OF');
    expect(extractAvatarInitials('🔥🔥')).toBe('#');
  });

  it('resolves saved avatar directly, via comment: prefix, or matching sibling parent title', () => {
    const imgUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const avatarMap: Record<string, string> = {
      'handle:@barca_new_arab': imgUrl,
      'peer:-100555': imgUrl,
    };

    expect(
      resolveRuleAvatar(
        { chatKey: 'comment:peer:-100555', title: 'Group X (Komentar)', siteId: 'telegram' },
        avatarMap,
        SAMPLE_RULES,
      ),
    ).toBe(imgUrl);

    expect(
      resolveRuleAvatar(
        { chatKey: 'comment:peer:-100999', title: 'برشلونة نيوز (Komentar)', siteId: 'telegram' },
        avatarMap,
        SAMPLE_RULES,
      ),
    ).toBe(imgUrl);
  });

  it('creates safe avatar elements and swaps to monogram fallback on invalid URL or image error', () => {
    const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const el = createAvatarElement({
      title: 'Offside News',
      seedKey: 'handle:@offside',
      dataUrl: validPng,
      size: 'md',
    });
    const img = el.querySelector<HTMLImageElement>('img.chat-avatar-img');
    expect(img).not.toBeNull();
    expect(img!.src).toBe(validPng);

    img!.dispatchEvent(new Event('error'));
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.chat-avatar-fallback')?.textContent).toBe('ON');

    const bad = createAvatarElement({
      title: 'Bad',
      seedKey: 'peer:1',
      dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+',
      size: 'sm',
    });
    expect(bad.querySelector('img')).toBeNull();
    expect(bad.querySelector('.chat-avatar-fallback')?.textContent).toBe('BA');
  });
});
