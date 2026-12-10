// End-to-end test in WebKit's web-extension engine, the one Safari is built on
// (macOS 15.4 or later, with Xcode's command line tools for the Swift compiler).
//
//   npm run test:webkit
//
// The Safari build of the extension, unchanged, is loaded into a small host
// program (test/webkit-host.swift) that plays the browser: one window, one tab.
// The test browses the local site in that tab and looks at what Safari would
// show: the toolbar button's badge and label, the popup, the shortcuts.
//
// This is the engine, not Safari: it shows that the extension's code runs on
// the APIs WebKit has. Safari's own interface around it is not tested here.

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { startSite } from './site.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- the host, and the extension in it -------------------------------------------

const source = join(ROOT, 'test/webkit-host.swift');
const program = join(ROOT, 'build/webkit-host');
if (!existsSync(program) || statSync(program).mtimeMs < statSync(source).mtimeMs) {
  mkdirSync(join(ROOT, 'build'), { recursive: true });
  execFileSync('swiftc', ['-O', source, '-o', program], { stdio: 'inherit' });
}

execFileSync(process.execPath, ['scripts/build.mjs', 'safari'], { cwd: ROOT, stdio: 'ignore' });
const extension = mkdtempSync(join(tmpdir(), 'forward-tree-webkit-'));
cpSync(join(ROOT, 'dist/safari'), extension, { recursive: true });

const { site, close: closeSite } = await startSite();
const host = spawn(program, [extension], { stdio: ['pipe', 'pipe', 'inherit'] });

const waiting = new Map();
let whenReady;
const ready = new Promise((resolve, reject) => (whenReady = { resolve, reject }));
createInterface({ input: host.stdout }).on('line', (line) => {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return; // something WebKit printed
  }
  if (message.fatal) whenReady.reject(new Error(message.fatal));
  else if (message.ready) whenReady.resolve(message);
  else waiting.get(message.id)?.(message);
});
host.on('exit', (code) => whenReady.reject(new Error(`the host stopped (${code})`)));

let asked = 0;
function ask(what, more = {}) {
  const id = ++asked;
  return new Promise((resolve, reject) => {
    waiting.set(id, (message) => (message.error ? reject(new Error(`${what}: ${message.error}`)) : resolve(message.value)));
    host.stdin.write(JSON.stringify({ id, do: what, ...more }) + '\n');
  });
}

function finish(code) {
  host.removeAllListeners('exit');
  host.kill();
  closeSite();
  rmSync(extension, { recursive: true, force: true });
  process.exit(code);
}

let engine;
try {
  engine = await ready;
} catch (error) {
  console.log(`  The extension did not start in WebKit:\n  ${error.message}`);
  finish(2);
}

// --- helpers ---------------------------------------------------------------------------

/** Run a function body in the tab's page, in a page of the extension, or in its popup. */
const run = async (where, js) => JSON.parse((await ask('eval', { in: where, js: `return JSON.stringify(await (async () => { ${js} })() ?? null)` })) ?? 'null');
const inPage = (js) => run('page', js);
const inside = (js) => run('inside', js);
const inPopup = (js) => run('popup', js);

const path = (url) => (url ? url.replace(/^https?:\/\/[^/]+/, '') : null);
const open = (to) => ask('open', { url: to.startsWith('http') ? to : site + to });
const click = (id) => inPage(`document.getElementById(${JSON.stringify(id)}).click()`);

/** What the extension knows about the tab, with what the browser shows for it. */
async function look() {
  // The extension answers about a tab after it has dealt with what happened in
  // it, so everything read after this answer is of the same moment.
  const known = await inside(`
    const [tab] = await chrome.tabs.query({});
    if (!tab) return {};
    const view = await chrome.runtime.sendMessage({ type: 'tree', tab: tab.id });
    const stored = (await chrome.storage.session.get('tab:' + tab.id))['tab:' + tab.id];
    return { tab: tab.id, view, stored };
  `);
  const state = await ask('state');
  const button = await ask('button');
  const { view, stored } = known;
  const flat = (page) => [path(page.url), ...page.c.flatMap(flat)];
  return {
    tab: known.tab,
    url: path(state.url),
    at: path(view?.url),
    ahead: view ? view.c.map((page) => path(page.url)) : [],
    tree: view ? view.c.flatMap(flat) : [],
    list: stored ? stored.hist.map((id) => path(stored.n[id].url)) : [],
    keyed: stored ? stored.keys.map(Boolean) : [],
    pages: stored ? Object.keys(stored.n).length : 0,
    badge: button.badge,
    label: button.label,
    popup: button.popup,
    asked: state.asked,
    opened: state.opened,
    errors: state.errors,
  };
}

/** Wait until the extension has caught up, then return what it knows. */
async function settled(isReady, what) {
  let last;
  for (let i = 0; i < 100; i++) {
    last = await look().catch((error) => ({ unreachable: String(error.message) }));
    if (!last.unreachable && isReady(last)) return last;
    await sleep(100);
  }
  assert.fail(`timed out waiting for: ${what}\nlast: ${JSON.stringify(last, null, 2)}`);
}
const at = (where) => settled((s) => s.at === where && s.url === where, `tab at ${where}`);

async function popupRows() {
  for (let i = 0; i < 50; i++) {
    const rows = await inPopup(`return [...document.querySelectorAll('.row .title')].map((title) => title.textContent)`).catch(() => null);
    if (rows?.length) return rows;
    await sleep(100);
  }
  assert.fail('the popup did not show its rows');
}

/** Choose a row of the popup. The popup then closes itself, and the host is told to forget it. */
async function pick(row) {
  await inPopup(`[...document.querySelectorAll('.row')].at(${row}).click()`);
  await sleep(300);
  await ask('close-popup');
}

const results = [];
async function check(name, test) {
  try {
    await test();
    results.push(true);
    console.log(`  ok   ${name}`);
  } catch (error) {
    results.push(false);
    console.log(`  FAIL ${name}\n${String(error.stack ?? error).replace(/^/gm, '       ')}`);
  }
}

// --- the tests -------------------------------------------------------------------------

const keys = (command) => `${command.modifiers} + ${[...command.key].map((c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase()).join(' ')}`;
console.log(`  WebKit ${execFileSync('defaults', ['read', '/System/Library/Frameworks/WebKit.framework/Resources/Info', 'CFBundleVersion']).toString().trim()}, ${engine.name} ${engine.version}`);

await check('WebKit: the extension loads without errors and has its two shortcuts', async () => {
  assert.deepEqual(engine.errors, []);
  assert.deepEqual(engine.unsupported, [], 'no API is switched off in this host');
  const [forward, back] = ['_execute_action', 'back'].map((name) => engine.commands.find((command) => command.name === name));
  console.log(`       forward: ${keys(forward)}   back: ${keys(back)}`);
  // Control and Shift, with the right and the left arrow (the function-key characters AppKit uses).
  const CONTROL_SHIFT = (1 << 18) | (1 << 17);
  assert.deepEqual([forward.modifiers, forward.key.codePointAt(0)], [CONTROL_SHIFT, 0xf703]);
  assert.deepEqual([back.modifiers, back.key.codePointAt(0)], [CONTROL_SHIFT, 0xf702]);
});

await check('WebKit: the background page runs and follows the tab', async () => {
  const apis = await inside(`return {
    historyStateUpdated: Boolean(chrome.webNavigation.onHistoryStateUpdated),
    fragmentUpdated: Boolean(chrome.webNavigation.onReferenceFragmentUpdated),
    badgeTextColor: Boolean(chrome.action.setBadgeTextColor),
    session: Boolean(chrome.storage.session),
    goBack: Boolean(chrome.tabs.goBack),
  }`);
  console.log(`       APIs here: ${JSON.stringify(apis)}`);
  await open('/search');
  const s = await at('/search');
  assert.deepEqual(s.list, ['/search']);
  assert.deepEqual(s.keyed, [true], 'the page gave its history entry key (Navigation API)');
  assert.equal(s.badge, '');
  assert.equal(s.popup, false);
});

await check('WebKit: one page ahead is a plain Forward', async () => {
  await click('one');
  await at('/one');
  await ask('back');
  let s = await settled((x) => x.at === '/search' && x.ahead.length === 1, 'back on /search, /one ahead');
  assert.equal(s.popup, false, 'no popup with one page ahead');
  assert.equal(s.badge, '');
  assert.match(s.label, /Result one/);
  await ask('click');
  s = await at('/one');
  assert.deepEqual(s.asked, ['forward'], "the browser's own Forward did it");
  assert.equal(s.pages, 2, 'no page was added');
  await ask('back');
  await at('/search');
});

await check('WebKit: two branches open the popup, and a forgotten one is loaded again', async () => {
  await click('two');
  await at('/two');
  await ask('back');
  let s = await settled((x) => x.at === '/search' && x.ahead.length === 2, 'two branches');
  assert.deepEqual(s.ahead, ['/one', '/two']);
  assert.equal(s.badge, '2');
  assert.equal(s.popup, true);

  await ask('click');
  assert.deepEqual(await popupRows(), ['Result one', 'Result two']);
  assert.match(await ask('popup'), /popup\.html\?tab=\d+$/);
  await pick(0); // WebKit dropped /one when /two was opened
  s = await at('/one');
  assert.equal(s.asked.at(-1), 'load /one');
  assert.equal(s.pages, 3, 'the branch was reused, not added');

  await ask('back');
  s = await settled((x) => x.at !== '/one', 'Back from the picked page');
  assert.equal(s.at, '/search', 'Back returns to the page the branch was picked from');
  assert.deepEqual(s.ahead, ['/two', '/one']);
});

await check('WebKit: the Back shortcut goes to the page this one was opened from', async () => {
  await click('one');
  await at('/one');
  await click('deeper');
  await at('/one/deeper');
  await ask('back');
  await at('/one');
  await ask('back');
  let s = await settled((x) => x.at === '/search' && x.tree.includes('/one/deeper'), 'the deeper page in the tree');
  assert.equal(s.badge, '2');

  await ask('click');
  assert.deepEqual(await popupRows(), ['Result two', 'Result one', 'Result one, deeper']);
  await pick(-1); // straight to the deeper page
  await at('/one/deeper');

  await ask('command', { name: 'back' });
  s = await settled((x) => x.at === '/one' && x.url === '/one', 'the parent, not the search');
  assert.deepEqual(s.ahead, ['/one/deeper']);
  await ask('command', { name: 'back' });
  await at('/search');
});

await check('WebKit: the Forward shortcut does what the button does', async () => {
  let s = await look();
  assert.equal(s.badge, '2');
  await ask('command', { name: '_execute_action' });
  assert.ok((await popupRows()).length >= 2, 'the shortcut opens the popup');
  await ask('close-popup');
});

await check('WebKit: pushState branches, replaceState does not', async () => {
  await click('app');
  await at('/app');
  await inPage(`window.push('/app/a')`);
  await at('/app/a');
  await inPage(`window.replace('/app/a2')`);
  let s = await at('/app/a2');
  const pages = s.pages;
  await ask('back');
  await at('/app');
  await inPage(`window.push('/app/b')`);
  await at('/app/b');
  await ask('back');
  s = await settled((x) => x.at === '/app' && x.ahead.length === 2, 'two branches inside the app');
  assert.deepEqual(s.ahead, ['/app/a2', '/app/b']);
  assert.equal(s.pages, pages + 1);
  assert.equal(s.badge, '2');
});

await check('WebKit: a page that rewrites its own address stays one page', async () => {
  await open('/search');
  let s = await at('/search');
  const before = s.pages;
  await click('strip');
  s = await at('/strip');
  assert.equal(s.pages, before + 1);
});

await check('WebKit: a redirect makes one page, not two', async () => {
  await open('/search');
  let s = await at('/search');
  const before = s.pages;
  await click('to');
  s = await at('/one');
  assert.equal(s.pages, before + 1, 'the page the redirect ends on, and not the address that redirects');
  assert.ok(!s.list.includes('/to-one'));
});

await check('WebKit: the settings page works and its choices are saved', async () => {
  const options = await inside(`
    document.querySelector('input[name="seconds"]').click();
    for (let i = 0; i < 40 && (await chrome.storage.sync.get('settings')).settings?.seconds !== false; i++) await new Promise((resolve) => setTimeout(resolve, 50));
    return {
      title: document.title,
      shortcuts: [...document.querySelectorAll('.command kbd')].map((key) => key.textContent),
      note: document.getElementById('command-note').textContent,
      support: document.querySelectorAll('[data-support]').length,
      saved: (await chrome.storage.sync.get('settings')).settings,
    };
  `);
  console.log(`       shortcuts shown: ${JSON.stringify(options.shortcuts)}`);
  assert.equal(options.saved?.seconds, false);
  assert.deepEqual(options.shortcuts, ['⌃⇧→', '⌃⇧←'], 'both shortcuts, as a Mac writes them');
});

await check('WebKit: nothing went wrong on the way', async () => {
  const s = await look();
  assert.deepEqual(s.errors, []);
});

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
finish(failed ? 1 : 0);
