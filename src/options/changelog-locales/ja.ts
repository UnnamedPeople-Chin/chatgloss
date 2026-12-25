import type { LocalizedReleaseMap } from '../changelog-i18n';

export const JA_CHANGELOG_RELEASES: LocalizedReleaseMap = {
  Unreleased: {
    sections: [
      {
        heading: 'Planned (V2.6+)',
        items: [
          {
            text: 'Safari Web Extension 対応ラッパーおよびサイト別のカスタムショートカット設定。',
          },
        ],
      },
    ],
  },
  '2.5.2': {
    summary:
      '2 つの言語が混在する投稿で、英語投稿内のロシア語など一部の文が未翻訳のまま残る問題を修正しました。',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: '混在投稿に残る外国語テキスト（Google Translate Free）',
            text: '外国語の部分だけでなく混在した行全体を再送信し、応答をより長く待ち、リクエストが失敗した場合は再試行します。',
          },
          {
            lead: '途中までの翻訳が残り続ける問題',
            text: '不完全な翻訳はキャッシュされなくなり、Telegram のメッセージは数秒後に自動で補完されます。以前のバージョンで保存された不完全な結果も破棄されます。',
          },
          {
            lead: 'Antigravity',
            text: '製品名を翻訳せず、そのまま表示します。',
          },
        ],
      },
    ],
  },
  '2.5.1': {
    summary:
      'AI 系やプレゼント企画のチャンネルで Google Translate Free が誤訳しがちな語を修正し、Telegram Web A のインラインボタン翻訳に対応しました。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Telegram Web A のインラインボタン',
            text: 'ボットやチャンネルが投稿の下に置くボタンを翻訳します（Telegram Web K は 2.5.0 で対応済み）。提案投稿の承認や拒否など、Telegram 自身が表示するボタンは変更しません。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'AI モデル名',
            text: '`sonnet 5.5`、`Opus/sonnet 5/5.5`、`fable 5.2` などの名前を詩や童話と訳さず、そのまま残します。バージョン番号がない場合は通常の単語として翻訳し、カスタム用語集を優先します。',
          },
          {
            lead: 'インドネシア語の「prompt」（Google Translate Free）',
            text: '`perintah`、`petunjuk`、`promosi` ではなく `prompt` と表示し、よくある誤字 `promts` もすべての翻訳先言語で認識します。',
          },
          {
            lead: 'ロシア語のプレゼント企画表現（Google Translate Free）',
            text: 'サブスクリプション、アカウント、チケットなどの `уже разобрали` を「削除された」ではなく「すでに配布終了」の意味で解釈します。',
          },
          {
            lead: 'キャッシュの更新',
            text: '以前のバージョンで保存された翻訳は再利用されないため、修正後の訳がすぐに表示されます。',
          },
        ],
      },
    ],
  },
  '2.5.0': {
    summary:
      'コードを保護する GitHub Markdown・Discussions 翻訳を追加し、リンク跨ぎの全文翻訳と混在スクリプト補完を強化、Telegram Web K のドキュメントキャプションとインラインボタンに対応し、エラー表示の再帰ループも解消しました。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'GitHub Markdown・Discussions 対応 (`github.com`)',
            text: 'README、Issue/PR 本文、Discussions、タイトル、表、入れ子リスト、`<details>` の要約を `<pre>`・`<code>`・`<kbd>`・バッジ・`<svg>` を壊さずその場で翻訳します。初期状態は `原文` のオプトインで、有効時は `all-foreign`、Smart Catch-up やコメント `<textarea>` 翻訳にも対応します。',
          },
          {
            lead: 'Telegram Web K ドキュメントキャプション＆インラインボタン翻訳',
            text: '`.document-container > .document-message` 内のキャプション（グループ添付を含む、ファイル名・サイズは保護）を抽出し、`.reply-markup-button-text` インラインボタンも自然に翻訳します。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'リンク・装飾を跨ぐ全文翻訳コーデック',
            text: 'リンクや太字・斜体で分断された文を `<aN>...</aN>` タグ付きで1行にまとめて翻訳し、自然な語順とスペースを維持します。レイアウト対応の `v5:` キャッシュキーと文単位のフォールバックも導入しました。',
          },
          {
            lead: '混在言語の2段目翻訳とファイル名保護',
            text: 'Google Translate Free で混在投稿に残った非ラテン語句を自動補完し（2.5秒上限、ギリシャ文字や引用語は保護）、`message.txt` や `CLAUDE.md` などのファイル名を隣接する日本語やカスタム用語集を壊さず保護します。',
          },
          {
            lead: 'エラー表示の再帰ループ防止と再読み込み検知',
            text: '全アダプターとコントローラーで `[data-tgtr-owned="true"]` 要素を除外してエラーの入れ子化を防ぎ、`Extension context invalidated` 検知時はスキャンを停止してタブ更新案内を表示します。',
          },
        ],
      },
    ],
  },
  '2.4.2': {
    summary:
      'サイト別スマート初期配置と位置保存に対応したドラッグ移動フローティングバー、ワンクリックの最小化/展開チップ、および Auto-Offer / Smart Catch-up の適応展開方向を追加しました。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'サイト別のスマート初期配置',
            text: '各プラットフォームの主要UIを避けて配置します（Threads は検索やボタンを避けた右下、X はトレンドや Grok/DM ボタン左側の右下、Telegram/WhatsApp/Discord は右上）。',
          },
          {
            lead: 'サイト別永続ドラッグ＆キーボード移動',
            text: '`CG` グリップをドラッグして四隅へスナップし `storage.local` にサイト別保存（同一サイトタブ間で同期）、ダブルクリックまたは `Home` で初期化、矢印キーや `Enter` 操作にも対応します。',
          },
          {
            lead: '最小化チップ＆適応型オーバーレイ',
            text: 'いつでも `CG` + 言語のコンパクトチップに折りたため、Auto-Offer と Smart Catch-up パネルはツールバー位置に応じて上下・左右へ見切れず展開します。',
          },
        ],
      },
    ],
  },
  '2.4.1': {
    summary:
      'Unicode 国旗・地域タグ絵文字における機械翻訳のハルシネーションや国旗の誤置換を防止し、古いキャッシュを自動的に無効化します。',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: '国旗絵文字と Unicode タグシーケンス保護',
            text: '地域タグ旗（`🏴󠁧󠁢󠁥󠁮󠁧󠁿`, `🏴󠁧󠁢󠁳󠁣󠁴󠁿`, `🏴󠁧󠁢󠁷󠁬󠁳󠁿`）、ZWJ 旗（`🏴‍☠️`, `🏳️‍🌈`, `🏳️‍⚧️`）、国旗（`🇬🇧`, `🇪🇸`, `🇮🇩`）、単体旗（`🏴`, `🏳️`）、および孤立した Unicode タグ符号位置（`U+E0020..U+E007F`）を翻訳エンジン送信前に `protectTokens` で `[[TGn]]` プレースホルダーとして保護し、通常の絵文字を保ちつつ全角括弧への変換も正しく復元します。',
          },
          {
            lead: 'キャッシュキープレフィックス自動更新 (`v4:`)',
            text: '`makeCacheKey` のプレフィックスを `v3:` から `v4:` へ更新し、IndexedDB に残った破損済みの国旗翻訳をアップデート後に自動リフレッシュします。',
          },
        ],
      },
    ],
  },
  '2.4.0': {
    summary:
      'ストア公開＆配布キット: Chrome Web Store / Firefox Add-ons / AMO ソース ZIP 再現パッケージャー、マニフェスト＆ `_locales` 検証、Firefox AMO `data_collection_permissions`、プライバシーポリシー＆ GitHub Pages、8言語ストア掲載文、およびプロモ画像自動生成 (`1280x800`, `440x280`, `1400x560`)。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '再現可能なストアリリースZIP生成 (`npm run package`)',
            text: 'Chrome / Firefox MV3 マニフェストを検証し、POSIX パス形式の ZIP アーカイブ（`chatgloss-chrome-v2.4.0.zip`、`chatgloss-firefox-v2.4.0.zip`、`chatgloss-source-v2.4.0.zip`、`SHA256SUMS.txt`）を出力します。',
          },
          {
            lead: 'プライバシーポリシー、審査ガイド、8言語ストア説明文',
            text: '`PRIVACY.md`、GitHub Pages 用静的サイト (`docs/index.html`, `docs/privacy.html`)、CWS / AMO 提出用ガイド (`store/REVIEWER_GUIDE.md`)、8言語のストア掲載テキスト (`store/listings.json`) を収録しました。',
          },
          {
            lead: 'ストア向けスクリーンショット＆バナー自動生成 (`npm run gen:store-assets`)',
            text: 'ビルド済み拡張 UI から 5枚の `1280x800` スクリーンショット、`440x280` 小タイル、`1400x560` マーキーバナーを自動生成します。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'ストア申請向けマニフェスト整備',
            text: '`manifests/base.json` に GitHub `homepage_url` を追加し、`manifests/firefox.json` を本番 Gecko ID (`chatgloss@unnamedpeople-chin.github.io`)、`strict_min_version` `140.0`、`data_collection_permissions` 対応へ更新しました。',
          },
        ],
      },
    ],
  },
  '2.3.0': {
    summary:
      '保存済みチャンネルとポップアップでのチャンネル/グループアイコン表示、Threads DM と X DM の完全翻訳（共有投稿カード含む）、入力欄が空になった際の即時自動非表示と長文スクロール時の位置補正、および全8言語対応の更新履歴。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '保存済みチャンネルとポップアップでのアバター表示',
            text: 'Telegram Web K/A のサイドバーとアクティブヘッダー、WhatsApp Web および Discord Web のヘッダーから `64x64` の円形サムネイルを自動取得してローカル `storage.local` に保存し（最大 200 件 LRU、同期・JSON バックアップには含めません）、コメントルール `(Komentar)` は親チャンネルのアバターを継承、未取得時はカラフルなモノグラムを表示します。',
          },
          {
            lead: 'Threads DM と X DM のチャット翻訳',
            text: 'Threads の `/messages` 会話および X の `[data-testid="messageEntry"]` ダイレクトメッセージ内で、送受信バブルと共有投稿カード（`<a>` およびクリック可能なカードラッパー）の本文をインプレース翻訳し、ホバー原文、Hybrid AI、Smart Catch-up に対応。受信トレイ一覧、メンバー数、時刻、ユーザー名、プレースホルダーは保護します。',
          },
          {
            lead: 'アプリ言語に連動する更新履歴',
            text: '設定 -> データとバージョン内のリリース要約、カテゴリタグ、項目本文が、選択中のアプリ言語（英語、インドネシア語、スペイン語、ポルトガル語、アラビア語 RTL、簡体字中国語、日本語、ロシア語）に自動で切り替わります。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: '入力欄が空になったら翻訳バーを即時自動非表示',
            text: '`ComposeTextObserver` によりエディタの DOM 変更とセッション状態を監視し、送信後や全文削除後（Lexical/Slate/DraftJS の非同期クリア含む）にフォーカス移動を待たず即座に閉じ、`readComposeText` でゼロ幅文字やプレースホルダー要素を除外します。',
          },
          {
            lead: '長文スクロール入力欄でのバー位置クランプ',
            text: '`computeVisibleAnchorRect` で入力欄の領域をスクロールコンテナとビューポートの表示範囲に交差させ、スクロール・リサイズイベントを追従させることで、長文下書き時にバーが上のメッセージへ被らないように修正しました。',
          },
        ],
      },
    ],
  },
  '2.2.0': {
    summary:
      '15以上の翻訳先言語と8つのUI言語（デフォルト英語・アラビア語RTL完全対応）へのグローバル展開、カスタム可能な2つのクイックスロット、WebExtension標準 `_locales/` 統合、汎用スマート同言語ガードを実装。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '15の対象言語とカスタマイズ可能なクイックスロット',
            text: '英語 (`en`)、インドネシア語 (`id`)、スペイン語 (`es`)、ポルトガル語 (`pt`)、アラビア語 (`ar`・自動RTL)、簡体字中国語 (`zh-CN`)、日本語 (`ja`)、韓国語 (`ko`)、ロシア語 (`ru`)、フランス語 (`fr`)、ドイツ語 (`de`)、トルコ語 (`tr`)、ベトナム語 (`vi`)、タイ語 (`th`)、ヒンディー語 (`hi`) に対応し、2つのクイックスロットをピル、ポップアップ、Smart Catch-up間で同期します。',
          },
          {
            lead: '英語標準の8言語UI + アラビア語RTL対応',
            text: '初期UI言語を英語 (`en`) とし、設定画面から自動（ブラウザ）、英語、インドネシア語、スペイン語、ブラジルポルトガル語、アラビア語 (`dir="rtl"`)、簡体字中国語、日本語、ロシア語へ即座に切り替え可能になりました。',
          },
          {
            lead: 'WebExtension ネイティブ `_locales/` メタデータ',
            text: '`assets/_locales/{en,id,es,pt_BR,ar,zh_CN,ja,ru}/messages.json` と `"default_locale": "en"` を Chrome・Firefox ビルド向けに同梱しました。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'マルチスクリプト対応のスマートガードと既定値更新',
            text: '全文字種で翻訳後スキップ判定を強化しつつ混在投稿の翻訳を維持し、既定設定を更新、入力バーへポルトガル語・ヒンディー語のSVG国旗を追加し、DeepL (`PT-BR`)・Hybrid AI・ポップアップ・チャンネルルール・用語集で全15言語を有効化しました。',
          },
        ],
      },
    ],
  },
  '2.1.2': {
    summary:
      'すべての対応サイト（`Telegram`、`X`、`Threads`、`Discord`、`WhatsApp`）をデフォルトで **`原文`** モードから開始し、Smart Catch-up の出力言語遵守とヘッダー上の即時言語切替を追加。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Smart Catch-up ヘッダーの言語切替トグル',
            text: '要約パネル上部で言語を即時切替でき、スナップショット単位のキャッシュと連続切替時の古いリクエスト破棄に対応しました。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: '全サイトが `原文` モードで開始',
            text: 'X と Threads の Feed Mode も初期状態を **`原文`** に変更し、設定画面の3択セレクターと既存設定の初回マイグレーションを追加しました。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Smart Catch-up の出力言語遵守',
            text: '`catchup` と `explain` のシステムプロンプトを強化し、画面上の投稿が他言語でも指定言語のJSON要約を安定出力するように改善しました。',
          },
        ],
      },
    ],
  },
  '2.1.1': {
    summary:
      '新しい **`AQ.`** プレフィックスの Google AI Studio API キーで `gemini-2.5-flash` が `404 NOT_FOUND` になる問題を修正し、標準モデルを **`gemini-3.5-flash-lite`** へ更新。',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Gemini 既定モデルを `gemini-3.5-flash-lite` へ変更・自動移行',
            text: '既定モデルを `gemini-3.5-flash-lite` へ更新し、保存済みの `gemini-2.5-flash` 設定を自動移行します。',
          },
          {
            lead: 'API エラー表示改善と思考パートの除外',
            text: '`404` / `503` / `400` (`API_KEY_INVALID`) のサーバー詳細を正しく表示し、Gemini 3.x の `thought: true` パートをスキップします。',
          },
          {
            lead: 'Google AI Studio 手順ガイド更新',
            text: '`AQ.` と `AIza` の両方のキー形式に対応する案内文へ更新しました。',
          },
        ],
      },
    ],
  },
  '2.1.0': {
    summary:
      '**Threads (`threads.com` & `threads.net`) Feed Mode** に完全対応し、投稿・返信の自動翻訳、Smart Catch-up、Hybrid AI、入力欄翻訳を提供。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Threads (`threads.com` & `threads.net`) アダプター',
            text: '`/post/` リンクと `[data-pressable-container="true"]`、`dir="auto"` / `[lang]` ベースの抽出によりハッシュクラス変更に耐性を持ち、元の翻訳ボタンや投稿番号 (`1/2`)、右のおすすめ欄を保護します。',
          },
          {
            lead: 'ポップアップと設定の独立した Threads コントロール',
            text: 'Threads 専用のオン/オフ、自動判定ルール、対象言語設定、および `CG · Threads` 要約と JSON バックアップを追加しました。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'ソーシャルフィード制御の共通化',
            text: '`XFeedController` を汎用化し、キャッシュ・スクロール検知・ホバー原文・Hybrid AI・Smart Catch-up を X と Threads で共有しました。',
          },
        ],
      },
    ],
  },
  '2.0.3': {
    summary:
      '**設定画面 (Options)** を全面刷新し、左サイドバーの6カテゴリ、ワンクリック Hybrid AI プリセット、段階的ガイド、個別テストボタン、チャンネル整理機能を追加。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'サイドバーナビゲーションと6つのタブ',
            text: 'チャンネルとチャット、サイトと表示、用語集、エンジンと Hybrid AI、クイックガイド、データとバージョンの6画面に整理しました。',
          },
          {
            lead: 'ワンクリック Hybrid AI プリセットと初心者ガイド',
            text: 'Gemini 無料枠、Groq、OpenRouter、ローカル Ollama、OpenAI / カスタム用のプリセットカードと手順ガイドを追加しました。',
          },
          {
            lead: 'AI/スクロール個別テストとAPIキー表示切替',
            text: 'テストボタンを2系統に分離し、APIキー欄に目アイコンの表示切替を追加しました。',
          },
          {
            lead: 'クイックガイドタブとポップアップからの直接リンク',
            text: '1分ガイド、ショートカット一覧 (`Alt+T`, `Alt+Shift+T`)、ポップアップ下部のガイドリンクを追加しました。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: '保存済みチャンネル管理の刷新',
            text: 'サイト別フィルター、Off一括削除（元に戻す対応）、重複検出統合、10件ページネーションを追加しました。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'アラビア語RTL見出し配置と文言統一',
            text: 'RTLタイトルの先頭揃えとエンジン切替時のモデル名自動更新を修正しました。',
          },
        ],
      },
    ],
  },
  '2.0.2': {
    summary:
      '`data-testid` を廃止した 2026 年版 X / Twitter XDS/Relay 向けに DOM 抽出を大幅強化し、`IndexedDB` タイムアウト保護を追加。',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'ゼロ `data-testid` の X / Twitter 2026 対応',
            text: '4層フォールバック抽出により投稿本文のみを正確に翻訳し、ナビゲーションやサイドバーを保護します。',
          },
          {
            lead: 'キャッシュハング耐性とパッシブスクロール再スキャン',
            text: '`1.2秒` の IndexedDB タイムアウト、`document.body` フォールバック、`data-chatgloss-diag` 診断属性を追加しました。',
          },
        ],
      },
    ],
  },
  '2.0.1': {
    summary:
      '多言語版 X、WhatsApp Web `[data-pre-plain-text]`、Discord Web SPA 切替とダークテーマ、各サイトのダークコントラストを修正。',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: '多言語 X UI と Feed Mode 初期値調整',
            text: '`[data-testid="sidebarColumn"]` を除外し、`[role="dialog"]` や `popstate` 遷移に対応しました。',
          },
          {
            lead: 'WhatsApp Web `[data-pre-plain-text]` のブロック解除',
            text: '`.copyable-text .selectable-text` 内のメッセージ抽出を修正しました。',
          },
          {
            lead: 'Discord Web の SPA 遷移とダークテーマ対応',
            text: '`[class*="messageContent_"]`、`theme-darker`/`theme-midnight`、`history.pushState` をサポートしました。',
          },
          {
            lead: 'ダークモードの視認性統一',
            text: '`data-tgtr-surface-theme="dark"` によりバッジとバイリンガル表示のコントラストを整えました。',
          },
        ],
      },
    ],
  },
  '2.0.0': {
    summary:
      '**オンデマンド Hybrid AI** と **ChatGloss へのリブランド＆マルチプラットフォーム展開** を実現した大型リリース。従来の Telegram ルールと無料の自動翻訳はそのまま維持。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'ホバーポップオーバーのオンデマンド Hybrid AI',
            text: 'ワンクリックで AI 再翻訳やスラング解説を実行し、Gemini / OpenAI / ローカル Ollama を使ってメッセージへ直接適用できます。',
          },
          {
            lead: 'Smart Catch-up (`要約`)',
            text: '表示中の最大45件のメッセージ・投稿を要点とトーン付きで即座に要約します。',
          },
          {
            lead: 'X / Twitter、Discord Web、WhatsApp Web アダプター',
            text: 'Slate/Lexical エディタや引用返信、用語集に対応した非破壊インプレース翻訳を追加しました。',
          },
          {
            lead: 'ChatGloss ブランドとサイト別スイッチ',
            text: '新しいアイコン・UI とともに旧 `telegloss` JSON バックアップとの完全互換を保ちます。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            text: 'フローティングピルに **CG**（X では **CG · X**）と **要約** ボタンを配置しました。',
          },
        ],
      },
    ],
  },
  '1.5.2': {
    summary:
      'チャットマッピング精度を強化してプライベートチャットへの誤翻訳を防ぎ、未選択画面ではピルを非表示に変更。',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'チャット間のエイリアス漏れ防止',
            text: '`peer` と `@handle` の1対1照合にヘッダー確認を追加し、起動時に古いキャッシュを消去します。',
          },
          {
            lead: '空画面でのフローティングピル非表示',
            text: 'チャットを開いていない状態の Telegram Web で不要な操作バーを隠します。',
          },
        ],
      },
    ],
  },
  '1.5.1': {
    summary:
      '入力欄翻訳 UI の視認性向上と、アプリ内 **更新履歴 (Changelog)**・バージョンバッジの追加。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'アプリ内更新履歴とクリック可能なバージョンバッジ',
            text: 'ポップアップと設定ヘッダーからビルド時同期の更新履歴へ直接移動できます。',
          },
          {
            lead: 'SVG 国旗とフル言語名セレクター',
            text: 'Windows と macOS の両方で鮮明に表示されるインライン SVG 国旗を採用しました。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: '選択肢重複 (`MS`) の解消と控えめな表示制御',
            text: 'カスタム言語選択肢の重複と誤判定を防ぎ、翻訳中や外国語チャットでのみ自動表示します。',
          },
        ],
      },
    ],
  },
  '1.5.0': {
    summary:
      '**第1段階（Telegram Web A & K 無料パワースイート）**: 4つの未対応領域を解消し、双方向入力翻訳、カスタム用語集、自動提案、JSON バックアップを追加。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Telegram 内の4つの盲点をカバー',
            text: '投票/クイズ、リンクプレビュー、全画面メディアキャプション、右ペインのチャンネル概要をインプレース翻訳。',
          },
          {
            lead: 'カスタム用語集と入力ボックス翻訳 (`Alt+Shift+T`)',
            text: '語句の保護/置換ルールと、元に戻せる下書き翻訳機能を追加しました。',
          },
          {
            lead: '外国語チャンネル自動提案と JSON バックアップ',
            text: '非ラテン文字 60% 超の新規チャンネルで提案を表示し、API キーを除いた安全な設定移行に対応しました。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            text: 'ローカルキャッシュをアクティブな用語集署名付きのスキーマ `v3` にアップグレードしました。',
          },
        ],
      },
    ],
  },
  '1.0.0': {
    summary:
      '**Telegram Web A** および **Telegram Web K** 向けのクロスブラウザ Manifest V3 初回リリース（Chromium / Firefox 対応）。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '非破壊ビジュアル置換とバイリンガル表示',
            text: '`#text` ノードのみを差し替えて装飾・カスタム絵文字・リアクションを保持し、ホバー原文ポップオーバーを提供します。',
          },
          {
            lead: '永続ルール・コメント継承・装飾Unicode復元',
            text: 'チャンネル別の設定保存、コメント欄の自動継承、特殊フォントスタイルの維持に対応しました。',
          },
          {
            lead: '無料 Google 翻訳 + 任意 BYOK とハイブリッドキャッシュ',
            text: 'API キー不要の標準エンジンに加え Gemini / OpenAI / Ollama / DeepL を選択可能。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: '初回安定化と絵文字・非ラテンハッシュタグ保護',
            text: '`<custom-emoji-element>` やリンク付き非ラテンタグを壊さず、高速チャット切替の安定性を高めました。',
          },
        ],
      },
    ],
  },
};
