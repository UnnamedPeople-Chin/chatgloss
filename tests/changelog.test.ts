import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHANGELOG_LOCALE_MAPS, getLocalizedChangelogReleases } from '../src/options/changelog-i18n';
import { getAppVersion, parseChangelogMarkdown } from '../src/shared/changelog';

describe('changelog parser & version resolver', () => {
  it('parses Keep-a-Changelog releases, summaries, leads, and unreleased sections', () => {
    const sample = `# Changelog

Intro text.

## [Unreleased]

### Planned (V2.0)
- **ChatGloss:** Multi-platform expansion.

## [1.5.1] - 2026-12-06

Summary line one
summary line two.

### Added
- **Fitur Satu:** Deskripsi \`kode\` di sini.

### Fixed
- Perbaikan polos tanpa lead.
`;

    const releases = parseChangelogMarkdown(sample);
    expect(releases).toHaveLength(2);

    expect(releases[0]!.version).toBe('Unreleased');
    expect(releases[0]!.isUnreleased).toBe(true);
    expect(releases[0]!.sections[0]!.items[0]).toEqual({
      lead: 'ChatGloss',
      text: 'Multi-platform expansion.',
    });

    const v151 = releases[1]!;
    expect(v151.version).toBe('1.5.1');
    expect(v151.date).toBe('2026-12-06');
    expect(v151.isUnreleased).toBe(false);
    expect(v151.summary).toBe('Summary line one summary line two.');
    expect(v151.sections).toHaveLength(2);
    expect(v151.sections[0]!.items[0]).toEqual({
      lead: 'Fitur Satu',
      text: 'Deskripsi `kode` di sini.',
    });
    expect(v151.sections[1]!.items[0]).toEqual({
      text: 'Perbaikan polos tanpa lead.',
    });
  });

  it('parses the repository CHANGELOG.md accurately with zero em dashes', () => {
    const raw = readFileSync(resolve('CHANGELOG.md'), 'utf8');
    expect(raw).not.toContain('\u2014');

    const releases = parseChangelogMarkdown(raw);
    const versions = releases.map((r) => r.version);

    expect(versions).toContain('Unreleased');
    expect(versions).toContain('2.5.2');
    expect(versions).toContain('2.5.1');
    expect(versions).toContain('2.5.0');
    expect(versions).toContain('2.4.2');
    expect(versions).toContain('2.4.1');
    expect(versions).toContain('2.4.0');
    expect(versions).toContain('2.3.0');
    expect(versions).toContain('2.2.0');
    expect(versions).toContain('2.1.2');
    expect(versions).toContain('2.1.1');
    expect(versions).toContain('2.1.0');
    expect(versions).toContain('2.0.3');
    expect(versions).toContain('2.0.2');
    expect(versions).toContain('2.0.1');
    expect(versions).toContain('2.0.0');
    expect(versions).toContain('1.5.2');
    expect(versions).toContain('1.5.1');
    expect(versions).toContain('1.5.0');
    expect(versions).toContain('1.0.0');

    for (const rel of releases) {
      expect(rel.sections.length).toBeGreaterThan(0);
      expect(rel.sections.some((s) => s.items.length > 0)).toBe(true);
    }

    expect(getAppVersion()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('provides localized release notes across all 7 non-English locales matching CHANGELOG.md versions and falling back safely', () => {
    const raw = readFileSync(resolve('CHANGELOG.md'), 'utf8');
    const baseReleases = parseChangelogMarkdown(raw);
    const locales = Object.keys(CHANGELOG_LOCALE_MAPS) as Array<keyof typeof CHANGELOG_LOCALE_MAPS>;

    expect(locales.sort()).toEqual(['ar', 'es', 'id', 'ja', 'pt', 'ru', 'zh-CN']);

    for (const locale of locales) {
      const map = CHANGELOG_LOCALE_MAPS[locale];
      for (const baseRel of baseReleases) {
        const entry = map[baseRel.version];
        expect(entry, `${locale} missing version ${baseRel.version}`).toBeDefined();
        expect(entry!.sections).toHaveLength(baseRel.sections.length);
        for (const sec of entry!.sections) {
          expect(sec.items.length).toBeGreaterThan(0);
          for (const item of sec.items) {
            expect(item.text.trim().length).toBeGreaterThan(0);
            expect(item.text).not.toContain('\u2014');
            if (item.lead) expect(item.lead).not.toContain('\u2014');
          }
        }
        if (entry!.summary) {
          expect(entry!.summary).not.toContain('\u2014');
        }
      }
    }

    const withFuture = [
      {
        version: '9.9.9',
        date: '2099-01-01',
        summary: 'Future English fallback release.',
        isUnreleased: false,
        sections: [{ heading: 'Added', items: [{ text: 'Future feature.' }] }],
      },
      ...baseReleases,
    ];

    const enOut = getLocalizedChangelogReleases('en', withFuture);
    expect(enOut).toBe(withFuture);

    const idOut = getLocalizedChangelogReleases('id', withFuture);
    expect(idOut[0]!.summary).toBe('Future English fallback release.');
    const id230 = idOut.find((r) => r.version === '2.3.0')!;
    expect(id230.summary).toContain('Avatar channel dan grup');

    const arOut = getLocalizedChangelogReleases('ar', withFuture);
    const ar230 = arOut.find((r) => r.version === '2.3.0')!;
    expect(ar230.summary).toContain('صور القنوات والمجموعات');
  });
});
