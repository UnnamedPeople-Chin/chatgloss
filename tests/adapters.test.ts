import { beforeEach, describe, expect, it } from 'vitest';
import { cloneSanitizedOriginal, readOriginalElementText } from '../src/content/adapters/sanitize';
import { TelegramWebAAdapter } from '../src/content/adapters/telegram-web-a';
import { TelegramWebKAdapter } from '../src/content/adapters/telegram-web-k';
import { WhatsAppWebAdapter } from '../src/content/adapters/whatsapp-web';
import { DiscordWebAdapter } from '../src/content/adapters/discord-web';

describe('TelegramWebAAdapter', () => {
  const adapter = new TelegramWebAAdapter();

  beforeEach(() => {
    document.body.innerHTML = '';
    document.documentElement.className = 'theme-dark';
    window.location.hash = '#-1001987654321';
  });

  it('extracts Arabic video caption cleanly without views, signature, timestamp, Forwarded from, or Leave a comment', () => {
    document.body.innerHTML = `
      <div class="MiddleHeader">
        <div class="ChatInfo"><div class="fullName">Media Offside</div></div>
      </div>
      <div id="MiddleColumn">
        <div class="MessageList">
          <div class="messages-container">
            <div class="Message message-list-item" data-message-id="4501">
              <div class="content-inner">
                <div class="ForwardedFrom">Forwarded from OFFSIDE | تسجيل المباريات</div>
                <div class="Media"><video></video></div>
                <div class="text-content clearfix with-meta" dir="auto">
                  د29 | هدف أول لـ هال سيتي ضد بورنموث [1-0]<br>
                  <img class="emoji" alt="⚽" src="https://web.telegram.org/a/img-apple-64/26bd.png"> لوكاس غورنا-دواث..<br>
                  <img class="emoji" alt="🅰️" src="https://web.telegram.org/a/img-apple-64/1f170.png"> سوريا توماني..
                  <span class="MessageMeta" dir="ltr">
                    <span class="message-views">210</span>
                    <span class="message-signature">MUHAMMAD</span>
                    <span class="message-time">22:34</span>
                  </span>
                </div>
                <div class="Reactions"><button>❤️ 1</button></div>
              </div>
              <div class="CommentButton">Leave a comment</div>
            </div>
          </div>
        </div>
      </div>
    `;

    expect(adapter.getActiveChatKey()).toBe('peer:-1001987654321');
    expect(adapter.getActiveChatTitle()).toBe('Media Offside');
    expect(adapter.isDarkTheme()).toBe(true);

    const messages = adapter.findMessages(document);
    expect(messages).toHaveLength(1);

    const msg = messages[0]!;
    expect(msg.messageId).toBe('4501');
    expect(msg.originalDir).toBe('rtl');
    expect(msg.plainText).toContain('د29 | هدف أول لـ هال سيتي ضد بورنموث [1-0]');
    expect(msg.plainText).toContain('⚽ لوكاس غورنا-دواث..');
    expect(msg.plainText).toContain('🅰️ سوريا توماني..');
    expect(msg.plainText).not.toContain('210');
    expect(msg.plainText).not.toContain('MUHAMMAD');
    expect(msg.plainText).not.toContain('22:34');
    expect(msg.plainText).not.toContain('Forwarded from');
    expect(msg.plainText).not.toContain('Leave a comment');
  });

  it('ignores EmbeddedMessage reply quotes and picks only the real message text', () => {
    document.body.innerHTML = `
      <div class="Message message-list-item" data-message-id="4502">
        <div class="EmbeddedMessage">
          <div class="text-content">Quoted old message</div>
        </div>
        <div class="text-content" dir="auto">
          إعادة الهدف.
          <span class="MessageMeta">212 MUHAMMAD 22:34</span>
        </div>
      </div>
    `;

    const msgs = adapter.findMessages(document);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]!.plainText).toBe('إعادة الهدف.');
  });

  it('detects comment section open in Web A via back-button and Comments header', () => {
    document.body.innerHTML = `
      <div class="MiddleHeader">
        <div class="back-button"></div>
        <div class="info"><div class="title"><h3>Comments</h3></div></div>
      </div>
    `;
    expect(adapter.isCommentSectionOpen()).toBe(true);
  });

  it('extracts quoted reply text from EmbeddedMessage without author title', () => {
    document.body.innerHTML = `
      <div class="Message message-list-item" data-message-id="4509">
        <div class="EmbeddedMessage">
          <div class="message-text">
            <p class="embedded-text-wrapper">شلون اثنين اكرههم<img class="emoji" alt="❤️" src="https://web.telegram.org/a/h.png"></p>
            <div class="message-title"><span class="embedded-sender">خالد</span></div>
          </div>
        </div>
        <div class="text-content" dir="auto">
          وحاط فيران؟
          <span class="MessageMeta">00:29</span>
        </div>
      </div>
    `;

    const quotes = adapter.findReplyQuotes(document);
    expect(quotes).toHaveLength(1);
    expect(quotes[0]!.isReplyQuote).toBe(true);
    expect(quotes[0]!.plainText).toBe('شلون اثنين اكرههم❤️');
    expect(quotes[0]!.plainText).not.toContain('خالد');
  });

  it('extracts Web A pinned message, active header title with orig-text tracking, and sidebar rows without Archived/badges', () => {
    window.location.hash = '#-1001987654321';
    document.body.innerHTML = `
      <div id="LeftColumn">
        <div class="chat-list">
          <div class="ListItem Chat" data-peer-id="-1001987654321">
            <a href="#-1001987654321">
              <div class="info"><div class="fullName">برشلونة نيوز</div></div>
              <div class="subtitle">
                <p class="last-message"><span class="sender-name">خالد</span><span class="colon">: </span>هدف كوفنتري كامل</p>
                <div class="ChatBadge unread">3</div>
              </div>
            </a>
          </div>
          <div class="ListItem"><span>Archived Chats</span></div>
        </div>
      </div>
      <div class="MiddleHeader">
        <div class="ChatInfo"><div class="fullName" data-tgtr-orig-text="برشلونة نيوز">Barcelona News</div></div>
        <div class="HeaderPinnedMessageWrapper">
          <span class="title">Pinned Message</span>
          <p class="shared-canvas-container">Photo, #المباراة_القادمة الليغا</p>
          <button>Unpin</button>
        </div>
      </div>
    `;

    expect(adapter.getActiveChatTitle()).toBe('برشلونة نيوز');
    const headerTitle = adapter.findActiveHeaderTitle();
    expect(headerTitle?.surfaceKind).toBe('header-title');
    expect(headerTitle?.plainText).toBe('Barcelona News');

    const pinned = adapter.findPinnedMessage();
    expect(pinned?.surfaceKind).toBe('pinned');
    expect(pinned?.plainText).toBe('Photo, #المباراة_القادمة الليغا');
    expect(pinned?.plainText).not.toContain('Pinned Message');

    const rows = adapter.findSidebarRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.chatKeys).toEqual(['peer:-1001987654321']);
    expect(rows[0]!.originalTitle).toBe('برشلونة نيوز');
    expect(rows[0]!.titleItem?.plainText).toBe('برشلونة نيوز');
    expect(rows[0]!.previewItem?.plainText).toBe('هدف كوفنتري كامل');
    expect(rows[0]!.previewItem?.plainText).not.toContain('خالد');
    expect(rows[0]!.previewItem?.plainText).not.toContain('3');

    // Returns null for active header title when inside comment thread
    document.querySelector('.MiddleHeader')!.innerHTML = `
      <div class="back-button"></div>
      <div class="info"><div class="title"><h3>Comments</h3></div></div>
    `;
    expect(adapter.findActiveHeaderTitle()).toBeNull();
  });

  it('extracts Web A service/action pinned messages while skipping date dividers', () => {
    document.body.innerHTML = `
      <div class="MessageList">
        <div class="sticky-date"><span>Today</span></div>
        <div class="Message ActionMessage" data-message-id="499">
          <div class="action-message-content">
            <span>برشلونة نيوز</span> pinned "Photo, #المباراة_القادمة"
            <div class="Reactions">⭐ 15</div>
          </div>
        </div>
      </div>
    `;

    expect(adapter.findMessages(document)).toHaveLength(0);
    const services = adapter.findServiceMessages(document);
    expect(services).toHaveLength(1);
    expect(services[0]!.surfaceKind).toBe('service');
    expect(services[0]!.plainText).toBe('برشلونة نيوز pinned "Photo, #المباراة_القادمة"');
    expect(services[0]!.plainText).not.toContain('⭐ 15');
    expect(services[0]!.plainText).not.toContain('Today');
  });

  it('extracts Web A Poll, Link Preview (excluding site-name), Media Viewer caption, Profile Bio, and Compose input', () => {
    document.body.innerHTML = `
      <div id="MiddleColumn">
        <div class="MessageList">
          <div class="Message message-list-item" data-message-id="510">
            <div class="text-content">خبر عاجل<span class="MessageMeta">12:00</span></div>
            <div class="Poll">
              <div class="poll-question">من سيفوز الليلة؟</div>
              <div class="poll-answers">
                <div class="PollOption"><span class="poll-option-text">برشلونة</span><span class="poll-option-share">75%</span></div>
                <div class="PollOption"><span class="poll-option-text">سيلتا فيغو</span><span class="poll-option-share">25%</span></div>
              </div>
            </div>
            <div class="WebPage">
              <div class="site-name">MARCA</div>
              <div class="site-title">تشكيلة برشلونة المتوقعة</div>
              <div class="site-description">تقرير شامل قبل المباراة</div>
            </div>
          </div>
        </div>
        <div class="Composer">
          <div class="input-scroller"><div id="editable-message-text" contenteditable="true"></div></div>
        </div>
      </div>
      <div id="RightColumn">
        <div class="ProfileInfo">
          <div class="multiline-item"><span class="title">@barca_New_arab</span><span class="subtitle">Username</span></div>
          <div class="multiline-item"><span class="title">أخبار نادي برشلونة لحظة بلحظة</span><span class="subtitle">Bio</span></div>
        </div>
      </div>
      <div id="MediaViewer">
        <div class="MediaViewerFooter"><div class="caption">صورة من التدريبات <span class="MessageMeta">12:01</span></div></div>
      </div>
    `;

    const msgs = adapter.findMessages(document);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]!.plainText).toBe('خبر عاجل');

    const polls = adapter.findPollItems(document);
    expect(polls.map((p) => p.plainText)).toEqual(['من سيفوز الليلة؟', 'برشلونة', 'سيلتا فيغو']);
    expect(polls.every((p) => p.surfaceKind === 'poll')).toBe(true);

    const previews = adapter.findLinkPreviewItems(document);
    expect(previews.map((p) => p.plainText)).toEqual(['تشكيلة برشلونة المتوقعة', 'تقرير شامل قبل المباراة']);
    expect(previews.every((p) => p.surfaceKind === 'link-preview')).toBe(true);

    const caption = adapter.findMediaViewerCaption();
    expect(caption?.surfaceKind).toBe('media-caption');
    expect(caption?.plainText).toBe('صورة من التدريبات');

    const bios = adapter.findProfileBioItems();
    expect(bios).toHaveLength(1);
    expect(bios[0]!.surfaceKind).toBe('profile-bio');
    expect(bios[0]!.plainText).toBe('أخبار نادي برشلونة لحظة بلحظة');

    expect(adapter.getComposeInputElement()?.id).toBe('editable-message-text');

    (document.getElementById('MediaViewer') as HTMLElement).style.display = 'none';
    (document.getElementById('RightColumn') as HTMLElement).style.display = 'none';
    expect(adapter.findMediaViewerCaption()).toBeNull();
    expect(adapter.findProfileBioItems()).toEqual([]);
  });

  it('reports hasOpenChatPanel() false on empty Web A screen without picking sidebar data-chat-id', () => {
    window.location.hash = '';
    document.body.innerHTML = `
      <div id="LeftColumn">
        <div class="chat-list">
          <div class="ListItem Chat" data-chat-id="-100111">
            <a href="#-100111"><div class="info"><div class="fullName">OFFSIDE</div></div></a>
          </div>
        </div>
      </div>
      <div id="MiddleColumn"></div>
    `;

    expect(adapter.hasOpenChatPanel()).toBe(false);
    expect(adapter.getActiveChatKey()).toBeNull();
    expect(adapter.getActiveChatPeerId()).toBeNull();
  });
});

describe('TelegramWebKAdapter', () => {
  const adapter = new TelegramWebKAdapter();

  beforeEach(() => {
    document.body.innerHTML = '';
    document.documentElement.className = 'night';
    window.location.hash = '#-100999888777';
  });

  it('extracts message text in Web K without touching .time or .replies-footer', () => {
    document.body.innerHTML = `
      <div id="column-center">
        <div class="chat active" data-peer-id="-100999888777">
          <div class="top"><div class="chat-info"><span class="peer-title">OFFSIDE Goals</span></div></div>
          <div class="bubbles-inner">
            <div class="bubble" data-mid="801">
              <div class="bubble-content">
                <div class="message">
                  <span class="translatable-message">هدف كريستال بالاس الثاني كامل</span>
                  <span class="time">22:37</span>
                </div>
                <div class="replies-footer">Leave a comment</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    expect(adapter.getActiveChatTitle()).toBe('OFFSIDE Goals');
    expect(adapter.isDarkTheme()).toBe(true);

    const msgs = adapter.findMessages(document);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]!.messageId).toBe('801');
    expect(msgs[0]!.plainText).toBe('هدف كريستال بالاس الثاني كامل');
    expect(msgs[0]!.plainText).not.toContain('22:37');
    expect(msgs[0]!.plainText).not.toContain('Leave a comment');
  });

  it('skips .bubbles-remover.bubbles-inner and inactive tabs on real Web K (tweb) DOM, and excludes reactions-element', () => {
    window.location.hash = '#@barca_New_arab';
    document.body.innerHTML = `
      <div id="column-center">
        <div class="chat tabs-tab" data-peer-id="-100000111">
          <div class="top"><div class="chat-info"><span class="peer-title">Inactive Chat</span></div></div>
          <div class="bubbles">
            <div class="bubbles-remover-container">
              <div class="bubbles-remover bubbles-inner"></div>
            </div>
            <div class="scrollable">
              <div class="bubbles-inner">
                <div class="bubble" data-mid="11">
                  <div class="bubble-content">
                    <div class="message spoilers-container">Old inactive message<span class="time">10:00</span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="chat tabs-tab active" data-peer-id="-100999888777">
          <div class="top"><div class="chat-info"><span class="peer-title">برشلونة نيوز</span></div></div>
          <div class="bubbles scrolled-down">
            <div class="bubbles-remover-container">
              <div class="bubbles-remover bubbles-inner"></div>
            </div>
            <div class="scrollable">
              <div class="bubbles-inner">
                <div class="bubbles-date-group">
                  <div class="bubble" data-mid="22299">
                    <div class="bubble-content-wrapper">
                      <div class="bubble-content">
                        <div class="message spoilers-container" dir="auto">
                          يمتلك كريم أديمي فرصة ذهبية لإثبات نفسه مع برشلونة<br>
                          https://t.me/Goal_barca1/22299
                          <reactions-element class="reactions">⭐ ❤️ 5</reactions-element>
                          <span class="time">304 hamza alzubaidi 23:39</span>
                        </div>
                        <div class="replies-footer">Leave a comment</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const listEl = adapter.getMessageListContainer();
    expect(listEl).not.toBeNull();
    expect(listEl?.classList.contains('bubbles-remover')).toBe(false);
    expect(listEl?.closest('.chat.active')).not.toBeNull();

    const msgs = adapter.findMessages(listEl!);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]!.messageId).toBe('22299');
    expect(msgs[0]!.plainText).toContain('يمتلك كريم أديمي فرصة ذهبية');
    expect(msgs[0]!.plainText).not.toContain('Old inactive message');
    expect(msgs[0]!.plainText).not.toContain('⭐ ❤️ 5');
    expect(msgs[0]!.plainText).not.toContain('304');
    expect(msgs[0]!.plainText).not.toContain('hamza alzubaidi');
    expect(msgs[0]!.plainText).not.toContain('23:39');
    expect(msgs[0]!.plainText).not.toContain('Leave a comment');
  });

  it('detects Web K stacked discussion comment tab over parent channel and extracts comments', () => {
    window.location.hash = '#@barca_New_arab';
    document.body.innerHTML = `
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab active" data-type="chat" data-peer-id="-100999888777">
            <div class="top"><div class="chat-info"><span class="peer-title">برشلونة نيوز</span></div></div>
            <div class="bubbles">
              <div class="scrollable"><div class="bubbles-inner">
                <div class="bubble" data-mid="100"><div class="bubble-content"><div class="message">Channel post</div></div></div>
              </div></div>
            </div>
          </div>
          <div class="chat tabs-tab active" data-type="discussion" data-peer-id="-100555666777">
            <div class="top"><button class="sidebar-close-button"></button><div class="chat-info"><span class="peer-title">4 Comments</span></div></div>
            <div class="bubbles">
              <div class="bubbles-remover-container"><div class="bubbles-remover bubbles-inner"></div></div>
              <div class="scrollable">
                <div class="bubbles-inner">
                  <div class="bubble" data-mid="901">
                    <div class="bubble-content">
                      <div class="message spoilers-container" dir="auto">أداء رائع من اللاعب!<span class="time">23:55</span></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    expect(adapter.isCommentSectionOpen()).toBe(true);
    const listEl = adapter.getMessageListContainer();
    expect(listEl?.closest('[data-type="discussion"]')).not.toBeNull();
    const msgs = adapter.findMessages(listEl!);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]!.plainText).toBe('أداء رائع من اللاعب!');
  });

  it('detects real Web K .sidebar-header.topbar comments without data-type, reads parent hints via .peer-title, and extracts .reply-subtitle quotes', () => {
    window.location.hash = '#-2140669347';
    document.body.innerHTML = `
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab" data-type="chat">
            <div class="sidebar-header topbar">
              <div class="chat-info-container">
                <div class="chat-info"><span class="peer-title" data-peer-id="-100999888777">برشلونة نيوز</span></div>
              </div>
            </div>
            <div class="bubbles"><div class="scrollable"><div class="bubbles-inner"></div></div></div>
          </div>
          <div class="chat tabs-tab active">
            <div class="sidebar-header topbar">
              <button class="btn-icon sidebar-close-button"></button>
              <div class="chat-info-container">
                <div class="chat-info"><span class="peer-title">66 Comments</span></div>
              </div>
            </div>
            <div class="bubbles">
              <div class="scrollable">
                <div class="bubbles-inner">
                  <div class="bubble" data-mid="777">
                    <div class="bubble-content">
                      <div class="reply">
                        <div class="reply-content">
                          <div class="reply-title">ن</div>
                          <div class="reply-subtitle" dir="auto">شلون اثنين اكرههم<img class="emoji" alt="❤️" src="https://web.telegram.org/k/e.png"></div>
                        </div>
                      </div>
                      <div class="message spoilers-container" dir="auto">
                        وحاط فيران؟
                        <span class="time">00:29</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div class="input-message-input" data-placeholder="Comment"></div>
          </div>
        </div>
      </div>
    `;

    expect(adapter.isCommentSectionOpen()).toBe(true);
    expect(adapter.getActiveChatTitle()).toBe('66 Comments');
    expect(adapter.getParentChannelHints()).toEqual({
      chatKey: 'peer:-100999888777',
      title: 'برشلونة نيوز',
    });

    const quotes = adapter.findReplyQuotes(document);
    expect(quotes).toHaveLength(1);
    expect(quotes[0]!.isReplyQuote).toBe(true);
    expect(quotes[0]!.plainText).toBe('شلون اثنين اكرههم❤️');
    expect(quotes[0]!.plainText).not.toContain('وحاط فيران');
  });

  it('extracts Web K pinned message, active header title, and left sidebar rows while skipping hidden banners and Archived folder', () => {
    window.location.hash = '#@barca_New_arab';
    document.body.innerHTML = `
      <div id="column-left">
        <div class="chatlist-top">
          <ul class="chatlist">
            <li class="chatlist-chat"><span>Archived Chats</span></li>
          </ul>
        </div>
        <div class="chatlist-parts">
          <ul class="chatlist">
            <li class="chatlist-chat active" data-peer-id="-100999888777">
              <div class="dialog-title"><div class="user-title"><span class="peer-title">برشلونة نيوز</span></div></div>
              <div class="dialog-subtitle">
                <span class="user-last-message"><span class="peer-title">صالح</span>: <i>مقطع فيديو جديد</i></span>
                <span class="dialog-subtitle-badge badge">5</span>
              </div>
            </li>
            <li class="chatlist-chat" data-peer-id="-100111222">
              <div class="dialog-title"><span class="peer-title">AJA SENDIRI</span></div>
              <div class="dialog-subtitle"><span class="user-last-message"><span class="peer-title">evans.</span>: cek jam dibilang</span></div>
            </li>
          </ul>
        </div>
      </div>
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab active" data-type="chat">
            <div class="sidebar-header topbar">
              <div class="chat-info-container">
                <div class="chat-info"><span class="peer-title" data-peer-id="-100999888777">برشلونة نيوز <img class="emoji" alt="🔵"></span></div>
              </div>
              <div class="pinned-container pinned-message">
                <div class="pinned-message-title">Pinned Message</div>
                <div class="pinned-container-subtitle pinned-message-subtitle">
                  <div class="animated-super-row is-hiding">Old pinned</div>
                  <div class="animated-super-row">Photo, #المباراة_القادمة الليغا</div>
                </div>
                <button class="pinned-container-close"></button>
              </div>
            </div>
            <div class="bubbles"><div class="scrollable"><div class="bubbles-inner"></div></div></div>
          </div>
        </div>
      </div>
    `;

    const pinned = adapter.findPinnedMessage();
    expect(pinned?.surfaceKind).toBe('pinned');
    expect(pinned?.plainText).toBe('Photo, #المباراة_القادمة الليغا');
    expect(pinned?.plainText).not.toContain('Pinned Message');
    expect(pinned?.plainText).not.toContain('Old pinned');

    const headerTitle = adapter.findActiveHeaderTitle();
    expect(headerTitle?.surfaceKind).toBe('header-title');
    expect(headerTitle?.plainText).toBe('برشلونة نيوز 🔵');

    // Original title stays stable even if data-tgtr-orig-text is tracked after translation
    headerTitle!.textContainer.setAttribute('data-tgtr-orig-text', 'برشلونة نيوز');
    headerTitle!.textContainer.firstChild!.nodeValue = 'Barcelona News ';
    expect(adapter.getActiveChatTitle()).toBe('برشلونة نيوز');

    const rows = adapter.findSidebarRows();
    expect(rows).toHaveLength(2); // Archived Chats skipped!
    expect(rows[0]!.chatKeys).toEqual(['peer:-100999888777']);
    expect(rows[0]!.originalTitle).toBe('برشلونة نيوز');
    expect(rows[0]!.previewItem?.plainText).toBe(': مقطع فيديو جديد');
    expect(rows[0]!.previewItem?.plainText).not.toContain('صالح');
    expect(rows[0]!.previewItem?.plainText).not.toContain('5');
    expect(rows[1]!.originalTitle).toBe('AJA SENDIRI');

    // Hidden pinned message returns null
    document.querySelector('.pinned-message')!.classList.add('hide');
    expect(adapter.findPinnedMessage()).toBeNull();
  });

  it('extracts Web K main message even if .reply contains .translatable-message, extracts service messages, and detects recycled DOM text', () => {
    document.body.innerHTML = `
      <div class="bubbles-inner">
        <div class="bubble service is-date" data-mid="1"><div class="service-msg">Today</div></div>
        <div class="bubble service" data-mid="450">
          <div class="bubble-content">
            <div class="service-msg"><span class="peer-title">🔴 برشلونة نيوز 🔵</span> pinned "Photo, اللاليغا"</div>
            <reactions-element class="reactions">❤️ 15</reactions-element>
          </div>
        </div>
        <div class="bubble" data-mid="451">
          <div class="bubble-content">
            <div class="reply">
              <div class="reply-subtitle"><span class="translatable-message">اقتباس قديم</span></div>
            </div>
            <div class="message"><span class="translatable-message">الخبر الرئيسي الصحيح<span class="time">22:10</span></span></div>
          </div>
        </div>
      </div>
    `;

    const msgs = adapter.findMessages(document);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]!.plainText).toBe('الخبر الرئيسي الصحيح');

    const services = adapter.findServiceMessages(document);
    expect(services).toHaveLength(1);
    expect(services[0]!.surfaceKind).toBe('service');
    expect(services[0]!.plainText).toBe('🔴 برشلونة نيوز 🔵 pinned "Photo, اللاليغا"');

    // Recycled DOM node guard: mismatched rendered text falls back to fresh textContent
    const el = document.createElement('span');
    el.setAttribute('data-tgtr-orig-text', 'برشلونة نيوز');
    el.setAttribute('data-tgtr-rendered-text', 'Barcelona News');
    el.textContent = 'AJA SENDIRI';
    expect(readOriginalElementText(el)).toBe('AJA SENDIRI');
  });

  it('extracts Web K Poll, Link Preview, Media Viewer caption, Profile Bio, and Compose input while ignoring fake input mirror', () => {
    document.body.innerHTML = `
      <div id="column-center">
        <div class="chat tabs-tab active" data-type="chat" data-peer-id="-100999">
          <div class="bubbles"><div class="scrollable"><div class="bubbles-inner">
            <div class="bubble" data-mid="950">
              <div class="bubble-content">
                <div class="message"><span class="translatable-message">تحليل المباراة</span><span class="time">20:00</span></div>
                <div class="poll-element">
                  <div class="poll-question">أفضل لاعب؟</div>
                  <div class="poll-answer"><span class="poll-answer-text">بيدري</span><span class="poll-answer-percents">60%</span></div>
                  <div class="poll-answer"><span class="poll-answer-text">رافينيا</span><span class="poll-answer-percents">40%</span></div>
                </div>
                <div class="webpage">
                  <div class="webpage-name">Twitter</div>
                  <div class="webpage-title">تصريح المدرب بعد اللقاء</div>
                  <div class="webpage-text">تحدث المدرب عن أهمية الفوز</div>
                </div>
              </div>
            </div>
          </div></div></div>
          <div class="input-message-input input-field-input-fake" contenteditable="true">Mirror</div>
          <div class="input-message-input real-compose" contenteditable="true"></div>
        </div>
      </div>
      <div id="column-right">
        <div class="profile-content">
          <div class="row"><div class="row-title pre-wrap">t.me/barca_New_arab</div><div class="row-subtitle">Link</div></div>
          <div class="row"><div class="row-title pre-wrap">القناة الرسمية لأخبار النادي</div><div class="row-subtitle">Bio</div></div>
        </div>
      </div>
      <div class="media-viewer-whole">
        <div class="media-viewer-caption"><span class="translatable-message">لقطة الهدف الأول</span></div>
      </div>
    `;

    const msgs = adapter.findMessages(document);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]!.plainText).toBe('تحليل المباراة');

    const polls = adapter.findPollItems(document);
    expect(polls.map((p) => p.plainText)).toEqual(['أفضل لاعب؟', 'بيدري', 'رافينيا']);

    const previews = adapter.findLinkPreviewItems(document);
    expect(previews.map((p) => p.plainText)).toEqual(['تصريح المدرب بعد اللقاء', 'تحدث المدرب عن أهمية الفوز']);

    const caption = adapter.findMediaViewerCaption();
    expect(caption?.surfaceKind).toBe('media-caption');
    expect(caption?.plainText).toBe('لقطة الهدف الأول');

    const bios = adapter.findProfileBioItems();
    expect(bios).toHaveLength(1);
    expect(bios[0]!.plainText).toBe('القناة الرسمية لأخبار النادي');

    expect(adapter.getComposeInputElement()?.classList.contains('real-compose')).toBe(true);

    document.querySelector('#column-right')!.classList.add('hide');
    document.querySelector('.media-viewer-whole')!.classList.add('hide');
    expect(adapter.findProfileBioItems()).toEqual([]);
    expect(adapter.findMediaViewerCaption()).toBeNull();
  });

  it('reports hasOpenChatPanel() false on empty Web K screen and ignores nested subtitle data-peer-id on sidebar rows', () => {
    window.location.hash = '';
    document.body.innerHTML = `
      <div id="column-left">
        <div class="chatlist-parts">
          <ul class="chatlist">
            <li class="chatlist-chat" data-peer-id="555001">
              <div class="dialog-title"><span class="peer-title">bon</span></div>
              <div class="dialog-subtitle">
                <span class="user-last-message"><span class="peer-title" data-peer-id="-100999">صالح</span>: forwarded video</span>
              </div>
            </li>
          </ul>
        </div>
      </div>
      <div id="column-center">
        <div class="chats-container">
          <div class="chat tabs-tab" data-type="chat" data-peer-id="-100999">
            <div class="top"><div class="chat-info"><span class="peer-title">برشلونة نيوز</span></div></div>
            <div class="pinned-container pinned-message"><div class="pinned-message-subtitle">Photo</div></div>
            <div class="input-message-input" contenteditable="true"></div>
          </div>
        </div>
      </div>
    `;

    expect(adapter.hasOpenChatPanel()).toBe(false);
    expect(adapter.getActiveChatPeerId()).toBeNull();
    expect(adapter.getActiveChatKey()).toBeNull();
    expect(adapter.getMessageListContainer()).toBeNull();
    expect(adapter.getComposeInputElement()).toBeNull();
    expect(adapter.findPinnedMessage()).toBeNull();

    const rows = adapter.findSidebarRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.chatKeys).toEqual(['peer:555001']);
  });
});

describe('cloneSanitizedOriginal (XSS-safe hover preview)', () => {
  it('preserves Arabic formatting, line breaks, and emoji images while stripping scripts, handlers, and metadata', () => {
    const container = document.createElement('div');
    container.innerHTML = `
      <strong>د35 | هدف ثاني</strong><br>
      <img class="emoji" alt="⚽" src="https://web.telegram.org/a/emoji/ball.png" onerror="alert(1)">
      <a href="javascript:alert(2)">BadLink</a>
      <a href="https://example.com/clip">Clip</a>
      <script>window.__pwned = true;</script>
      <span class="MessageMeta">188 AMIR 22:36</span>
    `;

    const frag = cloneSanitizedOriginal(container, '.MessageMeta');
    const host = document.createElement('div');
    host.appendChild(frag);

    expect(host.querySelector('script')).toBeNull();
    expect(host.querySelector('.MessageMeta')).toBeNull();
    expect(host.querySelector('strong')?.textContent).toBe('د35 | هدف ثاني');
    expect(host.querySelector('br')).not.toBeNull();

    const img = host.querySelector('img');
    expect(img?.getAttribute('alt')).toBe('⚽');
    expect(img?.getAttribute('onerror')).toBeNull();

    const links = host.querySelectorAll('a');
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute('href')).toBe('https://example.com/clip');
    expect(links[0]?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(host.textContent).toContain('BadLink');
    expect(host.textContent).not.toContain('188 AMIR');
  });
});

describe('Adapter avatar hooks (Telegram Web K/A, WhatsApp, Discord)', () => {
  it('returns active chat and sidebar avatar containers cleanly across supported chat adapters', () => {
    window.location.hash = '#-100123';
    document.body.innerHTML = `
      <div id="column-left">
        <ul class="chatlist">
          <li class="chatlist-chat" data-peer-id="-100123">
            <avatar-element class="k-row-avatar"><img src="blob:https://web.telegram.org/row"></avatar-element>
            <div class="dialog-title"><span class="peer-title">Test Group</span></div>
          </li>
        </ul>
      </div>
      <div id="column-center">
        <div class="chat tabs-tab active" data-type="chat" data-peer-id="-100123">
          <div class="topbar"><div class="chat-info"><avatar-element class="k-hdr-avatar"><img src="blob:https://web.telegram.org/hdr"></avatar-element><span class="peer-title">Test Group</span></div></div>
        </div>
      </div>
    `;
    const webK = new TelegramWebKAdapter();
    expect(webK.getActiveChatAvatarElement()?.classList.contains('k-hdr-avatar')).toBe(true);
    expect(webK.findSidebarRows()[0]?.avatarElement?.classList.contains('k-row-avatar')).toBe(true);

    document.body.innerHTML = `
      <div id="LeftColumn"><div class="chat-list">
        <div class="ListItem Chat" data-peer-id="-100456">
          <div class="Avatar a-row-avatar"><img src="blob:https://web.telegram.org/arow"></div>
          <div class="info"><div class="fullName">Web A Group</div></div>
        </div>
      </div></div>
      <div id="MiddleColumn">
        <div class="MiddleHeader">
          <div class="ChatInfo"><div class="Avatar a-hdr-avatar"><img src="blob:https://web.telegram.org/ahdr"></div><div class="fullName">Web A Group</div></div>
        </div>
      </div>
    `;
    const webA = new TelegramWebAAdapter();
    expect(webA.getActiveChatAvatarElement()?.classList.contains('a-hdr-avatar')).toBe(true);
    expect(webA.findSidebarRows()[0]?.avatarElement?.classList.contains('a-row-avatar')).toBe(true);

    document.body.innerHTML = `
      <div id="main">
        <header><img id="wa-avatar" src="blob:https://web.whatsapp.com/av"><span title="WA Group">WA Group</span></header>
      </div>
    `;
    const wa = new WhatsAppWebAdapter();
    expect(wa.getActiveChatAvatarElement()?.id).toBe('wa-avatar');

    Object.defineProperty(window, 'location', {
      value: new URL('https://discord.com/channels/987654/111222'),
      configurable: true,
    });
    document.body.innerHTML = `
      <nav><div data-list-item-id="guildsnav___987654"><img id="dc-guild-av" src="https://cdn.discordapp.com/icons/987654/a.png"></div></nav>
      <main><header><h1>general</h1></header></main>
    `;
    const dc = new DiscordWebAdapter();
    expect(dc.getActiveChatAvatarElement()?.id).toBe('dc-guild-av');
  });
});
