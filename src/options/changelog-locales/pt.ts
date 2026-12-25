import type { LocalizedReleaseMap } from '../changelog-i18n';

export const PT_CHANGELOG_RELEASES: LocalizedReleaseMap = {
  Unreleased: {
    sections: [
      {
        heading: 'Planned (V2.6+)',
        items: [
          {
            text: 'Suporte ao Safari Web Extension e atalhos de teclado personalizaveis por plataforma.',
          },
        ],
      },
    ],
  },
  '2.5.2': {
    summary:
      'Corrige publicações que misturam dois idiomas e deixavam parte do texto sem tradução, como frases em russo em uma publicação em inglês.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Texto estrangeiro restante em publicações mistas (Google Translate Free)',
            text: 'Reenvia cada linha mista por inteiro, e não só as palavras estrangeiras, espera mais tempo pela resposta e tenta de novo quando uma solicitação falha.',
          },
          {
            lead: 'Publicações traduzidas pela metade não ficam mais presas',
            text: 'Traduções incompletas não são mais salvas em cache, e as mensagens do Telegram são completadas automaticamente alguns segundos depois. Resultados incompletos de versões anteriores são descartados.',
          },
          {
            lead: 'Antigravity',
            text: 'Mantém o nome do produto como foi escrito, sem traduzir.',
          },
        ],
      },
    ],
  },
  '2.5.1': {
    summary:
      'Corrige palavras que o Google Translate Free traduzia errado em canais de IA e sorteios e leva a tradução de botões inline ao Telegram Web A.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Botões inline no Telegram Web A',
            text: 'Traduz os botões que bots e canais colocam abaixo de uma publicação, como o Telegram Web K desde a 2.5.0. Botões com rótulo do próprio Telegram, como aprovar ou recusar uma publicação sugerida, não mudam.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Nomes de modelos de IA',
            text: 'Mantém nomes como `sonnet 5.5`, `Opus/sonnet 5/5.5` e `fable 5.2` em vez de transformá-los em sonetos e fábulas. Sem número de versão, continuam sendo traduzidos como palavras comuns, e o glossário personalizado tem prioridade.',
          },
          {
            lead: '"Prompt" em indonésio (Google Translate Free)',
            text: 'Mostra `prompt` em vez de `perintah`, `petunjuk` ou `promosi` e reconhece o erro de digitação `promts` em todos os idiomas de destino.',
          },
          {
            lead: 'Expressões russas de sorteios (Google Translate Free)',
            text: 'Interpreta `уже разобрали` como "já esgotaram" para assinaturas, contas, ingressos e itens parecidos, em vez de "excluído".',
          },
          {
            lead: 'Cache renovado',
            text: 'Traduções salvas por versões anteriores não são mais reutilizadas, então o texto corrigido aparece na hora.',
          },
        ],
      },
    ],
  },
  '2.5.0': {
    summary:
      'Adiciona traducao segura para codigo em GitHub Markdown e Discussions, aprimora frases com links e textos mistos, inclui legendas de documentos e botoes inline no Telegram Web K e protege os avisos de erro contra loops e recarregamentos.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Suporte a GitHub Markdown e Discussions (`github.com`)',
            text: 'Traduz READMEs, descricoes de Issues/PRs, Discussions, titulos, tabelas, listas aninhadas e `<details>` no local sem tocar em `<pre>`, `<code>`, `<kbd>`, badges ou icones `<svg>`. Inicia em `Original`, usa `all-foreign` ao ativar e suporta Smart Catch-up e traducao de `<textarea>`.',
          },
          {
            lead: 'Legendas de documentos e botoes inline no Telegram Web K',
            text: 'Extrai legendas dentro de `.document-container > .document-message` (inclusive arquivos agrupados sem alterar nome ou tamanho) e traduz botoes `.reply-markup-button-text` diretamente.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Traducao de frases inteiras com links e formatacao',
            text: 'Envia frases divididas por links ou negrito em uma unica linha com marcadores `<aN>...</aN>` para manter ordem natural e espacamento, com chaves de cache `v5:` sensiveis ao layout e fallback seletivo por frase.',
          },
          {
            lead: 'Segunda passagem mista e protecao de nomes de arquivo',
            text: 'Captura trechos nao latinos ignorados em posts mistos no Google Translate Free (limite de 2,5 s, preservando simbolos gregos e citacoes) e protege nomes como `message.txt` ou `CLAUDE.md` sem engolir texto CJK nem sobrescrever o Glossario.',
          },
          {
            lead: 'Fim de erros recursivos e deteccao limpa de recarga',
            text: 'Ignora todos os elementos `[data-tgtr-owned="true"]` nos adaptadores e controladores para impedir avisos de erro empilhados, e detecta `Extension context invalidated` para pausar varreduras com aviso claro para atualizar a aba.',
          },
        ],
      },
    ],
  },
  '2.4.2': {
    summary:
      'Barra flutuante arrastavel com posicoes inteligentes por site e preferencias salvas, modo compacto em um clique e abertura adaptativa para Auto-Offer e Smart Catch-up.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Posicoes padrao inteligentes por plataforma',
            text: 'Posiciona a barra longe de areas criticas em cada site (Threads no canto inferior direito livre de busca e acoes, X no canto inferior direito ao lado dos botoes Grok/DM, e Telegram/WhatsApp/Discord no topo direito).',
          },
          {
            lead: 'Barra arrastavel salva por site e controle por teclado',
            text: 'Arraste pela alca `CG` para fixar e salvar os deslocamentos no `storage.local` por site (sincronizados entre abas), clique duas vezes ou pressione `Home` para redefinir, e use setas ou `Enter` no teclado.',
          },
          {
            lead: 'Chip minimizavel e paineis adaptativos',
            text: 'Recolha a barra em um chip compacto `CG` + idioma ativo quando quiser, com Auto-Offer e Smart Catch-up abrindo automaticamente para cima ou para os lados dentro da tela.',
          },
        ],
      },
    ],
  },
  '2.4.1': {
    summary:
      'Evita alucinacoes da traducao automatica e troca de bandeiras em emojis de bandeira Unicode e sequencias de tags de subdivisao, com invalidacao automatica do cache.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Protecao de emojis de bandeira e sequencias de tags Unicode',
            text: 'Protege bandeiras com tags (`🏴󠁧󠁢󠁥󠁮󠁧󠁿`, `🏴󠁧󠁢󠁳󠁣󠁴󠁿`, `🏴󠁧󠁢󠁷󠁬󠁳󠁿`), bandeiras ZWJ (`🏴‍☠️`, `🏳️‍🌈`, `🏳️‍⚧️`), bandeiras de paises (`🇬🇧`, `🇪🇸`, `🇮🇩`), bandeiras avulsas (`🏴`, `🏳️`) e caracteres de tag Unicode soltos (`U+E0020..U+E007F`) como marcadores `[[TGn]]` em `protectTokens` antes do envio aos provedores, preservando emojis comuns e restaurando colchetes de largura total.',
          },
          {
            lead: 'Atualizacao automatica da chave de cache (`v4:`)',
            text: 'Atualiza o prefixo de `makeCacheKey` de `v3:` para `v4:` para renovar automaticamente no IndexedDB traducoes antigas corrompidas apos a atualizacao.',
          },
        ],
      },
    ],
  },
  '2.4.0': {
    summary:
      'Kit de lancamento para lojas: empacotador reproduzivel para Chrome Web Store, Firefox Add-ons e codigo-fonte AMO, validacao de manifesto e `_locales`, permissoes de coleta do Firefox, Politica de Privacidade + GitHub Pages, textos em 8 idiomas e gerador de banners (`1280x800`, `440x280`, `1400x560`).',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Empacotador oficial para lojas (`npm run package`)',
            text: 'Valida manifestos MV3 do Chrome e Firefox e gera arquivos ZIP com caminhos POSIX (`chatgloss-chrome-v2.4.0.zip`, `chatgloss-firefox-v2.4.0.zip`, `chatgloss-source-v2.4.0.zip` e `SHA256SUMS.txt`).',
          },
          {
            lead: 'Privacidade, guia de revisao e listagens em 8 idiomas',
            text: 'Adiciona `PRIVACY.md`, paginas GitHub Pages (`docs/index.html`, `docs/privacy.html`), notas CWS/AMO (`store/REVIEWER_GUIDE.md`) e textos traduzidos em 8 idiomas (`store/listings.json`).',
          },
          {
            lead: 'Gerador de capturas e imagens promocionais (`npm run gen:store-assets`)',
            text: 'Gera 5 capturas `1280x800`, banner pequeno `440x280` e banner grande `1400x560` diretamente da extensao compilada.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Manifestos prontos para publicacao',
            text: 'Define `homepage_url` do GitHub em `manifests/base.json`, ID Gecko oficial (`chatgloss@unnamedpeople-chin.github.io`), `strict_min_version` `140.0` e `data_collection_permissions` em `manifests/firefox.json`.',
          },
        ],
      },
    ],
  },
  '2.3.0': {
    summary:
      'Avatares de canais e grupos em Canais salvos e Popup, traducao completa em DMs do Threads e X (incluindo cards de posts compartilhados), auto-ocultamento instantaneo e posicionamento preciso da barra ao digitar rascunhos longos, alem de historico de versoes nos 8 idiomas.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Avatares de canais e grupos em Canais salvos e Popup',
            text: 'Captura automaticamente miniaturas circulares `64x64` em `storage.local` (limite LRU de 200 itens, nunca sincronizados nem exportados em backups) do Telegram Web K/A, WhatsApp Web e Discord Web, herda avatares do canal pai para comentarios `(Komentar)` e exibe monogramas nitidos quando ainda nao ha imagem em cache.',
          },
          {
            lead: 'Traducao de chats em DMs do Threads e X',
            text: 'Traduz baloes recebidos/enviados e legendas de cards compartilhados (`<a>` e cards clicaveis) em conversas `/messages` do Threads e mensagens diretas `[data-testid="messageEntry"]` do X com pre-visualizacao do original, Hybrid AI e Smart Catch-up, preservando a lista da caixa de entrada, horarios, contadores e identificadores.',
          },
          {
            lead: 'Historico de versoes localizado',
            text: 'Adapta automaticamente resumos, etiquetas de secao e notas em Configuracoes -> Dados e versao para seguir o Idioma do app selecionado entre todos os 8 idiomas.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Auto-ocultamento da barra quando a caixa de texto fica vazia',
            text: 'Monitora mutacoes no DOM do editor (`ComposeTextObserver`) e o estado da sessao para fechar a barra flutuante imediatamente apos enviar ou apagar todo o rascunho (inclusive limpezas assincronas no Lexical/Slate/DraftJS) sem aguardar perda de foco, ignorando marcadores invisiveis e placeholders em `readComposeText`.',
          },
          {
            lead: 'Posicionamento limitado para rascunhos longos com rolagem',
            text: 'Recorta os limites do editor pelos ancestrais com rolagem e pela janela visivel (`computeVisibleAnchorRect`), acompanhando eventos de rolagem e redimensionamento para impedir que a barra suba sobre o historico.',
          },
        ],
      },
    ],
  },
  '2.2.0': {
    summary:
      'Expansao global para 15+ idiomas de destino e 8 idiomas de interface (padrao em ingles com suporte completo a RTL em arabe), slots rapidos configuraveis, integracao nativa `_locales/` e protecao inteligente contra traducao no mesmo idioma.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '15 idiomas de traducao e 2 slots rapidos configuraveis',
            text: 'Traduza chats, feeds e respostas para ingles (`en`), indonesio (`id`), espanhol (`es`), portugues (`pt`), arabe (`ar` com RTL automatico), chines simplificado (`zh-CN`), japones (`ja`), coreano (`ko`), russo (`ru`), frances (`fr`), alemao (`de`), turco (`tr`), vietnamita (`vi`), tailandes (`th`) e hindi (`hi`), com dois slots rapidos sincronizados na pilula, no Popup e no Smart Catch-up.',
          },
          {
            lead: 'Interface English-first em 8 idiomas + RTL arabe',
            text: 'O idioma da interface comeca agora em ingles (`en`), com alternancia em tempo real nas Configuracoes entre Auto (Navegador), ingles, indonesio, espanhol, portugues (Brasil), arabe (`dir="rtl"` completo), chines simplificado, japones e russo.',
          },
          {
            lead: 'Metadados nativos `_locales/` de WebExtension',
            text: 'Inclui `assets/_locales/{en,id,es,pt_BR,ar,zh_CN,ja,ru}/messages.json` com `"default_locale": "en"` para Chrome e Firefox.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Protecao inteligente multiescrita e padroes globais',
            text: 'Aprimora verificacoes pos-traducao em todos os idiomas mantendo posts mistos, atualiza valores padrao (`uiLocale: \'en\'`, `quickLangs: [\'en\', \'id\']`, `catchupTargetLang: \'en\'`), adiciona bandeiras SVG de portugues e hindi e habilita todos os 15 idiomas no DeepL (`PT-BR`), Hybrid AI, Popup, Regras e Glossario.',
          },
        ],
      },
    ],
  },
  '2.1.2': {
    summary:
      'Inicia todas as plataformas (`Telegram`, `X`, `Threads`, `Discord`, `WhatsApp`) no modo **`Original`** por padrao, melhora a fidelidade do idioma no Smart Catch-up e adiciona troca rapida de idioma no cabecalho do painel.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Seletor de idioma no cabecalho do Smart Catch-up',
            text: 'Permite alternar instantaneamente o idioma do resumo com cache por snapshot e idioma, cancelamento de requisicoes antigas e salvamento da preferencia.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Todos os sites comecam em modo `Original`',
            text: 'Os modos Feed de **X** e **Threads** passam a iniciar em **`Original`** (`xFeedEnabled: false`, `threadsFeedEnabled: false`), incluindo migracao unica e seletor de 3 opcoes nas Configuracoes.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Conformidade rigorosa de idioma no Smart Catch-up',
            text: 'Reforca os prompts `catchup` e `explain` com instrucoes e exemplos JSON no idioma de destino mesmo quando os posts visiveis estao em outro idioma.',
          },
        ],
      },
    ],
  },
  '2.1.1': {
    summary:
      'Corrige suporte as novas chaves do Google AI Studio com prefixo **`AQ.`** que rejeitavam `gemini-2.5-flash` (`404 NOT_FOUND`), atualiza o modelo padrao para **`gemini-3.5-flash-lite`** e melhora erros de API.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Modelo Gemini padrao `gemini-3.5-flash-lite` + migracao automatica',
            text: 'Substitui `gemini-2.5-flash` por `gemini-3.5-flash-lite` e migra automaticamente configuracoes salvas.',
          },
          {
            lead: 'Mensagens de erro precisas e filtro de thinking parts',
            text: 'Exibe mensagens reais de erro em respostas `404`, `503` e `400` (`API_KEY_INVALID`) e ignora blocos internos `thought: true` no Gemini 3.x.',
          },
          {
            lead: 'Guia atualizado do Google AI Studio',
            text: 'Atualiza os passos e placeholders para explicar chaves nos formatos `AQ.` e `AIza`.',
          },
        ],
      },
    ],
  },
  '2.1.0': {
    summary:
      'Adiciona suporte completo ao **Threads (`threads.com` e `threads.net`) Feed Mode** com traducao automatica de posts e respostas, Smart Catch-up, Hybrid AI e tradutor de caixa de texto.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Adaptador do Threads (`threads.com` e `threads.net`)',
            text: 'Extrator DOM resiliente baseado em links `/post/`, `[data-pressable-container="true"]` e `dir="auto"` / `[lang]`, preservando botoes nativos `Traduzir`, contadores `1/2` e sugestoes laterais.',
          },
          {
            lead: 'Controles dedicados do Threads no Popup e Configuracoes',
            text: 'Adiciona interruptores proprios para o **Threads**, modos automaticos e idioma exclusivo, alem de `CG · Threads` e backup JSON.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Controlador unificado de feeds sociais',
            text: '`XFeedController` agora compartilha cache, rolagem passiva, protecao contra repeticao de erros, Hover Popover, Hybrid AI e Smart Catch-up entre X e Threads.',
          },
        ],
      },
    ],
  },
  '2.0.3': {
    summary:
      'Reformulacao completa da pagina de **Configuracoes (Options)** com navegacao lateral, predefinicoes de Hybrid AI em 1 clique, guia passo a passo, testes separados e ferramentas para Canais salvos.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Navegacao lateral e 6 categorias',
            text: 'Organiza as configuracoes em **Canais e chats**, **Plataformas e exibicao**, **Glossario**, **Motores e Hybrid AI**, **Inicio rapido** e **Dados e versao**.',
          },
          {
            lead: 'Predefinicoes Hybrid AI e guia para iniciantes',
            text: 'Cartoes rapidos para **Gemini Gratis**, **Groq**, **OpenRouter**, **Ollama Local** e **OpenAI / Personalizado**.',
          },
          {
            lead: 'Botoes separados de teste e visualizacao de chave',
            text: 'Separa **Testar Hybrid AI** de **Testar rolagem** e adiciona botao de olho para mostrar ou ocultar a chave.',
          },
          {
            lead: 'Aba Inicio rapido e atalho no Popup',
            text: 'Guia pratico de 1 minuto, referencia de atalhos (`Alt+T`, `Alt+Shift+T`) e botao **Guia** no rodape do Popup.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Gerenciador renovado de Canais e chats',
            text: 'Filtros por plataforma, filtro `Mostrar Off`, limpeza em lote com **Desfazer**, deteccao de duplicatas e paginacao de `10` itens.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Alinhamento arabe RTL e textos multiplataforma',
            text: 'Mantem titulos arabes alinhados ao inicio junto ao selo, corrige troca automatica de modelo entre provedores e padroniza rotulos em todo o app.',
          },
        ],
      },
    ],
  },
  '2.0.2': {
    summary:
      'Grande atualizacao do detector DOM do X / Twitter para a arquitetura XDS/Relay 2026 sem `data-testid`, com protecao de timeout no `IndexedDB` e reescaneamento ao rolar.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'X / Twitter 2026 sem `data-testid`',
            text: 'Extracao em 4 camadas mantendo intactos autores, barras de acao, `<nav>` e `<aside>`.',
          },
          {
            lead: 'Protecao contra travamentos e rolagem passiva',
            text: 'Timeout de `1.2s` no `IndexedDB`, fallback em `document.body`, reescaneamento no scroll e diagnostico `data-chatgloss-diag`.',
          },
        ],
      },
    ],
  },
  '2.0.1': {
    summary:
      'Correcoes de auditoria para X / Twitter localizado, WhatsApp Web (`[data-pre-plain-text]`), Discord Web SPA/temas escuros e contraste escuro multiplataforma.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'X / Twitter localizado e modo Feed padrao',
            text: 'Remove seletores capturados pela barra lateral, exclui `[data-testid="sidebarColumn"]`, suporta dialogos e `popstate`, e define `all-foreign` por padrao.',
          },
          {
            lead: 'WhatsApp Web `[data-pre-plain-text]`',
            text: 'Desbloqueia a leitura de mensagens reais dentro de `.copyable-text .selectable-text`.',
          },
          {
            lead: 'Discord Web SPA e temas escuros',
            text: 'Adiciona suporte a `[class*="messageContent_"]`, temas `theme-darker` / `theme-midnight` e mudancas SPA por `history.pushState`.',
          },
          {
            lead: 'Contraste escuro consistente',
            text: 'Ajusta `data-tgtr-surface-theme="dark"` em selos e blocos bilingues no X, WhatsApp e Discord.',
          },
        ],
      },
    ],
  },
  '2.0.0': {
    summary:
      'Grande lancamento com **Hybrid AI sob demanda** e **rebrand para ChatGloss multiplataforma**, mantendo 100% das regras antigas do Telegram e Google Translate gratuito no dia a dia.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Hybrid AI sob demanda no Hover Popover',
            text: 'Botoes **Retraduzir (AI)** e **Explicar giria** com **Aplicar** usando Gemini, OpenAI-compatible ou Ollama local sem gastar cota no scroll.',
          },
          {
            lead: 'Smart Catch-up (`Resumir`)',
            text: 'Painel rapido na pilula e no Popup para resumir ate 45 mensagens ou posts visiveis.',
          },
          {
            lead: 'Adaptadores X / Twitter, Discord Web e WhatsApp Web',
            text: 'Traducao nao destrutiva com suporte a editores Slate/Lexical, citacoes e glossario.',
          },
          {
            lead: 'Marca ChatGloss e backups compativeis',
            text: 'Nova identidade visual **ChatGloss**, interruptores por site e importacao 100% compativel com backups antigos do `telegloss`.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            text: 'A pilula flutuante agora exibe **CG** (e **CG · X** no X) ao lado do botao rapido **Resumir**.',
          },
        ],
      },
    ],
  },
  '1.5.2': {
    summary:
      'Aumenta a precisao de mapeamento entre conversas para evitar vazamentos em chats privados e oculta a pilula em telas vazias.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Vazamento de alias entre chats',
            text: 'Valida o mapeamento 1-para-1 entre `peer` e `@handle` pelo titulo do cabecalho e limpa caches antigos ao iniciar.',
          },
          {
            lead: 'Pilula oculta sem conversa aberta',
            text: 'Oculta os controles flutuantes na tela inicial vazia do Telegram Web.',
          },
        ],
      },
    ],
  },
  '1.5.1': {
    summary:
      'Polimento visual no tradutor da caixa de texto, Historico de versoes integrado e selos de versao interativos.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Historico de versoes e selo interativo',
            text: 'Selos no Popup e Configuracoes ligados diretamente ao painel sincronizado com `CHANGELOG.md`.',
          },
          {
            lead: 'Bandeiras SVG e nomes completos',
            text: 'Seletor de idioma da caixa de texto com bandeiras vetoriais nitidas e nomes completos no Windows e macOS.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Opcoes duplicadas (`MS`) e exibicao discreta em DMs locais',
            text: 'Corrige duplicacoes ao digitar, evita falsos positivos `ms`/`jv`/`su` e mantem `Alt+Shift+T` sempre disponivel.',
          },
        ],
      },
    ],
  },
  '1.5.0': {
    summary:
      'Lancamento da **Fase 1 (Suite gratuita para Telegram Web A e K)**: cobertura total de elementos, traducao ao digitar, glossario personalizado, oferta automatica e backup JSON.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '4 pontos cegos do Telegram cobertos',
            text: 'Traduz no local **Enquetes/Quiz**, **Pre-visualizacoes de links**, **Legendas do visualizador de midia** e **Bio do canal**.',
          },
          {
            lead: 'Glossario personalizado e tradutor da caixa de entrada (`Alt+Shift+T`)',
            text: 'Protege ou substitui termos e traduz rascunhos antes do envio com botao **Desfazer**.',
          },
          {
            lead: 'Sugestao automatica e backup JSON',
            text: 'Sugere traducao em canais estrangeiros (>60% nao latino) e exporta/importa configuracoes sem incluir chaves secretas.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            text: 'Cache local atualizado para o esquema `v3` considerando a assinatura do glossario ativo.',
          },
        ],
      },
    ],
  },
  '1.0.0': {
    summary:
      'Lancamento inicial Manifest V3 para **Telegram Web A** e **Telegram Web K** no Chromium e Firefox.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Substituicao visual nao destrutiva e modo bilingue',
            text: 'Traduz apenas nos `#text` preservando formatacao, emojis personalizados, reacoes e metadados, com pre-visualizacao do original ao passar o cursor.',
          },
          {
            lead: 'Regras permanentes, comentarios e suporte Unicode',
            text: 'Salva preferencias por canal, herda idioma em comentarios, traduz elementos da interface e preserva fontes Unicode estilizadas.',
          },
          {
            lead: 'Google Translate gratuito + BYOK opcional e cache hibrido',
            text: 'Pronto para usar sem chave, com suporte opcional a Gemini, OpenAI, Ollama e DeepL.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Estabilidade inicial e protecao de emojis e hashtags',
            text: 'Protege emojis customizados, traduz hashtags nao latinas sem quebrar links e estabiliza trocas rapidas de conversa.',
          },
        ],
      },
    ],
  },
};
