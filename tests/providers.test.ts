import { describe, expect, it, vi } from 'vitest';
import { dispatchTranslation } from '../src/background/index';
import { parseGoogleFreePayload, translateWithGoogleFree } from '../src/background/providers/google-free';
import { RequestQueue } from '../src/background/queue';
import { DEFAULT_GLOBAL_SETTINGS } from '../src/shared/types';

describe('Google Free provider', () => {
  it('parses multi-segment responses and restores protected tokens', async () => {
    const fakePayload = [
      [
        ['Menit 29 | Gol pertama Hull City vs Bournemouth [1-0]\n', 'د29 | هدف أول لـ هال سيتي ضد بورنموث [1-0]\n'],
        ['⚽ Lucas Gourna-Douath via [[TG0]]', '⚽ لوكاس غورنا-دواث via [[TG0]]'],
      ],
      null,
      'ar',
    ];

    const fakeFetch = vi.fn(async () =>
      new Response(JSON.stringify(fakePayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch;

    const result = await translateWithGoogleFree({
      text: 'د29 | هدف أول لـ هال سيتي ضد بورنموث [1-0]\n⚽ لوكاس غورنا-دواث via @offside_tv',
      targetLang: 'id',
      settings: DEFAULT_GLOBAL_SETTINGS,
      apiKey: '',
      fetchImpl: fakeFetch,
    });

    expect(result.detectedSourceLang).toBe('ar');
    expect(result.translatedText).toContain('Menit 29 | Gol pertama Hull City');
    expect(result.translatedText).toContain('@offside_tv');
    expect(result.provider).toBe('google-free');
  });

  it('rejects malformed payload safely', () => {
    expect(() => parseGoogleFreePayload({ bad: true })).toThrow();
  });

  it('masks glossary terms before Google Free request and restores exact custom target', async () => {
    let seenUrl = '';
    const fakeFetch = vi.fn(async (url: string | URL | Request) => {
      seenUrl = String(url);
      return new Response(
        JSON.stringify([
          [['Aston Villa goal [[TG0]]', 'هدف أستون فيلا [[TG0]]']],
          null,
          'ar',
        ]),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const result = await translateWithGoogleFree({
      text: 'هدف أستون فيلا كامل',
      targetLang: 'en',
      settings: DEFAULT_GLOBAL_SETTINGS,
      apiKey: '',
      glossary: [
        {
          id: 'g1',
          source: 'كامل',
          target: 'full clip',
          mode: 'replace',
          scope: 'global',
          enabled: true,
          updatedAt: 1,
        },
      ],
      fetchImpl: fakeFetch,
    });

    expect(decodeURIComponent(seenUrl)).toContain('[[TG0]]');
    expect(result.translatedText).toBe('Aston Villa goal full clip');
  });

  it('masks subdivision tag flags like England before Google Free request and restores them cleanly', async () => {
    const england = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}';
    const tweet = `AG is ready for another match against a Premier League team ${england}`;
    let seenQuery = '';

    const fakeFetch = vi.fn(async (url: string | URL | Request) => {
      const parsedUrl = new URL(String(url));
      seenQuery = parsedUrl.searchParams.get('q') ?? '';
      return new Response(
        JSON.stringify([
          [['AG siap untuk pertandingan lain melawan tim Liga Premier [[TG0]]', seenQuery]],
          null,
          'en',
        ]),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const result = await translateWithGoogleFree({
      text: tweet,
      targetLang: 'id',
      settings: DEFAULT_GLOBAL_SETTINGS,
      apiKey: '',
      fetchImpl: fakeFetch,
    });

    expect(seenQuery).toContain('[[TG0]]');
    expect(seenQuery).not.toContain(england);
    expect(seenQuery).not.toMatch(/[\u{E0020}-\u{E007F}]/u);
    expect(result.translatedText).toBe(
      `AG siap untuk pertandingan lain melawan tim Liga Premier ${england}`,
    );
  });
});

describe('BYOK dispatch (Gemini & DeepL)', () => {
  it('routes Gemini requests using x-goog-api-key header (never in URL)', async () => {
    let seenUrl = '';
    let seenHeaderKey = '';

    const fakeFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      seenUrl = String(url);
      const headers = init?.headers as Record<string, string>;
      seenHeaderKey = headers['x-goog-api-key'] ?? '';
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: '{"lang":"ar","text":"Tayangan ulang gol."}' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const result = await dispatchTranslation(
      { type: 'TRANSLATE_REQUEST', text: 'إعادة الهدف.', targetLang: 'id' },
      { ...DEFAULT_GLOBAL_SETTINGS, provider: 'gemini', byokModel: 'gemini-3.5-flash-lite' },
      'my-secret-gemini-key',
      fakeFetch,
    );

    expect(seenUrl).not.toContain('my-secret-gemini-key');
    expect(seenHeaderKey).toBe('my-secret-gemini-key');
    expect(result.translatedText).toBe('Tayangan ulang gol.');
    expect(result.detectedSourceLang).toBe('ar');
  });

  it('routes DeepL requests cleanly', async () => {
    const fakeFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          translations: [{ text: 'Goal replay.', detected_source_language: 'AR' }],
        }),
        { status: 200 },
      ),
    ) as unknown as typeof fetch;

    const result = await dispatchTranslation(
      { type: 'TRANSLATE_REQUEST', text: 'إعادة الهدف.', targetLang: 'en' },
      { ...DEFAULT_GLOBAL_SETTINGS, provider: 'deepl' },
      'deepl-key',
      fakeFetch,
    );

    expect(result.translatedText).toBe('Goal replay.');
    expect(result.detectedSourceLang).toBe('ar');
  });

  it('injects glossary rules and non-id/en target language into LLM system prompt without modifying DeepL token protection', async () => {
    let seenBody = '';
    const fakeFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      seenBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"lang":"id","text":"أين فيران الليلة؟"}' } }],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const result = await dispatchTranslation(
      {
        type: 'TRANSLATE_REQUEST',
        text: 'Ferran main gak malam ini?',
        targetLang: 'ar',
        glossary: [
          {
            id: 'g-llm',
            source: 'Ferran',
            target: 'فيران',
            mode: 'replace',
            scope: 'global',
            enabled: true,
            updatedAt: 1,
          },
        ],
      },
      { ...DEFAULT_GLOBAL_SETTINGS, provider: 'openai-compat', byokModel: 'gpt-4o-mini' },
      'openai-key',
      fakeFetch,
    );

    expect(seenBody).toContain('natural Arabic');
    expect(seenBody).toContain('Apply these exact glossary rules');
    expect(seenBody).toContain('Ferran');
    expect(seenBody).toContain('فيران');
    expect(result.translatedText).toBe('أين فيران الليلة؟');
  });
});

describe('RequestQueue', () => {
  it('deduplicates concurrent identical requests', async () => {
    const queue = new RequestQueue(2, 0);
    let calls = 0;
    const task = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 15));
      return 'ok';
    };

    const [a, b] = await Promise.all([
      queue.run('same-key', task),
      queue.run('same-key', task),
    ]);

    expect(a).toBe('ok');
    expect(b).toBe('ok');
    expect(calls).toBe(1);
  });
});
