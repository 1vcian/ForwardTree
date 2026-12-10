// Makes the promotional video: a small browser in which someone searches,
// opens results, goes back, and finds every page again with Forward Tree.
//
//   node scripts/make-video.mjs            1920x1080, 30 frames a second
//   node scripts/make-video.mjs --draft    half the size, to check the timing
//
// Needs ffmpeg on the PATH. Writes store-assets/video/ (not kept in git):
//   forward-tree-promo.mp4       for YouTube, which the store listings link to
//   thumbnail-1280x720.png       the picture YouTube shows before it plays
//
// The browser in the video is the model of the Safari app's window
// (safari/Resources/), enlarged: the same tree, drawn as the popup draws it.
// Every frame is drawn and photographed on its own, so the result does not
// depend on how fast this machine is.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'store-assets/video');
const DRAFT = process.argv.includes('--draft');
const SCALE = DRAFT ? 0.5 : 1;
const FPS = 30;
const [WIDTH, HEIGHT] = [1920, 1080];

const STAGE = `
  html, body { height: 100%; overflow: hidden; }
  body { background: linear-gradient(135deg, #eefaf3 0%, #f3f7fb 55%, #e9f6fa 100%); color-scheme: light; cursor: none; }
  header, #setup, footer, #demo > h2, #demo > p { display: none !important; }
  .frame { display: block; max-width: none; margin: 0; padding: 0; }
  #demo { position: absolute; left: 0; right: 0; top: 96px; align-items: center; }
  .browser { width: 540px; zoom: 2.25; box-shadow: 0 10px 40px rgb(0 0 0 / 0.16); }
  .view { height: 262px; }
  * { cursor: none !important; }
  #pointer, #ripple, #caption { pointer-events: none; } /* the clicks go to the page under them */

  #caption { position: absolute; left: 0; right: 0; top: 840px; text-align: center; font: 650 46px/1.25 -apple-system, system-ui, sans-serif; letter-spacing: -0.015em; color: #17231c; }
  #caption small { display: block; margin-top: 12px; font-size: 30px; font-weight: 450; color: #55615a; letter-spacing: 0; }
  #pointer { position: absolute; left: 0; top: 0; width: 34px; height: 34px; z-index: 30; filter: drop-shadow(0 2px 3px rgb(0 0 0 / 0.35)); }
  #ripple { position: absolute; left: 0; top: 0; width: 80px; height: 80px; margin: -40px 0 0 -40px; border-radius: 50%; background: rgb(26 156 91 / 0.35); z-index: 29; opacity: 0; }
  #card { position: absolute; inset: 0; z-index: 40; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; background: linear-gradient(135deg, #16a34a, #0891b2); color: #fff; font-family: -apple-system, system-ui, sans-serif; text-align: center; }
  #card img { width: 190px; height: 190px; border-radius: 44px; box-shadow: 0 14px 44px rgb(0 0 0 / 0.25); margin-bottom: 10px; }
  #card h1 { margin: 0; font-size: 104px; font-weight: 700; letter-spacing: -0.03em; line-height: 1; }
  #card p { margin: 0; font-size: 42px; font-weight: 450; opacity: 0.95; }
  #card p.small { margin-top: 26px; font-size: 30px; opacity: 0.85; }
`;

const POINTER = `<svg id="pointer" viewBox="0 0 24 24"><path d="M5 2.5v17l4.6-4.3 3 6.6 2.9-1.3-3-6.5 6.3-.4z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>`;

mkdirSync(OUT, { recursive: true });
const frames = mkdtempSync(join(tmpdir(), 'forward-tree-video-'));
const browser = await puppeteer.launch({ headless: true });
const page = await browser.newPage();
await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: SCALE });
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
await page.setBypassCSP(true); // the app's page allows no styles but its own: the stage needs some
await page.goto(`${new URL('../safari/Resources/Base.lproj/Main.html', import.meta.url)}?platform=mac&lang=en`);
await page.addStyleTag({ content: STAGE });
await page.evaluate((pointer) => {
  document.body.insertAdjacentHTML('beforeend', `<div id="caption"></div><div id="ripple"></div>${pointer}<div id="card"><img src="../Icon.png" alt=""><h1>Forward Tree</h1><p id="card-line"></p><p id="card-small" class="small"></p></div>`);
}, POINTER);

// --- drawing one frame at a time ------------------------------------------------------

let count = 0;
const at = { x: WIDTH * 0.62, y: HEIGHT * 0.7 }; // where the pointer is
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

async function shoot() {
  await page.mouse.move(at.x, at.y);
  await page.evaluate(({ x, y }) => (document.getElementById('pointer').style.transform = `translate(${x - 6}px, ${y - 3}px)`), at);
  await page.screenshot({ path: join(frames, `${String(count++).padStart(5, '0')}.png`) });
}

/** Draw `seconds` of video, calling `draw(k)` with k from 0 to 1 before each frame. */
async function play(seconds, draw = () => {}) {
  const n = Math.max(1, Math.round(seconds * FPS));
  for (let i = 1; i <= n; i++) {
    await draw(i / n);
    await shoot();
  }
}

const hold = (seconds) => play(seconds);
const style = (id, property, value) => page.evaluate((i, p, v) => (document.getElementById(i).style[p] = v), id, property, String(value));

async function say(text, small = '') {
  await play(0.2, (k) => style('caption', 'opacity', 1 - k));
  await page.evaluate((t, s) => {
    const caption = document.getElementById('caption');
    caption.textContent = t;
    if (s) caption.append(Object.assign(document.createElement('small'), { textContent: s }));
  }, text, small);
  await play(0.3, (k) => style('caption', 'opacity', k));
}

async function moveTo(selector, seconds = 0.8) {
  const box = await (await page.$(selector)).boundingBox();
  const from = { ...at };
  const to = { x: box.x + Math.min(box.width * 0.5, 190), y: box.y + box.height * 0.55 };
  await play(seconds, (k) => {
    at.x = from.x + (to.x - from.x) * ease(k);
    at.y = from.y + (to.y - from.y) * ease(k);
  });
}

async function click(selector, seconds) {
  await moveTo(selector, seconds);
  await hold(0.15);
  await page.evaluate(({ x, y }) => Object.assign(document.getElementById('ripple').style, { left: `${x}px`, top: `${y}px` }), at);
  await page.mouse.down();
  await page.mouse.up();
  await play(0.35, async (k) => {
    await style('ripple', 'opacity', 0.9 * (1 - k));
    await style('ripple', 'transform', `scale(${0.3 + k})`);
  });
}

async function card(line, small, seconds) {
  await page.evaluate((l, s) => {
    document.getElementById('card-line').textContent = l;
    document.getElementById('card-small').textContent = s;
  }, line, small);
  await style('card', 'opacity', 1);
  await style('card', 'display', 'flex');
  await hold(seconds);
}

// --- the film -------------------------------------------------------------------------

await card('A Forward button that remembers every branch.', '', 2.6);
await page.screenshot({ path: join(OUT, 'thumbnail-1280x720.png'), clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
await play(0.5, (k) => style('card', 'opacity', 1 - k));
await style('card', 'display', 'none');

await say('You search, and open a result.');
await click('[data-page="loop"]', 1.0);
await hold(0.7);
await say('It links to a map. You open that too.');
await click('[data-page="map"]', 0.8);
await hold(0.9);
await say('Not what you wanted. Back, and back.');
await click('#demo-back', 0.9);
await hold(0.35);
await click('#demo-back', 0.2);
await hold(0.5);
await say('You open another result…');
await click('[data-page="ten"]', 0.8);
await hold(0.8);
await say('…and go back again.');
await click('#demo-back', 0.8);
await hold(0.6);
await say("Your browser's Forward now knows one page.", 'The other two are gone from its list.');
await hold(2.6);
await say('Forward Tree kept them all.');
await click('#demo-forward', 0.9);
await hold(2.2);
await say('Pick any page, even one two steps ahead.');
await click('#demo-popup li li button', 0.9);
await hold(1.4);
await say('One page ahead? Then it is the Forward you know.');
await click('#demo-back', 0.8);
await hold(0.5);
await click('#demo-forward', 0.5);
await hold(1.3);
await say('Nothing leaves your browser.', 'No account, no servers, no statistics.');
await hold(2.2);

await style('card', 'display', 'flex');
await page.evaluate(() => {
  document.getElementById('card-line').textContent = 'A Forward button that remembers every branch.';
  document.getElementById('card-small').textContent = '1vcian.me/ForwardTree';
});
at.x = WIDTH * 2; // out of the picture
await play(0.5, (k) => style('card', 'opacity', k));
await hold(3.2);

await browser.close();

// --- frames to a film -----------------------------------------------------------------

const film = join(OUT, DRAFT ? 'draft.mp4' : 'forward-tree-promo.mp4');
execFileSync('ffmpeg', [
  '-y', '-loglevel', 'error',
  '-framerate', String(FPS), '-i', join(frames, '%05d.png'),
  // A silent sound track: some players and uploaders expect one.
  '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
  '-c:a', 'aac', '-b:a', '128k', '-shortest',
  film,
], { stdio: 'inherit' });
if (!DRAFT) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(OUT, 'thumbnail-1280x720.png'), '-vf', 'scale=1280:720', join(OUT, 'thumbnail.tmp.png')]);
  execFileSync('mv', [join(OUT, 'thumbnail.tmp.png'), join(OUT, 'thumbnail-1280x720.png')]);
}
rmSync(frames, { recursive: true, force: true });
console.log(`${film}  (${count} frames, ${(count / FPS).toFixed(1)} s)`);
