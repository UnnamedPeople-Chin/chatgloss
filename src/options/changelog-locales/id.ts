import type { LocalizedReleaseMap } from '../changelog-i18n';

export const ID_CHANGELOG_RELEASES: LocalizedReleaseMap = {
  Unreleased: {
    sections: [
      {
        heading: 'Planned (V2.6+)',
        items: [
          {
            text: 'Wrapper Safari Web Extension serta dukungan kustomisasi pintasan keyboard per situs.',
          },
        ],
      },
    ],
  },
  '2.5.2': {
    summary:
      'Memperbaiki post campur dua bahasa yang sebagian teksnya tetap tidak diterjemahkan, misalnya frasa Rusia di dalam post berbahasa Inggris.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Sisa Teks Asing di Post Campuran (Google Translate Free)',
            text: 'Mengirim ulang setiap baris campuran secara utuh, bukan hanya kata asingnya, memberi waktu tunggu lebih lama, dan mencoba lagi saat permintaan gagal.',
          },
          {
            lead: 'Post Setengah Diterjemahkan Tidak Lagi Tersangkut',
            text: 'Terjemahan yang belum lengkap tidak lagi disimpan di cache, dan pesan Telegram dilengkapi otomatis beberapa detik kemudian. Hasil tidak lengkap dari versi sebelumnya ikut dibuang.',
          },
          {
            lead: 'Antigravity',
            text: 'Mempertahankan nama produk ini apa adanya, tidak diterjemahkan.',
          },
        ],
      },
    ],
  },
  '2.5.1': {
    summary:
      'Memperbaiki kata yang sering salah diterjemahkan Google Translate Free di channel AI dan giveaway, serta menghadirkan terjemahan tombol inline keyboard ke Telegram Web A.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Tombol Inline Keyboard Telegram Web A',
            text: 'Menerjemahkan tombol yang dipasang bot dan channel di bawah post, setara dengan Telegram Web K di 2.5.0. Tombol yang labelnya dari Telegram sendiri, seperti menyetujui atau menolak saran post, tidak diubah.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Nama Model AI',
            text: 'Mempertahankan nama seperti `sonnet 5.5`, `Opus/sonnet 5/5.5`, dan `fable 5.2` apa adanya, bukan menjadi soneta atau dongeng. Tanpa nomor versi, kata tersebut tetap diterjemahkan seperti biasa, dan Glossary custom tetap diprioritaskan.',
          },
          {
            lead: 'Kata "Prompt" dalam Bahasa Indonesia (Google Translate Free)',
            text: 'Menampilkan `prompt`, bukan `perintah`, `petunjuk`, atau `promosi`, serta memahami salah ketik `promts` untuk semua bahasa target.',
          },
          {
            lead: 'Istilah Giveaway Rusia (Google Translate Free)',
            text: 'Membaca `уже разобрали` sebagai "sudah diambil" untuk langganan, akun, tiket, dan sejenisnya, bukan "dihapus".',
          },
          {
            lead: 'Cache Baru',
            text: 'Terjemahan yang tersimpan dari versi sebelumnya tidak dipakai lagi, sehingga hasil yang sudah diperbaiki langsung tampil.',
          },
        ],
      },
    ],
  },
  '2.5.0': {
    summary:
      'Menambahkan dukungan terjemahan GitHub Markdown dan Discussions yang aman terhadap kode, meningkatkan akurasi kalimat lintas tautan dan post campur bahasa, mencakup caption dokumen dan tombol keyboard inline Telegram Web K, serta mencegah error bertumpuk saat ekstensi dimuat ulang.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Dukungan GitHub Markdown & Discussions (`github.com`)',
            text: 'Menerjemahkan README, deskripsi Issue/PR, Discussions, judul, tabel, daftar bersarang, dan ringkasan `<details>` langsung di tempat tanpa menyentuh `<pre>`, `<code>`, `<kbd>`, badge, atau ikon `<svg>`. Mulai opt-in di `Asli`, default `all-foreign` saat aktif, lengkap dengan Smart Catch-up dari atas dan terjemahan kolom komentar `<textarea>`.',
          },
          {
            lead: 'Caption Dokumen & Tombol Inline Keyboard Telegram Web K',
            text: 'Mengekstrak caption di dalam `.document-container > .document-message` (termasuk post dokumen grup tanpa mengubah nama/ukuran file) serta menerjemahkan tombol `.reply-markup-button-text` secara rapi di tempat.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Terjemahan Kalimat Utuh Lintas Tautan & Format Inline',
            text: 'Mengirim kalimat yang terpotong link atau teks tebal/miring dalam satu baris dengan penanda `<aN>...</aN>` agar urutan kata dan spasi tetap natural tanpa terjemahan terpotong, didukung cache key `v5:` sadar tata letak dan fallback selektif per kalimat.',
          },
          {
            lead: 'Pass Kedua Campur Bahasa & Proteksi Nama File',
            text: 'Menangkap frasa non-Latin yang terlewat pada post campur bahasa di Google Translate Free (batas 2,5 detik, tetap menjaga simbol Yunani dan kata kutipan) serta melindungi nama file seperti `message.txt` atau `CLAUDE.md` tanpa menelan teks CJK atau menimpa Glossary custom.',
          },
          {
            lead: 'Bebas Loop Kotak Error & Deteksi Reload Ekstensi',
            text: 'Mengecualikan seluruh overlay `[data-tgtr-owned="true"]` di semua adapter dan controller agar kotak error tidak pernah memicu ekstraksi rekursif bertumpuk, serta mendeteksi `Extension context invalidated` untuk menghentikan scan secara bersih dengan pesan muat ulang tab.',
          },
        ],
      },
    ],
  },
  '2.4.2': {
    summary:
      'Toolbar melayang yang bisa digeser dengan posisi default pintar dan simpan otomatis per situs, mode minimize/expand satu klik menjadi chip ringkas, serta arah buka Auto-Offer dan Smart Catch-up yang adaptif.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Posisi Default Pintar per Situs',
            text: 'Menempatkan bilah melayang di area aman tiap platform (Threads kanan-bawah bebas panel Search & tombol tulis, X kanan-bawah bebas Trending & tombol Grok/DM, serta Telegram/WhatsApp/Discord kanan-atas menghindari sidebar aktif).',
          },
          {
            lead: 'Drag Bebas dengan Simpan per Situs & Kontrol Keyboard',
            text: 'Tarik dari pegangan grip `CG` untuk menempelkan dan menyimpan posisi sudut per situs di `storage.local` (tersinkron lintas tab situs yang sama), klik ganda atau tekan `Home` untuk reset, dan pakai tombol panah / `Enter` lewat keyboard.',
          },
          {
            lead: 'Chip Minimize/Expand & Overlay Adaptif',
            text: 'Kecilkan bilah menjadi chip mungil `CG` + kode bahasa aktif kapan saja, sementara kartu Auto-Offer dan panel Smart Catch-up otomatis membuka ke atas atau kiri/kanan agar selalu muat rapi di layar.',
          },
        ],
      },
    ],
  },
  '2.4.1': {
    summary:
      'Mencegah halusinasi terjemahan mesin dan tertukarnya emoji bendera negara pada emoji bendera Unicode maupun urutan tag subdivisi, sekaligus membatalkan cache lama secara otomatis.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Proteksi Emoji Bendera & Urutan Tag Unicode',
            text: 'Mengamankan bendera tag subdivisi (`🏴󠁧󠁢󠁥󠁮󠁧󠁿`, `🏴󠁧󠁢󠁳󠁣󠁴󠁿`, `🏴󠁧󠁢󠁷󠁬󠁳󠁿`), bendera ZWJ (`🏴‍☠️`, `🏳️‍🌈`, `🏳️‍⚧️`), bendera negara (`🇬🇧`, `🇪🇸`, `🇮🇩`), bendera tunggal (`🏴`, `🏳️`), dan karakter tag Unicode nyasar (`U+E0020..U+E007F`) sebagai placeholder `[[TGn]]` di `protectTokens` sebelum dikirim ke mesin terjemahan, sambil menjaga emoji biasa tetap utuh dan mengembalikan bracket fullwidth dengan bersih.',
          },
          {
            lead: 'Pembaruan Prefix Cache Otomatis (`v4:`)',
            text: 'Menaikkan versi kunci `makeCacheKey` dari `v3:` ke `v4:` agar hasil terjemahan bendera yang sempat korup di IndexedDB otomatis ter-refresh setelah upgrade.',
          },
        ],
      },
    ],
  },
  '2.4.0': {
    summary:
      'Paket rilis & distribusi toko resmi: generator arsip ZIP Chrome Web Store / Firefox Add-ons / source AMO, validasi manifest & `_locales`, `data_collection_permissions` Firefox AMO, Kebijakan Privasi + GitHub Pages, teks toko dalam 8 bahasa, serta aset promosi otomatis (`1280x800`, `440x280`, `1400x560`).',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Pembuat Paket Rilis Toko Reproducible (`npm run package`)',
            text: 'Memvalidasi manifest MV3 Chrome & Firefox (batas karakter `_locales`, nol sourcemap, Gecko ID serta `data_collection_permissions`) lalu menghasilkan `chatgloss-chrome-v2.4.0.zip`, `chatgloss-firefox-v2.4.0.zip`, `chatgloss-source-v2.4.0.zip`, dan `SHA256SUMS.txt` dengan path POSIX.',
          },
          {
            lead: 'Kebijakan Privasi, Panduan Reviewer & Deskripsi Toko 8 Bahasa',
            text: 'Menyediakan `PRIVACY.md`, halaman statis GitHub Pages (`docs/index.html`, `docs/privacy.html`), panduan pengisian Chrome Web Store & AMO (`store/REVIEWER_GUIDE.md`), dan salinan toko dalam 8 bahasa (`store/listings.json`).',
          },
          {
            lead: 'Generator Screenshot & Banner Promosi Toko (`npm run gen:store-assets`)',
            text: 'Merender otomatis 5 screenshot `1280x800`, Small Promo Tile `440x280`, dan Marquee Tile `1400x560` langsung dari UI ekstensi terkompilasi.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Manifest Siap Publikasi Toko',
            text: 'Menambahkan `homepage_url` GitHub pada `manifests/base.json`, Gecko ID resmi (`chatgloss@unnamedpeople-chin.github.io`), `strict_min_version` `140.0`, dan deklarasi `data_collection_permissions` di `manifests/firefox.json`.',
          },
        ],
      },
    ],
  },
  '2.3.0': {
    summary:
      'Avatar channel dan grup di Channel Tersimpan serta Popup, dukungan penuh DM Threads dan DM X (termasuk kartu postingan yang dibagikan), auto-hide instan & jangkar akurat pada bar ketik untuk pesan panjang, serta Riwayat Pembaruan multibahasa.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Avatar Channel & Grup di Channel Tersimpan & Popup',
            text: 'Menangkap thumbnail bulat `64x64` secara otomatis ke `storage.local` (maksimal 200 entri LRU, tidak ikut disinkronkan atau diekspor ke JSON) dari sidebar dan header aktif Telegram Web K/A serta header WhatsApp Web & Discord Web, mewarisi avatar channel induk untuk aturan `(Komentar)`, dan menampilkan inisial monogram berwarna saat foto belum tersimpan.',
          },
          {
            lead: 'Terjemahan Chat DM Threads & DM X',
            text: 'Menerjemahkan balon chat masuk/keluar serta keterangan kartu postingan yang dibagikan (`<a>` maupun kartu klik) di percakapan `/messages` Threads dan pesan langsung X (`[data-testid="messageEntry"]`), lengkap dengan intip teks asli, Hybrid AI, dan Smart Catch-up, sambil menjaga panel Inbox, jumlah anggota, jam, username pengirim, dan placeholder kolom ketik tetap utuh.',
          },
          {
            lead: 'Riwayat Pembaruan Mengikuti Bahasa Aplikasi',
            text: 'Ringkasan rilis, label kategori, dan isi catatan di Pengaturan -> Data & Versi otomatis mengikuti pilihan Bahasa aplikasi (Indonesia, English, Spanyol, Portugis, Arab RTL, Mandarin, Jepang, dan Rusia).',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Auto-Hide Otomatis Bar Ketik Saat Kosong',
            text: 'Memantau mutasi DOM editor (`ComposeTextObserver`) dan status sesi agar bar terjemahan ketik langsung menutup begitu draf dikirim atau dihapus sampai kosong (termasuk pembersihan asinkron di Lexical/Slate/DraftJS) tanpa menunggu fokus keluar, serta mengabaikan karakter zero-width dan elemen placeholder di `readComposeText`.',
          },
          {
            lead: 'Posisi Bar Ketik Akurat pada Draf Panjang & Scrollable',
            text: 'Memotong batas ukur kotak ketik terhadap kontainer scroll induk dan viewport (`computeVisibleAnchorRect`) serta mengikuti event scroll/resize agar draf panjang banyak baris tidak mendorong bar ketik naik menutupi isi chat.',
          },
        ],
      },
    ],
  },
  '2.2.0': {
    summary:
      'Ekspansi global ke 15+ bahasa terjemahan dan 8 bahasa antarmuka aplikasi (default English dengan dukungan penuh RTL Arab), Slot Cepat fleksibel, integrasi `_locales/` bawaan browser, serta Smart Same-Language Guard universal.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: '15 Bahasa Target & 2 Slot Cepat yang Bisa Diatur',
            text: 'Dukung terjemahan chat, feed, dan balasan ke English (`en`), Indonesia (`id`), Spanyol (`es`), Portugis (`pt`), Arab (`ar` dengan arah RTL otomatis), Mandarin Sederhana (`zh-CN`), Jepang (`ja`), Korea (`ko`), Rusia (`ru`), Prancis (`fr`), Jerman (`de`), Turki (`tr`), Vietnam (`vi`), Thailand (`th`), dan Hindi (`hi`), lengkap dengan 2 Slot Cepat yang tersinkron di Pil Mengambang, Popup, dan Smart Catch-up.',
          },
          {
            lead: 'Antarmuka English-First Across 8 Bahasa + RTL Arab',
            text: 'Bahasa antarmuka kini mulai di English (`en`) secara default dengan pergantian langsung di Pengaturan antara Auto (Browser), English, Bahasa Indonesia, Espanol, Portugues (Brasil), Arab (tata letak `dir="rtl"` penuh), Mandarin Sederhana, Jepang, dan Rusia di seluruh Popup, Pengaturan, Pil, Hover Popover, Catch-up, dan bar ketik.',
          },
          {
            lead: 'Metadata Native `_locales/` WebExtension',
            text: 'Menyertakan `assets/_locales/{en,id,es,pt_BR,ar,zh_CN,ja,ru}/messages.json` dengan `"default_locale": "en"` untuk build Chrome maupun Firefox.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Smart Same-Language Guard Lintas Aksara & Default Global',
            text: 'Memperketat pemeriksaan hasil terjemahan di semua bahasa target sambil tetap menerjemahkan postingan campuran Latin/non-Latin, memperbarui default (`uiLocale: \'en\'`, `quickLangs: [\'en\', \'id\']`, `catchupTargetLang: \'en\'`), menambah bendera SVG Portugis & Hindi di bar ketik, dan membuka seluruh 15 bahasa di DeepL (`PT-BR`), Hybrid AI, Popup, Aturan Channel, dan Kamus.',
          },
        ],
      },
    ],
  },
  '2.1.2': {
    summary:
      'Menjadikan seluruh situs (`Telegram`, `X`, `Threads`, `Discord`, `WhatsApp`) mulai di mode **`Asli`** secara default agar halaman tidak langsung diterjemahkan sebelum diminta, memperbaiki bahasa hasil Smart Catch-up agar patuh ke bahasa target, serta menambah toggle bahasa langsung di panel Smart Catch-up.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Toggle Bahasa di Header Smart Catch-up',
            text: 'Panel Smart Catch-up kini memiliki pemilih bahasa di header untuk berpindah bahasa ringkasan secara instan, dilengkapi cache hasil per snapshot & bahasa, pembatalan request usang saat berganti bahasa cepat, dan penyimpanan pilihan default saat dalam mode `Asli`.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Semua Situs Default ke Mode `Asli`',
            text: 'Feed Mode pada **X** dan **Threads** kini ikut dimulai di mode **`Asli`** (`xFeedEnabled: false`, `threadsFeedEnabled: false`) sama seperti Telegram, Discord, dan WhatsApp, termasuk migrasi satu kali bagi pengaturan lama serta pemilih 3-opsi (`Asli` / Slot Cepat) di Pengaturan.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Smart Catch-up Kini Patuh Bahasa Target',
            text: 'Memperketat prompt sistem `catchup` dan `explain` memakai instruksi & contoh skema JSON dalam bahasa target agar ringkasan konsisten meskipun mayoritas postingan di layar berbahasa lain.',
          },
        ],
      },
    ],
  },
  '2.1.1': {
    summary:
      'Perbaikan dukungan kunci API baru Google AI Studio berawalan **`AQ.`** yang menolak model lama `gemini-2.5-flash` (`404 NOT_FOUND`), pembaruan model default ke **`gemini-3.5-flash-lite`**, serta tampilan error API AI yang lebih jelas.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Default Gemini ke `gemini-3.5-flash-lite` & Migrasi Otomatis',
            text: 'Mengganti model default Gemini dari `gemini-2.5-flash` (yang kini mengembalikan `404 NOT_FOUND` untuk akun/kunci baru `AQ.`) menjadi `gemini-3.5-flash-lite`, beserta migrasi otomatis bagi pengguna yang sebelumnya sudah menyimpan `gemini-2.5-flash`.',
          },
          {
            lead: 'Pesan Error API AI Lebih Akurat & Dukungan Thinking Parts',
            text: 'Membaca pesan asli dari server API pada status `404`, `503`, dan `400` (`API_KEY_INVALID`) alih-alih menutupinya dengan pesan jaringan umum, serta melewati part `thought: true` pada respons Gemini 3.x.',
          },
          {
            lead: 'Panduan Google AI Studio Terbaru',
            text: 'Memperbarui panduan langkah demi langkah dan placeholder kolom kunci agar menjelaskan format kunci `AQ.` maupun `AIza`.',
          },
        ],
      },
    ],
  },
  '2.1.0': {
    summary:
      'Menambahkan dukungan penuh **Threads (`threads.com` & `threads.net`) Feed Mode**, termasuk terjemahan postingan & balasan otomatis, Smart Catch-up, Hybrid AI, dan penerjemah kolom ketik.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Adapter Threads (`threads.com` & `threads.net`) Feed Mode',
            text: 'Ekstraktor DOM tahan perubahan class hash Meta (berbasis tautan `/post/`, `[data-pressable-container="true"]`, dan `dir="auto"` / `[lang]`), mempertahankan tombol asli `Terjemahkan` dan penghitung utas (`1/2`), sekaligus melindungi panel saran akun di kanan agar tidak ikut diterjemahkan.',
          },
          {
            lead: 'Kontrol Terpisah Threads di Popup & Pengaturan',
            text: 'Menambahkan saklar aktif/nonaktif khusus **Threads (Feed Mode)** serta pengaturan perilaku (`Semua bahasa asing otomatis`, `Non-Latin otomatis`, `Manual`) dan bahasa target terpisah dari Feed X, berikut dukungan Smart Catch-up (`CG · Threads · Ringkas`), kolom ketik (`Alt+Shift+T`), dan cadangan JSON.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Generalisasi Social Feed Controller',
            text: '`XFeedController` kini mendukung `FeedSiteAdapter` lintas platform agar logika caching, deteksi scroll pasif, anti-retry loop, Hover Popover, Hybrid AI, dan Smart Catch-up berbagi satu jalur kode yang bersih antara X dan Threads.',
          },
        ],
      },
    ],
  },
  '2.0.3': {
    summary:
      'Perombakan total tata letak halaman **Pengaturan (Options)** agar jauh lebih ringkas dan ramah pemula, disertai preset Hybrid AI 1-klik, panduan langkah demi langkah, tombol uji AI langsung, serta perapian Daftar Channel & Chat.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Navigasi Sidebar & Tab Fokus (6 Kategori)',
            text: 'Mengganti satu kolom panjang menjadi sidebar kiri (otomatis menjadi tab horizontal di layar sempit) dengan 6 bagian: **Channel & Chat**, **Platform & Tampilan**, **Kamus Istilah**, **Mesin & Hybrid AI**, **Panduan Pemula**, dan **Data & Versi**.',
          },
          {
            lead: 'Preset Hybrid AI 1-Klik & Tutorial Pemula',
            text: 'Kartu pilihan cepat untuk **Gemini Gratis**, **Groq**, **OpenRouter** (`openrouter/free`), **Ollama Lokal**, dan **OpenAI / Custom**, lengkap dengan panduan langkah demi langkah serta tautan langsung pembuatan API key.',
          },
          {
            lead: 'Tombol Uji Hybrid AI & Intip Kunci',
            text: 'Memisahkan tombol **Uji Hybrid AI** dari **Uji Scroll** serta menambah tombol ikon mata pada kolom API key.',
          },
          {
            lead: 'Tab Panduan Pemula & Pintasan di Popup',
            text: 'Menambah tab **Panduan Pemula** berisi cara pakai 1 menit dan daftar pintasan keyboard (`Alt+T`, `Alt+Shift+T`), serta tombol cepat **Panduan** di footer Popup.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            lead: 'Perombakan Daftar Channel & Chat',
            text: 'Menambah filter per platform (`Telegram`, `Discord`, `WhatsApp`, `X`), filter `Tampilkan Off`, pembersihan massal chat Off dengan **Urungkan**, deteksi duplikat judul (`handle:@` dan `peer:`), pagination `10` baris per halaman, dan ikon hapus yang lebih tenang.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Perataan Judul Channel Arab (RTL) & Teks Lintas Platform',
            text: 'Menjaga judul channel berbahasa Arab tetap rata awal (`text-align: start`) sejajar dengan lencana platformnya, memperbaiki pergantian nama model otomatis saat berpindah provider AI, serta menyelaraskan label antarmuka di semua platform.',
          },
        ],
      },
    ],
  },
  '2.0.2': {
    summary:
      'Upgrade besar detektor DOM X / Twitter untuk arsitektur XDS/Relay 2026 yang menghapus atribut `data-testid`, plus pengaman timeout `IndexedDB` dan rescan scroll.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'X / Twitter Arsitektur Baru (Zero `data-testid`)',
            text: 'Meng-upgrade ekstraktor tweet menjadi 4 lapis fallback berjenjang (`[data-testid="tweetText"]` -> `div/p/span[lang]` -> `div/p[dir="auto"]` daun teks non-boilerplate -> kartu status `/status/<id>` non-`<article>`), sambil mengecualikan nama penulis, baris balasan, tombol aksi, `<nav>`, dan `<aside>` sidebar.',
          },
          {
            lead: 'Tahan Hang Cache & Rescan Scroll',
            text: 'Menambah batas waktu `1.2 detik` + handler `onblocked`/`onabort` pada `TranslationCache`, fallback scan ke `document.body` bila container utama kosong, event `scroll` pasif di X Feed, atribut `data-chatgloss-diag`, dan hitungan terjemahan di tooltip pill `CG · X`.',
          },
        ],
      },
    ],
  },
  '2.0.1': {
    summary:
      'Perbaikan hard audit untuk X / Twitter Feed Mode pada UI lokal, WhatsApp Web (`data-pre-plain-text`), Discord Web SPA & tema gelap, serta kontras badge di mode gelap lintas platform.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'X / Twitter UI Lokal & Default Feed Mode',
            text: 'Menghapus selector `[aria-label*="Timeline" i]` yang sempat mencocokkan widget trending sidebar pada X versi Indonesia, mengecualikan `[data-testid="sidebarColumn"]`, mendukung tweet di `[role="dialog"]` dan navigasi SPA (`popstate`), mencegah retry loop error, serta mengatur `xFeedAutoMode` ke `all-foreign`.',
          },
          {
            lead: 'WhatsApp Web Teks Asli Terblokir `[data-pre-plain-text]`',
            text: 'Menghapus `[data-pre-plain-text]` dari filter eksklusi karena membungkus isi pesan pada DOM WhatsApp Web asli, serta menambah selector `.copyable-text .selectable-text`.',
          },
          {
            lead: 'Discord Web SPA, Class Hash & Tema Gelap',
            text: 'Mendukung container `[class*="messageContent_"]` / `[role="article"]`, tema `theme-darker` / `theme-midnight`, dan deteksi perpindahan channel SPA berbasis `history.pushState`.',
          },
          {
            lead: 'Kontras Badge Mode Gelap Lintas Platform',
            text: 'Menyelaraskan `data-tgtr-surface-theme="dark"` agar badge, chip status, dan blok bilingual memakai kontras terang di X, WhatsApp dark mode, dan Discord dark themes.',
          },
        ],
      },
    ],
  },
  '2.0.0': {
    summary:
      'Rilis besar **Tahap 2 (Hybrid AI On-Demand)** dan **Tahap 3 (Rebrand ke ChatGloss & Ekspansi Multi-Platform)** dengan menjaga 100% aturan channel Telegram lama tetap aman serta Google Translate gratis sebagai default harian.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Hybrid AI On-Demand di Hover Popover',
            text: 'Tombol 1-klik **Terjemah ulang (AI)** dan **Jelaskan slang** (konteks dialek, sarkasme, dan istilah komunitas) dengan tombol **Terapkan ke pesan**, memakai API key opsional Gemini / OpenAI-compatible atau Ollama lokal tanpa memakan kuota saat scroll harian.',
          },
          {
            lead: 'Smart Catch-up (`Ringkas`)',
            text: 'Panel ringkas di pil sudut dan Popup untuk merangkum hingga 45 pesan atau postingan yang terlihat menjadi poin inti lengkap dengan indikator nuansa obrolan.',
          },
          {
            lead: 'Adapter X / Twitter (Feed Mode)',
            text: 'Deteksi bahasa timeline secara dinamis, terjemahan otomatis untuk postingan non-Latin, tombol cepat **Terjemahkan (CG)** atau terjemahan otomatis tweet asing Latin, penerjemah kolom ketik, dan kamus istilah.',
          },
          {
            lead: 'Adapter Discord Web',
            text: 'Terjemahan per-channel (`discord:channels/...`) non-destruktif untuk pesan, reply quote, dan kolom ketik Slate (`data-slate-editor`).',
          },
          {
            lead: 'Adapter WhatsApp Web',
            text: 'Terjemahan per-grup/DM non-destruktif untuk pesan, kutipan balasan, dan kolom ketik Lexical (`data-lexical-editor`).',
          },
          {
            lead: 'Kontrol Platform & Migrasi Mulus',
            text: 'Rebrand antarmuka dan ikon menjadi **ChatGloss**, saklar aktif/nonaktif per platform di Pengaturan, dan kompatibilitas penuh dengan backup JSON lama `telegloss`.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            text: 'Floating mini-pill kini menampilkan badge **CG** (serta **CG · X** di timeline X) bersama tombol cepat **Ringkas**.',
          },
        ],
      },
    ],
  },
  '1.5.2': {
    summary:
      'Perbaikan akurasi pemetaan chat agar terjemahan tidak nyasar ke chat private serta menyembunyikan tombol cepat saat tidak ada chat yang dibuka.',
    sections: [
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Terjemahan Nyasar ke Chat Private',
            text: 'Memperketat pemetaan alias `peer` ke `@handle` 1-to-1 dengan verifikasi judul header, membatasi `data-peer-id` sidebar hanya pada baris chat, menambah guard daur ulang DOM saat terjemahan berlangsung, dan membersihkan cache alias lama `tgtr_peer_aliases` saat startup.',
          },
          {
            lead: 'Tombol Cepat di Halaman Kosong',
            text: 'Menyembunyikan floating pill dan panel kolom ketik saat berada di layar kosong Telegram Web (`web.telegram.org/k/` atau `/a/`) tanpa panel chat aktif.',
          },
        ],
      },
    ],
  },
  '1.5.1': {
    summary:
      'Pembaruan polish untuk **Input Box Translator** agar pemilihan bahasa lebih jelas, serta penambahan **Riwayat Pembaruan (Changelog)** dan badge versi langsung di aplikasi.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Riwayat Pembaruan & Badge Versi di Aplikasi',
            text: 'Badge versi yang bisa diklik di Popup dan header Pengaturan serta panel **Riwayat pembaruan** di halaman Pengaturan yang dibaca otomatis dari `CHANGELOG.md` saat build.',
          },
          {
            lead: 'Pemilih Bahasa dengan Bendera SVG & Nama Lengkap',
            text: 'Menu bahasa kolom ketik kini menampilkan bendera negara SVG tajam (aman di Windows maupun macOS) serta nama bahasa lengkap.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Duplikasi Opsi Bahasa (`MS`) di Kolom Ketik',
            text: 'Memperbaiki opsi bahasa kustom yang bertambah terus saat mengetik dan mencegah salah deteksi Melayu/Jawa/Sunda (`ms`/`jv`/`su`) mencemari target bahasa chat.',
          },
          {
            lead: 'Panel Kolom Ketik Tidak Mengganggu DM Lokal',
            text: 'Panel cepat kolom ketik hanya muncul otomatis di chat yang aktif diterjemahkan atau beraksara asing, sementara pintasan `Alt+Shift+T` tetap siap dipakai kapan saja.',
          },
        ],
      },
    ],
  },
  '1.5.0': {
    summary:
      'Pembaruan besar **Tahap 1 (Telegram Power Suite Gratis)** untuk Telegram Web A & Web K dengan cakupan penuh elemen chat, penerjemah kolom ketik dua arah, kamus istilah kustom, tawaran otomatis channel asing, dan cadangan JSON.',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Tutup 4 Blind Spot Telegram Web A & Web K',
            text: 'Terjemahan in-place kini mencakup **Poll/Quiz** (pertanyaan & opsi), **Link Preview/Webpage** (judul & deskripsi tanpa mengubah nama situs), **Caption Media Viewer** fullscreen, dan **Bio / Info Channel** di panel kanan lengkap dengan Hover Popover.',
          },
          {
            lead: 'Custom Glossary (Kamus Istilah)',
            text: 'Kelola istilah khusus (`Ganti dengan` atau `Jangan terjemahkan`) secara Global atau per-channel di Pengaturan, bekerja di Google Translate gratis maupun BYOK AI dengan isolasi cache otomatis.',
          },
          {
            lead: 'Input Box Translator (`Alt+Shift+T`)',
            text: 'Terjemahkan draf ketikan di kolom pesan Telegram ke bahasa channel secara otomatis atau manual, lengkap dengan bar cepat di atas kolom ketik dan tombol `Urungkan`.',
          },
          {
            lead: 'Auto-Offer Channel Asing',
            text: 'Memunculkan tawaran 1-klik di bawah floating pill saat membuka channel baru beraksara non-Latin (>60%) yang belum diatur, dilengkapi tombol abaikan permanen per channel (`×`).',
          },
          {
            lead: 'Ekspor & Impor Konfigurasi JSON',
            text: 'Cadangkan dan pulihkan aturan per-channel, kamus istilah, dan preferensi lewat file JSON tervalidasi dengan mode `Gabungkan` atau `Timpa semua` tanpa mengekspor API key rahasia.',
          },
          {
            lead: 'Fondasi Multi-Site (`V2 Ready`)',
            text: 'Penambahan `siteId` pada `SiteAdapter` serta namespace `chatKey` (`x:`, `discord:`, `whatsapp:`) dengan kompatibilitas 100% terhadap aturan Telegram lama.',
          },
        ],
      },
      {
        heading: 'Changed',
        items: [
          {
            text: 'Cache terjemahan lokal diperbarui ke skema `v3` berbasis signature kamus istilah agar pembaruan kamus langsung menyegarkan hasil terjemahan.',
          },
        ],
      },
    ],
  },
  '1.0.0': {
    summary:
      'Rilis awal lintas-browser Manifest V3 untuk **Telegram Web A** (`web.telegram.org/a/`) dan **Telegram Web K** (`web.telegram.org/k/`) dengan target build Chromium (`dist/chrome`) dan Firefox (`dist/firefox`).',
    sections: [
      {
        heading: 'Added',
        items: [
          {
            lead: 'Visual Replace Non-Destruktif',
            text: 'Menerjemahkan pesan dan caption dengan memutasi node `#text` saja sehingga font, warna, format inline, emoji kustom, metadata, reaksi, dan tombol bawaan Telegram tetap utuh.',
          },
          {
            lead: 'Mode Tampilan Bilingual',
            text: 'Opsi menampilkan teks asli di atas dan hasil terjemahan di bawah di dalam bubble pesan.',
          },
          {
            lead: 'Hover Popover Teks Asli',
            text: 'Popover Shadow DOM yang mempertahankan format dan arah tulisan asli (termasuk RTL Arab) dengan tombol Salin dan lihat teks asli sementara.',
          },
          {
            lead: 'Kontrol Cepat & Pintasan',
            text: 'Floating mini-pill di pojok area chat, Popup ekstensi, global kill switch, serta pintasan `Alt+T`.',
          },
          {
            lead: 'Aturan Permanen Per-Channel / Per-Chat',
            text: 'Pilihan bahasa dan filter sumber (`Auto`, `Non-Latin`, `Arab saja`) tersimpan di storage browser dan tahan refresh maupun relog akun.',
          },
          {
            lead: 'Halaman Pengaturan (Options)',
            text: 'Kelola daftar channel tersimpan, delay hover, mode tampilan, pilihan provider, uji terjemahan Arab, dan pembersihan cache lokal.',
          },
          {
            lead: 'Auto-Translate Komentar & Reply Quote',
            text: 'Kolom komentar otomatis mengikuti bahasa channel induknya dan kutipan balasan ikut diterjemahkan.',
          },
          {
            lead: 'Cakupan Chrome & Elemen Tambahan',
            text: 'Terjemahan in-place untuk Pinned Message, Service Message, judul channel di header, serta judul & preview di sidebar kiri.',
          },
          {
            lead: 'Pelestarian Font Unicode Unik',
            text: 'Menormalisasi karakter beraksara khusus (Math Bold/Italic/Sans/Script/Fraktur/Monospace, Fullwidth, Small Caps) lalu mengembalikan gaya font aslinya.',
          },
          {
            lead: 'Guard Anti-Indonesia-Baku & Smart Skip Filter',
            text: 'Melewati slang Indonesia santai, skor pertandingan, URL, `@mention`, hashtag Latin, emoji murni, dan blok kode.',
          },
          {
            lead: 'Mesin Gratis Default + BYOK Opsional',
            text: 'Google Translate gratis sebagai default tanpa API key, disertai opsi BYOK Gemini, OpenAI-compatible (termasuk Ollama lokal), dan DeepL.',
          },
          {
            lead: 'Cache Lokal & Viewport Lazy Translation',
            text: 'Kombinasi Memory LRU + IndexedDB dan `IntersectionObserver` untuk scroll naik-turun yang instan.',
          },
        ],
      },
      {
        heading: 'Fixed',
        items: [
          {
            lead: 'Proteksi Emoji Kustom & Simbol Bergerak',
            text: 'Mencegah `<custom-emoji-element>` dan elemen dekoratif berubah saat terjemahan diterapkan.',
          },
          {
            lead: 'Hashtag Non-Latin & Teks Berformat Khusus',
            text: 'Menerjemahkan hashtag non-Latin (seperti Arab `#المباراة_القادمة`) in-place tanpa merusak tautan dan warnanya.',
          },
          {
            lead: 'Pesan Panjang Multi-Segmen & Batas Tanda Baca',
            text: 'Memecah pesan bersegmen banyak (>12 segmen) ke dalam chunk agar seluruh paragraf diterjemahkan utuh tanpa titik ganda.',
          },
          {
            lead: 'Stabilitas Perpindahan Chat & Virtual Scroll',
            text: 'Mencegah alias `peer:` tertukar saat berpindah chat cepat dan menjaga ekstraksi pesan saat ada reply quote.',
          },
          {
            lead: 'Polish UI/UX & Motion',
            text: 'Penyempurnaan tampilan Dark/Light, transisi halus, dan responsivitas di seluruh antarmuka ekstensi.',
          },
        ],
      },
    ],
  },
};
