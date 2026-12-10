// Makes every picture of the project from the real extension: it loads src/
// into Chrome, browses a small demo site, photographs the popup and the options
// page, and sets them on a plain background at the sizes each place asks for.
//
//   npm run assets
//
// Output:
//   docs/assets/      the README's banner and screenshots, GitHub's social preview
//   site/img/         the popup and the icons shown on the website
//   store-assets/     screenshots and promotional images for each store
//                     (that folder is not kept in git)

import http from 'node:http';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const ROOT = new URL('..', import.meta.url);
const file = (path) => fileURLToPath(new URL(path, ROOT));

// --- a demo site: one search and the pages opened from it ----------------------

const icon = (color, shape) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="4" fill="${color}"/>${shape}</svg>`)}`;
const SEARCH = icon('#5b7cfa', '<circle cx="7" cy="7" r="3.2" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M9.6 9.6 12.5 12.5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>');
const TRAILS = icon('#1a9c5b', '<path d="M3 12 6.5 5.5 9 9.5l1.5-2L13 12z" fill="#fff"/>');
const JOURNAL = icon('#f97316', '<path d="M4.5 4h7v8h-7z" fill="none" stroke="#fff" stroke-width="1.5"/><path d="M6.3 6.8h3.4M6.3 9.2h3.4" stroke="#fff" stroke-width="1.2"/>');
const RAIL = icon('#8b5cf6', '<rect x="4.5" y="3.5" width="7" height="7.5" rx="1.8" fill="#fff"/><path d="M5.5 13.2 6.6 11M10.5 13.2 9.4 11" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>');

const PAGES = {
  '/search': ['day hikes in the Dolomites - Search', SEARCH, ['loop', 'ten', 'train']],
  '/loop': ['Tre Cime loop: route and timing | Alpine Trails', TRAILS, ['map']],
  '/map': ['Tre Cime loop: map and GPX | Alpine Trails', TRAILS, []],
  '/ten': ['Ten day hikes for every level | Mountain Journal', JOURNAL, []],
  '/train': ['Reaching the Dolomites by train | Slow Rail', RAIL, []],
};

const server = http.createServer((req, res) => {
  const [title, favicon, links] = PAGES[req.url] ?? ['Not found', SEARCH, []];
  const anchors = links.map((to) => `<p><a id="${to}" href="/${to}">${to}</a>`).join('');
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(`<!doctype html><meta charset="utf-8"><title>${title}</title><link rel="icon" href="${favicon}">${anchors}`);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const site = `http://127.0.0.1:${server.address().port}`;

// --- the extension, with a tree to show ----------------------------------------

const browser = await puppeteer.launch({
  pipe: true,
  enableExtensions: [file('src')],
  // English texts whatever the language of this machine.
  args: ['--lang=en-US', ...(process.platform === 'darwin' ? ['-AppleLanguages', '(en)'] : [])],
});
const worker = await browser.waitForTarget((t) => t.type() === 'service_worker');
const home = `chrome-extension://${new URL(worker.url()).host}`;

const control = await browser.newPage();
await control.goto(`${home}/options.html`);

const tab = await browser.newPage();
await tab.goto(`${site}/search`);
await tab.bringToFront();
const tabId = await control.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].id);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const follow = async (id) => {
  await Promise.all([tab.waitForNavigation(), tab.click(`#${id}`)]);
  await sleep(700); // let the favicon and the title arrive, and space out the visit times
};
const back = async () => {
  await tab.goBack();
  await sleep(400);
};

await follow('loop');
await follow('map');
await back();
await back();
await follow('ten');
await back();
await follow('train');
await back();
await control.waitForFunction(async (id) => (await chrome.action.getBadgeText({ tabId: id })) === '3', {}, tabId);

async function popupShot(scheme, settings = {}) {
  await control.evaluate((s) => chrome.storage.sync.set({ settings: s }), settings);
  const popup = await browser.newPage();
  await popup.setViewport({ width: 360, height: 400, deviceScaleFactor: 4 });
  await popup.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
  await popup.goto(`${home}/popup.html?tab=${tabId}`);
  await popup.waitForSelector('.row');
  await sleep(300);
  const shot = await (await popup.$('body')).screenshot({ encoding: 'base64' });
  await popup.close();
  return `data:image/png;base64,${shot}`;
}

const popupLight = await popupShot('light');
const popupDark = await popupShot('dark', { accent: '#8b5cf6' });

// The site shows the popup as it is, in the visitor's colour scheme.
const picture = (dataUrl) => Buffer.from(dataUrl.split(',')[1], 'base64');
mkdirSync(file('site/img'), { recursive: true });
writeFileSync(file('site/img/popup-light.png'), picture(popupLight));
writeFileSync(file('site/img/popup-dark.png'), picture(await popupShot('dark')));
copyFileSync(file('src/icons/icon-96.png'), file('site/img/icon.png'));
copyFileSync(file('src/icons/arrow-32.png'), file('site/img/arrow.png'));
copyFileSync(file('src/icons/arrow-dim-32.png'), file('site/img/arrow-dim.png'));
console.log('site/img/');
await control.evaluate(() => chrome.storage.sync.clear());

const options = await browser.newPage();
await options.setViewport({ width: 660, height: 760, deviceScaleFactor: 2 });
await options.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
await options.goto(`${home}/options.html`);
await options.waitForSelector('input[name="layout"]');
const optionsShot = `data:image/png;base64,${await options.screenshot({ encoding: 'base64' })}`;
await options.close();

// --- the pictures ----------------------------------------------------------------

const logo = `data:image/png;base64,${readFileSync(file('src/icons/icon-128.png')).toString('base64')}`;
const arrow = `data:image/png;base64,${readFileSync(file('src/icons/arrow-32.png')).toString('base64')}`;

const STYLE = `
  * { box-sizing: border-box; }
  body { margin: 0; display: flex; align-items: center; justify-content: center; gap: 72px; padding: 0 80px;
         background: #f2f4f3; color: #17201b; font-family: system-ui, sans-serif; overflow: hidden; }
  .words { flex: none; max-width: 470px; }
  .words img { width: 72px; height: 72px; margin: 0 0 20px -8px; display: block; }
  h1 { margin: 0 0 14px; font-size: 44px; line-height: 1.08; letter-spacing: -0.02em; font-weight: 700; }
  p { margin: 0; font-size: 21px; line-height: 1.4; color: #4d5a53; }
  .shots { display: flex; gap: 28px; align-items: flex-start; }
  .card { border-radius: 14px; background: #fff; box-shadow: 0 1px 2px #0002, 0 18px 50px #0f2a1c26; overflow: hidden; }
  .card img { display: block; width: 100%; }
  .bar { display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 14px; margin-bottom: 10px;
         border-radius: 12px; background: #fff; box-shadow: 0 1px 2px #0002, 0 6px 20px #0f2a1c14; color: #9aa3a0; font-size: 20px; }
  .bar .address { flex: 1; height: 26px; border-radius: 13px; background: #eef1f0; }
  .bar .button { position: relative; display: flex; }
  .bar .button img { width: 20px; height: 20px; }
  .bar .button b { position: absolute; right: -9px; bottom: -7px; padding: 0 4px; border-radius: 4px; background: #5f6368; color: #fff; font-size: 10px; line-height: 14px; }
  .tall { flex-direction: column; gap: 52px; padding: 0 28px; text-align: center; }
  .tall .words { max-width: none; }
  .tall .words img { margin: 0 auto 20px; }
  .tall h1 { font-size: 34px; }
  .tall p { font-size: 18px; }
  .tall .shots { flex-direction: column; align-items: center; gap: 20px; }
`;

const toolbar = `<div class="bar"><span>←</span><span>→</span><span class="address"></span><span class="button"><img src="${arrow}"><b>3</b></span></div>`;
const words = (title, text, withLogo = true) => `<div class="words">${withLogo ? `<img src="${logo}">` : ''}<h1>${title}</h1><p>${text}</p></div>`;
const card = (src, width) => `<div class="card" style="width:${width}px"><img src="${src}"></div>`;
const withToolbar = (src, width) => `<div style="width:${width}px">${toolbar}${card(src, width)}</div>`;

const HEADLINE = 'A Forward button that remembers every branch.';
const PITCH = 'Go back, open another link, go back again. Forward Tree shows every way forward and lets you choose.';
const SETTINGS = ['Make it yours.', 'Theme and accent colour, tree or flat list, sorting, and the keys you use inside the tree.'];
const THEMES = ['Light, dark, your colour.', 'It follows your system theme, or the one you pick.'];

// Landscape: words on the left, the extension on the right.
const WIDE = {
  tree: words(HEADLINE, PITCH) + withToolbar(popupLight, 500),
  settings: words(...SETTINGS) + `<div style="align-self:flex-end">${card(optionsShot, 560)}</div>`,
  themes: words(...THEMES) + `<div class="shots">${card(popupLight, 330)}${card(popupDark, 330)}</div>`,
};

// Portrait, for phones: words on top, the extension under them.
const TALL = {
  tree: words(HEADLINE, PITCH) + card(popupLight, 374),
  settings: words(...SETTINGS) + card(optionsShot, 374),
  themes: words(...THEMES) + `<div class="shots">${card(popupLight, 340)}${card(popupDark, 340)}</div>`,
};

const three = (folder, name, size, set = WIDE, look = '') =>
  Object.entries(set).map(([what, body], i) => [`${folder}/${name(i + 1, what)}`, [...size, body, look]]);

// [width, height, device pixels per pixel, content, body class]: the file is width x height times the third number.
const PICTURES = Object.fromEntries([
  ['docs/assets/banner.png', [1280, 460, 2, words(HEADLINE, PITCH) + withToolbar(popupLight, 420)]],
  ['docs/assets/social-preview.png', [1280, 640, 1, words(HEADLINE, PITCH) + withToolbar(popupLight, 460)]],
  ...three('docs/assets', (i, what) => `screenshot-${what}.png`, [1280, 800, 2]),

  ...three('store-assets/chrome/images', (i, what) => `screenshot-${i}-${what}-1280x800.png`, [1280, 800, 1]),
  [
    'store-assets/chrome/images/promo-small-440x280.png',
    [
      440,
      280,
      1,
      `<div class="words" style="text-align:center"><img src="${logo}" style="margin:0 auto 12px"><h1 style="font-size:30px;margin-bottom:8px">Forward Tree</h1><p style="font-size:15px">A Forward button that<br>remembers every branch.</p></div>`,
    ],
  ],
  ['store-assets/chrome/images/promo-marquee-1400x560.png', [1400, 560, 1, words(HEADLINE, PITCH) + withToolbar(popupLight, 460)]],

  ...three('store-assets/firefox/images', (i, what) => `screenshot-${i}-${what}-1280x800.png`, [1280, 800, 1]),

  // Apple takes exact sizes: a Mac at 16:10, a 13-inch iPad, a 6.9-inch iPhone.
  ...three('store-assets/apple/images', (i, what) => `mac-${i}-${what}-2880x1800.png`, [1280, 800, 2.25]),
  ...three('store-assets/apple/images', (i, what) => `ipad-${i}-${what}-2752x2064.png`, [1280, 960, 2.15]),
  ...three('store-assets/apple/images', (i, what) => `iphone-${i}-${what}-1290x2796.png`, [430, 932, 3], TALL, 'tall'),
]);

const canvas = await browser.newPage();
for (const [path, [width, height, scale, body, look = '']] of Object.entries(PICTURES)) {
  await canvas.setViewport({ width, height, deviceScaleFactor: scale });
  await canvas.setContent(`<!doctype html><style>${STYLE} body { width: ${width}px; height: ${height}px; }</style><body class="${look}">${body}</body>`);
  mkdirSync(file(path.replace(/[^/]+$/, '')), { recursive: true });
  writeFileSync(file(path), await canvas.screenshot({ type: 'png' }));
  console.log(path);
}

await browser.close();
server.close();
