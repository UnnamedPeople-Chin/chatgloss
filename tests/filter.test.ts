import { describe, expect, it } from 'vitest';
import {
  analyzeForeignScriptRatio,
  detectDominantOutputLangFromTexts,
  hasArabicScript,
  hasNonLatinScript,
  isLikelyIndonesianLatin,
  normalizeMathAlnum,
  protectTokens,
  restoreTokens,
  shouldApplyTranslation,
  shouldTranslateText,
} from '../src/content/filter';
import type { GlossaryEntry } from '../src/shared/types';

describe('script detection and skip rules', () => {
  it('detects Arabic football captions from Telegram channels', () => {
    const caption = 'د29 | هدف أول لـ هال سيتي ضد بورنموث [1-0]\n⚽ لوكاس غورنا-دواث..\n🅰️ سوريا توماني..';
    expect(hasArabicScript(caption)).toBe(true);
    expect(hasNonLatinScript(caption)).toBe(true);
    expect(shouldTranslateText(caption, 'id', 'ar', true).shouldTranslate).toBe(true);
    expect(shouldTranslateText(caption, 'en', 'auto', true).shouldTranslate).toBe(true);
  });

  it('supports Chinese, Vietnamese, and English under auto mode while restricting under ar/non-latin', () => {
    const chinese = '已解决！克劳码之前已经发过了';
    const vietnamese = 'Hello anh em nhé! Tin nhắn mới';
    const english = 'Hello, I need help with ETAP 24 Download';

    expect(shouldTranslateText(chinese, 'id', 'non-latin', true).shouldTranslate).toBe(true);
    expect(shouldTranslateText(chinese, 'id', 'ar', true).shouldTranslate).toBe(false);
    expect(shouldTranslateText(english, 'id', 'non-latin', true).shouldTranslate).toBe(false);
    expect(shouldTranslateText(english, 'id', 'auto', true).shouldTranslate).toBe(true);
    expect(shouldTranslateText(vietnamese, 'id', 'auto', true).shouldTranslate).toBe(true);
  });

  it('skips emoji-only, score-only, URL-only, and mention-only messages', () => {
    expect(shouldTranslateText('⚽🔥❤️', 'id', 'auto', true).shouldTranslate).toBe(false);
    expect(shouldTranslateText('[1-0]', 'id', 'auto', true).shouldTranslate).toBe(false);
    expect(shouldTranslateText('https://t.me/mediaoffside', 'id', 'auto', true).shouldTranslate).toBe(false);
    expect(shouldTranslateText('@offside_goals #football', 'id', 'auto', true).shouldTranslate).toBe(false);
    expect(shouldTranslateText('22:34', 'id', 'auto', true).shouldTranslate).toBe(false);
  });
});

describe('anti-Indonesia-baku guard', () => {
  it('skips casual Indonesian chat messages before network call when target is id', () => {
    const indoSamples = [
      'Pake method cina bro, mirip kek ya...',
      'Guapake metod yang cina* itu',
      'Penting ntar mepet* tetep cancel',
      'dahlah bingung, penting bisa lah',
      'Okeok',
      'Nice infohh',
    ];
    for (const msg of indoSamples) {
      expect(isLikelyIndonesianLatin(msg)).toBe(true);
      const decision = shouldTranslateText(msg, 'id', 'auto', true);
      expect(decision.shouldTranslate).toBe(false);
      expect(decision.reason).toBe('already-indonesian');
    }
  });

  it('still allows translating Indonesian messages when target is en', () => {
    const decision = shouldTranslateText('Pake method cina bro, mirip kek ya', 'en', 'auto', true);
    expect(decision.shouldTranslate).toBe(true);
  });

  it('blocks post-translation replacement when Google misdetects Indonesian slang as Malay/Javanese', () => {
    expect(
      shouldApplyTranslation(
        'Pake method cina bro',
        'Gunakan metode Cina saudara',
        'ms',
        'id',
        true,
      ),
    ).toBe(false);

    expect(
      shouldApplyTranslation(
        'Hello, I need help with ETAP 24',
        'Halo, saya butuh bantuan dengan ETAP 24',
        'en',
        'id',
        true,
      ),
    ).toBe(true);

    expect(
      shouldApplyTranslation(
        'إعادة الهدف.',
        'Tayangan ulang gol.',
        'ar',
        'id',
        true,
      ),
    ).toBe(true);
  });
});

describe('token protection', () => {
  it('preserves URLs, @mentions, #hashtags, /commands, and inline code around translation', () => {
    const original = 'شاهد https://example.com/goal?id=1 via @offside_tv #Goal `/replay`';
    const { maskedText, tokens } = protectTokens(original);

    expect(maskedText).not.toContain('https://example.com/goal?id=1');
    expect(maskedText).not.toContain('@offside_tv');
    expect(maskedText).not.toContain('#Goal');
    expect(maskedText).not.toContain('`/replay`');

    // Simulate translator adding spaces inside placeholder brackets.
    const translated = maskedText.replace('شاهد', 'Tonton').replace('[[TG0]]', '[[ TG 0 ]]');
    const restored = restoreTokens(translated, tokens);

    expect(restored).toBe('Tonton https://example.com/goal?id=1 via @offside_tv #Goal `/replay`');
  });

  it('masks Latin hashtags (#LIG, #BarçaCelta, #RZA) while leaving Arabic hashtags translatable', () => {
    const original = 'LaLiga #LIG #BarçaCelta #المباراة_القادمة #تاريخ_المباراة';
    const { maskedText, tokens } = protectTokens(original);

    expect(tokens).toEqual(['#LIG', '#BarçaCelta']);
    expect(maskedText).toContain('[[TG0]] [[TG1]]');
    expect(maskedText).toContain('#المباراة_القادمة');
    expect(maskedText).toContain('#تاريخ_المباراة');
    expect(shouldTranslateText('#تاريخ_المباراة', 'en', 'ar', true).shouldTranslate).toBe(true);
    expect(restoreTokens(maskedText, tokens)).toBe(original);
  });

  it('allows mixed English+Arabic updates even when detected lang matches targetLang, while skipping pure English', () => {
    expect(
      shouldApplyTranslation(
        'Photo, #المباراة_القادمة LaLiga Round 15',
        'Photo, #Next_Match LaLiga Round 15',
        'en',
        'en',
        true,
      ),
    ).toBe(true);

    expect(
      shouldApplyTranslation(
        'Barcelona vs Celta Vigo',
        'Barcelona vs. Celta Vigo',
        'en',
        'en',
        true,
      ),
    ).toBe(false);
  });

  it('normalizes Arabic Tatweel, Fullwidth Latin, and Unicode Small Caps', () => {
    expect(normalizeMathAlnum('عــــاجــــل')).toBe('عاجل');
    expect(normalizeMathAlnum('ＢＲＥＡＫＩＮＧ ＮＥＷＳ')).toBe('BREAKING NEWS');
    expect(normalizeMathAlnum('Bʀᴇᴀᴋɪɴɢ Nᴇᴡꜱ')).toBe('Breaking News');
  });

  it('masks flag emojis and Unicode tag sequences while keeping regular emojis intact', () => {
    const england = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}';
    const scotland = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';
    const wales = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}';
    const pirate = '\u{1F3F4}\u200D\u2620\uFE0F';
    const rainbow = '\u{1F3F3}\uFE0F\u200D\u{1F308}';
    const trans = '\u{1F3F3}\uFE0F\u200D\u26A7\uFE0F';
    const strayTags = '\u{E0067}\u{E007F}';

    const original = `Match ${england} ${scotland} ${wales} ${pirate} ${rainbow} ${trans} 🇬🇧 🇪🇸 🇮🇩 🏴 🏳️ ${strayTags} ⚽🔥❤️`;
    const { maskedText, tokens } = protectTokens(original);

    expect(tokens).toEqual([
      england,
      scotland,
      wales,
      pirate,
      rainbow,
      trans,
      '🇬🇧',
      '🇪🇸',
      '🇮🇩',
      '🏴',
      '🏳️',
      strayTags,
    ]);
    expect(maskedText).toContain('⚽🔥❤️');
    expect(maskedText).not.toMatch(/[\u{E0020}-\u{E007F}]/u);
    expect(maskedText).not.toContain('🇬🇧');
    expect(restoreTokens(maskedText, tokens)).toBe(original);

    // Restores spaced or fullwidth brackets returned by MT engines.
    const fwOutput = 'Pertandingan ［［ TG 0 ］］ & 【【TG1】】 ⚽🔥❤️';
    expect(restoreTokens(fwOutput, tokens)).toBe(`Pertandingan ${england} & ${scotland} ⚽🔥❤️`);
  });
});

describe('custom glossary masking and foreign script analysis', () => {
  it('applies glossary replace/protect rules longest-first with Tatweel and word-boundary safety', () => {
    const glossary: GlossaryEntry[] = [
      {
        id: '1',
        source: 'كامل',
        target: 'full clip',
        mode: 'replace',
        scope: 'global',
        enabled: true,
        updatedAt: 1,
      },
      {
        id: '2',
        source: 'هدف كامل',
        target: 'gol lengkap',
        mode: 'replace',
        scope: 'global',
        enabled: true,
        updatedAt: 2,
      },
      {
        id: '3',
        source: 'Barca',
        target: '',
        mode: 'protect',
        scope: 'global',
        enabled: true,
        updatedAt: 3,
      },
    ];

    const original = 'شاهد هدف كــــامل ثم كــــامل و كامله مع Barca عبر https://example.com/Barca';
    const { maskedText, tokens } = protectTokens(original, glossary);

    expect(maskedText).toContain('[[TG0]]'); // URL protected first
    expect(tokens[0]).toBe('https://example.com/Barca');

    const restored = restoreTokens(maskedText, tokens);
    expect(restored).toBe('شاهد gol lengkap ثم full clip و كامله مع Barca عبر https://example.com/Barca');
  });

  it('triggers auto-offer only when non-Latin ratio exceeds 60% with sufficient sample', () => {
    const arabicSample = analyzeForeignScriptRatio([
      'د29 | هدف أول لـ هال سيتي ضد بورنموث [1-0]',
      'يمتلك كريم أديمي فرصة ذهبية لإثبات نفسه مع برشلونة',
    ]);
    expect(arabicSample.shouldOffer).toBe(true);
    expect(arabicSample.dominantLabel).toBe('Teks Arab terdeteksi');

    const indoSample = analyzeForeignScriptRatio([
      'Pake method cina bro, mirip kek ya',
      'cek jam dibilang ntar mepet cancel',
    ]);
    expect(indoSample.shouldOffer).toBe(false);

    const mixedMajorityLatin = analyzeForeignScriptRatio([
      'Match preview Barcelona vs Celta Vigo tonight at Camp Nou',
      'Official lineup announced مرحبا',
    ]);
    expect(mixedMajorityLatin.shouldOffer).toBe(false);
  });

  it('detects dominant output language script accurately for Input Box Translator', () => {
    expect(detectDominantOutputLangFromTexts(['هدف أول لـ برشلونة'])).toBe('ar');
    expect(detectDominantOutputLangFromTexts(['巴塞罗那今晚获胜了'])).toBe('zh-CN');
    expect(detectDominantOutputLangFromTexts(['今日の試合はとても良い'])).toBe('ja');
    expect(detectDominantOutputLangFromTexts(['Отличный гол сегодня вечером'])).toBe('ru');
    expect(detectDominantOutputLangFromTexts(['Hello world football news'])).toBeNull();
  });
});
