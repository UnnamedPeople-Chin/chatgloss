import { afterEach, describe, expect, it, vi } from 'vitest';
import { translateWithGoogleFree } from '../src/background/providers/google-free';
import { findUntranslatedRuns, protectTokens, replaceUntranslatedRuns } from '../src/content/filter';
import {
  applyTranslatedSegmentValue,
  collectTranslatableSegments,
  decodeSegmentsPartially,
  encodeSegmentsForTranslation,
  fillFromFlatTranslation,
  segmentsCacheText,
} from '../src/content/segments';
import { DEFAULT_GLOBAL_SETTINGS } from '../src/shared/types';

function segmentsOf(html: string) {
  document.body.innerHTML = `<div id="host">${html}</div>`;
  const el = document.getElementById('host')!;
  return { el, segs: collectTranslatableSegments(el) };
}

function show(el: HTMLElement, segs: ReturnType<typeof segmentsOf>['segs'], values: Array<string | undefined>): string {
  segs.forEach((seg, i) => {
    seg.node.nodeValue = applyTranslatedSegmentValue(seg, values[i]!);
  });
  return el.innerHTML;
}

describe('sentence codec edge cases', () => {
  it('gives messages with different bullets or spacing their own cache entry', () => {
    const key = (html: string) => segmentsCacheText(segmentsOf(html).segs);
    const plain = key('Забирай <a>подарок</a>');
    expect(key('Забирай <a>подарок</a>')).toBe(plain);
    expect(key('- Забирай <a>подарок</a>')).not.toBe(plain);
    expect(key('<b>Новый</b> <i>релиз</i>')).not.toBe(key('<b>Новый </b><i>релиз</i>'));
  });

  it('retries the sentence before a lost marker too, so nothing shows twice', () => {
    const { segs } = segmentsOf('В этом <a href="#">боте</a> подписки<br>Что делаем?<br>Пока');
    expect(decodeSegmentsPartially('⟦0⟧ Di <a1>bot</a1> ini\nApa yang kita lakukan?\n⟦4⟧ Dah', segs)).toEqual([
      undefined, undefined, undefined, undefined, 'Dah',
    ]);
  });

  it('puts spaces between separately translated Japanese fragments', () => {
    const { el, segs } = segmentsOf('この<a href="#">ボット</a>では3,300件');
    const values = decodeSegmentsPartially('⟦0⟧ Bot ini punya 3,300', segs);
    fillFromFlatTranslation(segs, values, segs, ['Ini', 'bot', 'memiliki 3,300 item']);
    expect(show(el, segs, values)).toBe('Ini <a href="#">bot</a> memiliki 3,300 item');
  });

  it('does not add a space inside a word that is only partly bold', () => {
    const { el, segs } = segmentsOf('при<b>вет</b> всем');
    const values: Array<string | undefined> = segs.map(() => undefined);
    fillFromFlatTranslation(segs, values, segs, ['ha', 'lo', 'semua']);
    expect(show(el, segs, values)).toBe('ha<b>lo</b> semua');
  });

  it('does not double a full stop that sits outside the link', () => {
    const { el, segs } = segmentsOf('Читай <a href="#">тут</a>.');
    expect(show(el, segs, decodeSegmentsPartially('⟦0⟧ Baca <a1>di sini</a1>.', segs))).toBe(
      'Baca <a href="#">di sini</a>.',
    );
  });

  it('does not take 【2】 in the post for a line marker, and never shows raw tags', () => {
    const { segs } = segmentsOf('【2】看<b>这里</b><br>你好');
    expect(decodeSegmentsPartially('⟦0⟧ 【2】Lihat <a1>ini</a1>\n⟦2⟧ Halo', segs)[2]).toBe('Halo');
    expect(decodeSegmentsPartially('⟦0⟧ 【2】Lihat <a1>ini</a1>\n⟦2⟧ <a1>Halo</a1>', segs)[2]).toBeUndefined();
  });
});

describe('token masking', () => {
  const mask = (s: string) => protectTokens(s).maskedText;

  it('masks only the file name, not the words glued to it', () => {
    expect(mask('最新版本请下载message.apk然后安装')).toBe('最新版本请下载[[TG0]]然后安装');
    expect(mask('設定ファイルはconfig.jsonです')).toBe('設定ファイルは[[TG0]]です');
    expect(mask('смотри(README.md)')).toBe('смотри([[TG0]])');
    expect(mask('Udah gue coba.ini hasilnya')).toBe('Udah gue coba.ini hasilnya');
    expect(mask('отчёт.pdf TikTok-5.3(48.2.4).apk')).toBe('[[TG0]] [[TG1]]');
  });

  it('masks commands, mentions and hashtags right after an inline tag', () => {
    const { segs } = segmentsOf('Нажми <b>/start сейчас</b> и <b>@red_apple там</b> и <b>#free_games тут</b>');
    expect(mask(encodeSegmentsForTranslation(segs))).toBe(
      '⟦0⟧ Нажми <a1>[[TG2]] сейчас</a1> и <a3>[[TG0]] там</a3> и <a5>[[TG1]] тут</a5>',
    );
  });

  it('lets a glossary entry win over file-name masking', () => {
    const entry = { id: 'g', source: 'Node.js', target: 'NodeJS runtime', mode: 'translate', enabled: true };
    expect(protectTokens('Belajar Node.js yuk', [entry as never]).tokens).toEqual(['NodeJS runtime']);
  });
});

describe('leftover pass', () => {
  afterEach(() => vi.useRealTimers());

  it('leaves symbols, quoted words and names in an already-translated post alone', () => {
    const same = (s: string, target: string, detected: string) => findUntranslatedRuns(s, s, target, detected);
    expect(same('The coefficient αβ and Model α, β, γ', 'en', 'en')).toEqual([]);
    expect(same('Huruf αβγ dan Δx', 'id', 'en')).toEqual([]);
    expect(same('The word "спасибо" means thank you', 'id', 'en')).toEqual([]);
    expect(same('New song by BTS 방탄소년단 is out', 'en', 'en')).toEqual([]);
    expect(same('PASTE TO сюда', 'id', 'en')).toEqual(['сюда']);
    expect(same('and посмотреть видос now', 'en', 'en')).toEqual(['посмотреть видос']);
  });

  it('keeps words apart when a run touches Latin letters', () => {
    expect(replaceUntranslatedRuns('Gunakan微信untuk bayar', new Map([['微信', 'WeChat']]))).toBe(
      'Gunakan WeChat untuk bayar',
    );
  });

  it('gives up on a stalled second pass after 7 seconds and keeps the first result', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const fetchImpl = ((_u: string, init: RequestInit) => {
      calls++;
      if (calls === 1) return Promise.resolve(new Response(JSON.stringify([[['TEMPEL KE сюда', '']], null, 'en'])));
      return new Promise((_, reject) =>
        init.signal!.addEventListener('abort', () => reject(new DOMException('x', 'AbortError'))),
      );
    }) as unknown as typeof fetch;
    let text = '';
    void translateWithGoogleFree({
      text: 'PASTE TO сюда', targetLang: 'id', settings: DEFAULT_GLOBAL_SETTINGS, apiKey: '', fetchImpl,
    }).then((r) => (text = r.translatedText));
    await vi.advanceTimersByTimeAsync(7100);
    expect(calls).toBe(3);
    expect(text).toBe('TEMPEL KE сюда');
  });
});
