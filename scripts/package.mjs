import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

// Fixed deterministic DOS timestamp (2026-12-08 00:00:00 UTC).
const DOS_MOD_TIME = 0x0000;
const DOS_MOD_DATE = ((2026 - 1980) << 9) | (12 << 5) | 8;

/**
 * Builds a deterministic PKZIP archive using strictly POSIX forward slashes (`/`)
 * so archives validate cleanly on Chrome Web Store, Firefox AMO, macOS, and Linux.
 */
export function buildZipBuffer(entries) {
  const sorted = [...entries]
    .map((entry) => ({
      name: entry.name.replace(/\\/g, '/').replace(/^\/+/, ''),
      data: Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));

  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const entry of sorted) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const crc = crc32(entry.data);
    const compressed = deflateRawSync(entry.data, { level: 9 });
    const useDeflate = compressed.length < entry.data.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? compressed : entry.data;
    const flags = 0x0800; // UTF-8 filename encoding

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(flags, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(DOS_MOD_TIME, 10);
    localHeader.writeUInt16LE(DOS_MOD_DATE, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(entry.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(0x0314, 4); // Version made by: UNIX / 2.0
    centralHeader.writeUInt16LE(20, 6); // Version needed to extract
    centralHeader.writeUInt16LE(flags, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(DOS_MOD_TIME, 12);
    centralHeader.writeUInt16LE(DOS_MOD_DATE, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(entry.data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralSize = centralChunks.reduce((sum, buf) => sum + buf.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(sorted.length, 8);
  eocd.writeUInt16LE(sorted.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, ...centralChunks, eocd]);
}

/**
 * Recursively collects sorted file entries under `rootDir` with POSIX `/` names.
 */
export function collectFilesRecursive(rootDir, ignoreFn = () => false, basePrefix = '') {
  const results = [];
  if (!existsSync(rootDir)) return results;

  const entries = readdirSync(rootDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name, 'en'),
  );
  for (const item of entries) {
    const relPosix = basePrefix ? posix.join(basePrefix, item.name) : item.name;
    if (ignoreFn(relPosix)) continue;
    const absPath = resolve(rootDir, item.name);
    if (item.isDirectory()) {
      results.push(...collectFilesRecursive(absPath, ignoreFn, relPosix));
    } else if (item.isFile()) {
      results.push({ name: relPosix, data: readFileSync(absPath) });
    }
  }
  return results;
}

/**
 * Validates built Chrome or Firefox dist directories against store submission rules.
 */
export function validateStoreManifest(target, distDir, expectedVersion) {
  const manifestPath = resolve(distDir, 'manifest.json');
  if (!existsSync(manifestPath)) {
    throw new Error(`${target}: missing manifest.json in ${distDir}`);
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  if (manifest.manifest_version !== 3) {
    throw new Error(`${target}: manifest_version must be 3`);
  }
  if (manifest.version !== expectedVersion) {
    throw new Error(`${target}: manifest version "${manifest.version}" !== expected "${expectedVersion}"`);
  }
  if (manifest.default_locale !== 'en') {
    throw new Error(`${target}: default_locale must be "en"`);
  }
  if (typeof manifest.homepage_url !== 'string' || !manifest.homepage_url.startsWith('https://')) {
    throw new Error(`${target}: homepage_url must be a valid https:// URL`);
  }

  // Validate all __MSG_*__ placeholders across every bundled _locales directory.
  const localesRoot = resolve(distDir, '_locales');
  if (!existsSync(localesRoot)) {
    throw new Error(`${target}: missing _locales directory in ${distDir}`);
  }
  const localeDirs = readdirSync(localesRoot, { withFileTypes: true }).filter((d) => d.isDirectory());
  if (localeDirs.length < 8) {
    throw new Error(`${target}: expected >= 8 _locales directories, found ${localeDirs.length}`);
  }
  const msgMatches = Array.from(JSON.stringify(manifest).matchAll(/__MSG_([A-Za-z0-9_]+)__/g)).map(
    (m) => m[1],
  );
  const uniqueMsgKeys = [...new Set(msgMatches)];

  for (const loc of localeDirs) {
    const locFile = resolve(localesRoot, loc.name, 'messages.json');
    if (!existsSync(locFile)) {
      throw new Error(`${target}: missing ${loc.name}/messages.json`);
    }
    const msgs = JSON.parse(readFileSync(locFile, 'utf8'));
    for (const key of uniqueMsgKeys) {
      const val = msgs[key]?.message;
      if (typeof val !== 'string' || !val.trim()) {
        throw new Error(`${target}: _locales/${loc.name} missing message for "${key}"`);
      }
    }
    const extName = msgs.extName?.message ?? '';
    const extDesc = msgs.extDescription?.message ?? '';
    if (extName.length > 75) {
      throw new Error(`${target}: _locales/${loc.name} extName exceeds 75 chars (${extName.length})`);
    }
    if (extDesc.length > 132) {
      throw new Error(`${target}: _locales/${loc.name} extDescription exceeds 132 chars (${extDesc.length})`);
    }
  }

  // Verify referenced static & built files exist inside distDir.
  const requiredFiles = new Set();
  for (const iconPath of Object.values(manifest.icons ?? {})) {
    if (typeof iconPath === 'string') requiredFiles.add(iconPath);
  }
  if (manifest.action?.default_popup) requiredFiles.add(manifest.action.default_popup);
  if (manifest.options_ui?.page) requiredFiles.add(manifest.options_ui.page);
  for (const cs of manifest.content_scripts ?? []) {
    for (const f of cs.js ?? []) requiredFiles.add(f);
    for (const f of cs.css ?? []) requiredFiles.add(f);
  }
  for (const rel of requiredFiles) {
    if (!existsSync(resolve(distDir, rel))) {
      throw new Error(`${target}: referenced asset "${rel}" missing from ${distDir}`);
    }
  }

  // Ensure zero sourcemaps ship in store packages.
  const allFiles = collectFilesRecursive(distDir);
  if (allFiles.some((f) => f.name.endsWith('.map'))) {
    throw new Error(`${target}: production dist contains forbidden .map files`);
  }

  if (target === 'chrome') {
    const sw = manifest.background?.service_worker;
    if (!sw || !existsSync(resolve(distDir, sw))) {
      throw new Error('chrome: background.service_worker missing on disk');
    }
  } else if (target === 'firefox') {
    const scripts = manifest.background?.scripts;
    if (!Array.isArray(scripts) || scripts.length === 0) {
      throw new Error('firefox: background.scripts must be non-empty');
    }
    for (const s of scripts) {
      if (!existsSync(resolve(distDir, s))) {
        throw new Error(`firefox: background script "${s}" missing on disk`);
      }
    }
    const gecko = manifest.browser_specific_settings?.gecko;
    if (!gecko?.id || gecko.id.endsWith('@local.dev')) {
      throw new Error(`firefox: production gecko.id required (got "${gecko?.id ?? ''}")`);
    }
    if (parseFloat(String(gecko.strict_min_version ?? '0')) < 140) {
      throw new Error(`firefox: gecko.strict_min_version must be >= 140.0 for data_collection_permissions`);
    }
    const reqData = gecko.data_collection_permissions?.required;
    if (!Array.isArray(reqData) || reqData.length === 0) {
      throw new Error('firefox: gecko.data_collection_permissions.required must be a non-empty array');
    }
  } else {
    throw new Error(`Unknown manifest target: ${target}`);
  }

  return manifest;
}

function collectSourceEntries() {
  const entries = [];
  const sourceDirs = ['src', 'manifests', 'assets', 'scripts', 'tests'];
  for (const dir of sourceDirs) {
    entries.push(
      ...collectFilesRecursive(
        resolve(dir),
        (rel) => rel.endsWith('.log') || rel === '.DS_Store',
        dir,
      ),
    );
  }

  const rootFiles = [
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'vitest.config.ts',
    'CHANGELOG.md',
    'PRIVACY.md',
    'LICENSE',
    'README.md',
    'store/REVIEWER_GUIDE.md',
  ];
  for (const rel of rootFiles) {
    const abs = resolve(rel);
    if (existsSync(abs)) {
      entries.push({ name: rel.replace(/\\/g, '/'), data: readFileSync(abs) });
    }
  }
  return entries;
}

function writeArchive(outPath, entries) {
  const buf = buildZipBuffer(entries);
  writeFileSync(outPath, buf);
  const sha256 = createHash('sha256').update(buf).digest('hex');
  return { file: outPath, bytes: buf.length, sha256 };
}

export function runPackage({ skipBuild = false } = {}) {
  const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8'));
  const version = pkg.version;

  if (!skipBuild) {
    execFileSync(process.execPath, [resolve('scripts/build.mjs')], { stdio: 'inherit' });
  }

  const chromeDir = resolve('dist/chrome');
  const firefoxDir = resolve('dist/firefox');
  validateStoreManifest('chrome', chromeDir, version);
  validateStoreManifest('firefox', firefoxDir, version);

  const releaseDir = resolve('release');
  rmSync(releaseDir, { recursive: true, force: true });
  mkdirSync(releaseDir, { recursive: true });

  const outputs = [
    writeArchive(
      resolve(releaseDir, `chatgloss-chrome-v${version}.zip`),
      collectFilesRecursive(chromeDir),
    ),
    writeArchive(
      resolve(releaseDir, `chatgloss-firefox-v${version}.zip`),
      collectFilesRecursive(firefoxDir),
    ),
    writeArchive(
      resolve(releaseDir, `chatgloss-source-v${version}.zip`),
      collectSourceEntries(),
    ),
  ];

  const sumsText =
    outputs
      .map((item) => {
        const name = item.file.split(/[/\\]/).pop();
        return `${item.sha256}  ${name}`;
      })
      .join('\n') + '\n';
  writeFileSync(resolve(releaseDir, 'SHA256SUMS.txt'), sumsText, 'utf8');

  for (const item of outputs) {
    const name = item.file.split(/[/\\]/).pop();
    console.log(`[package] ${name} (${(item.bytes / 1024).toFixed(1)} KB) sha256=${item.sha256.slice(0, 12)}...`);
  }
  return outputs;
}

const isCli =
  typeof process.argv[1] === 'string' &&
  resolve(fileURLToPath(import.meta.url)).toLowerCase() === resolve(process.argv[1]).toLowerCase();

if (isCli) {
  runPackage({ skipBuild: process.argv.includes('--skip-build') });
}
