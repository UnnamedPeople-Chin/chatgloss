import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as esbuild from 'esbuild';

const args = process.argv.slice(2);
const watchMode = args.includes('--watch');
const targetArg = args.find((a) => a.startsWith('--target='))?.split('=')[1];
const targets = targetArg ? [targetArg] : ['chrome', 'firefox'];

const VALID_TARGETS = new Set(['chrome', 'firefox']);
for (const t of targets) {
  if (!VALID_TARGETS.has(t)) {
    throw new Error(`Unknown target "${t}". Use chrome or firefox.`);
  }
}

function buildManifest(target, outDir) {
  const base = JSON.parse(readFileSync(resolve('manifests/base.json'), 'utf8'));
  const delta = JSON.parse(readFileSync(resolve(`manifests/${target}.json`), 'utf8'));
  const merged = { ...base, ...delta };

  // Basic schema sanity check for both MV3 targets.
  if (merged.manifest_version !== 3) {
    throw new Error(`${target}: manifest_version must be 3`);
  }
  if (target === 'chrome' && !merged.background?.service_worker) {
    throw new Error('chrome: background.service_worker missing');
  }
  if (target === 'firefox' && !Array.isArray(merged.background?.scripts)) {
    throw new Error('firefox: background.scripts missing');
  }

  writeFileSync(resolve(outDir, 'manifest.json'), JSON.stringify(merged, null, 2) + '\n');
}

function copyStaticAssets(outDir) {
  const copies = [
    ['assets/icons', resolve(outDir, 'icons')],
    ['assets/_locales', resolve(outDir, '_locales')],
    ['src/content/styles.css', resolve(outDir, 'content.css')],
    ['src/popup/popup.html', resolve(outDir, 'popup/popup.html')],
    ['src/popup/popup.css', resolve(outDir, 'popup/popup.css')],
    ['src/options/options.html', resolve(outDir, 'options/options.html')],
    ['src/options/options.css', resolve(outDir, 'options/options.css')],
  ];

  for (const [src, dest] of copies) {
    const absSrc = resolve(src);
    if (!existsSync(absSrc)) continue;
    mkdirSync(resolve(dest, '..'), { recursive: true });
    cpSync(absSrc, dest, { recursive: true });
  }
}

async function buildTarget(target) {
  const outDir = resolve(`dist/${target}`);
  if (!watchMode) {
    rmSync(outDir, { recursive: true, force: true });
  }
  mkdirSync(outDir, { recursive: true });

  const appVersion = JSON.parse(readFileSync(resolve('manifests/base.json'), 'utf8')).version;
  const changelogMd = readFileSync(resolve('CHANGELOG.md'), 'utf8');

  const common = {
    bundle: true,
    sourcemap: watchMode ? 'inline' : false,
    minify: !watchMode,
    target: ['chrome120', 'firefox125'],
    define: {
      __TARGET_BROWSER__: JSON.stringify(target),
      __APP_VERSION__: JSON.stringify(appVersion),
    },
  };

  const entryConfigs = [
    {
      ...common,
      entryPoints: [resolve('src/content/index.ts')],
      outfile: resolve(outDir, 'content.js'),
      format: 'iife',
    },
    {
      ...common,
      entryPoints: [resolve('src/background/index.ts')],
      outfile: resolve(outDir, 'background.js'),
      format: target === 'chrome' ? 'esm' : 'iife',
    },
    {
      ...common,
      entryPoints: [resolve('src/popup/popup.ts')],
      outfile: resolve(outDir, 'popup/popup.js'),
      format: 'iife',
    },
    {
      ...common,
      define: {
        ...common.define,
        __CHANGELOG_MD__: JSON.stringify(changelogMd),
      },
      entryPoints: [resolve('src/options/options.ts')],
      outfile: resolve(outDir, 'options/options.js'),
      format: 'iife',
    },
  ];

  buildManifest(target, outDir);
  copyStaticAssets(outDir);

  if (watchMode) {
    const contexts = await Promise.all(entryConfigs.map((cfg) => esbuild.context(cfg)));
    await Promise.all(contexts.map((ctx) => ctx.watch()));
    console.log(`[watch] ChatGloss (${target}) watching -> ${outDir}`);
  } else {
    await Promise.all(entryConfigs.map((cfg) => esbuild.build(cfg)));
    console.log(`[build] ChatGloss (${target}) -> ${outDir}`);
  }
}

await Promise.all(targets.map((t) => buildTarget(t)));
