import type { SiteId } from '../../shared/types';

export type MessageSurfaceKind =
  | 'message'
  | 'reply-quote'
  | 'pinned'
  | 'service'
  | 'header-title'
  | 'sidebar-title'
  | 'sidebar-preview'
  | 'poll'
  | 'link-preview'
  | 'media-caption'
  | 'profile-bio'
  | 'button';

export interface ExtractedMessage {
  /** Stable identifier inside the current chat (e.g. data-message-id / data-mid). */
  messageId: string;
  /** The exact container holding the translatable message/caption text (never the whole bubble). */
  textContainer: HTMLElement;
  /** Outer bubble element observed by IntersectionObserver. */
  bubbleElement: HTMLElement;
  /** Plain text extracted without metadata, buttons, or forward headers, preserving emojis and newlines. */
  plainText: string;
  /** Original writing direction for hover preview ('rtl' | 'ltr' | 'auto'). */
  originalDir: 'rtl' | 'ltr' | 'auto';
  /** CSS selector matching child elements inside textContainer that must stay visible & untouched (e.g. .MessageMeta). */
  preserveMetaSelector: string;
  /** True when this entry targets the quoted reply preview inside a bubble rather than the primary body. */
  isReplyQuote?: boolean;
  /** Identifies compact overlay / header / sidebar surfaces so rendering skips badges and loading chrome. */
  surfaceKind?: MessageSurfaceKind;
}

export interface SidebarChatRow {
  rowElement: HTMLElement;
  chatKeys: string[];
  originalTitle: string;
  titleItem: ExtractedMessage | null;
  previewItem: ExtractedMessage | null;
  avatarElement?: HTMLElement | null;
}

export interface ExtractedFeedItem extends ExtractedMessage {
  tweetLang: string | null;
  tier?: 1 | 2 | 3;
}

export interface SiteAdapter {
  readonly id: 'telegram-web-a' | 'telegram-web-k' | 'x-twitter' | 'threads-web' | 'discord-web' | 'whatsapp-web' | 'github-web';
  readonly siteId: SiteId;
  matches(url: URL): boolean;
  hasOpenChatPanel?(): boolean;
  getActiveChatKey(): string | null;
  getActiveChatPeerId?(): string | null;
  getActiveChatTitle(): string;
  isCommentSectionOpen(): boolean;
  getMessageListContainer(): HTMLElement | null;
  findMessages(root: ParentNode): ExtractedMessage[];
  extractMessageFromBubble(bubble: HTMLElement): ExtractedMessage | null;
  extractReplyQuoteFromBubble?(bubble: HTMLElement): ExtractedMessage | null;
  findReplyQuotes?(root: ParentNode): ExtractedMessage[];
  findServiceMessages?(root: ParentNode): ExtractedMessage[];
  extractServiceMessageFromBubble?(bubble: HTMLElement): ExtractedMessage | null;
  findPollItems?(root: ParentNode): ExtractedMessage[];
  extractPollItemsFromBubble?(bubble: HTMLElement): ExtractedMessage[];
  findLinkPreviewItems?(root: ParentNode): ExtractedMessage[];
  extractLinkPreviewItemsFromBubble?(bubble: HTMLElement): ExtractedMessage[];
  /** Further captions of a grouped document bubble, plus its inline keyboard buttons. */
  findExtraItems?(root: ParentNode): ExtractedMessage[];
  extractExtraItemsFromBubble?(bubble: HTMLElement): ExtractedMessage[];
  findMediaViewerCaption?(): ExtractedMessage | null;
  findProfileBioItems?(): ExtractedMessage[];
  getComposeInputElement?(): HTMLElement | null;
  findPinnedMessage?(): ExtractedMessage | null;
  findActiveHeaderTitle?(): ExtractedMessage | null;
  getSidebarContainer?(): HTMLElement | null;
  findSidebarRows?(root?: ParentNode): SidebarChatRow[];
  getActiveChatAvatarElement?(): HTMLElement | null;
  getParentChannelHints?(): { chatKey?: string | null; title?: string | null } | null;
  isDarkTheme(): boolean;
}

export interface FeedSiteAdapter extends SiteAdapter {
  readonly feedBrandLabel: string;
  readonly feedKey: string;
  readonly feedTitle: string;
  extractFeedItems(root: ParentNode): ExtractedFeedItem[];
  shouldShowFloatingPill?(): boolean;
}
