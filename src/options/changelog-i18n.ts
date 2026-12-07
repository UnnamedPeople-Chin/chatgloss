import { getBundledChangelogReleases, type ChangelogRelease } from '../shared/changelog';
import type { ResolvedUiLocale } from '../shared/types';
import { AR_CHANGELOG_RELEASES } from './changelog-locales/ar';
import { ES_CHANGELOG_RELEASES } from './changelog-locales/es';
import { ID_CHANGELOG_RELEASES } from './changelog-locales/id';
import { JA_CHANGELOG_RELEASES } from './changelog-locales/ja';
import { PT_CHANGELOG_RELEASES } from './changelog-locales/pt';
import { RU_CHANGELOG_RELEASES } from './changelog-locales/ru';
import { ZH_CN_CHANGELOG_RELEASES } from './changelog-locales/zh-cn';

export interface LocalizedChangelogSection {
  heading: string;
  items: Array<{ lead?: string; text: string }>;
}

export interface LocalizedReleaseOverride {
  summary?: string;
  sections: LocalizedChangelogSection[];
}

export type LocalizedReleaseMap = Record<string, LocalizedReleaseOverride>;

export const CHANGELOG_LOCALE_MAPS: Record<Exclude<ResolvedUiLocale, 'en'>, LocalizedReleaseMap> = {
  id: ID_CHANGELOG_RELEASES,
  es: ES_CHANGELOG_RELEASES,
  pt: PT_CHANGELOG_RELEASES,
  ar: AR_CHANGELOG_RELEASES,
  'zh-CN': ZH_CN_CHANGELOG_RELEASES,
  ja: JA_CHANGELOG_RELEASES,
  ru: RU_CHANGELOG_RELEASES,
};

/**
 * Merges localized release summaries and items for non-English UI locales on top
 * of the canonical English releases parsed from CHANGELOG.md, falling back
 * gracefully to English for any future release not yet translated.
 */
export function getLocalizedChangelogReleases(
  locale: ResolvedUiLocale,
  baseReleases: ChangelogRelease[] = getBundledChangelogReleases(),
): ChangelogRelease[] {
  if (locale === 'en') {
    return baseReleases;
  }
  const map = CHANGELOG_LOCALE_MAPS[locale];
  if (!map) {
    return baseReleases;
  }

  return baseReleases.map((release) => {
    const localized = map[release.version];
    if (!localized) {
      return release;
    }
    return {
      ...release,
      summary: localized.summary ?? release.summary,
      sections: localized.sections.map((sec) => ({
        heading: sec.heading,
        items: sec.items.map((item) => ({
          ...(item.lead ? { lead: item.lead } : {}),
          text: item.text,
        })),
      })),
    };
  });
}
