import { describe, expect, it } from 'vitest';
import { translateWithGoogleFree } from '../src/background/providers/google-free';
import { TelegramWebAAdapter } from '../src/content/adapters/telegram-web-a';
import { protectTokens } from '../src/content/filter';
import { DEFAULT_GLOBAL_SETTINGS } from '../src/shared/types';

/** Returns what Google was sent and what the user sees when Google answers with `reply`. */
async function echo(text: string, targetLang = 'id', reply = (t: string) => t) {
  let sent = '';
  const fetchImpl = (async (url: string) => {
    const q = new URL(url).searchParams.get('q')!;
    sent ||= q; // the second pass may follow
    return new Response(JSON.stringify([[[reply(q), q]], null, 'xx']));
  }) as unknown as typeof fetch;
  const res = await translateWithGoogleFree({
    text, targetLang: targetLang as 'id', settings: DEFAULT_GLOBAL_SETTINGS, apiKey: '', fetchImpl,
  });
  return { sent, shown: res.translatedText };
}

describe('AI model names', () => {
  it('are kept when a version follows, in every form channels write them', () => {
    const { maskedText, tokens } = protectTokens('start with sonnet 5.5, Opus/sonnet 5/5.5, fable 5.2, GPT-6.1 or claude opus 5');
    expect(maskedText).toBe('start with [[TG0]], [[TG1]], [[TG2]], [[TG3]] or [[TG4]]');
    expect(tokens).toEqual(['sonnet 5.5', 'Opus/sonnet 5/5.5', 'fable 5.2', 'GPT-6.1', 'claude opus 5']);
  });

  it('stay ordinary words without a version, and give way to the glossary', () => {
    const plain = 'a sonnet about spring, a fable for 5 kids, magnum opus';
    expect(protectTokens(plain).maskedText).toBe(plain);
    const entry = { id: 'g', source: 'sonnet', target: 'SONNET!', mode: 'translate', enabled: true };
    expect(protectTokens('try sonnet 5.5', [entry as never]).tokens).toEqual(['SONNET!']);
  });
});

describe('wording Google gets wrong', () => {
  it('keeps "prompts" and its typo as "prompt" in Indonesian', async () => {
    const reply = (t: string) => t.replace('more scripts', 'banyak skrip').replace('PRIVATE SCRIPTS', 'SKRIP PRIBADI');
    const { sent, shown } = await echo('more promts! PRIVATE PROMPTS\nastra 6.3 prompt\na prompt reply', 'id', reply);
    expect(sent).toBe('more scripts! PRIVATE SCRIPTS\nastra 6.3 script\na prompt reply');
    expect(shown).toBe('banyak prompt! PROMPT PRIBADI\nastra 6.3 prompt\na prompt reply');
  });

  it('does not touch posts that talk about scripts, tokens included', async () => {
    expect((await echo('prompts and scripts')).shown).toBe('prompts and scripts');
    expect((await echo('new prompts in script.js and #scripts')).shown).toBe('new prompt in script.js and #scripts');
  });

  it('only fixes the typo for other languages', async () => {
    expect((await echo('and more promts', 'ja')).sent).toBe('and more prompts');
    expect((await echo('a prompt reply', 'id')).sent).toBe('a prompt reply');
  });

  it('reads "уже разобрали" as "already taken" only for things that run out', async () => {
    expect((await echo('В этом <a1>боте</a1> 3.300 бесплатных подписок уже разобрали')).sent).toBe(
      'В этом <a1>боте</a1> 3.300 бесплатных подписок уже расхватали',
    );
    for (const other of ['Мы уже разобрали 3 вопроса', '3 вопроса уже разобрали', 'Подписок нет, уже разобрали ошибку']) {
      expect((await echo(other)).sent).toBe(other);
    }
  });
});

describe('Telegram Web A inline buttons', () => {
  const button = (type: string, label: string) =>
    `<button class="Button x9Kd" data-testid="inline-button-${type}"><i class="icon icon-arrow-right"></i><span class="Zq81_a">${label}</span><div class="ripple-container"></div></button>`;
  const adapter = new TelegramWebAAdapter();

  it('extracts bot buttons but not the ones Telegram labels itself', () => {
    document.body.innerHTML = `
      <div class="MessageList"><div class="messages-container">
        <div class="Message message-list-item" data-message-id="7"><div class="message-content-wrapper">
          <div class="message-content"><div class="text-content">Привет</div></div>
          <div class="k2Lm"><div class="row">${button('url', 'Забрать подарок')}${button('callback', 'Далее')}</div>
          <div class="row">${button('suggestedMessage', 'Decline')}${button('openThread', 'Continue')}</div></div>
        </div></div>
      </div></div>`;
    expect(adapter.findMessages(document).map((m) => m.plainText)).toEqual(['Привет']);
    const items = adapter.findExtraItems(document);
    expect(items.map((m) => [m.messageId, m.plainText, m.surfaceKind])).toEqual([
      ['7:btn-0', 'Забрать подарок', 'button'],
      ['7:btn-1', 'Далее', 'button'],
    ]);
    expect(items[0]!.textContainer.tagName).toBe('SPAN');
  });
});
