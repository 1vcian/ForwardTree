// End-to-end test: loads the extension into a real Chrome (Chrome for Testing,
// downloaded by `npm install`) and browses a few local pages.
//
//   npm run test:e2e              headless
//   HEADFUL=1 npm run test:e2e    watch it happen
//   LIKE_SAFARI=1 npm run test:e2e
//       the same tests on a copy of the extension as it is in the Safari app
//       of the App Store: without the browser APIs that Safari lacks, so that
//       the code written for Safari runs somewhere, and without the support
//       links, which that edition leaves out

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { startSite } from './site.mjs';

const SOURCE = fileURLToPath(new URL('../src', import.meta.url));

/**
 * A copy of the extension in which the APIs Safari does not have are missing
 * too, in the edition the build makes for the App Store.
 */
function likeSafari() {
  const copy = mkdtempSync(join(tmpdir(), 'forward-tree-like-safari-'));
  cpSync(SOURCE, copy, { recursive: true });
  const root = fileURLToPath(new URL('..', import.meta.url));
  execFileSync(process.execPath, ['scripts/build.mjs', 'safari', '--store'], { cwd: root, stdio: 'ignore' });
  cpSync(join(root, 'dist/safari-store/edition.js'), join(copy, 'edition.js'));
  const file = join(copy, 'background.js');
  const code = readFileSync(file, 'utf8');
  const missing = ['webNavigation.onHistoryStateUpdated', 'webNavigation.onReferenceFragmentUpdated', 'action.setBadgeTextColor'];
  for (const api of missing) assert.ok(code.includes(`chrome.${api}`), `background.js no longer uses chrome.${api}`);
  writeFileSync(file, missing.reduce((text, api) => text.replaceAll(`chrome.${api}`, `chrome.${api.split('.')[0]}.notInSafari`), code));
  return copy;
}

const EXTENSION = process.env.LIKE_SAFARI ? likeSafari() : SOURCE;
if (process.env.LIKE_SAFARI) console.log('  without the APIs Safari lacks, in the App Store edition');

const { site, far, close: closeSite } = await startSite();


// --- the browser -------------------------------------------------------------

const profile = mkdtempSync(join(tmpdir(), 'forward-tree-'));
const browser = await puppeteer.launch({
  headless: !process.env.HEADFUL,
  pipe: true,
  enableExtensions: [EXTENSION],
  userDataDir: profile,
});

const workerTarget = await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().endsWith('/background.js'));
const extensionId = new URL(workerTarget.url()).host;
const extension = (await browser.extensions()).get(extensionId);

// An extension page of our own, to call chrome.* from the test.
const control = await browser.newPage();
await control.goto(`chrome-extension://${extensionId}/popup.html?tab=-1`);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function tabIdOf(tab) {
  await tab.bringToFront();
  return control.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].id);
}

/** What the extension knows about a tab, in a shape that is easy to assert on. */
async function seen(tabId) {
  return control.evaluate(async (id) => {
    const st = (await chrome.storage.session.get(`tab:${id}`))[`tab:${id}`];
    if (!st) return null;
    const path = (node) => node && node.url.replace(/^https?:\/\/[^/]+/, '');
    const cur = st.n[st.hist[st.pos]];
    // Every test tab starts on about:blank: leave it out.
    const real = Object.values(st.n).filter((node) => node.url !== 'about:blank');
    const list = st.hist.map((h) => st.n[h]).filter((node) => real.includes(node));
    return {
      at: path(cur),
      title: cur?.title,
      next: path(st.n[st.hist[st.pos + 1]]) ?? null,
      ahead: cur?.c.map((c) => path(st.n[c])).sort(),
      list: list.map(path),
      pos: list.indexOf(cur),
      pages: real.length,
      popup: (await chrome.action.getPopup({ tabId: id })).replace(/^.*\//, ''),
      badge: await chrome.action.getBadgeText({ tabId: id }),
      tooltip: await chrome.action.getTitle({ tabId: id }),
    };
  }, tabId);
}

/** Wait until the extension has caught up, then return what it knows. */
async function settled(tabId, ready, what) {
  let last;
  for (let i = 0; i < 60; i++) {
    last = await seen(tabId);
    if (last && ready(last)) return last;
    await sleep(50);
  }
  assert.fail(`timed out waiting for: ${what}\nlast state: ${JSON.stringify(last, null, 2)}`);
}

const at = (tabId, path) => settled(tabId, (s) => s.at === path, `tab at ${path}`);

async function follow(tab, id) {
  await Promise.all([tab.waitForNavigation(), tab.click(`#${id}`)]);
}

/** Press the toolbar button, as a user would with the mouse or the shortcut. */
async function press(tabId) {
  const worker = await (await browser.waitForTarget((t) => t.type() === 'service_worker')).worker();
  await worker.evaluate(async (id) => chrome.action.onClicked.dispatch(await chrome.tabs.get(id)), tabId);
  // (the keyboard shortcut and a real click both end up in the same onClicked listener)
}

/** A real click on the toolbar button, which Chrome treats as the user's own. */
const clickButton = (tab) => tab.triggerExtensionAction(extension);

/** Chrome's own Back button. Unlike Puppeteer's goBack, it skips the pages Chrome decides to skip. */
const chromeBack = (tabId) => control.evaluate((id) => chrome.tabs.goBack(id), tabId);

/** Press the shortcut of the extension's own Back. */
async function pressBack(tabId) {
  const worker = await (await browser.waitForTarget((t) => t.type() === 'service_worker')).worker();
  await worker.evaluate(async (id) => chrome.commands.onCommand.dispatch('back', await chrome.tabs.get(id)), tabId);
}

/** Stop the service worker, as Chrome does when the extension has been idle. */
async function sleepWorker() {
  const running = browser.targets().find((t) => t.type() === 'service_worker');
  if (running) await (await running.worker()).close();
}

/**
 * Was the page on screen reached through Chrome's own history, rather than
 * loaded again? Either Chrome says so, or the page came back alive from its
 * back/forward cache with the mark we left on it.
 */
const mark = (tab) => tab.evaluate(() => (window.marked = true));
const fromHistory = (tab) => tab.evaluate(() => window.marked === true || performance.getEntriesByType('navigation')[0].type === 'back_forward');

async function openPopup(tabId) {
  const popup = await browser.newPage();
  await popup.setViewport({ width: 372, height: 300, deviceScaleFactor: 2 });
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tab=${tabId}`);
  await popup.waitForSelector('.row');
  return popup;
}

const titles = (popup, selector) => popup.$$eval(selector, (els) => els.map((e) => e.querySelector('.title').textContent));
const focused = (popup) => popup.evaluate(() => document.activeElement.querySelector('.title')?.textContent);

async function shot(popup, name) {
  if (!process.env.SHOTS) return;
  for (const scheme of ['light', 'dark']) {
    await popup.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
    await popup.screenshot({ path: join(process.env.SHOTS, `${name}-${scheme}.png`), fullPage: true });
  }
}

const results = [];
async function check(name, run) {
  try {
    await run();
    results.push([true, name]);
    console.log(`  ok   ${name}`);
  } catch (error) {
    results.push([false, name]);
    console.log(`  FAIL ${name}\n${String(error.stack ?? error).replace(/^/gm, '       ')}`);
  }
}

// --- the tests ---------------------------------------------------------------

const tab = await browser.newPage();
await tab.goto(`${site}/search`);
const tabId = await tabIdOf(tab);

await check('one page ahead: the button is a plain Forward', async () => {
  await at(tabId, '/search');
  await follow(tab, 'one');
  let s = await at(tabId, '/one');
  assert.deepEqual(s.list, ['/search', '/one']);
  assert.equal(s.title, 'Result one');

  await mark(tab);
  await tab.goBack();
  s = await settled(tabId, (x) => x.at === '/search' && x.tooltip.includes('Result one'), 'back on /search, button ready');
  assert.deepEqual(s.ahead, ['/one']);
  assert.equal(s.popup, '', 'no popup for a single way forward');
  assert.equal(s.badge, '');

  await press(tabId);
  s = await at(tabId, '/one');
  assert.equal(tab.url(), `${site}/one`);
  assert.deepEqual(s.list, ['/search', '/one']);
  assert.equal(s.pages, 2, 'going forward adds no page');
  assert.ok(await fromHistory(tab), "it used Chrome's own Forward");
});

await check('two branches: the popup opens and both are in the tree', async () => {
  await tab.goBack();
  await at(tabId, '/search');
  await follow(tab, 'two');
  await at(tabId, '/two');
  await sleepWorker(); // the tree must survive the service worker being stopped
  await tab.goBack();
  const s = await settled(tabId, (x) => x.at === '/search' && x.badge === '2', 'two branches on /search');
  assert.deepEqual(s.ahead, ['/one', '/two']);
  assert.deepEqual(s.list, ['/search', '/two'], 'Chrome itself only remembers the last branch');
  assert.equal(s.popup, `popup.html?tab=${tabId}`);
});

await check('the popup lists the branches by time and opens the one picked', async () => {
  const popup = await openPopup(tabId);
  assert.deepEqual(await titles(popup, '.row'), ['Result one', 'Result two']);
  assert.equal(await popup.$eval('.here .title', (e) => e.textContent), 'Search results');
  assert.equal(await focused(popup), 'Result two', "focus starts on Chrome's own forward page");
  await popup.keyboard.press('ArrowUp');
  assert.equal(await focused(popup), 'Result one');

  // Picking the branch Chrome forgot loads it again, without adding a page to the tree.
  await Promise.all([tab.waitForNavigation(), popup.keyboard.press('Enter').catch(() => {})]);
  await popup.close().catch(() => {});
  const s = await at(tabId, '/one');
  assert.equal(tab.url(), `${site}/one`);
  assert.ok(!(await fromHistory(tab)), 'a forgotten branch has to be loaded again');
  assert.deepEqual(s.list, ['/search', '/one']);
  assert.equal(s.pages, 3);
});

await check('branches nest, and a deeper page can be picked directly', async () => {
  await follow(tab, 'deeper');
  await at(tabId, '/one/deeper');
  await tab.goBack();
  await at(tabId, '/one');
  await tab.goBack();
  await settled(tabId, (x) => x.at === '/search' && x.badge === '2', 'two branches on /search');

  let popup = await openPopup(tabId);
  assert.deepEqual(await titles(popup, 'ul ul .row'), ['Result one, deeper']);
  assert.equal(await focused(popup), 'Result one');
  await shot(popup, 'popup');
  await Promise.all([tab.waitForNavigation(), popup.click('ul ul .row').catch(() => {})]);
  await popup.close().catch(() => {});
  let s = await at(tabId, '/one/deeper');
  assert.deepEqual(s.list, ['/search', '/one/deeper'], 'for Chrome the deeper page now follows the search');
  assert.equal(s.pages, 4);

  await tab.goBack();
  s = await settled(tabId, (x) => x.at === '/search' && x.badge === '2', 'back on /search');
  assert.deepEqual(s.ahead, ['/one', '/two'], 'the tree itself did not change');
  popup = await openPopup(tabId);
  assert.equal(await focused(popup), 'Result one, deeper');
  await popup.close();
});

await check('the settings change what the popup shows', async () => {
  const options = await browser.newPage();
  await options.setViewport({ width: 700, height: 1000, deviceScaleFactor: 2 });
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.waitForSelector('input[name="layout"]');
  if (process.env.SHOTS) await options.screenshot({ path: join(process.env.SHOTS, 'options.png'), fullPage: true });

  // Choose a value on the options page and wait until it is stored.
  const choose = async (name, value) => {
    await options.$eval(`input[name="${name}"]${typeof value === 'string' ? `[value="${value}"]` : ''}`, (input) => input.click());
    await options.waitForFunction(async (n, v) => (await chrome.storage.sync.get('settings')).settings?.[n] === v, {}, name, value);
  };

  let popup = await openPopup(tabId);
  assert.deepEqual(await titles(popup, '.row'), ['Result two', 'Result one', 'Result one, deeper'], 'the default: a tree, oldest visit first');
  if (process.env.LIKE_SAFARI) {
    assert.equal(await popup.$('[data-support]'), null, 'the App Store edition has no support links in the popup');
    assert.equal(await options.$('[data-support]'), null, 'nor on the settings page');
    assert.ok(await popup.$('#settings'), 'the settings button is still there');
  } else {
    assert.match(await popup.$eval('#sponsor', (a) => a.href), /github\.com\/sponsors\/1vcian$/);
    assert.match(await popup.$eval('#coffee', (a) => a.href), /buymeacoffee\.com\/1vcian$/);
    assert.equal(await options.$$eval('[data-support]', (nodes) => nodes.length), 3);
  }
  assert.match(await popup.$eval('.row time', (t) => t.textContent), /\d{1,2}:\d\d:\d\d/, 'the visit time, to the second');
  await popup.close();

  await choose('seconds', false);
  popup = await openPopup(tabId);
  assert.match(await popup.$eval('.row time', (t) => t.textContent), /^\D*\d{1,2}:\d\d(\s?[AP]M)?$/, 'hours and minutes only');
  await popup.close();

  await choose('layout', 'list');
  await choose('sort', 'newest');
  await choose('time', false);
  await choose('theme', 'dark');
  popup = await openPopup(tabId);
  assert.deepEqual(await titles(popup, '.row'), ['Result one, deeper', 'Result one', 'Result two']);
  assert.equal(await popup.$$eval('ul ul', (lists) => lists.length), 0, 'a flat list has no nesting');
  assert.equal(await popup.$$eval('time', (times) => times.length), 0);
  assert.equal(await popup.$eval('html', (html) => html.dataset.theme), 'dark');
  assert.equal(await focused(popup), 'Result one, deeper', "focus is still on Chrome's own forward page");
  await shot(popup, 'popup-list');
  await popup.close();

  await choose('sort', 'title');
  await choose('depth', 'next');
  await choose('address', true);
  popup = await openPopup(tabId);
  assert.deepEqual(await titles(popup, '.row'), ['Result one', 'Result two'], 'only the next step, by title');
  assert.equal(await focused(popup), 'Result one', 'the hidden forward page is under this branch');
  assert.match(await popup.$eval('.row .address', (a) => a.textContent), /\/one$/);
  await popup.close();

  // Remap a popup key: click the button, press the key.
  await options.click('button.key[data-key="down"]');
  await options.keyboard.press('j');
  await options.waitForFunction(async () => (await chrome.storage.sync.get('settings')).settings?.keys.down === 'j');
  assert.equal(await options.$eval('button.key[data-key="down"]', (b) => b.textContent), 'J');
  const shown = await options.$$eval('.command kbd', (all) => all.map((kbd) => kbd.textContent));
  assert.ok(shown.length === 2 && shown.every((shortcut) => shortcut.length > 0), 'both shortcuts are shown');

  await options.click('#reset');
  await options.waitForFunction(async () => (await chrome.storage.sync.get('settings')).settings?.layout === 'tree');
  await options.close();
});

await check('Back goes to the page this one was opened from', async () => {
  // Pick the deeper page straight from the search: for Chrome it now follows the search.
  const popup = await openPopup(tabId);
  await Promise.all([tab.waitForNavigation(), popup.click('ul ul .row').catch(() => {})]);
  await popup.close().catch(() => {});
  let s = await at(tabId, '/one/deeper');
  assert.deepEqual(s.list, ['/search', '/one/deeper']);

  await pressBack(tabId); // not to the search, where Chrome's own Back would go
  s = await settled(tabId, (x) => x.at === '/one' && x.ahead.length === 1, 'back on the parent');
  assert.equal(tab.url(), `${site}/one`);
  assert.deepEqual(s.list, ['/search', '/one'], "the parent took the deeper page's place in Chrome's list");
  assert.deepEqual(s.ahead, ['/one/deeper']);
  assert.equal(s.pages, 4, 'no page was added or lost');

  await mark(tab);
  await pressBack(tabId); // from here Chrome's own Back is the right one
  s = await settled(tabId, (x) => x.at === '/search' && x.badge === '2', 'back on /search');
  await press(tabId).catch(() => {}); // two branches: nothing happens without the popup
  await tab.goForward();
  await at(tabId, '/one');
  assert.ok(await fromHistory(tab), "the parent is a normal entry of Chrome's list");
  await tab.goBack();
  await settled(tabId, (x) => x.at === '/search' && x.badge === '2', 'back on /search');
});

await check("Chrome's Back does not skip the page a branch was picked from", async () => {
  // Chrome's Back jumps over a page that navigated without the user touching
  // it, and a page reached with Back has not been touched. Everything below is
  // done with Chrome's own Back and real clicks on the popup and the button.
  const fresh = await browser.newPage();
  await fresh.goto(`${site}/three`); // something before the search
  const id = await tabIdOf(fresh);
  await fresh.goto(`${site}/search`);
  await follow(fresh, 'one');
  await follow(fresh, 'deeper');
  await at(id, '/one/deeper');
  await chromeBack(id);
  await at(id, '/one');
  await chromeBack(id);
  await at(id, '/search');
  await follow(fresh, 'two');
  await at(id, '/two');
  await chromeBack(id);
  await settled(id, (s) => s.at === '/search' && s.badge === '2', 'two branches');

  // From the popup: /one, which Chrome forgot.
  const popup = await openPopup(id);
  await Promise.all([fresh.waitForNavigation(), popup.click('ul .row')]);
  await popup.close().catch(() => {});
  await at(id, '/one');
  await chromeBack(id);
  let s = await settled(id, (x) => x.at !== '/one', 'Back from the picked page');
  assert.equal(s.at, '/search', 'Back returns to the page the branch was picked from');

  // From the button: one page ahead, forgotten, on a page reached through history.
  await fresh.bringToFront();
  await control.evaluate((tab) => chrome.tabs.goForward(tab), id);
  s = await settled(id, (x) => x.at === '/one' && x.popup === '', 'forward on /one');
  assert.deepEqual(s.ahead, ['/one/deeper']);
  assert.equal(s.next, null, 'Chrome has nothing ahead');
  await sleepWorker(); // the usual state of the worker when the button is clicked
  await clickButton(fresh);
  await at(id, '/one/deeper');
  await chromeBack(id);
  s = await settled(id, (x) => x.at !== '/one/deeper', 'Back from the page ahead');
  assert.equal(s.at, '/one');
  await chromeBack(id);
  s = await settled(id, (x) => x.at !== '/one', 'Back again');
  assert.equal(s.at, '/search');
  await fresh.close();
  await tab.bringToFront();
});

await check('opening the same link twice is still one branch', async () => {
  await follow(tab, 'two');
  await at(tabId, '/two');
  await tab.goBack();
  const s = await settled(tabId, (x) => x.at === '/search' && x.badge === '2', 'still two branches');
  assert.deepEqual(s.ahead, ['/one', '/two']);
});

await check('redirects make one page, not two', async () => {
  await follow(tab, 'to'); // 302 -> /one
  let s = await at(tabId, '/one');
  assert.deepEqual(s.list, ['/search', '/one']);
  await tab.goBack();
  await at(tabId, '/search');

  await Promise.all([tab.waitForFunction(() => location.pathname === '/three'), tab.click('#js')]); // location.replace -> /three
  s = await settled(tabId, (x) => x.at === '/three' && x.pos === 1, 'on /three');
  assert.deepEqual(s.list, ['/search', '/three']);
  await tab.goBack();
  s = await settled(tabId, (x) => x.at === '/search' && x.badge === '3', 'three branches');
  assert.deepEqual(s.ahead, ['/one', '/three', '/two']);
});

await check('a page that rewrites its own URL stays one page', async () => {
  await follow(tab, 'strip');
  const s = await at(tabId, '/strip');
  assert.deepEqual(s.list, ['/search', '/strip']);
  await tab.goBack();
  await settled(tabId, (x) => x.at === '/search' && x.badge === '4', 'four branches');
});

await check('single-page apps: pushState branches, replaceState does not', async () => {
  await follow(tab, 'app');
  await at(tabId, '/app');
  await tab.evaluate(() => push('/app/inbox'));
  await at(tabId, '/app/inbox');
  await tab.evaluate(() => push('/app/inbox/1'));
  await at(tabId, '/app/inbox/1');
  await tab.goBack();
  await at(tabId, '/app/inbox');
  await tab.evaluate(() => replace('/app/inbox?sort=date'));
  let s = await at(tabId, '/app/inbox?sort=date');
  assert.deepEqual(s.ahead, ['/app/inbox/1'], 'replaceState keeps the branch');
  assert.deepEqual(s.list, ['/search', '/app', '/app/inbox?sort=date', '/app/inbox/1']);

  await tab.evaluate(() => push('/app/inbox/2'));
  await at(tabId, '/app/inbox/2');
  await tab.goBack();
  s = await settled(tabId, (x) => x.at === '/app/inbox?sort=date' && x.badge === '2', 'two branches inside the app');
  assert.deepEqual(s.ahead, ['/app/inbox/1', '/app/inbox/2']);
  assert.match(s.tooltip, /2/);

  await tab.evaluate(() => (location.hash = 'top')); // a #fragment is a history entry too
  await at(tabId, '/app/inbox?sort=date#top');
  await tab.goBack();
  s = await settled(tabId, (x) => x.at === '/app/inbox?sort=date' && x.badge === '3', 'three branches inside the app');
});

await check('another site: leaving and coming back keeps the tree', async () => {
  await tab.goto(`${site}/search`);
  await at(tabId, '/search');
  await follow(tab, 'far');
  let s = await at(tabId, '/landing');
  await tab.goBack();
  s = await settled(tabId, (x) => x.at === '/search' && x.ahead.length === 1, 'back from the other site');
  await press(tabId);
  s = await at(tabId, '/landing');
  assert.equal(tab.url(), `${far}/landing`);
});

await check("pages the extension cannot read (chrome://) still work", async () => {
  const inner = await browser.newPage();
  await inner.goto('chrome://version/');
  const innerId = await tabIdOf(inner);
  await settled(innerId, (x) => x.at === 'chrome://version/', 'on chrome://version');
  await inner.goto(`${site}/one`);
  await at(innerId, '/one');
  await inner.goBack();
  let s = await settled(innerId, (x) => x.at === 'chrome://version/' && x.ahead.length === 1, 'back on chrome://version');
  await inner.goto(`${site}/two`);
  await at(innerId, '/two');
  await inner.goBack();
  s = await settled(innerId, (x) => x.at === 'chrome://version/' && x.badge === '2', 'two branches from chrome://version');
  assert.deepEqual(s.ahead, ['/one', '/two']);
  await press(innerId).catch(() => {});
  await inner.close();
});

await check('history older than the extension is picked up as you move through it', async () => {
  const old = await browser.newPage();
  await old.goto(`${site}/search`);
  const oldId = await tabIdOf(old);
  await follow(old, 'one');
  await follow(old, 'deeper');
  await at(oldId, '/one/deeper');
  await old.goBack();
  await at(oldId, '/one');

  // Forget everything about this tab, as if the extension had just been installed:
  // stop the service worker (its memory goes with it) and wipe what it stored.
  await sleepWorker();
  await control.evaluate((id) => chrome.storage.session.remove(`tab:${id}`), oldId);

  await old.reload();
  let s = await at(oldId, '/one');
  assert.deepEqual(s.list, ['/one']);

  await old.goBack(); // into history we never saw
  s = await settled(oldId, (x) => x.at === '/search' && x.ahead.length === 1, 'back on /search');
  assert.deepEqual(s.list, ['/search', '/one'], 'the unknown page became the parent');

  await press(oldId);
  s = await at(oldId, '/one');
  await press(oldId); // nothing known ahead: falls back to Chrome's own Forward
  s = await at(oldId, '/one/deeper');
  assert.deepEqual(s.list, ['/search', '/one', '/one/deeper']);
  assert.equal(s.pages, 3);
  await old.close();
});

await check("the Safari app's window: how to turn it on, and the tree to try", async () => {
  const window = await browser.newPage();
  const errors = [];
  window.on('pageerror', (error) => errors.push(String(error)));
  const file = new URL('../safari/Resources/Base.lproj/Main.html', import.meta.url);
  const show = (query) => window.goto(`${file}?lang=en&${query}`);
  const textOf = (selector) => window.$eval(selector, (node) => node.textContent);
  const rows = () => window.$$eval('#demo-popup button.row .name', (names) => names.map((name) => name.textContent));

  await show('platform=iphone&enabled=true');
  assert.equal(await textOf('#setup-title'), 'Forward Tree is on');
  assert.match(await textOf('#steps'), /Settings.*Apps.*Safari.*Extensions/);
  assert.equal(await window.$eval('#keyboard', (node) => getComputedStyle(node).display), 'none', 'no shortcuts on a phone');

  await show('platform=mac&version=1.2.3');
  assert.equal(await window.$eval('#state', (node) => node.hidden), true, 'no state while Safari has not answered');
  await show('platform=mac&enabled=false&version=1.2.3');
  assert.equal(await textOf('#state'), 'Off in Safari');
  assert.equal(await window.$$eval('#steps li', (items) => items.length), 3);
  assert.equal(await textOf('#version'), 'Version 1.2.3');
  await window.click('#open-settings'); // there is no app to open them here
  assert.equal(await window.$eval('#settings-failed', (node) => node.hidden), false);

  // The model: two results opened from the search are two ways forward.
  assert.equal(await window.$eval('#demo-back', (button) => button.disabled), true);
  await window.click('[data-page="loop"]');
  assert.equal(await textOf('#demo-address'), 'Tre Cime loop: route and timing');
  await window.click('[data-page="map"]');
  await window.click('#demo-back');
  await window.click('#demo-back');
  assert.equal(await window.$eval('#demo-badge', (badge) => badge.hidden), true, 'one way forward: no number');
  await window.click('#demo-forward');
  assert.equal(await textOf('#demo-address'), 'Tre Cime loop: route and timing', 'one way forward: a plain Forward');
  await window.click('#demo-back');
  await window.click('[data-page="ten"]');
  await window.click('#demo-back');
  assert.equal(await textOf('#demo-badge'), '2');
  await window.click('#demo-forward');
  assert.deepEqual(await rows(), ['Tre Cime loop: route and timing', 'Tre Cime loop: map and GPX', 'Ten day hikes for every level']);
  await window.click('#demo-popup li li button'); // the page two steps ahead
  assert.equal(await textOf('#demo-address'), 'Tre Cime loop: map and GPX');
  assert.match(await textOf('#demo-hint'), /That is all it does/);
  await window.click('#demo-back');
  await window.click('#demo-back');
  await window.click('#demo-forward');
  assert.deepEqual(await rows(), ['Tre Cime loop: route and timing', 'Tre Cime loop: map and GPX', 'Ten day hikes for every level'], 'picking a deeper page does not reorder the branches');
  await window.keyboard.press('Escape');
  assert.equal(await window.$eval('#demo-popup', (popup) => popup.hidden), true);
  await window.click('#demo-restart');
  assert.equal(await textOf('#demo-hint'), 'Open one of the results.');

  await window.goto(`${file}?lang=it&platform=ipad&enabled=false`);
  assert.equal(await textOf('#setup-title'), 'Attivala in Safari');
  assert.deepEqual(errors, []);
  await window.close();
});

await check('the keyboard shortcut is registered', async () => {
  const commands = await control.evaluate(() => chrome.commands.getAll());
  const action = commands.find((c) => c.name === '_execute_action');
  assert.ok(action?.shortcut, `no shortcut assigned: ${JSON.stringify(commands)}`);
  console.log(`       shortcut on this platform: ${action.shortcut}`);
});

// --- done --------------------------------------------------------------------

await browser.close();
closeSite();
rmSync(profile, { recursive: true, force: true });
if (EXTENSION !== SOURCE) rmSync(EXTENSION, { recursive: true, force: true });

const failed = results.filter(([ok]) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
