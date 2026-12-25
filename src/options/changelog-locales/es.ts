import type { LocalizedReleaseMap } from '../changelog-i18n';

export const ES_CHANGELOG_RELEASES: LocalizedReleaseMap = {
  Unreleased: {
    sections: [
      {
        heading: 'Planned (V2.6+)',
        items: [
          {
            text: 'Compatibilidad con Safari Web Extension y atajos de teclado configurables por sitio.',
          },
        ],
      },
    ],
  },
  '2.5.2': {
    summary:
      'Corrige las publicaciones que mezclan dos idiomas y dejaban parte del texto sin traducir, como frases en ruso dentro de una publicación en inglés.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Texto extranjero restante en publicaciones mixtas (Google Translate Free)',
            text: 'Vuelve a enviar cada línea mixta completa en lugar de solo las palabras extranjeras, espera más tiempo la respuesta y reintenta si una solicitud falla.',
          },
          {
            lead: 'Las publicaciones a medio traducir ya no se quedan así',
            text: 'Las traducciones incompletas ya no se guardan en caché y los mensajes de Telegram se completan solos unos segundos después. También se descartan los resultados incompletos de versiones anteriores.',
          },
          {
            lead: 'Antigravity',
            text: 'Conserva el nombre del producto tal como está escrito, sin traducirlo.',
          },
        ],
      },
    ],
  },
  '2.5.1': {
    summary:
      'Corrige palabras que Google Translate Free traducía mal en canales de IA y sorteos, y lleva la traducción de botones inline a Telegram Web A.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Botones inline en Telegram Web A',
            text: 'Traduce los botones que bots y canales colocan debajo de una publicación, igual que Telegram Web K desde 2.5.0. Los botones que Telegram etiqueta por su cuenta, como aprobar o rechazar una publicación sugerida, no cambian.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Nombres de modelos de IA',
            text: 'Conserva nombres como `sonnet 5.5`, `Opus/sonnet 5/5.5` y `fable 5.2` en lugar de convertirlos en sonetos y fábulas. Sin número de versión se siguen traduciendo como palabras normales, y el glosario personalizado tiene prioridad.',
          },
          {
            lead: '"Prompt" en indonesio (Google Translate Free)',
            text: 'Muestra `prompt` en lugar de `perintah`, `petunjuk` o `promosi`, y reconoce la errata `promts` en todos los idiomas de destino.',
          },
          {
            lead: 'Expresiones rusas de sorteos (Google Translate Free)',
            text: 'Interpreta `уже разобрали` como "ya se agotaron" para suscripciones, cuentas, entradas y similares, en lugar de "eliminado".',
          },
          {
            lead: 'Caché renovada',
            text: 'Las traducciones guardadas por versiones anteriores ya no se reutilizan, así que el texto corregido aparece de inmediato.',
          },
        ],
      },
    ],
  },
  '2.5.0': {
    summary:
      'Agrega traduccion segura para codigo en GitHub Markdown y Discussions, mejora oraciones divididas por enlaces y publicaciones bilingues, cubre leyendas de documentos y botones inline en Telegram Web K y blinda las tarjetas de error ante bucles y recargas.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Soporte para GitHub Markdown y Discussions (`github.com`)',
            text: 'Traduce READMEs, descripciones de Issues/PRs, Discussions, titulos, tablas, listas anidadas y `<details>` en el sitio sin alterar `<pre>`, `<code>`, `<kbd>`, insignias ni iconos `<svg>`. Empieza en `Original`, usa `all-foreign` al activarse e incluye Smart Catch-up y traduccion de `<textarea>`.',
          },
          {
            lead: 'Leyendas de documentos y botones inline en Telegram Web K',
            text: 'Extrae leyendas dentro de `.document-container > .document-message` (incluyendo archivos agrupados sin tocar nombres ni tamanos) y traduce los botones `.reply-markup-button-text` directamente.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Traduccion de oraciones completas con enlaces y formato',
            text: 'Envia oraciones divididas por enlaces o negritas en una sola linea con marcas `<aN>...</aN>` para conservar el orden natural y el espaciado, con claves de cache `v5:` sensibles al formato y reintento selectivo por oracion.',
          },
          {
            lead: 'Segunda pasada multiescritura y proteccion de nombres de archivo',
            text: 'Traduce frases no latinas omitidas en publicaciones mixtas en Google Translate Free (limite de 2.5 s, respetando simbolos griegos y palabras citadas) y protege nombres como `message.txt` o `CLAUDE.md` sin afectar texto CJK ni el glosario.',
          },
          {
            lead: 'Sin errores recursivos y deteccion limpia de recarga',
            text: 'Excluye los nodos `[data-tgtr-owned="true"]` en todos los adaptadores y controladores para evitar tarjetas de error anidadas, y detecta `Extension context invalidated` para detener escaneos con un aviso claro de actualizacion.',
          },
        ],
      },
    ],
  },
  '2.4.2': {
    summary:
      'Barra flotante arrastrable con ubicaciones inteligentes por sitio y posiciones guardadas, modo compacto en un clic y direccion adaptativa para Auto-Offer y Smart Catch-up.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Ubicacion inteligente por sitio',
            text: 'Coloca la barra flotante sin tapar elementos clave en cada plataforma (Threads abajo-derecha libre de busqueda y botones, X abajo-derecha libre de tendencias y botones Grok/DM, y Telegram/WhatsApp/Discord arriba-derecha evitando barras laterales).',
          },
          {
            lead: 'Barra arrastrable persistente y control con teclado',
            text: 'Arrastra desde el agarre `CG` para acoplar y guardar la esquina preferida por sitio en `storage.local` (sincronizada entre pestanas), haz doble clic o pulsa `Home` para restablecer, y usa flechas o `Enter` con teclado.',
          },
          {
            lead: 'Chip compacto y paneles adaptativos',
            text: 'Minimiza la barra a un chip `CG` con idioma activo en un clic, mientras Auto-Offer y Smart Catch-up se abren automaticamente hacia arriba o lateralmente dentro del viewport.',
          },
        ],
      },
    ],
  },
  '2.4.1': {
    summary:
      'Evita alucinaciones de traduccion automatica e intercambio de banderas en emojis de banderas Unicode y secuencias de etiquetas de subdivision, con invalidacion automatica de cache.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Proteccion de banderas emoji y secuencias de etiquetas Unicode',
            text: 'Enmascara banderas con etiquetas (`🏴󠁧󠁢󠁥󠁮󠁧󠁿`, `🏴󠁧󠁢󠁳󠁣󠁴󠁿`, `🏴󠁧󠁢󠁷󠁬󠁳󠁿`), banderas ZWJ (`🏴‍☠️`, `🏳️‍🌈`, `🏳️‍⚧️`), banderas de pais (`🇬🇧`, `🇪🇸`, `🇮🇩`), banderas sueltas (`🏴`, `🏳️`) y caracteres de etiqueta Unicode (`U+E0020..U+E007F`) como marcadores `[[TGn]]` en `protectTokens` antes de enviar texto al motor de traduccion, manteniendo intactos los emojis comunes y restaurando corchetes de ancho completo.',
          },
          {
            lead: 'Actualizacion automatica de cache (`v4:`)',
            text: 'Incrementa el prefijo de `makeCacheKey` de `v3:` a `v4:` para renovar automaticamente en IndexedDB las traducciones de banderas que hubieran quedado corruptas.',
          },
        ],
      },
    ],
  },
  '2.4.0': {
    summary:
      'Kit de lanzamiento para tiendas: empaquetador reproducible para Chrome Web Store, Firefox Add-ons y codigo fuente AMO, validacion de manifiesto y `_locales`, permisos de datos en Firefox, Politica de privacidad + GitHub Pages, fichas en 8 idiomas y generador automatico de capturas y banners (`1280x800`, `440x280`, `1400x560`).',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Empaquetador reproducible (`npm run package`)',
            text: 'Valida manifiestos MV3 de Chrome y Firefox y genera archivos ZIP con rutas POSIX (`chatgloss-chrome-v2.4.0.zip`, `chatgloss-firefox-v2.4.0.zip`, `chatgloss-source-v2.4.0.zip` y `SHA256SUMS.txt`).',
          },
          {
            lead: 'Politica de privacidad, guia de revision y textos en 8 idiomas',
            text: 'Incluye `PRIVACY.md`, paginas estaticas para GitHub Pages (`docs/index.html`, `docs/privacy.html`), notas CWS/AMO (`store/REVIEWER_GUIDE.md`) y descripciones en 8 idiomas (`store/listings.json`).',
          },
          {
            lead: 'Generador de capturas y banners (`npm run gen:store-assets`)',
            text: 'Renderiza automaticamente 5 capturas `1280x800` y banners promocionales `440x280` y `1400x560` desde la interfaz compilada.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Manifiestos listos para publicacion',
            text: 'Anade `homepage_url` en `manifests/base.json`, identificador Gecko oficial (`chatgloss@unnamedpeople-chin.github.io`), `strict_min_version` `140.0` y `data_collection_permissions` en `manifests/firefox.json`.',
          },
        ],
      },
    ],
  },
  '2.3.0': {
    summary:
      'Avatares de canales y grupos en Canales guardados y Popup, traduccion completa en DM de Threads y X (incluidas tarjetas de publicaciones compartidas), auto-ocultado instantaneo y posicion precisa de la barra al escribir borradores largos, e historial de versiones en los 8 idiomas.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Avatares de canales y grupos en Canales guardados y Popup',
            text: 'Captura automaticamente miniaturas circulares `64x64` en `storage.local` (limite LRU de 200 entradas, nunca sincronizadas ni exportadas en copias de seguridad) desde Telegram Web K/A, WhatsApp Web y Discord Web, hereda avatares en comentarios `(Komentar)` y muestra monogramas limpios cuando aun no hay imagen.',
          },
          {
            lead: 'Traduccion de DM en Threads y X',
            text: 'Traduce burbujas entrantes/salientes y textos de tarjetas de publicaciones compartidas (`<a>` y tarjetas interactivas) dentro de `/messages` en Threads y mensajes directos `[data-testid="messageEntry"]` en X con vista previa del original, Hybrid AI y Smart Catch-up, protegiendo la bandeja de entrada, horas, contadores y alias.',
          },
          {
            lead: 'Historial de versiones localizado',
            text: 'Adapta automaticamente los resumenes, etiquetas de seccion y notas dentro de Ajustes -> Datos y version al idioma elegido para la aplicacion en todos los idiomas compatibles.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Ocultado automatico al vaciar el cuadro de texto',
            text: 'Supervisa mutaciones DOM del editor (`ComposeTextObserver`) y el estado de sesion para ocultar la barra flotante al enviar o borrar texto por completo (incluida limpieza asincrona en Lexical/Slate/DraftJS) sin perder el foco, e ignora caracteres de ancho cero o marcadores de posicion en `readComposeText`.',
          },
          {
            lead: 'Anclaje ajustado en borradores largos con scroll',
            text: 'Recorta los limites del editor frente a su contenedor desplazable y al area visible (`computeVisibleAnchorRect`) siguiendo eventos de scroll y cambio de tamano para evitar que la barra suba sobre los mensajes.',
          },
        ],
      },
    ],
  },
  '2.2.0': {
    summary:
      'Lanzamiento global con mas de 15 idiomas de traduccion y 8 idiomas de interfaz (ingles por defecto y soporte RTL completo en arabe), ranuras rapidas configurables, integracion nativa `_locales/` y proteccion inteligente de idioma.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '15 idiomas de destino y 2 ranuras rapidas configurables',
            text: 'Traduce chats, feeds y respuestas a ingles (`en`), indonesio (`id`), espanol (`es`), portugues (`pt`), arabe (`ar` con RTL automatico), chino simplificado (`zh-CN`), japones (`ja`), coreano (`ko`), ruso (`ru`), frances (`fr`), aleman (`de`), turco (`tr`), vietnamita (`vi`), tailandes (`th`) e hindi (`hi`), con dos ranuras rapidas sincronizadas en la pildora, el Popup y Smart Catch-up.',
          },
          {
            lead: 'Interfaz en ingles por defecto en 8 idiomas + RTL arabe',
            text: 'La interfaz comienza ahora en ingles (`en`) y permite cambiar en vivo desde Ajustes entre Auto (Navegador), ingles, indonesio, espanol, portugues de Brasil, arabe (`dir="rtl"`), chino simplificado, japones y ruso.',
          },
          {
            lead: 'Metadatos nativos `_locales/` de WebExtension',
            text: 'Incluye `assets/_locales/{en,id,es,pt_BR,ar,zh_CN,ja,ru}/messages.json` con `"default_locale": "en"` para compilaciones de Chrome y Firefox.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Proteccion inteligente multilingue y valores predeterminados',
            text: 'Mejora las comprobaciones posteriores a la traduccion en todos los alfabetos conservando publicaciones mixtas, actualiza los valores iniciales (`uiLocale: \'en\'`, `quickLangs: [\'en\', \'id\']`, `catchupTargetLang: \'en\'`), anade banderas SVG de portugues e hindi al traductor de entrada y habilita los 15 idiomas en DeepL (`PT-BR`), Hybrid AI, Popup, Reglas y Glosario.',
          },
        ],
      },
    ],
  },
  '2.1.2': {
    summary:
      'Inicia todas las plataformas (`Telegram`, `X`, `Threads`, `Discord`, `WhatsApp`) en modo **`Original`** por defecto, mejora el cumplimiento del idioma en Smart Catch-up y anade un selector de idioma directo en el panel de resumen.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Selector de idioma en la cabecera de Smart Catch-up',
            text: 'Smart Catch-up incorpora un conmutador de idioma en la cabecera con cache por instantanea e idioma, cancelacion de solicitudes obsoletas y guardado automatico de preferencias.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Todas las plataformas comienzan en modo `Original`',
            text: 'Los modos Feed de **X** y **Threads** arrancan ahora en **`Original`** (`xFeedEnabled: false`, `threadsFeedEnabled: false`), incluyendo migracion unica y selector de 3 opciones en Ajustes.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Cumplimiento estricto de idioma en Smart Catch-up',
            text: 'Refuerza las instrucciones del sistema `catchup` y `explain` con ejemplos JSON en el idioma de destino para evitar desvios cuando el hilo usa otro idioma.',
          },
        ],
      },
    ],
  },
  '2.1.1': {
    summary:
      'Corrige la compatibilidad con nuevas claves de Google AI Studio con prefijo **`AQ.`** que rechazaban `gemini-2.5-flash` (`404 NOT_FOUND`), actualiza el modelo predeterminado a **`gemini-3.5-flash-lite`** y mejora los errores de API.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Modelo Gemini actualizado a `gemini-3.5-flash-lite` + migracion',
            text: 'Cambia el modelo predeterminado de Gemini a `gemini-3.5-flash-lite` y migra automaticamente configuraciones previas que usaban `gemini-2.5-flash`.',
          },
          {
            lead: 'Mensajes de error mas precisos y filtrado de thinking parts',
            text: 'Muestra los mensajes reales del servidor en errores `404`, `503` y `400` (`API_KEY_INVALID`) y omite bloques internos `thought: true` en Gemini 3.x.',
          },
          {
            lead: 'Guia actualizada de Google AI Studio',
            text: 'Actualiza los pasos guiados y los textos de ayuda para explicar claves con formato `AQ.` y `AIza`.',
          },
        ],
      },
    ],
  },
  '2.1.0': {
    summary:
      'Anade soporte completo para **Threads (`threads.com` y `threads.net`) Feed Mode**, incluyendo traduccion automatica de publicaciones y respuestas, Smart Catch-up, Hybrid AI y traductor al redactar.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Adaptador de Threads (`threads.com` y `threads.net`)',
            text: 'Extractor DOM resistente a hashes de Meta basado en enlaces `/post/`, `[data-pressable-container="true"]` y `dir="auto"` / `[lang]`, manteniendo intactos los botones nativos `Traducir`, contadores `1/2` y el panel derecho de sugerencias.',
          },
          {
            lead: 'Controles dedicados de Threads en Popup y Ajustes',
            text: 'Interruptor independiente para **Threads (Feed Mode)**, reglas automaticas (`Todos los idiomas extranjeros`, `Solo no latinos`, `Manual`), idioma propio, Smart Catch-up (`CG · Threads`) y respaldo JSON.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Controlador unificado de Feeds sociales',
            text: '`XFeedController` ahora gestiona cualquier `FeedSiteAdapter` compartiendo cache, deteccion de scroll, anti-reintentos, ventana flotante de original, Hybrid AI y Smart Catch-up entre X y Threads.',
          },
        ],
      },
    ],
  },
  '2.0.3': {
    summary:
      'Rediseño completo de **Ajustes (Options)** con navegacion por categorias, preajustes de Hybrid AI en 1 clic, guia paso a paso, botones de prueba separados y herramientas de limpieza de canales.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Barra lateral y 6 pestanas enfocadas',
            text: 'Organiza los ajustes en **Canales y chats**, **Plataformas y pantalla**, **Glosario**, **Motores y Hybrid AI**, **Guia rapida** y **Datos y version**.',
          },
          {
            lead: 'Preajustes de Hybrid AI en 1 clic y tutorial',
            text: 'Tarjetas rapidas para **Gemini Gratis**, **Groq**, **OpenRouter**, **Ollama Local** y **OpenAI / Personalizado** con pasos dinamicos.',
          },
          {
            lead: 'Pruebas separadas de AI y Scroll + ver clave',
            text: 'Separa los botones **Probar Hybrid AI** y **Probar Scroll**, y anade un boton de ojo para inspeccionar u ocultar la API key.',
          },
          {
            lead: 'Pestana Guia rapida y acceso desde el Popup',
            text: 'Incluye guia de 1 minuto, referencia de atajos (`Alt+T`, `Alt+Shift+T`) y boton directo **Guia** en el Popup.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Renovacion de Canales y chats guardados',
            text: 'Filtros por plataforma, filtro `Mostrar Off`, limpieza masiva con **Deshacer**, deteccion de duplicados y paginacion de `10` elementos.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Alineacion de titulos arabes (RTL) y textos multiplataforma',
            text: 'Mantiene los nombres arabes alineados al inicio junto a su insignia, corrige el cambio automatico de modelo entre proveedores y unifica las etiquetas en todas las plataformas.',
          },
        ],
      },
    ],
  },
  '2.0.2': {
    summary:
      'Actualizacion importante del detector DOM de X / Twitter para la arquitectura XDS/Relay 2026 sin `data-testid`, junto con limites de espera en `IndexedDB` y reescaneo al desplazarse.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'X / Twitter 2026 sin `data-testid`',
            text: 'Cascada de 4 niveles para extraer publicaciones sin romper nombres de autor, barras de accion, `<nav>` ni `<aside>`.',
          },
          {
            lead: 'Proteccion contra bloqueos de cache y scroll',
            text: 'Tiempo limite de `1.2s` en `IndexedDB`, respaldo de escaneo en `document.body`, reescaneo pasivo al hacer scroll y atributo de diagnostico `data-chatgloss-diag`.',
          },
        ],
      },
    ],
  },
  '2.0.1': {
    summary:
      'Correcciones de auditoria para X / Twitter localizado, extraccion `[data-pre-plain-text]` en WhatsApp Web, navegacion SPA y temas oscuros de Discord Web, y contraste oscuro multiplataforma.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'X / Twitter localizado y Feed Mode por defecto',
            text: 'Evita selectores de tendencia de la barra lateral, excluye `[data-testid="sidebarColumn"]`, admite `[role="dialog"]` y navegacion `popstate`, y fija `all-foreign` por defecto.',
          },
          {
            lead: 'WhatsApp Web `[data-pre-plain-text]`',
            text: 'Permite extraer texto dentro de `.copyable-text .selectable-text` sin quedar bloqueado por `[data-pre-plain-text]`.',
          },
          {
            lead: 'Discord Web SPA y temas oscuros',
            text: 'Detecta `[class*="messageContent_"]`, temas `theme-darker` / `theme-midnight` y cambios de canal mediante `history.pushState`.',
          },
          {
            lead: 'Contraste oscuro en todas las plataformas',
            text: 'Alinea `data-tgtr-surface-theme="dark"` para garantizar legibilidad en insignias y bloques bilingues.',
          },
        ],
      },
    ],
  },
  '2.0.0': {
    summary:
      'Gran lanzamiento de **Hybrid AI bajo demanda** y **ChatGloss Multiplataforma**, conservando el 100% de reglas previas de Telegram y Google Translate gratis para el uso diario.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Hybrid AI bajo demanda en la ventana emergente',
            text: 'Acciones en 1 clic **Retraducir (AI)** y **Explicar jerga** con aplicacion directa al mensaje usando Gemini, OpenAI-compatible u Ollama local.',
          },
          {
            lead: 'Smart Catch-up (`Resumir`)',
            text: 'Panel de resumen desde la pildora superior y el Popup para condensar hasta 45 mensajes o publicaciones visibles en puntos clave.',
          },
          {
            lead: 'Adaptadores para X / Twitter, Discord Web y WhatsApp Web',
            text: 'Traduccion no destructiva por chat o feed, compatible con editores Slate/Lexical, citas de respuesta y glosario.',
          },
          {
            lead: 'Cambio de marca a ChatGloss e interruptores por sitio',
            text: 'Nuevo nombre e iconos **ChatGloss**, controles por plataforma en Ajustes y compatibilidad total con copias JSON de `telegloss`.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            text: 'La pildora flotante muestra ahora **CG** (y **CG · X** en la cronologia) junto al acceso rapido **Resumir**.',
          },
        ],
      },
    ],
  },
  '1.5.2': {
    summary:
      'Mejora la precision del mapeo entre chats para evitar fugas a chats privados y oculta la pildora cuando no hay conversacion abierta.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Fugas de alias entre chats',
            text: 'Refuerza la verificacion 1-a-1 de `peer` y `@handle` con el titulo de cabecera, restringe `data-peer-id` al elemento de fila y limpia caches antiguas al iniciar.',
          },
          {
            lead: 'Pildora oculta en pantalla vacia',
            text: 'Oculta los controles flotantes en la pantalla inicial de Telegram Web cuando no hay ningun chat abierto.',
          },
        ],
      },
    ],
  },
  '1.5.1': {
    summary:
      'Mejoras visuales en el traductor de entrada, historial de versiones integrado e insignias de version interactivas.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Historial integrado e insignia de version',
            text: 'Insignias en Popup y Ajustes enlazadas al panel de **Historial de versiones** sincronizado desde `CHANGELOG.md`.',
          },
          {
            lead: 'Banderas SVG y nombres completos en el selector',
            text: 'Menu estilizado con banderas vectoriales nitidas y nombres completos de idiomas en Windows y macOS.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Duplicacion de opciones (`MS`) y menor intrusion',
            text: 'Corrige duplicados al escribir, evita falsas detecciones `ms`/`jv`/`su` y muestra la barra automaticamente solo en chats traducidos o extranjeros (`Alt+Shift+T` sigue activo siempre).',
          },
        ],
      },
    ],
  },
  '1.5.0': {
    summary:
      'Lanzamiento de la **Fase 1 (Suite gratuita para Telegram Web A y K)**: cobertura total de elementos, traduccion de entrada, glosario personalizado, sugerencia automatica y copias de seguridad JSON.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Cobertura de 4 elementos pendientes en Telegram',
            text: 'Traduce in-place **Encuestas/Cuestionarios**, **Vistas previas de enlaces**, **Subtitulos del visor multimedia** y **Biografia / Info del canal**.',
          },
          {
            lead: 'Glosario personalizado e Input Box Translator (`Alt+Shift+T`)',
            text: 'Protege o reemplaza terminos globales o por canal y traduce borradores en la caja de texto con boton seguro de **Deshacer**.',
          },
          {
            lead: 'Auto-sugerencia de canales y respaldo JSON',
            text: 'Propone traduccion en canales nuevos con escritura no latina (>60%) y permite exportar/importar ajustes en JSON sin exponer API keys.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            text: 'Actualiza el cache local al esquema `v3` con firma del glosario activo.',
          },
        ],
      },
    ],
  },
  '1.0.0': {
    summary:
      'Lanzamiento inicial multi-navegador Manifest V3 para **Telegram Web A** y **Telegram Web K** en Chromium y Firefox.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Reemplazo visual no destructivo y modo bilingue',
            text: 'Traduce nodos `#text` conservando formato inline, emojis personalizados, reacciones y metadatos, con vista emergente del original al pasar el cursor.',
          },
          {
            lead: 'Reglas persistentes por chat, comentarios, citas y chrome',
            text: 'Guarda reglas por canal, hereda idioma en comentarios, traduce mensajes fijados/barra lateral y conserva estilos Unicode especiales.',
          },
          {
            lead: 'Google Translate gratis + BYOK opcional y cache hibrida',
            text: 'Funciona gratis sin clave desde el primer dia, admite Gemini/OpenAI/Ollama/DeepL y usa cache en memoria e IndexedDB con `IntersectionObserver`.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Estabilidad inicial y proteccion de emojis/hashtags',
            text: 'Protege emojis personalizados, traduce hashtags no latinos sin danar enlaces, divide mensajes largos y evita cruces de estado al cambiar rapido de chat.',
          },
        ],
      },
    ],
  },
};
