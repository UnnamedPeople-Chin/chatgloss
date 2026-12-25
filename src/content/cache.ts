import { hashText } from '../shared/hash';
import type { ActiveTargetLang, ProviderId } from '../shared/types';

export interface CachedTranslation {
  key: string;
  translatedText: string;
  detectedSourceLang: string;
  provider: ProviderId;
  ts: number;
}

const DB_NAME = 'telegloss_cache_v1';
const STORE_NAME = 'translations';
const MAX_MEMORY_ENTRIES = 1500;
const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const IDB_OP_TIMEOUT_MS = 1200;

export function makeCacheKey(
  provider: ProviderId,
  targetLang: ActiveTargetLang,
  plainText: string,
  segmentCount = 1,
  glossarySig = '',
): string {
  return `v6:s${segmentCount}:${provider}:${targetLang}:${glossarySig}:${hashText(plainText)}`;
}

/** Decoded segments are cached as JSON because the spacing inside a sentence matters. */
export function packSegments(decoded: string[]): string {
  return JSON.stringify(decoded);
}

export function unpackSegments(payload: string, expectedCount: number): string[] | null {
  try {
    const parsed: unknown = JSON.parse(payload);
    return Array.isArray(parsed) && parsed.length === expectedCount && parsed.every((v) => typeof v === 'string')
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export class TranslationCache {
  private memory = new Map<string, CachedTranslation>();
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private epoch = 0;

  setEpoch(epoch: number): void {
    if (epoch > this.epoch) {
      this.epoch = epoch;
      void this.clear();
    }
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve) => {
      let settled = false;
      const done = (db: IDBDatabase | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(db);
      };
      const timer = window.setTimeout(() => done(null), IDB_OP_TIMEOUT_MS);

      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => done(req.result);
        req.onerror = () => done(null);
        req.onblocked = () => done(null);
      } catch {
        done(null);
      }
    });
    return this.dbPromise;
  }

  private touchMemory(entry: CachedTranslation): void {
    this.memory.delete(entry.key);
    this.memory.set(entry.key, entry);
    if (this.memory.size > MAX_MEMORY_ENTRIES) {
      const oldestKey = this.memory.keys().next().value;
      if (oldestKey) this.memory.delete(oldestKey);
    }
  }

  async get(key: string): Promise<CachedTranslation | null> {
    const now = Date.now();
    const memHit = this.memory.get(key);
    if (memHit) {
      if (now - memHit.ts <= MAX_AGE_MS) {
        this.touchMemory(memHit);
        return memHit;
      }
      this.memory.delete(key);
    }

    const db = await this.openDb();
    if (!db) return null;

    return new Promise((resolve) => {
      let settled = false;
      const done = (val: CachedTranslation | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(val);
      };
      const timer = window.setTimeout(() => done(null), IDB_OP_TIMEOUT_MS);

      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => {
          const entry = req.result as CachedTranslation | undefined;
          if (!entry || now - entry.ts > MAX_AGE_MS) {
            done(null);
            return;
          }
          this.touchMemory(entry);
          done(entry);
        };
        req.onerror = () => done(null);
        tx.onabort = () => done(null);
      } catch {
        done(null);
      }
    });
  }

  async set(entry: Omit<CachedTranslation, 'ts'>): Promise<void> {
    const full: CachedTranslation = { ...entry, ts: Date.now() };
    this.touchMemory(full);

    const db = await this.openDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(done, IDB_OP_TIMEOUT_MS);

      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(full);
        tx.oncomplete = done;
        tx.onerror = done;
        tx.onabort = done;
      } catch {
        done();
      }
    });
  }

  async clear(): Promise<void> {
    this.memory.clear();
    const db = await this.openDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(done, IDB_OP_TIMEOUT_MS);

      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = done;
        tx.onerror = done;
        tx.onabort = done;
      } catch {
        done();
      }
    });
  }
}
