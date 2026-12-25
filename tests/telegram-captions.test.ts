import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { translateWithGoogleFree } from '../src/background/providers/google-free';
import { TelegramWebKAdapter } from '../src/content/adapters/telegram-web-k';
import { protectTokens, restoreTokens } from '../src/content/filter';
import { TeleGlossController } from '../src/content/index';
import {
  applyTranslatedSegmentValue,
  collectTranslatableSegments,
  decodeSegmentsPartially,
  encodeSegmentsForTranslation,
} from '../src/content/segments';
import { setBrowserApiForTests, type BrowserApiLike } from '../src/shared/browser-api';
import { createInMemoryStorageArea, setChatRule } from '../src/shared/storage';
import {
  DEFAULT_GLOBAL_SETTINGS,
  type TranslateRequestMessage,
  type TranslateResponseMessage,
} from '../src/shared/types';

/** Mirrors tweb's wrapGroupedDocuments() output: the caption lives inside .document-container. */
function documentBubble(mid: string, docs: Array<{ mid: string; name: string; caption: string }>, extra = ''): string {
  return `
    <div class="bubble" data-mid="${mid}">
      <div class="bubble-content-wrapper">
        <div class="bubble-content">
          <div class="message spoilers-container">${docs
            .map(
              (d) =>
                `<div class="document-container" data-mid="${d.mid}"><div class="document-wrapper"><div class="document"><div class="document-name">${d.name}</div><div class="document-size">17 KB</div></div><div class="document-message">${d.caption}</div></div></div>`,
            )
            .join('')}<span class="time">20:13</span></div>
        </div>
        ${extra}
      </div>
    </div>`;
}

function chat(inner: string): string {
  return `
    <div id="column-center"><div class="chats-container">
      <div class="chat tabs-tab active" data-type="chat" data-peer-id="-100777">
        <div class="topbar"><div class="chat-info"><span class="peer-title">prompts</span></div></div>
        <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">${inner}</div></div></div>
      </div>
    </div></div>`;
}

function host(html: string): HTMLElement {
  document.body.innerHTML = `<div id="host">${html}</div>`;
  return document.getElementById('host')!;
}

/** Runs the codec against a canned provider reply and returns what the DOM would show. */
function render(el: HTMLElement, reply: string): string {
  const segs = collectTranslatableSegments(el);
  const decoded = decodeSegmentsPartially(reply, segs);
  segs.forEach((seg, i) => {
    seg.node.nodeValue = applyTranslatedSegmentValue(seg, decoded[i]!);
  });
  return el.innerHTML;
}

describe('Telegram Web K document captions and inline buttons', () => {
  const adapter = new TelegramWebKAdapter();

  it('extracts the caption of a document bubble without its file name or size', () => {
    document.body.innerHTML = chat(
      documentBubble('10', [{ mid: '10', name: 'CLAUDE.md', caption: 'video in comments<span class="time">20:13</span>' }]),
    );
    const msgs = adapter.findMessages(document);
    expect(msgs.map((m) => m.plainText)).toEqual(['video in comments']);
    expect(msgs[0]!.textContainer.className).toBe('document-message');
  });

  it('extracts every caption of a grouped document bubble plus inline keyboard buttons', () => {
    document.body.innerHTML = chat(
      documentBubble(
        '10',
        [
          { mid: '10', name: 'a.txt', caption: 'first caption' },
          { mid: '11', name: 'b.txt', caption: 'second caption' },
        ],
        `<div class="reply-markup"><div class="reply-markup-row"><button class="reply-markup-button rp"><span class="reply-markup-button-text">Забрать подарок</span></button></div></div>`,
      ),
    );
    expect(adapter.findMessages(document).map((m) => m.plainText)).toEqual(['first caption']);
    const extra = adapter.findExtraItems(document);
    expect(extra.map((m) => [m.messageId, m.plainText, m.surfaceKind])).toEqual([
      ['11', 'second caption', undefined],
      ['10:btn-0', 'Забрать подарок', 'button'],
    ]);
  });

  it('ignores documents quoted inside a reply', () => {
    document.body.innerHTML = chat(
      `<div class="bubble" data-mid="5"><div class="bubble-content"><div class="reply"><div class="document-container"><div class="document-message">quoted</div></div></div><div class="message">real text</div></div></div>`,
    );
    expect(adapter.findMessages(document).map((m) => m.plainText)).toEqual(['real text']);
  });
});

describe('inline sentence codec', () => {
  it('sends a sentence split by a link as one line and keeps spacing around the link', () => {
    const el = host('<b>В этом <a href="https://t.me/x">боте</a> 3.300 подписок</b><br>Что делаем?');
    expect(encodeSegmentsForTranslation(collectTranslatableSegments(el))).toBe(
      '⟦0⟧ В этом <a1>боте</a1> 3.300 подписок\n⟦3⟧ Что делаем?',
    );
    expect(render(el, '⟦0⟧ Dalam <a1>bot</a1> ini, 3.300 langganan\n⟦3⟧ Apa yang kita lakukan?')).toBe(
      '<b>Dalam <a href="https://t.me/x">bot</a> ini, 3.300 langganan</b><br>Apa yang kita lakukan?',
    );
  });

  it('blanks leading words that moved behind the link instead of leaving them untranslated', () => {
    const el = host('В этом <a href="#">боте</a> 3.300 подписок');
    expect(render(el, '⟦0⟧ <a1>Bot</a1> ini punya 3.300 langganan')).toBe(
      '<a href="#">Bot</a> ini punya 3.300 langganan',
    );
  });

  it('inserts spaces the source script does not use', () => {
    const el = host('この<a href="#">ボット</a>では3,300件');
    expect(render(el, '⟦0⟧ This <a1>bot</a1> has 3,300')).toBe('This <a href="#">bot</a> has 3,300');
  });

  it('gives the engine mentions and code as context but never rewrites them', () => {
    const el = host('Подпишись на <a href="#">@santa_bot</a> и запусти <code>npm run dev</code> сейчас');
    expect(encodeSegmentsForTranslation(collectTranslatableSegments(el))).toBe(
      '⟦0⟧ Подпишись на <a1>@santa_bot</a1> и запусти <a3>npm run dev</a3> сейчас',
    );
    expect(render(el, '⟦0⟧ Ikuti <a1>@santa_bot</a1> lalu jalankan <a3>npm jalankan dev</a3> sekarang')).toBe(
      'Ikuti <a href="#">@santa_bot</a> lalu jalankan <code>npm run dev</code> sekarang',
    );
  });

  it('keeps emoji, line breaks and list dashes as sentence boundaries', () => {
    const el = host('- <img class="emoji" alt="🍗"> Зовём <b>друзей</b>\nЗабираем <i>халяву</i>');
    expect(encodeSegmentsForTranslation(collectTranslatableSegments(el))).toBe(
      '⟦0⟧ Зовём <a1>друзей</a1>\n⟦2⟧ Забираем <a1>халяву</a1>',
    );
  });

  it('reports only the sentence whose tags were lost, dropped or reordered', () => {
    const el = host('Один <a href="#">два</a> три<br>Четыре<br>Пять <a href="#">шесть</a>');
    const segs = collectTranslatableSegments(el);
    const ok = decodeSegmentsPartially('⟦0⟧ Satu dua tiga\n⟦3⟧ Empat\n⟦4⟧ Lima <a1>enam</a1>', segs);
    expect(ok).toEqual([undefined, undefined, undefined, 'Empat', 'Lima ', 'enam']);
    const el2 = host('A <a href="#">b</a> c <a href="#">d</a> e');
    const segs2 = collectTranslatableSegments(el2);
    expect(decodeSegmentsPartially('⟦0⟧ x <a3>d</a3> y <a1>b</a1> z', segs2)).toEqual(Array(5).fill(undefined));
    expect(decodeSegmentsPartially('⟦0⟧ x <a1></a1> y <a3>d</a3> z', segs2)).toEqual(Array(5).fill(undefined));
  });
});

describe('mixed-script posts and file names', () => {
  it('masks file names so "message.txt" is not translated to "pesan.txt"', () => {
    const src = 'message.txt, TikTok_You-5.3(48.2.4).apk dan (CLAUDE.md). Selesai.Oke';
    const { maskedText, tokens } = protectTokens(src);
    expect(maskedText).toBe('[[TG0]], [[TG1]] dan ([[TG2]]). Selesai.Oke');
    expect(restoreTokens(maskedText, tokens)).toBe(src);
  });

  it('sends lines with leftover Russian again as a whole, named as Russian', async () => {
    const seen: string[] = [];
    const langs: string[] = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      const q = new URL(String(url)).searchParams.get('q')!;
      seen.push(q);
      langs.push(new URL(String(url)).searchParams.get('sl')!);
      const reply = seen.length === 1 ? '⟦0⟧ PASTE TO сюда\n⟦1⟧ halo\n⟦2⟧ dan посмотреть видос, в коментах!' : '⟦0⟧ TEMPEL KE sini\n⟦2⟧ dan tonton videonya, di komentar!';
      return new Response(JSON.stringify([[[reply, q]], null, seen.length === 1 ? 'en' : 'ru']));
    }) as unknown as typeof fetch;
    const res = await translateWithGoogleFree({
      text: '⟦0⟧ PASTE TO сюда\n⟦1⟧ hello\n⟦2⟧ и посмотреть видос, в коментах!',
      targetLang: 'id',
      settings: DEFAULT_GLOBAL_SETTINGS,
      apiKey: '',
      fetchImpl,
    });
    expect(seen).toHaveLength(2);
    expect(seen[1]).toBe('⟦0⟧ PASTE TO сюда\n⟦2⟧ и посмотреть видос, в коментах!');
    expect(langs).toEqual(['auto', 'ru']);
    expect(res.translatedText).toBe('⟦0⟧ TEMPEL KE sini\n⟦1⟧ halo\n⟦2⟧ dan tonton videonya, di komentar!');
    expect(res.incomplete).toBeUndefined();
    expect(res.detectedSourceLang).toBe('en');
  });

  it('replaces only the phrase when the whole line comes back with broken tags', async () => {
    const replies = ['⟦0⟧ halo <a1>сюда</a1>', '⟦0⟧ halo sini', 'sini'];
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify([[[replies.shift(), '']], null, 'en']))) as unknown as typeof fetch;
    const res = await translateWithGoogleFree({
      text: '⟦0⟧ hello <a1>сюда</a1>', targetLang: 'id', settings: DEFAULT_GLOBAL_SETTINGS, apiKey: '', fetchImpl,
    });
    expect(res.translatedText).toBe('⟦0⟧ halo <a1>sini</a1>');
  });

  it('retries a failed second pass, then reports the text as incomplete; skips non-Latin targets', async () => {
    let calls = 0;
    const fetchImpl = vi.fn(async () => {
      calls++;
      if (calls === 2 || calls === 3) return new Response('busy', { status: 429 });
      return new Response(JSON.stringify([[['PASTE KE сюда', '']], null, 'en']));
    }) as unknown as typeof fetch;
    const base = { text: 'PASTE TO сюда', settings: DEFAULT_GLOBAL_SETTINGS, apiKey: '', fetchImpl };
    const res = await translateWithGoogleFree({ ...base, targetLang: 'id' });
    expect([res.translatedText, res.incomplete, calls]).toEqual(['PASTE KE сюда', true, 3]);
    await translateWithGoogleFree({ ...base, targetLang: 'ru' });
    expect(calls).toBe(4);
  });
});

describe('controller on document posts', () => {
  let controller: TeleGlossController | undefined;
  let requests: string[];
  let reply: (text: string) => string;
  let isIncomplete: () => boolean;

  beforeEach(() => {
    requests = [];
    isIncomplete = () => false;
    const send = vi.fn(async (msg: unknown): Promise<TranslateResponseMessage> => {
      const req = msg as TranslateRequestMessage;
      requests.push(req.text);
      return { ok: true, translatedText: reply(req.text), detectedSourceLang: 'ru', provider: 'google-free', incomplete: isIncomplete() };
    });
    setBrowserApiForTests({
      storageSync: createInMemoryStorageArea(),
      storageLocal: createInMemoryStorageArea(),
      onStorageChanged: () => () => {},
      sendMessage: send as BrowserApiLike['sendMessage'],
      sendTabMessage: async () => undefined as never,
      queryActiveTab: async () => null,
      queryTelegramTabs: async () => [],
      openOptionsPage: async () => {},
      requestOriginPermission: async () => true,
    });
    window.location.hash = '#-100777';
  });

  afterEach(() => {
    controller?.destroy();
    setBrowserApiForTests(null);
  });

  it('translates caption and button in place, restores both, and reuses the cache', async () => {
    const caption = 'В этом <a href="#">боте</a> подписки';
    const btn = `<div class="reply-markup"><button class="reply-markup-button"><span class="reply-markup-button-text">Забрать подарок</span></button></div>`;
    document.body.innerHTML = chat(documentBubble('10', [{ mid: '10', name: 'a.md', caption }], btn));
    reply = (t) => (t.includes('подарок') ? 'Ambil hadiah' : '⟦0⟧ Langganan <a1>bot</a1> ini');
    await setChatRule('#-100777', { title: 'prompts', targetLang: 'id' });
    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 250));

    const cap = document.querySelector('.document-message')!;
    const button = document.querySelector('.reply-markup-button-text')!;
    expect(cap.textContent).toContain('Langganan bot ini');
    expect(document.querySelector('.document-name')!.textContent).toBe('a.md');
    expect(button.textContent).toBe('Ambil hadiah');
    expect(button.querySelector('[data-tgtr-owned]')).toBeNull();

    const before = requests.length;
    await controller.updateActiveChatLanguage('off');
    expect(cap.innerHTML).toBe(caption);
    expect(button.textContent).toBe('Забрать подарок');
    await controller.updateActiveChatLanguage('id');
    await new Promise((r) => setTimeout(r, 120));
    expect(cap.textContent).toContain('Langganan bot ini');
    expect(requests.length).toBe(before);
  });

  it('translates an incomplete message again later instead of caching it', async () => {
    document.body.innerHTML = chat(documentBubble('10', [{ mid: '10', name: 'a.md', caption: 'PASTE TO сюда' }]));
    let done = false;
    reply = () => (done ? 'TEMPEL KE sini' : 'PASTE KE сюда');
    isIncomplete = () => !done;
    await setChatRule('#-100777', { title: 'prompts', targetLang: 'id' });
    const timers: Array<() => void> = [];
    const realSetTimeout = window.setTimeout.bind(window);
    const spy = vi.spyOn(window, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
      if (ms === 10_000) timers.push(fn);
      else return realSetTimeout(fn, ms);
      return 0;
    }) as never);
    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 250));
    const cap = document.querySelector('.document-message')!;
    expect(cap.textContent).toContain('PASTE KE сюда');
    expect(timers).toHaveLength(1);

    done = true;
    timers[0]!();
    await new Promise((r) => setTimeout(r, 120));
    spy.mockRestore();
    expect(cap.textContent).toContain('TEMPEL KE sini');
    await controller.updateActiveChatLanguage('off');
    expect(cap.innerHTML).toBe('PASTE TO сюда');
  });

  it('retries only the broken sentence, piece by piece, when tags are lost', async () => {
    document.body.innerHTML = chat(
      documentBubble('10', [{ mid: '10', name: 'a.md', caption: 'Привет всем<br>Один <a href="#">два</a> (три)' }]),
    );
    reply = (t) =>
      t.includes('Привет') ? '⟦0⟧ Halo semua\n⟦1⟧ Satu dua (tiga)' : '⟦0⟧ Satu\n⟦1⟧ dua\n⟦2⟧ tiga)';
    await setChatRule('#-100777', { title: 'prompts', targetLang: 'id' });
    controller = new TeleGlossController(new TelegramWebKAdapter());
    await controller.start();
    await new Promise((r) => setTimeout(r, 250));

    expect(requests[1]).toBe('⟦0⟧ Один\n⟦1⟧ два\n⟦2⟧ (три)');
    expect(document.querySelector('.document-message')!.innerHTML).toContain(
      'Halo semua<br>Satu <a href="#">dua</a> ',
    );
  });
});
