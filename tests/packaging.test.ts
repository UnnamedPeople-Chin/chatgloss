import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readPngDimensions } from '../scripts/gen-store-assets.mjs';
import { buildZipBuffer, validateStoreManifest } from '../scripts/package.mjs';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = join(tmpdir(), `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(dir, { recursive: true });
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('Store packaging, listings, privacy, and promo assets', () => {
  it('buildZipBuffer produces valid PKZIP entries with strictly POSIX forward slashes', () => {
    const zip = buildZipBuffer([
      { name: 'nested\\sub\\file.txt', data: Buffer.from('hello chatgloss', 'utf8') },
      { name: 'manifest.json', data: Buffer.from('{"manifest_version":3}', 'utf8') },
    ]);

    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    const eocdOffset = zip.length - 22;
    expect(zip.readUInt32LE(eocdOffset)).toBe(0x06054b50);
    expect(zip.readUInt16LE(eocdOffset + 8)).toBe(2);

    const decoded = zip.toString('latin1');
    expect(decoded).toContain('manifest.json');
    expect(decoded).toContain('nested/sub/file.txt');
    expect(decoded).not.toContain('nested\\sub\\file.txt');
  });

  it('validateStoreManifest validates built dist/chrome & dist/firefox and rejects bad Firefox AMO fields', () => {
    const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8'));
    const version = pkg.version as string;

    const chromeDist = resolve('dist/chrome');
    const firefoxDist = resolve('dist/firefox');
    if (existsSync(resolve(chromeDist, 'manifest.json')) && existsSync(resolve(firefoxDist, 'manifest.json'))) {
      const chromeManifest = validateStoreManifest('chrome', chromeDist, version);
      expect(chromeManifest.homepage_url).toBe('https://github.com/UnnamedPeople-Chin/chatgloss');

      const firefoxManifest = validateStoreManifest('firefox', firefoxDist, version);
      expect(firefoxManifest.browser_specific_settings.gecko.id).toBe('chatgloss@unnamedpeople-chin.github.io');
      expect(firefoxManifest.browser_specific_settings.gecko.data_collection_permissions.required).toEqual([
        'websiteContent',
      ]);

      // Negative checks on temp Firefox dist copy
      const badFfDir = makeTempDir('cg-bad-ff');
      cpSync(firefoxDist, badFfDir, { recursive: true });
      const badManifestPath = resolve(badFfDir, 'manifest.json');
      const mutated = JSON.parse(readFileSync(badManifestPath, 'utf8'));
      mutated.browser_specific_settings.gecko.id = 'telegloss@local.dev';
      writeFileSync(badManifestPath, JSON.stringify(mutated));
      expect(() => validateStoreManifest('firefox', badFfDir, version)).toThrow(/production gecko\.id/i);

      const mutated2 = JSON.parse(readFileSync(resolve(firefoxDist, 'manifest.json'), 'utf8'));
      delete mutated2.browser_specific_settings.gecko.data_collection_permissions;
      writeFileSync(badManifestPath, JSON.stringify(mutated2));
      expect(() => validateStoreManifest('firefox', badFfDir, version)).toThrow(/data_collection_permissions/i);

      const badLocaleFile = resolve(badFfDir, '_locales/en/messages.json');
      const enMsgs = JSON.parse(readFileSync(badLocaleFile, 'utf8'));
      enMsgs.extDescription.message = 'x'.repeat(135);
      writeFileSync(badLocaleFile, JSON.stringify(enMsgs));
      writeFileSync(badManifestPath, readFileSync(resolve(firefoxDist, 'manifest.json'), 'utf8'));
      expect(() => validateStoreManifest('firefox', badFfDir, version)).toThrow(/exceeds 132 chars/i);
    }
  });

  it('store/listings.json covers all 8 UI locales within CWS/AMO length bounds and zero em dashes', () => {
    const raw = readFileSync(resolve('store/listings.json'), 'utf8');
    expect(raw).not.toContain('\u2014');

    const listings = JSON.parse(raw) as {
      homepageUrl: string;
      privacyPolicyUrl: string;
      supportUrl: string;
      locales: Record<string, { title: string; shortDescription: string; description: string }>;
    };

    expect(listings.homepageUrl).toBe('https://github.com/UnnamedPeople-Chin/chatgloss');
    expect(listings.supportUrl).toBe('https://github.com/UnnamedPeople-Chin/chatgloss/issues');
    expect(listings.privacyPolicyUrl).toMatch(/^https:\/\//);

    const localeKeys = Object.keys(listings.locales).sort();
    expect(localeKeys).toEqual(['ar', 'en', 'es', 'id', 'ja', 'pt-BR', 'ru', 'zh-CN']);

    for (const [loc, item] of Object.entries(listings.locales)) {
      expect(item.title.trim().length, loc).toBeGreaterThan(5);
      expect(item.title.length, loc).toBeLessThanOrEqual(75);
      expect(item.shortDescription.trim().length, loc).toBeGreaterThan(20);
      expect(item.shortDescription.length, loc).toBeLessThanOrEqual(132);
      expect(item.description.trim().length, loc).toBeGreaterThan(150);
    }
  });

  it('privacy policy markdown, GitHub Pages HTML, and reviewer guide link to GitHub Issues cleanly', () => {
    const privacyMd = readFileSync(resolve('PRIVACY.md'), 'utf8');
    const privacyHtml = readFileSync(resolve('docs/privacy.html'), 'utf8');
    const indexHtml = readFileSync(resolve('docs/index.html'), 'utf8');
    const reviewerMd = readFileSync(resolve('store/REVIEWER_GUIDE.md'), 'utf8');

    for (const text of [privacyMd, privacyHtml, indexHtml, reviewerMd]) {
      expect(text).not.toContain('\u2014');
      expect(text).toContain('https://github.com/UnnamedPeople-Chin/chatgloss');
    }
    expect(privacyMd).toContain('https://github.com/UnnamedPeople-Chin/chatgloss/issues');
    expect(privacyHtml).toContain('https://github.com/UnnamedPeople-Chin/chatgloss/issues');
  });

  it('store/assets contains all 7 promotional images matching exact Chrome Web Store pixel dimensions', () => {
    const expectedAssets: Array<[string, number, number]> = [
      ['screenshot-1-telegram.png', 1280, 800],
      ['screenshot-2-threads-dm.png', 1280, 800],
      ['screenshot-3-catchup-ai.png', 1280, 800],
      ['screenshot-4-options-avatars.png', 1280, 800],
      ['screenshot-5-global-rtl.png', 1280, 800],
      ['promo-small-440x280.png', 440, 280],
      ['promo-marquee-1400x560.png', 1400, 560],
    ];

    for (const [file, w, h] of expectedAssets) {
      const fullPath = resolve('store/assets', file);
      expect(existsSync(fullPath), `${file} should exist in store/assets`).toBe(true);
      const dims = readPngDimensions(readFileSync(fullPath));
      expect(dims).toEqual({ width: w, height: h });
    }
  });
});
