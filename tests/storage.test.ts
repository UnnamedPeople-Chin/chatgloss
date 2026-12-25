import { beforeEach, describe, expect, it } from 'vitest';
import { buildBackupPayload, parseAndValidateBackup } from '../src/shared/backup';
import { setBrowserApiForTests, type BrowserApiLike } from '../src/shared/browser-api';
import { computeGlossarySignature, resolveActiveGlossary } from '../src/shared/glossary';
import { getChatKeySiteId, hashText, normalizeChatKey } from '../src/shared/hash';
import {
  bumpCacheEpoch,
  clearSitePillLayout,
  createInMemoryStorageArea,
  deleteChatAvatar,
  deleteChatRule,
  deleteGlossaryEntry,
  dismissAutoOffer,
  getCacheEpoch,
  getChatAvatarsMap,
  getChatRule,
  getDismissedAutoOffers,
  getGlobalSettings,
  getGlossaryEntries,
  getPillLayoutMap,
  getSecretSettings,
  getSitePillLayout,
  listChatRules,
  mergeChatRules,
  replaceAllChatRules,
  sanitizeSitePillLayout,
  saveChatAvatarsBatch,
  saveGlobalSettings,
  saveSecretSettings,
  saveSitePillLayout,
  setChatRule,
  STORAGE_KEYS,
  upsertGlossaryEntry,
} from '../src/shared/storage';
import { DEFAULT_GLOBAL_SETTINGS } from '../src/shared/types';

function makeFakeApi(): {
  api: BrowserApiLike;
  syncStore: ReturnType<typeof createInMemoryStorageArea>;
  localStore: ReturnType<typeof createInMemoryStorageArea>;
} {
  const syncStore = createInMemoryStorageArea();
  const localStore = createInMemoryStorageArea();
  const api: BrowserApiLike = {
    storageSync: syncStore,
    storageLocal: localStore,
    onStorageChanged: () => () => {},
    sendMessage: async () => undefined as never,
    sendTabMessage: async () => undefined as never,
    queryActiveTab: async () => null,
    queryTelegramTabs: async () => [],
    openOptionsPage: async () => {},
    requestOriginPermission: async () => true,
  };
  return { api, syncStore, localStore };
}

describe('normalizeChatKey', () => {
  it('normalizes Telegram Web A and Web K channel, group, and user hashes', () => {
    expect(normalizeChatKey('#-1001234567890')).toBe('peer:-1001234567890');
    expect(normalizeChatKey('#-1001234567890_42')).toBe('peer:-1001234567890');
    expect(normalizeChatKey('#123456789')).toBe('peer:123456789');
    expect(normalizeChatKey('#@MediaOffside')).toBe('handle:@mediaoffside');
    expect(normalizeChatKey('#@MediaOffside?thread=9')).toBe('handle:@mediaoffside');
    expect(normalizeChatKey('#/im?p=@OffsideGoals')).toBe('handle:@offsidegoals');
    expect(normalizeChatKey('comment:#@barca_New_arab')).toBe('comment:handle:@barca_new_arab');
    expect(normalizeChatKey('comment:peer:-100123456')).toBe('comment:peer:-100123456');
  });

  it('ignores non-chat hashes and supports namespaced multi-site chatKeys', () => {
    expect(normalizeChatKey('')).toBeNull();
    expect(normalizeChatKey('#')).toBeNull();
    expect(normalizeChatKey('#/im')).toBeNull();
    expect(normalizeChatKey('#settings')).toBeNull();

    expect(normalizeChatKey('@fcbarcelona', 'x')).toBe('x:@fcbarcelona');
    expect(normalizeChatKey('/channels/111/222?foo=1', 'discord')).toBe('discord:channels/111/222');
    expect(normalizeChatKey('120363999@g.us', 'whatsapp')).toBe('whatsapp:120363999@g.us');
    expect(normalizeChatKey('discord:guild/123')).toBe('discord:guild/123');
    expect(getChatKeySiteId('x:@fcbarcelona')).toBe('x');
    expect(getChatKeySiteId('discord:channels/111')).toBe('discord');
    expect(getChatKeySiteId('peer:-100123')).toBe('telegram');
  });
});

describe('hashText', () => {
  it('produces stable hashes and distinguishes edited messages', () => {
    const a = hashText('د29 | هدف أول لـ هال سيتي ضد بورنموث [1-0]');
    const b = hashText('د29 | هدف أول لـ هال سيتي ضد بورنموث [1-0]');
    const c = hashText('د29 | هدف ثاني لـ هال سيتي ضد بورنموث [2-0]');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});

describe('per-chat persistent storage', () => {
  let env: ReturnType<typeof makeFakeApi>;

  beforeEach(() => {
    env = makeFakeApi();
    setBrowserApiForTests(env.api);
  });

  it('persists separate rules per channel and survives simulated Telegram relog', async () => {
    await setChatRule('#-1001111111111', { title: 'Media Offside', targetLang: 'id' });
    await setChatRule('#-1002222222222', { title: 'Tech News AR', targetLang: 'en', sourceFilter: 'ar' });

    // Simulate Telegram Web relog clearing window.localStorage (extension storage stays intact).
    window.localStorage.clear();

    const offside = await getChatRule('#-1001111111111');
    const tech = await getChatRule('#-1002222222222_99'); // topic inside same group
    const indoGroup = await getChatRule('#-1003333333333');

    expect(offside?.targetLang).toBe('id');
    expect(offside?.title).toBe('Media Offside');
    expect(tech?.targetLang).toBe('en');
    expect(tech?.sourceFilter).toBe('ar');
    expect(indoGroup).toBeNull(); // default is Asli (Off)

    const all = await listChatRules();
    expect(all).toHaveLength(2);
  });

  it('deletes chat rules cleanly', async () => {
    await setChatRule('#@MediaOffside', { title: 'Media Offside', targetLang: 'id' });
    await deleteChatRule('#@mediaoffside');
    expect(await getChatRule('#@MediaOffside')).toBeNull();
  });

  it('keeps API keys strictly in storage.local and never in storage.sync', async () => {
    await saveGlobalSettings({ provider: 'gemini', displayMode: 'replace' });
    await saveSecretSettings({ apiKey: 'secret-test-key' });

    expect((await getGlobalSettings()).provider).toBe('gemini');
    expect((await getSecretSettings()).apiKey).toBe('secret-test-key');

    const syncDump = await env.syncStore.get(null);
    expect(JSON.stringify(syncDump)).not.toContain('secret-test-key');
  });

  it('bumps cache epoch for cross-tab cache invalidation', async () => {
    expect(await getCacheEpoch()).toBe(0);
    const epoch = await bumpCacheEpoch();
    expect(epoch).toBeGreaterThan(0);
    expect(await getCacheEpoch()).toBe(epoch);
  });

  it('persists custom glossary, bumps cacheEpoch on update, resolves scoped overrides, and stores dismissed offers', async () => {
    await upsertGlossaryEntry({
      id: 'g1',
      source: 'كامل',
      target: 'lengkap',
      mode: 'replace',
      scope: 'global',
      targetLang: 'id',
      enabled: true,
    });
    const epoch1 = await getCacheEpoch();
    expect(epoch1).toBeGreaterThan(0);

    await upsertGlossaryEntry({
      id: 'g2',
      source: 'كامل',
      target: 'full clip',
      mode: 'replace',
      scope: '#@Offsideahdaff',
      targetLang: 'id',
      enabled: true,
    });

    const entries = await getGlossaryEntries();
    expect(entries).toHaveLength(2);

    const resolvedScoped = resolveActiveGlossary(entries, ['handle:@offsideahdaff'], 'id');
    expect(resolvedScoped).toHaveLength(1);
    expect(resolvedScoped[0]!.target).toBe('full clip');

    const resolvedEn = resolveActiveGlossary(entries, ['handle:@offsideahdaff'], 'en');
    expect(resolvedEn).toHaveLength(0);
    expect(computeGlossarySignature(resolvedScoped)).not.toBe('');

    await deleteGlossaryEntry('g2');
    expect(await getGlossaryEntries()).toHaveLength(1);

    await dismissAutoOffer('#@barca_New_arab');
    const dismissed = await getDismissedAutoOffers();
    expect(dismissed['handle:@barca_new_arab']).toBeGreaterThan(0);
  });

  it('exports JSON backups without API keys and strictly validates/sanitizes imports', async () => {
    const rule = await setChatRule('#@barca_New_arab', { title: 'Barca', targetLang: 'id' });
    await saveSecretSettings({ apiKey: 'SUPER_SECRET_DO_NOT_EXPORT' });
    const glossary = await upsertGlossaryEntry({
      id: 'g1',
      source: 'فيران',
      target: 'Ferran',
      mode: 'replace',
      scope: 'global',
      targetLang: 'all',
      enabled: true,
    });

    const payload = buildBackupPayload(
      {
        ...DEFAULT_GLOBAL_SETTINGS,
        provider: 'gemini',
        aiAssistProvider: 'openai-compat',
        hoverDelayMs: 300,
        enabledSites: { telegram: true, x: true, threads: true, discord: false, whatsapp: true, github: true },
        xFeedAutoMode: 'all-foreign',
      },
      [rule],
      glossary,
    );
    const json = JSON.stringify(payload);
    expect(payload.app).toBe('chatgloss');
    expect(json).not.toContain('SUPER_SECRET_DO_NOT_EXPORT');

    // Malformed & polluted JSON test
    const bad = parseAndValidateBackup('{"schemaVersion":2}');
    expect(bad.ok).toBe(false);

    const mixedRaw = JSON.stringify({
      schemaVersion: 1,
      app: 'telegloss',
      globalSettings: {
        hoverDelayMs: 9999,
        apiKey: 'injected-secret',
        byokBaseUrl: 'javascript:alert(1)',
        provider: 'google-free',
        aiAssistProvider: 'openai-compat',
        enabledSites: { telegram: true, x: false, discord: true, whatsapp: true },
        xFeedAutoMode: 'manual',
      },
      chatRules: [
        { chatKey: '#@Offsideahdaff', title: 'OFFSIDE', targetLang: 'en' },
        { chatKey: '', targetLang: 'invalid' },
      ],
      glossary: [
        { source: 'كامل', target: 'full clip', mode: 'replace', scope: 'global', enabled: true },
        { source: '', target: '', mode: 'replace', scope: 'global' },
      ],
    });
    const parsed = parseAndValidateBackup(mixedRaw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.summary).toEqual({ rulesCount: 1, glossaryCount: 1, skippedInvalid: 2 });
      expect(parsed.data.globalSettings.hoverDelayMs).toBe(600);
      expect(parsed.data.globalSettings.byokBaseUrl).toBeUndefined();
      expect((parsed.data.globalSettings as Record<string, unknown>).apiKey).toBeUndefined();
      expect(parsed.data.globalSettings.aiAssistProvider).toBe('openai-compat');
      expect(parsed.data.globalSettings.enabledSites).toEqual({
        telegram: true,
        x: false,
        threads: true,
        discord: true,
        whatsapp: true,
        github: true,
      });
      expect(parsed.data.globalSettings.xFeedAutoMode).toBe('manual');

      await mergeChatRules(parsed.data.chatRules);
      expect(Object.keys(await listChatRules())).toHaveLength(2);

      await replaceAllChatRules(parsed.data.chatRules);
      const replaced = await listChatRules();
      expect(replaced).toHaveLength(1);
      expect(replaced[0]!.chatKey).toBe('handle:@offsideahdaff');
    }
  });

  it('migrates legacy v2.0.0 xFeedAutoMode non-latin to all-foreign unless user explicitly chose non-latin', async () => {
    const { api, syncStore } = makeFakeApi();
    setBrowserApiForTests(api);

    // Default fresh settings should use all-foreign
    const initial = await getGlobalSettings();
    expect(initial.xFeedAutoMode).toBe('all-foreign');

    // Persisted v2.0.0 settings without xFeedAutoModeUserSet migrate cleanly
    await syncStore.set({
      [STORAGE_KEYS.GLOBAL]: {
        ...DEFAULT_GLOBAL_SETTINGS,
        xFeedAutoMode: 'non-latin',
        xFeedAutoModeUserSet: undefined,
      },
    });
    const migrated = await getGlobalSettings();
    expect(migrated.xFeedAutoMode).toBe('all-foreign');

    // Explicit user choice persists xFeedAutoModeUserSet: true and keeps non-latin
    await saveGlobalSettings({ xFeedAutoMode: 'non-latin' });
    const explicit = await getGlobalSettings();
    expect(explicit.xFeedAutoMode).toBe('non-latin');
    expect(explicit.xFeedAutoModeUserSet).toBe(true);
  });

  it('auto-migrates deprecated gemini-2.5-flash to gemini-3.5-flash-lite', async () => {
    const { api, syncStore } = makeFakeApi();
    setBrowserApiForTests(api);

    expect((await getGlobalSettings()).byokModel).toBe('gemini-3.5-flash-lite');

    await syncStore.set({
      [STORAGE_KEYS.GLOBAL]: {
        ...DEFAULT_GLOBAL_SETTINGS,
        byokModel: 'gemini-2.5-flash',
      },
    });
    expect((await getGlobalSettings()).byokModel).toBe('gemini-3.5-flash-lite');

    await syncStore.set({
      [STORAGE_KEYS.GLOBAL]: {
        ...DEFAULT_GLOBAL_SETTINGS,
        byokModel: 'gemini-3.1-flash-lite',
      },
    });
    expect((await getGlobalSettings()).byokModel).toBe('gemini-3.1-flash-lite');
  });

  it('defaults X and Threads feeds to Original (off), uiLocale to en, quickLangs to [en, id], and catchupTargetLang to en', async () => {
    const { api, syncStore } = makeFakeApi();
    setBrowserApiForTests(api);

    const fresh = await getGlobalSettings();
    expect(fresh.xFeedEnabled).toBe(false);
    expect(fresh.threadsFeedEnabled).toBe(false);
    expect(fresh.githubFeedEnabled).toBe(false);
    expect(fresh.githubFeedAutoMode).toBe('all-foreign');
    expect(fresh.githubFeedTargetLang).toBe('en');
    expect(fresh.uiLocale).toBe('en');
    expect(fresh.quickLangs).toEqual(['en', 'id']);
    expect(fresh.catchupTargetLang).toBe('en');

    await syncStore.set({
      [STORAGE_KEYS.GLOBAL]: {
        ...DEFAULT_GLOBAL_SETTINGS,
        xFeedEnabled: true,
        threadsFeedEnabled: true,
        githubFeedAutoMode: 'non-latin',
        xFeedUserSet: undefined,
        threadsFeedUserSet: undefined,
        githubFeedAutoModeUserSet: undefined,
      },
    });
    const migrated = await getGlobalSettings();
    expect(migrated.xFeedEnabled).toBe(false);
    expect(migrated.threadsFeedEnabled).toBe(false);
    expect(migrated.githubFeedEnabled).toBe(false);
    expect(migrated.githubFeedAutoMode).toBe('all-foreign');

    await saveGlobalSettings({ githubFeedAutoMode: 'non-latin' });
    const explicitGithubNonLatin = await getGlobalSettings();
    expect(explicitGithubNonLatin.githubFeedAutoMode).toBe('non-latin');
    expect(explicitGithubNonLatin.githubFeedAutoModeUserSet).toBe(true);

    await saveGlobalSettings({
      xFeedEnabled: true,
      threadsFeedEnabled: true,
      githubFeedEnabled: true,
      githubFeedAutoMode: 'all-foreign',
      catchupTargetLang: 'ja',
      uiLocale: 'ar',
      quickLangs: ['ja', 'es'],
    });
    const explicit = await getGlobalSettings();
    expect(explicit.xFeedEnabled).toBe(true);
    expect(explicit.xFeedUserSet).toBe(true);
    expect(explicit.threadsFeedEnabled).toBe(true);
    expect(explicit.threadsFeedUserSet).toBe(true);
    expect(explicit.githubFeedEnabled).toBe(true);
    expect(explicit.githubFeedAutoMode).toBe('all-foreign');
    expect(explicit.githubFeedUserSet).toBe(true);
    expect(explicit.catchupTargetLang).toBe('ja');
    expect(explicit.uiLocale).toBe('ar');
    expect(explicit.quickLangs).toEqual(['ja', 'es']);
  });

  it('preserves uiLocale, quickLangs, catchupTargetLang, and explicit feed states in JSON backup round-trips', () => {
    const payload = buildBackupPayload(
      {
        ...DEFAULT_GLOBAL_SETTINGS,
        xFeedEnabled: false,
        threadsFeedEnabled: true,
        githubFeedEnabled: true,
        githubFeedAutoMode: 'manual',
        uiLocale: 'ar',
        quickLangs: ['ja', 'es'],
        catchupTargetLang: 'ja',
      },
      [],
      [],
    );
    expect(payload.globalSettings.xFeedEnabled).toBe(false);
    expect(payload.globalSettings.threadsFeedEnabled).toBe(true);
    expect(payload.globalSettings.githubFeedEnabled).toBe(true);
    expect(payload.globalSettings.githubFeedAutoMode).toBe('manual');
    expect(payload.globalSettings.uiLocale).toBe('ar');
    expect(payload.globalSettings.quickLangs).toEqual(['ja', 'es']);
    expect(payload.globalSettings.catchupTargetLang).toBe('ja');

    const parsed = parseAndValidateBackup(JSON.stringify(payload));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.globalSettings.xFeedEnabled).toBe(false);
      expect(parsed.data.globalSettings.xFeedUserSet).toBe(true);
      expect(parsed.data.globalSettings.threadsFeedEnabled).toBe(true);
      expect(parsed.data.globalSettings.threadsFeedUserSet).toBe(true);
      expect(parsed.data.globalSettings.githubFeedEnabled).toBe(true);
      expect(parsed.data.globalSettings.githubFeedAutoMode).toBe('manual');
      expect(parsed.data.globalSettings.githubFeedUserSet).toBe(true);
      expect(parsed.data.globalSettings.uiLocale).toBe('ar');
      expect(parsed.data.globalSettings.quickLangs).toEqual(['ja', 'es']);
      expect(parsed.data.globalSettings.catchupTargetLang).toBe('ja');
    }
  });

  it('stores validated channel avatars strictly in storage.local with 200-entry LRU cap and excludes them from sync & backups', async () => {
    const { api, syncStore, localStore } = makeFakeApi();
    setBrowserApiForTests(api);

    const validWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    await saveChatAvatarsBatch({
      '   ': validWebp,
      'handle:@offside': validPng,
      'handle:@bad_svg': 'data:image/svg+xml;base64,PHN2Zy8+',
      'handle:@bad_url': 'https://evil.example/avatar.png',
      'handle:@too_big': `data:image/png;base64,${'A'.repeat(17000)}`,
    });

    const avatars = await getChatAvatarsMap();
    expect(Object.keys(avatars)).toEqual(['handle:@offside']);
    expect(avatars['handle:@offside']).toBe(validPng);

    // Valid Telegram peer key works too
    await saveChatAvatarsBatch({ '#-100111': validWebp });
    const withPeer = await getChatAvatarsMap();
    expect(withPeer['peer:-100111']).toBe(validWebp);

    // Never leaks into storage.sync or JSON backups
    expect((await syncStore.get(STORAGE_KEYS.CHAT_AVATARS))[STORAGE_KEYS.CHAT_AVATARS]).toBeUndefined();
    expect((await localStore.get(STORAGE_KEYS.CHAT_AVATARS))[STORAGE_KEYS.CHAT_AVATARS]).toBeDefined();
    const backup = buildBackupPayload(DEFAULT_GLOBAL_SETTINGS, [], []);
    expect(JSON.stringify(backup)).not.toContain(validWebp);

    await deleteChatAvatar('handle:@offside');
    expect((await getChatAvatarsMap())['handle:@offside']).toBeUndefined();

    // Enforce 200-entry LRU cap cleanly
    const bulk: Record<string, string> = {};
    for (let i = 0; i < 215; i++) {
      bulk[`peer:-1000${i}`] = validPng;
    }
    await saveChatAvatarsBatch(bulk);
    const capped = await getChatAvatarsMap();
    expect(Object.keys(capped).length).toBeLessThanOrEqual(200);
  });

  it('persists per-site pill layout strictly in storage.local, sanitizes inputs, and clears cleanly', async () => {
    const { api, syncStore, localStore } = makeFakeApi();
    setBrowserApiForTests(api);

    expect(sanitizeSitePillLayout({ anchorX: 'middle', anchorY: 'top', offsetX: 10, offsetY: 10 })).toBeNull();
    expect(sanitizeSitePillLayout({ anchorX: 'left', anchorY: 'top', offsetX: -5, offsetY: 20 })).toBeNull();

    await saveSitePillLayout('threads', {
      anchorX: 'left',
      anchorY: 'bottom',
      offsetX: 2,
      offsetY: 99,
      collapsed: true,
      customPosition: true,
    });
    await saveSitePillLayout('x', {
      anchorX: 'right',
      anchorY: 'top',
      offsetX: 44,
      offsetY: 28,
      collapsed: false,
      customPosition: true,
    });

    const threadsLayout = await getSitePillLayout('threads');
    expect(threadsLayout).toEqual({
      anchorX: 'left',
      anchorY: 'bottom',
      offsetX: 12,
      offsetY: 99,
      collapsed: true,
      customPosition: true,
    });
    expect(await getSitePillLayout('x')).toEqual({
      anchorX: 'right',
      anchorY: 'top',
      offsetX: 44,
      offsetY: 28,
      collapsed: false,
      customPosition: true,
    });
    expect(await getSitePillLayout('telegram')).toBeNull();

    await saveSitePillLayout('github', {
      anchorX: 'left',
      anchorY: 'top',
      offsetX: 24,
      offsetY: 90,
      collapsed: false,
      customPosition: true,
    });

    const map = await getPillLayoutMap();
    expect(Object.keys(map).sort()).toEqual(['github', 'threads', 'x']);

    // Never leaks into storage.sync or JSON backups
    expect((await syncStore.get(STORAGE_KEYS.PILL_LAYOUT))[STORAGE_KEYS.PILL_LAYOUT]).toBeUndefined();
    expect((await localStore.get(STORAGE_KEYS.PILL_LAYOUT))[STORAGE_KEYS.PILL_LAYOUT]).toBeDefined();
    const backup = buildBackupPayload(DEFAULT_GLOBAL_SETTINGS, [], []);
    expect(JSON.stringify(backup)).not.toContain('tgtr_pill_layout_v1');

    await clearSitePillLayout('github');
    expect(await getSitePillLayout('github')).toBeNull();
    await clearSitePillLayout('threads');
    expect(await getSitePillLayout('threads')).toBeNull();
    expect(await getSitePillLayout('x')).not.toBeNull();
  });
});
