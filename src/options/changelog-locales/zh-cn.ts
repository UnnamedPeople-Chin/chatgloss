import type { LocalizedReleaseMap } from '../changelog-i18n';

export const ZH_CN_CHANGELOG_RELEASES: LocalizedReleaseMap = {
  Unreleased: {
    sections: [
      {
        heading: 'Planned (V2.6+)',
        items: [
          {
            text: 'Safari Web Extension 打包支持及按站点自定义快捷键。',
          },
        ],
      },
    ],
  },
  '2.5.2': {
    summary:
      '修复混合两种语言的帖子中部分文字未翻译的问题，例如英文帖子里的俄语短语。',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: '混合帖子中残留的外语文字（Google Translate Free）',
            text: '将混合语言的整行重新发送，而不只是其中的外语词，同时延长等待时间，并在请求失败时重试。',
          },
          {
            lead: '不再停留在只翻译一半的状态',
            text: '不完整的译文不再写入缓存，Telegram 消息会在几秒后自动补全。旧版本缓存的不完整结果也会被丢弃。',
          },
          {
            lead: 'Antigravity',
            text: '保留该产品名称原文，不再翻译。',
          },
        ],
      },
    ],
  },
  '2.5.1': {
    summary:
      '修正 Google Translate Free 在 AI 与赠送活动频道中常译错的词语，并为 Telegram Web A 带来内联按钮翻译。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Telegram Web A 内联键盘按钮',
            text: '翻译机器人和频道放在帖子下方的按钮，与 2.5.0 中的 Telegram Web K 一致。由 Telegram 自身提供文字的按钮（例如批准或拒绝投稿建议）保持不变。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'AI 模型名称',
            text: '保留 `sonnet 5.5`、`Opus/sonnet 5/5.5`、`fable 5.2` 等名称，不再译成十四行诗或寓言。没有版本号时仍按普通词语翻译，自定义术语表优先。',
          },
          {
            lead: '印尼语中的“prompt”（Google Translate Free）',
            text: '显示 `prompt`，而不是 `perintah`、`petunjuk` 或 `promosi`，并在所有目标语言中识别常见拼写错误 `promts`。',
          },
          {
            lead: '俄语赠送活动用语（Google Translate Free）',
            text: '对于订阅、账号、门票等，将 `уже разобрали` 理解为“已被领完”，而不是“已删除”。',
          },
          {
            lead: '缓存更新',
            text: '不再使用旧版本缓存的译文，修正后的内容会立即显示。',
          },
        ],
      },
    ],
  },
  '2.5.0': {
    summary:
      '新增代码安全的 GitHub Markdown 与 Discussions 翻译，升级跨链接整句翻译与混合语言二次补翻，补全 Telegram Web K 文档说明和内联按钮翻译，并防止错误提示递归嵌套。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'GitHub Markdown 与 Discussions 支持 (`github.com`)',
            text: '就地翻译 README、Issue/PR 正文、Discussions、标题、表格、嵌套列表与 `<details>` 折叠摘要，同时完整保护 `<pre>`、`<code>`、`<kbd>`、徽章与 `<svg>` 图标。默认以 `原文` 启用，开启后采用 `all-foreign`，支持自顶向下 Smart Catch-up 与评论 `<textarea>` 翻译。',
          },
          {
            lead: 'Telegram Web K 文档说明与内联键盘按钮翻译',
            text: '提取 `.document-container > .document-message` 内的文档说明（含分组文件且不改动文件名与大小），并直接翻译 `.reply-markup-button-text` 内联按钮文本。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: '跨链接与行内格式的整句翻译编解码',
            text: '将包含链接或粗体/斜体的句子合并为单行并使用 `<aN>...</aN>` 标记，避免断句误译并保持自然语序与空格，同时升级布局感知 `v5:` 缓存键与按句选择性回退。',
          },
          {
            lead: '混合脚本二次补翻与文件名保护',
            text: '在 Google Translate Free 上自动补翻混合语言帖子中遗留的非拉丁短语（2.5 秒超时保护，保留希腊符号与引号词），并保护 `message.txt`、`CLAUDE.md` 等文件名，不会吞掉紧邻的中日文或覆盖自定义术语表。',
          },
          {
            lead: '杜绝错误提示递归嵌套与优雅处理扩展重载',
            text: '在所有适配器与控制器中彻底排除 `[data-tgtr-owned="true"]` 节点，避免错误条被反复提取堆叠；检测到 `Extension context invalidated` 时自动停止扫描并提示刷新标签页。',
          },
        ],
      },
    ],
  },
  '2.4.2': {
    summary:
      '可自由拖动并按站点智能预设和记忆位置的悬浮工具栏、一键折叠展开胶囊模式，以及自适应打开方向的 Auto-Offer 与 Smart Catch-up 面板。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '按站点智能默认定位',
            text: '自动避开各平台核心交互区域（Threads 右下角避开搜索框与按钮，X 右下角避开趋势栏与 Grok/DM 按钮，Telegram/WhatsApp/Discord 右上角避开侧栏）。',
          },
          {
            lead: '自由拖动、独立持久化与键盘移动',
            text: '拖动 `CG` 握把自动吸附并按站点保存偏移到 `storage.local`（同站点跨标签同步），双击或按 `Home` 恢复默认，支持方向键与 `Enter` 完整键盘移动。',
          },
          {
            lead: '折叠迷你胶囊与自适应弹出方向',
            text: '可随时折叠为 `CG` + 当前语言迷你胶囊，Auto-Offer 卡片与 Smart Catch-up 摘要面板会随悬浮栏所在边角自动向上或左右方向展开。',
          },
        ],
      },
    ],
  },
  '2.4.1': {
    summary:
      '修复机器翻译在处理 Unicode 旗帜表情符号与地区标签序列时的幻觉和国旗替换错误，并自动失效旧缓存条目。',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: '旗帜表情符号与 Unicode 标签序列保护',
            text: '在 `protectTokens` 发送文本到翻译引擎前，将地区标签旗帜（`🏴󠁧󠁢󠁥󠁮󠁧󠁿`、`🏴󠁧󠁢󠁳󠁣󠁴󠁿`、`🏴󠁧󠁢󠁷󠁬󠁳󠁿`）、ZWJ 旗帜（`🏴‍☠️`、`🏳️‍🌈`、`🏳️‍⚧️`）、国家旗帜（`🇬🇧`、`🇪🇸`、`🇮🇩`）、独立旗帜（`🏴`、`🏳️`）以及游离 Unicode 标签码位（`U+E0020..U+E007F`）保护为 `[[TGn]]` 占位符，同时保留普通表情符号并正确还原全角括号占位符。',
          },
          {
            lead: '缓存键前缀自动升级 (`v4:`)',
            text: '将 `makeCacheKey` 前缀从 `v3:` 升级到 `v4:`，升级后自动刷新 IndexedDB 中此前受污染的旗帜翻译缓存。',
          },
        ],
      },
    ],
  },
  '2.4.0': {
    summary:
      '商店上架与发行套件：提供可复现的 Chrome Web Store / Firefox Add-ons / AMO 源码 ZIP 打包器、清单与 `_locales` 校验、Firefox AMO `data_collection_permissions`、隐私政策与 GitHub Pages、8 种语言商店介绍及自动宣传图生成 (`1280x800`、`440x280`、`1400x560`)。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '可复现商店发布打包器 (`npm run package`)',
            text: '自动校验 Chrome 与 Firefox MV3 清单（字符长度、`_locales` 完整性、无 sourcemap、Firefox Gecko ID 与 `data_collection_permissions`）并输出 POSIX 路径归档 (`chatgloss-chrome-v2.4.0.zip`、`chatgloss-firefox-v2.4.0.zip`、`chatgloss-source-v2.4.0.zip` 与 `SHA256SUMS.txt`)。',
          },
          {
            lead: '隐私政策、审核指南与 8 语言商店文案',
            text: '新增 `PRIVACY.md`、静态 GitHub Pages (`docs/index.html`、`docs/privacy.html`)、CWS/AMO 审核说明 (`store/REVIEWER_GUIDE.md`) 与全部 8 种语言的商店列表文案 (`store/listings.json`)。',
          },
          {
            lead: '自动化商店截图与宣传图生成 (`npm run gen:store-assets`)',
            text: '直接由编译后的扩展界面自动渲染 5 张 `1280x800` 商店截图、`440x280` 小图和 `1400x560` 横幅大图。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: '面向商店发布的清单配置升级',
            text: '在 `manifests/base.json` 补充 GitHub `homepage_url`，并在 `manifests/firefox.json` 更新正式 Gecko ID (`chatgloss@unnamedpeople-chin.github.io`)、`strict_min_version` `140.0` 及 `data_collection_permissions`。',
          },
        ],
      },
    ],
  },
  '2.3.0': {
    summary:
      '已保存频道列表和弹窗支持群聊/频道头像，Threads 私信与 X 私信全面翻译（含转发帖卡片），输入框清空即隐与长文本贴边防遮挡优化，以及支持全部 8 种应用语言的多语言更新日志。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '已保存频道与弹窗中的频道/群聊头像',
            text: '自动从 Telegram Web K/A 侧边栏与当前顶部栏以及 WhatsApp Web、Discord Web 顶部栏抓取 `64x64` 圆形缩略图并仅保存于本地 `storage.local`（上限 200 条 LRU，不同步也不随 JSON 备份导出），`(Komentar)` 评论区规则自动继承父频道头像，未缓存头像时显示清晰的双字母彩色头像。',
          },
          {
            lead: 'Threads 私信与 X 私信聊天翻译',
            text: '在 Threads `/messages` 会话和 X `[data-testid="messageEntry"]` 私信中原位翻译收发气泡及转发帖卡片文案（支持 `<a>` 与可点击卡片容器），保留悬停原文、Hybrid AI 与智能摘要，同时严格隔离左侧收件箱列表、成员数、时间、用户名与输入占位符。',
          },
          {
            lead: '更新日志跟随应用语言切换',
            text: '设置 -> 数据与版本中的版本摘要、分类标签和更新条目会根据当前应用语言自动切换为英文、印尼语、西班牙语、葡萄牙语、阿拉伯语（RTL）、简体中文、日语或俄语。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: '输入框清空后自动隐藏翻译悬浮栏',
            text: '通过 `ComposeTextObserver` 监听编辑器 DOM 变更与会话状态，发送或清空草稿（含 Lexical/Slate/DraftJS 异步清空）后立即自动隐藏，无需失焦点击其他区域，并在 `readComposeText` 中过滤零宽字符与占位元素。',
          },
          {
            lead: '长草稿滚动时紧贴输入框顶部定位',
            text: '通过 `computeVisibleAnchorRect` 将输入框矩形与外层滚动容器和视口可见区域求交并监听滚动/尺寸变化，防止多行长草稿把悬浮栏顶到上方聊天内容上。',
          },
        ],
      },
    ],
  },
  '2.2.0': {
    summary:
      '全面扩展至 15 种以上目标翻译语言与 8 种界面语言（默认英文并完整支持阿拉伯语 RTL），支持自定义 2 个快捷槽位、原生 WebExtension `_locales/` 集成与跨脚本同语种智能跳过。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '15 种目标语言与可配置快捷槽位',
            text: '支持翻译为英语 (`en`)、印尼语 (`id`)、西班牙语 (`es`)、葡萄牙语 (`pt`)、阿拉伯语 (`ar`，自动 RTL)、简体中文 (`zh-CN`)、日语 (`ja`)、韩语 (`ko`)、俄语 (`ru`)、法语 (`fr`)、德语 (`de`)、土耳其语 (`tr`)、越南语 (`vi`)、泰语 (`th`) 和印地语 (`hi`)，两个快捷槽位在悬浮胶囊、弹窗和智能摘要间实时同步。',
          },
          {
            lead: '以英文为默认的多语言界面（8 种语言 + 阿拉伯语 RTL）',
            text: '界面默认采用英语 (`en`)，可在设置中实时切换自动（跟随浏览器）、英语、印尼语、西班牙语、巴西葡萄牙语、阿拉伯语（完整 `dir="rtl"`）、简体中文、日语和俄语。',
          },
          {
            lead: '原生 WebExtension `_locales/` 元数据',
            text: '内置 `assets/_locales/{en,id,es,pt_BR,ar,zh_CN,ja,ru}/messages.json`，`"default_locale": "en"`，完整兼容 Chrome 与 Firefox 构建。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: '跨语种智能跳过防护与全局默认项升级',
            text: '强化各语种的译前/译后同语言过滤并兼容混合文本，更新默认设置（`uiLocale: \'en\'`、`quickLangs: [\'en\', \'id\']`），为输入译器补充葡萄牙语与印地语 SVG 国旗，并在 DeepL (`PT-BR`)、Hybrid AI、弹窗、频道规则与术语表中全面启用 15 种语言。',
          },
        ],
      },
    ],
  },
  '2.1.2': {
    summary:
      '所有站点（`Telegram`、`X`、`Threads`、`Discord`、`WhatsApp`）默认均以 **`原文`** 模式启动，优化 Smart Catch-up 输出语言遵循度并在摘要面板顶部增加即时语言切换。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Smart Catch-up 顶部语言切换按钮',
            text: '支持在摘要面板中一键切换摘要语言，附带快照级语言缓存、过期请求取消及默认语言持久化。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: '全平台默认保持 `原文` 模式',
            text: 'X 与 Threads 信息流同样默认保持 **`原文`**，包含一次性旧配置迁移及设置中的三态选择器。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Smart Catch-up 严格遵循目标语言',
            text: '强化 `catchup` 与 `explain` 系统提示词中的目标语言规范与 JSON 示例，即使屏幕消息为其他语言也能稳定输出指定语言摘要。',
          },
        ],
      },
    ],
  },
  '2.1.1': {
    summary:
      '修复以 **`AQ.`** 开头的新版 Google AI Studio 密钥请求旧版 `gemini-2.5-flash` 返回 `404 NOT_FOUND` 的问题，默认模型升级为 **`gemini-3.5-flash-lite`** 并改善错误提示。',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: '默认模型升级为 `gemini-3.5-flash-lite` 并自动迁移',
            text: '将默认 Gemini 模型替换为 `gemini-3.5-flash-lite`，自动迁移仍保存旧型号的配置。',
          },
          {
            lead: '精确 API 错误诊断与跳过思考片段',
            text: '直接解析 `404`、`503` 与 `400` (`API_KEY_INVALID`) 服务端错误信息，并在 Gemini 3.x 响应中忽略内部 `thought: true` 片段。',
          },
          {
            lead: '更新 Google AI Studio 新手指南',
            text: '更新申请步骤与占位说明，同时覆盖 `AQ.` 与 `AIza` 密钥格式。',
          },
        ],
      },
    ],
  },
  '2.1.0': {
    summary:
      '新增对 **Threads (`threads.com` 与 `threads.net`) Feed Mode** 的完整支持，包含帖子与回复自动翻译、Smart Catch-up、Hybrid AI 与输入框翻译。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Threads (`threads.com` 与 `threads.net`) 适配器',
            text: '基于 `/post/` 链接、`[data-pressable-container="true"]` 与 `dir="auto"` / `[lang]` 打造抗混淆 DOM 提取器，保留原生翻译按钮、串贴计数 (`1/2`) 与右侧推荐栏。',
          },
          {
            lead: '弹窗与设置中的独立 Threads 控制项',
            text: '支持单独开关 **Threads (Feed Mode)**、自动翻译策略与目标语言，集成 `CG · Threads` 摘要与 JSON 备份。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: '通用信息流控制器重构',
            text: '`XFeedController` 统一驱动 X 与 Threads，共享缓存、滚动重扫、悬停原文、Hybrid AI 与 Smart Catch-up。',
          },
        ],
      },
    ],
  },
  '2.0.3': {
    summary:
      '全面重构 **设置页面 (Options)** 为清晰分栏布局，新增一键 Hybrid AI 预设、新手分步向导、独立测试按钮与频道管理清理工具。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '左侧导航栏与 6 个专注分页',
            text: '分为 **频道与聊天**、**平台与外观**、**术语词典**、**翻译引擎与 Hybrid AI**、**快速上手** 与 **数据与版本**。',
          },
          {
            lead: '一键 Hybrid AI 预设与动态教程',
            text: '内置 **Gemini 免费版**、**Groq**、**OpenRouter**、**本地 Ollama** 与 **OpenAI / 自定义** 快速卡片与步骤指引。',
          },
          {
            lead: '分离测试按钮与密钥明文切换',
            text: '区分 **测试 Hybrid AI** 与 **测试滚动翻译**，并在输入框新增显示/隐藏 API 密钥按钮。',
          },
          {
            lead: '快速上手页与弹窗快捷入口',
            text: '提供 1 分钟上手教程、快捷键参考 (`Alt+T`、`Alt+Shift+T`) 与弹窗底部的 **指南** 按钮。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: '已保存频道管理重做',
            text: '支持按平台筛选、筛选已关闭项、带 **撤销** 的批量清理、重复条目合并及每页 10 条分页。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: '阿拉伯语 RTL 标题对齐与跨平台文案修正',
            text: '保持阿拉伯语频道标题紧邻平台徽章起点对齐，修复切换 AI 引擎时的模型名联动更新。',
          },
        ],
      },
    ],
  },
  '2.0.2': {
    summary:
      '针对 2026 年移除 `data-testid` 的新版 X / Twitter XDS/Relay 架构升级 DOM 提取器，并加入 `IndexedDB` 超时保护与滚动重扫。',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: '兼容零 `data-testid` 的 X / Twitter 2026 架构',
            text: '采用 4 层级联提取策略并准确排除作者信息、操作栏、`<nav>` 与 `<aside>`。',
          },
          {
            lead: '防卡死缓存超时与滚动扫描',
            text: '为 `TranslationCache` 增加 `1.2s` 超时与异常恢复，补充 `document.body` 兜底与 `data-chatgloss-diag` 诊断属性。',
          },
        ],
      },
    ],
  },
  '2.0.1': {
    summary:
      '针对多语言 X 页面、WhatsApp Web `[data-pre-plain-text]`、Discord Web SPA 切频与深色主题对比度的专项加固。',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: '多语言 X 界面适配与默认模式',
            text: '排除 `[data-testid="sidebarColumn"]`，支持 `[role="dialog"]` 弹窗与 `popstate` 路由切换。',
          },
          {
            lead: '解除 WhatsApp Web `[data-pre-plain-text]` 误拦截',
            text: '完善 `.copyable-text .selectable-text` 提取逻辑。',
          },
          {
            lead: 'Discord Web SPA 监听与深色主题',
            text: '兼容 `[class*="messageContent_"]`、`theme-darker` / `theme-midnight` 及 `history.pushState` 切频。',
          },
          {
            lead: '深色表面统一对比度',
            text: '对齐 `data-tgtr-surface-theme="dark"` 样式以确保徽章与双语块清晰可读。',
          },
        ],
      },
    ],
  },
  '2.0.0': {
    summary:
      '重大里程碑：推出 **按需 Hybrid AI** 并正式更名为 **ChatGloss 多平台扩展**，完整保留旧版 Telegram 频道规则与免费日常滚动翻译。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '悬停弹窗按需 Hybrid AI',
            text: '一键 **AI 重译** 与 **解释俚语** 并支持 **应用到消息**，可选 Gemini、OpenAI 兼容接口或本地 Ollama。',
          },
          {
            lead: 'Smart Catch-up (`摘要`)',
            text: '从悬浮胶囊或弹窗一键提炼最多 45 条可见消息或帖子的核心要点与氛围提示。',
          },
          {
            lead: 'X / Twitter、Discord Web 与 WhatsApp Web 适配器',
            text: '无损原位翻译并适配 Slate/Lexical 编辑器、引用回复与术语表。',
          },
          {
            lead: 'ChatGloss 新品牌与分平台开关',
            text: '全新 **ChatGloss** 图标界面、分站点开关以及与旧版 `telegloss` 备份 100% 兼容。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            text: '悬浮胶囊更新为 **CG**（在 X 时间线显示 **CG · X**）并内置 **摘要** 快捷按钮。',
          },
        ],
      },
    ],
  },
  '1.5.2': {
    summary:
      '收紧会话映射准确性，杜绝跨私聊串台翻译，并在未打开对话的空白页自动隐藏悬浮控制条。',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: '跨会话别名串台修复',
            text: '严格校验 `peer` 与 `@handle` 的一对一绑定与顶部标题一致性，并在启动时清理旧别名缓存。',
          },
          {
            lead: '空白页自动隐藏悬浮胶囊',
            text: '未选中任何聊天的 Telegram Web 主界面不再显示浮动控制条。',
          },
        ],
      },
    ],
  },
  '1.5.1': {
    summary:
      '优化输入框翻译器体验，新增应用内 **更新日志 (Changelog)** 与可点击的版本徽章。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '应用内更新日志与版本徽章',
            text: '弹窗与设置顶部版本号徽章可直接跳转至构建时同步的更新日志面板。',
          },
          {
            lead: 'SVG 国旗与完整语言名称',
            text: '输入框下拉菜单采用矢量国旗与清晰语言名称，跨 Windows 与 macOS 一致显示。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: '修复语言选项重复 (`MS`) 与减少打扰',
            text: '修正输入时重复生成选项及误识别问题，未翻译本地私聊默认不主动弹出条栏（仍可随时按 `Alt+Shift+T`）。',
          },
        ],
      },
    ],
  },
  '1.5.0': {
    summary:
      '**阶段 1（免费 Telegram 增强套件）**：补齐全部 4 类遗漏区域，新增输入框双向翻译、自定义术语表、外语频道自动提示与 JSON 备份。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '补全 Telegram Web A & K 4 处盲区',
            text: '原位翻译覆盖 **投票/测验**、**网页链接预览**、**全屏媒体说明** 与右侧 **频道简介**。',
          },
          {
            lead: '自定义术语表与输入框翻译 (`Alt+Shift+T`)',
            text: '支持全局或按频道锁定/替换专有名词，发送前翻译回复草稿并可安全 **撤销**。',
          },
          {
            lead: '外语频道自动建议与 JSON 导入导出',
            text: '打开非拉丁文本超 60% 的新频道时弹出快捷建议，并支持不含敏感密钥的配置备份与恢复。',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            text: '本地缓存升级至携带活跃术语签名的 `v3` 结构，更新术语表后自动刷新缓存。',
          },
        ],
      },
    ],
  },
  '1.0.0': {
    summary:
      '面向 **Telegram Web A** 与 **Telegram Web K** 的跨浏览器 Manifest V3 首个正式版（支持 Chromium 与 Firefox）。',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '无损原位替换与双语模式',
            text: '仅修改 `#text` 节点，保留加粗斜体、自定义表情、互动数量与按钮，并支持悬停查看原文及 RTL 排版。',
          },
          {
            lead: '持久化频道规则、评论继承与特殊 Unicode 字体还原',
            text: '自动保存各频道目标语言与来源筛选，评论区自动跟随主频道，并还原装饰性 Unicode 字体风格。',
          },
          {
            lead: '免费默认引擎 + 可选 BYOK 与混合缓存',
            text: '内置免密钥 Google 翻译，同时可选 Gemini、OpenAI、本地 Ollama 与 DeepL，并结合内存与 IndexedDB 懒加载。',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: '首发稳定性与非拉丁标签保护',
            text: '保护自定义表情节点、支持阿拉伯语等非拉丁话题标签原位翻译，优化超长分段消息与快速切聊状态一致性。',
          },
        ],
      },
    ],
  },
};
