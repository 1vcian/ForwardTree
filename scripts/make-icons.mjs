// Draws the extension icons into src/icons/. No dependencies:
//   node scripts/make-icons.mjs
//
// And the icons of the Safari app, into the assets of the Xcode project:
//   node scripts/make-icons.mjs --app-icons "<project>/Shared (App)/Assets.xcassets"
//
// The mark is the browser's own Forward arrow with an echo of its head behind
// it: the same button, with more than one way forward. Shapes are described as
// distances from a point, which gives clean edges at 16 px.

import { deflateSync } from 'node:zlib';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Colours run from left to right across the icon.
const GREEN = [22, 163, 74];
const TEAL = [8, 145, 178];
const GREY = [128, 134, 139];
const WHITE = [255, 255, 255];

// The mark, on a 16 x 16 grid, y pointing down. Each layer is a set of round
// strokes and dots drawn at one opacity.
export const DESIGN = {
  stroke: 1.7,
  layers: [
    // The Forward arrow: a shaft and a wide chevron.
    { alpha: 1, lines: [[2.6, 8, 13.2, 8], [8.1, 2.9, 13.2, 8], [8.1, 13.1, 13.2, 8]] },
    // Its echo: the ways forward the browser forgot.
    { alpha: 0.45, lines: [[3.6, 3.6, 8, 8], [3.6, 12.4, 8, 8]] },
  ],
};

const clamp = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);

function toSegment(px, py, [ax, ay, bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Coverage (0..1) of the mark at a point of its grid, drawn `scale` pixels per grid unit. */
function mark(design, u, v, scale) {
  let clear = 1;
  for (const { alpha, lines = [], dots = [] } of design.layers) {
    let d = Infinity;
    for (const line of lines) d = Math.min(d, toSegment(u, v, line) - design.stroke / 2);
    for (const [cx, cy, r] of dots) d = Math.min(d, Math.hypot(u - cx, v - cy) - r);
    clear *= 1 - alpha * clamp(0.5 - d * scale);
  }
  return 1 - clear;
}

/** Coverage of a rounded square centred in the canvas. */
function tile(x, y, size, inset, radius) {
  const half = size / 2 - inset;
  const qx = Math.abs(x - size / 2) - (half - radius);
  const qy = Math.abs(y - size / 2) - (half - radius);
  const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
  return clamp(0.5 - d);
}

/**
 * RGBA pixels of one icon.
 *   plain: the mark alone, coloured, at `alpha`             (toolbar)
 *   badge: a white mark on a rounded, coloured square       (store, extensions page)
 * `colors` is one colour, or two for a left-to-right gradient. For a badge,
 * `round` is the corner radius and `fill` the size of the mark, both as a
 * fraction of the square.
 */
export function render(size, { colors, alpha = 1, badge = false, inset = 0, round = 0.23, fill = 0.72 }, design = DESIGN) {
  const out = Buffer.alloc(size * size * 4);
  const box = badge ? (size - 2 * inset) * fill : size;
  const origin = (size - box) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const m = mark(design, ((x + 0.5 - origin) / box) * 16, ((y + 0.5 - origin) / box) * 16, box / 16);
      const color = mix(colors[0], colors.at(-1), clamp((x + y * 0.35) / (size * 1.35)));
      const bg = badge ? tile(x + 0.5, y + 0.5, size, inset, (size - 2 * inset) * round) : 0;
      const rgb = badge ? mix(color, WHITE, m) : color;
      const a = badge ? bg : m * alpha;
      out.set([...rgb.map(Math.round), Math.round(a * 255)], (y * size + x) * 4);
    }
  }
  return out;
}

// --- PNG ---------------------------------------------------------------------

const CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  let crc = 0xffffffff;
  for (const byte of body) crc = CRC[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([head, body, tail]);
}

/** A PNG file from RGBA pixels. With `opaque` the alpha channel is left out, as the App Store asks of an iOS icon. */
export function png(width, height, rgba, { opaque = false } = {}) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, opaque ? 2 : 6, 0, 0, 0], 8); // 8 bits per channel, RGB or RGBA
  const bytes = opaque ? 3 : 4;
  const rows = Buffer.alloc(height * (width * bytes + 1));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) rgba.copy(rows, y * (width * bytes + 1) + 1 + x * bytes, (y * width + x) * 4, (y * width + x) * 4 + bytes);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- files -------------------------------------------------------------------

const BRAND = [GREEN, TEAL];

export const ICONS = {
  'arrow-16.png': [16, { colors: BRAND }],
  'arrow-32.png': [32, { colors: BRAND }],
  'arrow-dim-16.png': [16, { colors: [GREY], alpha: 0.55 }],
  'arrow-dim-32.png': [32, { colors: [GREY], alpha: 0.55 }],
  'icon-48.png': [48, { colors: BRAND, badge: true, inset: 2 }],
  'icon-96.png': [96, { colors: BRAND, badge: true, inset: 4 }],
  // The Web Store asks for 96 px of artwork inside a 128 px canvas.
  'icon-128.png': [128, { colors: BRAND, badge: true, inset: 16 }],
};

// The icon in the window of the Safari app (safari/Resources/Icon.png).
const WINDOW_ICON = [256, { colors: BRAND, badge: true }];

/**
 * The icons of the Safari app, under the names Apple's converter gives them.
 * A Mac icon is a rounded square with room around it; an iOS icon fills its
 * square, which the system then rounds, and must have no transparency.
 */
function writeAppIcons(assets) {
  const dir = `${assets}/AppIcon.appiconset`;
  for (const points of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const size = points * scale;
      const look = { colors: BRAND, badge: true, inset: (size * 100) / 1024, round: 0.225 };
      writeFileSync(`${dir}/mac-icon-${points}@${scale}x.png`, png(size, size, render(size, look)));
    }
  }
  const ios = render(1024, { colors: BRAND, badge: true, round: 0, fill: 0.6 });
  writeFileSync(`${dir}/universal-icon-1024@1x.png`, png(1024, 1024, ios, { opaque: true }));

  // The picture on the iOS launch screen: the converter gives it one small size.
  const large = `${assets}/LargeIcon.imageset`;
  rmSync(`${large}/icon-128.png`, { force: true });
  const images = [1, 2, 3].map((scale) => {
    const filename = `icon-128@${scale}x.png`;
    writeFileSync(`${large}/${filename}`, png(128 * scale, 128 * scale, render(128 * scale, WINDOW_ICON[1])));
    return { idiom: 'universal', scale: `${scale}x`, filename };
  });
  writeFileSync(`${large}/Contents.json`, JSON.stringify({ images, info: { version: 1, author: 'xcode' } }, null, 2) + '\n');
  console.log(`app icons: ${assets}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === '--app-icons') {
  writeAppIcons(process.argv[3]);
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = new URL('../src/icons/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  for (const [name, [size, look]] of Object.entries(ICONS)) {
    writeFileSync(new URL(name, dir), png(size, size, render(size, look)));
    console.log(`src/icons/${name}`);
  }
  const [size, look] = WINDOW_ICON;
  writeFileSync(new URL('../safari/Resources/Icon.png', import.meta.url), png(size, size, render(size, look)));
  console.log('safari/Resources/Icon.png');
}
