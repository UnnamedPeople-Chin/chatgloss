import { DiscordWebAdapter } from './discord-web';
import { GitHubAdapter } from './github';
import { TelegramWebAAdapter } from './telegram-web-a';
import { TelegramWebKAdapter } from './telegram-web-k';
import { ThreadsAdapter } from './threads';
import type { SiteAdapter } from './types';
import { WhatsAppWebAdapter } from './whatsapp-web';
import { XTwitterAdapter } from './x-twitter';

const ADAPTERS: SiteAdapter[] = [
  new TelegramWebAAdapter(),
  new TelegramWebKAdapter(),
  new XTwitterAdapter(),
  new ThreadsAdapter(),
  new DiscordWebAdapter(),
  new WhatsAppWebAdapter(),
  new GitHubAdapter(),
];

export function resolveSiteAdapter(url: URL = new URL(window.location.href)): SiteAdapter | null {
  for (const adapter of ADAPTERS) {
    if (adapter.matches(url)) return adapter;
  }
  return null;
}

export type {
  ExtractedFeedItem,
  ExtractedMessage,
  FeedSiteAdapter,
  MessageSurfaceKind,
  SidebarChatRow,
  SiteAdapter,
} from './types';
export {
  cloneSanitizedOriginal,
  detectOriginalDir,
  extractCleanMessageText,
  normalizeTitleForMatch,
  readOriginalElementText,
} from './sanitize';
