// Builds the extension for each browser from the one source in src/:
//
//   node scripts/build.mjs            all of them
//   node scripts/build.mjs firefox    only one
//
// For each browser it writes dist/<browser>/ (load this unpacked) and
// dist/forward-tree-<browser>-<version>.zip (upload this). Only the manifest
// differs between browsers; the code is the same.
//
//   node scripts/build.mjs safari --store
//
// writes dist/safari-store/ instead: the Safari build for the app sold on the
// App Store, without the sponsor and coffee links (see src/edition.js).

import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from './zip.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');

const TARGETS = {
  // Chrome, Edge and the other Chromium browsers: the manifest as written.
  chrome: (manifest) => manifest,

  // Firefox has no extension service workers: the same file runs as an event page.
  firefox: ({ minimum_chrome_version, ...manifest }) => ({
    ...manifest,
    background: { scripts: ['background.js'], type: 'module' },
    browser_specific_settings: {
      gecko: {
        id: 'forward-tree@1vcian.me',
        strict_min_version: '147.0', // the first Firefox with the Navigation API
        data_collection_permissions: { required: ['none'] },
      },
    },
  }),

  // Safari: Apple's converter reports that it ignores "type": "module" on the
  // background entry, so the same script is loaded as a module by a small
  // background page instead. The App Store's check at upload refuses a
  // background page on iOS unless the manifest says it is not persistent.
  // scripts/safari.sh wraps this build in an Xcode project.
  safari: ({ minimum_chrome_version, ...manifest }) => ({
    ...manifest,
    background: { page: 'background.html', persistent: false },
    browser_specific_settings: {
      safari: { strict_min_version: '26.2' }, // the first Safari with the Navigation API
    },
  }),
};

// Files a browser needs on top of src/.
const EXTRA = {
  safari: { 'background.html': '<!doctype html>\n<meta charset="utf-8" />\n<script type="module" src="background.js"></script>\n' },
};

function filesIn(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name.startsWith('.')) return [];
    return statSync(path).isDirectory() ? filesIn(path) : [path];
  });
}

const STORE_EDITION = `// The edition sold on the App Store: see src/edition.js in the repository.

export const ASKS_FOR_SUPPORT = false;
`;

const store = process.argv.includes('--store');
const wanted = process.argv.slice(2).filter((arg) => arg !== '--store');
const unknown = wanted.filter((name) => !TARGETS[name]);
if (unknown.length) {
  console.error(`Unknown browser: ${unknown.join(', ')}. Choose from: ${Object.keys(TARGETS).join(', ')}.`);
  process.exit(1);
}
if (store && wanted.join() !== 'safari') {
  console.error('--store is the edition for the App Store: use it as "safari --store".');
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(join(SRC, 'manifest.json'), 'utf8'));

for (const name of wanted.length ? wanted : Object.keys(TARGETS)) {
  const out = join(DIST, store ? `${name}-store` : name);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(SRC, out, { recursive: true, filter: (path) => !path.split(/[\\/]/).pop().startsWith('.') });
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(TARGETS[name](manifest), null, 2) + '\n');
  for (const [file, content] of Object.entries(EXTRA[name] ?? {})) writeFileSync(join(out, file), content);
  if (store) {
    writeFileSync(join(out, 'edition.js'), STORE_EDITION);
    console.log(`${relative(ROOT, out)}/  (App Store edition, no archive)`);
    continue;
  }

  const files = filesIn(out).map((path) => ({ name: relative(out, path).replaceAll('\\', '/'), data: readFileSync(path) }));
  const archive = join(DIST, `forward-tree-${name}-${manifest.version}.zip`);
  writeFileSync(archive, zip(files));
  console.log(`${relative(ROOT, out)}/  ${relative(ROOT, archive)}  (${files.length} files)`);
}
