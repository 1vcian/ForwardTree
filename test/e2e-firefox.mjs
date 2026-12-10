// End-to-end test in Firefox: builds dist/firefox, installs it as a temporary
// add-on in a throwaway profile and browses a few local pages.
//
//   npx puppeteer browsers install firefox   (once), then
//   npm run test:firefox
//
// To use a Firefox you already have: FIREFOX_PATH=/path/to/firefox npm run test:firefox

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { startSite } from './site.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ADDON_ID = 'forward-tree@1vcian.me';
// Firefox gives each add-on a random address; the test pins it to open the add-on's pages.
const UUID = '6f1f3c1e-7b7a-4f65-9d53-0f6d0c6f7a11';
const HOME = `moz-extension://${UUID}`;

execFileSync(process.execPath, ['scripts/build.mjs', 'firefox'], { cwd: ROOT, stdio: 'ignore' });
const { site, close: closeSite } = await startSite();

const browser = await puppeteer.launch({
  browser: 'firefox',
  executablePath: process.env.FIREFOX_PATH || undefined,
  headless: !process.env.HEADFUL,
  extraPrefsFirefox: { 'extensions.webextensions.uuids': JSON.stringify({ [ADDON_ID]: UUID }) },
  // Firefox's switch that lets automation read an add-on's own pages.
  env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' },
});
console.log(`  ${await browser.version()}`);
await browser.installExtension(`${ROOT}/dist/firefox`);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Open one of the add-on's own pages in a tab. */
async function addonPage(path, selector) {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  await page.goto(`${HOME}/${path}`, { waitUntil: 'domcontentloaded' }).catch(() => {}); // Firefox does not report this navigation
  await page.waitForSelector(selector);
  return page;
}

const control = await addonPage('options.html', '#form');

const tabIdOf = (url) => control.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url?.startsWith(u))?.id, url);

/** What the add-on knows about a tab. */
async function seen(tabId) {
  return control.evaluate(async (id) => {
    const st = (await chrome.storage.session.get(`tab:${id}`))[`tab:${id}`];
    if (!st) return null;
    const path = (node) => node && node.url.replace(/^https?:\/\/[^/]+/, '');
    const cur = st.n[st.hist[st.pos]];
    const list = st.hist.map((h) => st.n[h]).filter((node) => node.url !== 'about:blank');
    return {
      at: path(cur),
      keyed: Boolean(st.keys[st.pos]),
      ahead: cur?.c.map((c) => path(st.n[c])).sort(),
      list: list.map(path),
      pages: Object.values(st.n).filter((node) => node.url !== 'about:blank').length,
      popup: (await chrome.action.getPopup({ tabId: id })).replace(/^.*\//, ''),
      badge: await chrome.action.getBadgeText({ tabId: id }),
    };
  }, tabId);
}

async function settled(tabId, ready, what) {
  let last;
  for (let i = 0; i < 80; i++) {
    last = await seen(tabId);
    if (last && ready(last)) return last;
    await sleep(50);
  }
  assert.fail(`timed out waiting for: ${what}\nlast state: ${JSON.stringify(last, null, 2)}`);
}

const at = (tabId, path) => settled(tabId, (s) => s.at === path, `tab at ${path}`);
const back = (tab) => tab.evaluate(() => history.back());
const titles = (popup) => popup.$$eval('.row', (els) => els.map((e) => e.querySelector('.title').textContent));

const results = [];
async function check(name, run) {
  try {
    await run();
    results.push(true);
    console.log(`  ok   ${name}`);
  } catch (error) {
    results.push(false);
    console.log(`  FAIL ${name}\n${String(error.stack ?? error).replace(/^/gm, '       ')}`);
  }
}

// --- the tests ---------------------------------------------------------------

const tab = await browser.newPage();
tab.setDefaultTimeout(10_000);
await tab.goto(`${site}/search`);
const tabId = await tabIdOf(`${site}/search`);

await check('Firefox: the add-on may read pages and has its shortcut', async () => {
  const granted = await control.evaluate(() => chrome.permissions.contains({ origins: ['<all_urls>'] }));
  assert.ok(granted, 'access to all sites is granted at install');
  const commands = await control.evaluate(() => chrome.commands.getAll());
  const shortcut = commands.find((c) => c.name === '_execute_action')?.shortcut;
  assert.ok(shortcut, 'the toolbar button has a shortcut');
  console.log(`       shortcut on this platform: ${shortcut}`);
});

await check('Firefox: two branches end up in the tree, with page keys', async () => {
  let s = await at(tabId, '/search');
  assert.ok(s.keyed, 'the page answered with its Navigation API key');
  await tab.click('#one');
  await at(tabId, '/one');
  await back(tab);
  s = await settled(tabId, (x) => x.at === '/search' && x.ahead.length === 1, 'back on /search');
  assert.equal(s.popup, '', 'one way forward: no popup');

  await tab.click('#two');
  await at(tabId, '/two');
  await back(tab);
  s = await settled(tabId, (x) => x.at === '/search' && x.badge === '2', 'two branches on /search');
  assert.deepEqual(s.ahead, ['/one', '/two']);
  assert.deepEqual(s.list, ['/search', '/two']);
  assert.equal(s.popup, `popup.html?tab=${tabId}`);
});

await check('Firefox: the popup opens a forgotten branch, then the usual one', async () => {
  let popup = await addonPage(`popup.html?tab=${tabId}`, '.row');
  assert.deepEqual(await titles(popup), ['Result one', 'Result two']);
  await popup.click('.row'); // Result one: Firefox dropped it, so it is loaded again
  let s = await at(tabId, '/one');
  assert.deepEqual(s.list, ['/search', '/one']);
  assert.equal(s.pages, 3, 'no page was added');
  await popup.close().catch(() => {});

  await back(tab);
  await settled(tabId, (x) => x.at === '/search' && x.badge === '2', 'back on /search');
  popup = await addonPage(`popup.html?tab=${tabId}`, '.row');
  assert.equal(await popup.evaluate(() => document.activeElement.querySelector('.title')?.textContent), 'Result one');
  await tab.evaluate(() => (window.marked = true)); // the search page stays alive in the back/forward cache or is reloaded
  await popup.keyboard.press('Enter'); // Firefox's own Forward
  s = await at(tabId, '/one');
  assert.deepEqual(s.list, ['/search', '/one']);
  await popup.close().catch(() => {});
});

await check('Firefox: pushState branches, replaceState does not', async () => {
  await tab.evaluate((url) => void (location.href = url), `${site}/app`); // after history moves, goto() never returns in Firefox
  await at(tabId, '/app');
  await tab.evaluate(() => push('/app/inbox'));
  await at(tabId, '/app/inbox');
  await tab.evaluate(() => push('/app/inbox/1'));
  await at(tabId, '/app/inbox/1');
  await back(tab);
  await at(tabId, '/app/inbox');
  await tab.evaluate(() => replace('/app/inbox?sort=date'));
  let s = await at(tabId, '/app/inbox?sort=date');
  assert.deepEqual(s.ahead, ['/app/inbox/1']);
  await tab.evaluate(() => push('/app/inbox/2'));
  await at(tabId, '/app/inbox/2');
  await back(tab);
  s = await settled(tabId, (x) => x.at === '/app/inbox?sort=date' && x.badge === '2', 'two branches inside the app');
  assert.deepEqual(s.ahead, ['/app/inbox/1', '/app/inbox/2']);
});

await check('Firefox: the options page can change both shortcuts', async () => {
  const shortcut = (name) => control.evaluate(async (n) => (await chrome.commands.getAll()).find((c) => c.name === n).shortcut, name);
  const row = '.command[data-command="back"]';
  assert.equal(await control.$eval(`${row} .change`, (b) => b.hidden), false);
  const before = await shortcut('back');
  assert.ok(before, 'Back has a shortcut too');

  await control.click(`${row} .change`);
  await control.keyboard.down('Alt');
  await control.keyboard.down('Shift');
  await control.keyboard.press('KeyY');
  await control.keyboard.up('Shift');
  await control.keyboard.up('Alt');
  await control.waitForFunction(async () => (await chrome.commands.getAll()).find((c) => c.name === 'back').shortcut === 'Alt+Shift+Y');
  // Shown as people read it: with the Mac's symbols on a Mac.
  assert.equal(await control.$eval(`${row} kbd`, (kbd) => kbd.textContent), process.platform === 'darwin' ? '⌥⇧Y' : 'Alt+Shift+Y');

  await control.click(`${row} .reset`);
  await control.waitForFunction(async (was) => (await chrome.commands.getAll()).find((c) => c.name === 'back').shortcut === was, {}, before);
});

// --- done --------------------------------------------------------------------

await browser.close();
closeSite();

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
