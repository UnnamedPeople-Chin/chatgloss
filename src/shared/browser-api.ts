/**
 * Thin cross-browser WebExtension API abstraction (Chromium + Firefox MV3).
 * Uses globalThis.browser (Promise-native in Firefox) or wraps globalThis.chrome.
 */

export interface StorageAreaLike {
  get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}

export interface BrowserApiLike {
  storageSync: StorageAreaLike | null;
  storageLocal: StorageAreaLike;
  onStorageChanged(listener: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void): () => void;
  sendMessage<T = unknown>(message: unknown): Promise<T>;
  sendTabMessage<T = unknown>(tabId: number, message: unknown): Promise<T>;
  queryActiveTab(): Promise<{ id?: number; url?: string } | null>;
  queryTelegramTabs(): Promise<Array<{ id?: number; url?: string }>>;
  openOptionsPage(hash?: string): Promise<void>;
  requestOriginPermission(originPattern: string): Promise<boolean>;
}

interface RawBrowserNamespace {
  storage?: {
    sync?: chrome.storage.StorageArea;
    local?: chrome.storage.StorageArea;
    onChanged?: chrome.storage.StorageChangedEvent;
  };
  runtime?: typeof chrome.runtime;
  tabs?: typeof chrome.tabs;
  permissions?: typeof chrome.permissions;
}

function getNamespace(): RawBrowserNamespace | null {
  const g = globalThis as unknown as { browser?: RawBrowserNamespace; chrome?: RawBrowserNamespace };
  return g.browser ?? g.chrome ?? null;
}

function wrapStorageArea(area: chrome.storage.StorageArea): StorageAreaLike {
  return {
    get(keys) {
      return new Promise((resolve, reject) => {
        try {
          const maybePromise = (area.get as unknown as (k?: unknown) => Promise<Record<string, unknown>> | void)(keys);
          if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
            (maybePromise as Promise<Record<string, unknown>>).then(resolve, reject);
            return;
          }
          area.get(keys as never, (items) => {
            const err = getNamespace()?.runtime?.lastError;
            if (err) reject(new Error(err.message));
            else resolve((items ?? {}) as Record<string, unknown>);
          });
        } catch (err) {
          reject(err);
        }
      });
    },
    set(items) {
      return new Promise((resolve, reject) => {
        try {
          const maybePromise = (area.set as unknown as (i: Record<string, unknown>) => Promise<void> | void)(items);
          if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
            (maybePromise as Promise<void>).then(resolve, reject);
            return;
          }
          area.set(items, () => {
            const err = getNamespace()?.runtime?.lastError;
            if (err) reject(new Error(err.message));
            else resolve();
          });
        } catch (err) {
          reject(err);
        }
      });
    },
    remove(keys) {
      return new Promise((resolve, reject) => {
        try {
          const maybePromise = (area.remove as unknown as (k: string | string[]) => Promise<void> | void)(keys);
          if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
            (maybePromise as Promise<void>).then(resolve, reject);
            return;
          }
          area.remove(keys, () => {
            const err = getNamespace()?.runtime?.lastError;
            if (err) reject(new Error(err.message));
            else resolve();
          });
        } catch (err) {
          reject(err);
        }
      });
    },
  };
}

function createMemoryStorage(): StorageAreaLike {
  const store = new Map<string, unknown>();
  return {
    async get(keys) {
      if (keys == null) {
        return Object.fromEntries(store.entries());
      }
      const list = Array.isArray(keys) ? keys : typeof keys === 'string' ? [keys] : Object.keys(keys);
      const out: Record<string, unknown> = {};
      for (const k of list) {
        if (store.has(k)) out[k] = store.get(k);
        else if (typeof keys === 'object' && !Array.isArray(keys) && k in keys) out[k] = keys[k];
      }
      return out;
    },
    async set(items) {
      for (const [k, v] of Object.entries(items)) {
        store.set(k, v);
      }
    },
    async remove(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) store.delete(k);
    },
  };
}

let overrideApi: BrowserApiLike | null = null;

export function setBrowserApiForTests(api: BrowserApiLike | null): void {
  overrideApi = api;
}

export function isExtensionContextInvalidatedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /extension context invalidated|context invalidated/i.test(msg);
}

export function getBrowserApi(): BrowserApiLike {
  if (overrideApi) return overrideApi;
  const ns = getNamespace();
  const storageLocal = ns?.storage?.local ? wrapStorageArea(ns.storage.local) : createMemoryStorage();
  const storageSync = ns?.storage?.sync ? wrapStorageArea(ns.storage.sync) : null;

  return {
    storageSync,
    storageLocal,
    onStorageChanged(listener) {
      if (!ns?.storage?.onChanged) return () => {};
      ns.storage.onChanged.addListener(listener);
      return () => ns.storage?.onChanged?.removeListener(listener);
    },
    sendMessage<T = unknown>(message: unknown): Promise<T> {
      return new Promise((resolve, reject) => {
        if (!ns?.runtime?.sendMessage) {
          reject(new Error('Extension runtime unavailable'));
          return;
        }
        try {
          const maybePromise = (ns.runtime.sendMessage as unknown as (m: unknown) => Promise<T> | void)(message);
          if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
            (maybePromise as Promise<T>).then(resolve, reject);
            return;
          }
          ns.runtime.sendMessage(message, (response: T) => {
            const err = ns.runtime?.lastError;
            if (err) reject(new Error(err.message));
            else resolve(response);
          });
        } catch (err) {
          reject(err);
        }
      });
    },
    sendTabMessage<T = unknown>(tabId: number, message: unknown): Promise<T> {
      return new Promise((resolve, reject) => {
        if (!ns?.tabs?.sendMessage) {
          reject(new Error('Extension tabs API unavailable'));
          return;
        }
        try {
          const maybePromise = (ns.tabs.sendMessage as unknown as (id: number, m: unknown) => Promise<T> | void)(tabId, message);
          if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
            (maybePromise as Promise<T>).then(resolve, reject);
            return;
          }
          ns.tabs.sendMessage(tabId, message, (response: T) => {
            const err = ns.runtime?.lastError;
            if (err) reject(new Error(err.message));
            else resolve(response);
          });
        } catch (err) {
          reject(err);
        }
      });
    },
    async queryActiveTab() {
      if (!ns?.tabs?.query) return null;
      const tabs = await ns.tabs.query({ active: true, currentWindow: true });
      const tab = tabs[0];
      return tab ? { id: tab.id, url: tab.url } : null;
    },
    async queryTelegramTabs() {
      if (!ns?.tabs?.query) return [];
      const tabs = await ns.tabs.query({
        url: [
          'https://web.telegram.org/a/*',
          'https://web.telegram.org/k/*',
          'https://x.com/*',
          'https://twitter.com/*',
          'https://threads.com/*',
          'https://www.threads.com/*',
          'https://threads.net/*',
          'https://www.threads.net/*',
          'https://discord.com/channels/*',
          'https://web.whatsapp.com/*',
        ],
      });
      return tabs.map((t) => ({ id: t.id, url: t.url }));
    },
    async openOptionsPage(hash?: string) {
      if (hash && ns?.runtime?.getURL && ns?.tabs?.create) {
        const cleanHash = hash.startsWith('#') ? hash : `#${hash}`;
        const url = ns.runtime.getURL(`options/options.html${cleanHash}`);
        await ns.tabs.create({ url });
        return;
      }
      if (ns?.runtime?.openOptionsPage) {
        await ns.runtime.openOptionsPage();
      }
    },
    async requestOriginPermission(originPattern: string): Promise<boolean> {
      if (!ns?.permissions?.request) return true;
      try {
        return await ns.permissions.request({ origins: [originPattern] });
      } catch {
        return false;
      }
    },
  };
}
