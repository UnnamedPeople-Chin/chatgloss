declare const __APP_VERSION__: string | undefined;
declare const __CHANGELOG_MD__: string | undefined;

export interface ChangelogItem {
  lead?: string;
  text: string;
}

export interface ChangelogSection {
  heading: string;
  items: ChangelogItem[];
}

export interface ChangelogRelease {
  version: string;
  date?: string;
  summary?: string;
  isUnreleased: boolean;
  sections: ChangelogSection[];
}

/**
 * Resolves the active extension version from the build-time define, falling back
 * cleanly to runtime.getManifest() in tests or unbundled runs.
 */
export function getAppVersion(): string {
  if (typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__) {
    return __APP_VERSION__;
  }
  const g = globalThis as { browser?: typeof chrome; chrome?: typeof chrome };
  return (
    g.browser?.runtime?.getManifest?.()?.version ??
    g.chrome?.runtime?.getManifest?.()?.version ??
    '1.5.1'
  );
}

/**
 * Parses Keep-a-Changelog formatted markdown into structured release entries
 * without relying on HTML conversion so rendering stays XSS-safe.
 */
export function parseChangelogMarkdown(md: string): ChangelogRelease[] {
  const lines = md.split(/\r?\n/);
  const releases: ChangelogRelease[] = [];
  let currentRelease: ChangelogRelease | null = null;
  let currentSection: ChangelogSection | null = null;
  const summaryLines: string[] = [];

  const flushSummary = (): void => {
    if (currentRelease && summaryLines.length > 0 && !currentRelease.summary) {
      currentRelease.summary = summaryLines.join(' ').trim();
    }
    summaryLines.length = 0;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const releaseMatch = line.match(/^##\s+\[([^\]]+)\](?:\s*-\s*(.+))?$/);
    if (releaseMatch) {
      flushSummary();
      const version = releaseMatch[1]!.trim();
      const date = releaseMatch[2]?.trim() || undefined;
      currentRelease = {
        version,
        ...(date ? { date } : {}),
        isUnreleased: version.toLowerCase() === 'unreleased',
        sections: [],
      };
      currentSection = null;
      releases.push(currentRelease);
      continue;
    }

    if (!currentRelease) continue;

    const sectionMatch = line.match(/^###\s+(.+)$/);
    if (sectionMatch) {
      flushSummary();
      currentSection = {
        heading: sectionMatch[1]!.trim(),
        items: [],
      };
      currentRelease.sections.push(currentSection);
      continue;
    }

    const bulletMatch = line.match(/^-\s+(.+)$/);
    if (bulletMatch && currentSection) {
      const body = bulletMatch[1]!.trim();
      const leadMatch = body.match(/^\*\*([^*]+?):\*\*\s*(.*)$/) ?? body.match(/^\*\*([^*]+?)\*\*:\s*(.*)$/);
      if (leadMatch) {
        currentSection.items.push({
          lead: leadMatch[1]!.trim(),
          text: leadMatch[2]!.trim(),
        });
      } else {
        currentSection.items.push({ text: body });
      }
      continue;
    }

    if (!currentSection && line.length > 0) {
      summaryLines.push(line);
    }
  }

  flushSummary();
  return releases;
}

/**
 * Returns release notes embedded at build time from CHANGELOG.md (Options bundle only).
 */
export function getBundledChangelogReleases(): ChangelogRelease[] {
  if (typeof __CHANGELOG_MD__ === 'undefined' || !__CHANGELOG_MD__) {
    return [];
  }
  return parseChangelogMarkdown(__CHANGELOG_MD__);
}
