<div align="center">

<img src="docs/assets/banner.png" alt="Forward Tree: a browser toolbar with a Forward button showing a count of three, and under it a popup with the three pages opened from a search, as a tree, in the order they were visited." width="860">

### A Forward button that remembers every branch.

[![Chrome Web Store](https://img.shields.io/badge/Chrome-Web_Store-4285f4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/forward-tree/innipnmfmagelbnpcjppnlghgkllhknc)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox-Add--ons-ff7139?style=for-the-badge&logo=firefoxbrowser&logoColor=white)](https://addons.mozilla.org/firefox/addon/forward-tree/)
[![App Store](https://img.shields.io/badge/Safari-App_Store-0d96f6?style=for-the-badge&logo=safari&logoColor=white)](https://apps.apple.com/app/id6845750097)

[![Website](https://img.shields.io/badge/Website-1vcian.me%2FForwardTree-1a9c5b?style=for-the-badge&logoColor=white)](https://1vcian.me/ForwardTree/)
[![Download](https://img.shields.io/badge/Download-latest_release-0891b2?style=for-the-badge&logo=github&logoColor=white)](https://github.com/1vcian/ForwardTree/releases/latest)
[![Sponsor on GitHub](https://img.shields.io/badge/Sponsor-GitHub-db61a2?style=for-the-badge&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/1vcian)
[![Buy me a coffee](https://img.shields.io/badge/Buy_me_a-coffee-ffdd00?style=for-the-badge&logo=buymeacoffee&logoColor=1f1f1f)](https://buymeacoffee.com/1vcian)

[![CI](https://github.com/1vcian/ForwardTree/actions/workflows/ci.yml/badge.svg)](https://github.com/1vcian/ForwardTree/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-1a9c5b.svg)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-0891b2.svg)](src/manifest.json)
[![Browsers](https://img.shields.io/badge/Browsers-Chrome_%7C_Edge_%7C_Firefox_%7C_Safari-5f6368.svg)](#install)
[![Dependencies](https://img.shields.io/badge/Dependencies-none-1a9c5b.svg)](src)
[![Privacy](https://img.shields.io/badge/Telemetry-none-1a9c5b.svg)](docs/privacy.md)

**[Website](https://1vcian.me/ForwardTree/)** · [Install](#install) · [Keyboard shortcuts](#keyboard-shortcuts) · [Settings](#settings) · [How it works](docs/how-it-works.md) · [Limits](#limits) · [Privacy](docs/privacy.md) · [Support](#support)

</div>

---

Forward Tree is a browser extension with one button: Forward. It does what
your browser's Forward does, with one difference.

You search for something and open the first result. You go back and open the
second. You go back again. For the browser there is now only one page ahead,
the second result: the first was dropped from the tab's history the moment you
clicked another link. Forward Tree kept it. Its button shows **2**, and a click
opens a small tree with both results, in the order you opened them, each with
whatever you opened from it. You pick one and you are there.

When there is only one page ahead, the button simply goes there, like Forward.
When there is none, it is dimmed. The tree appears only when there is
something to choose.

It is open source, it has no dependencies, and nothing it remembers leaves
your browser. On Chrome and Firefox it is free; for Safari it is an app on the
App Store, paid once.

You can try it before installing anything: the
[website](https://1vcian.me/ForwardTree/) has a small browser with a working
tree.

<p align="center">
  <img src="docs/assets/screenshot-tree.png" alt="The tree open under the toolbar button: the search page, and under it the three pages opened from it, one of them with a page of its own, each with its site icon and the time of the visit." width="760">
</p>

## What the button does

| The button | What is ahead | A click |
|---|---|---|
| dimmed | nothing | does what Forward would do (usually nothing) |
| coloured | one page | goes to it, exactly like Forward |
| coloured, with a number | that many branches | opens the tree: pick with the mouse or the arrow keys |

In the tree, the page the browser's own Forward would open is the one selected
when the popup opens, so <kbd>Enter</kbd> right away is a plain Forward.
<kbd>Ctrl</kbd>-click, <kbd>⌘</kbd>-click or a middle click opens a page in a
new tab and leaves the current one where it is.

A page that the browser still has in the tab's history is reached with the
browser's own Forward, so it comes back as you left it, scroll position and
all. A page from a branch the browser dropped is loaded again.

### Back

The extension also has a **Back** of its own, for a keyboard shortcut. It goes
to the page the current one was opened from. That is where the browser's Back
goes too, except in one case: after you pick a page from deep inside the tree,
the browser's Back returns to the page you picked it *from*, while Forward
Tree's Back goes to the page it *belongs under*, so that you can walk a
remembered branch back up the same way you walked it down.

## Install

- **Chrome, Edge, Brave, Vivaldi, Opera** (Chrome 123 or later): from the
  [Chrome Web Store](https://chromewebstore.google.com/detail/forward-tree/innipnmfmagelbnpcjppnlghgkllhknc).
- **Firefox** (147 or later): from
  [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/forward-tree/).
- **Safari** (26.2 or later) on Mac, iPhone and iPad:
  [Forward Tree for Safari](https://apps.apple.com/app/id6845750097) on the App Store.
  There it is sold, for one payment. Everywhere else it is free.

The tree starts with the pages you visit after installing; history from before
is picked up as you move through it.

### Without a store

From a [release](https://github.com/1vcian/ForwardTree/releases/latest) or
from a clone of this repository.

**Chrome, Edge, Brave, Vivaldi, Opera**

1. Download `forward-tree-chrome-<version>.zip` from the latest release and
   unzip it. From a clone, use the `src/` folder as it is.
2. Open `chrome://extensions`, turn on **Developer mode**, choose **Load
   unpacked** and pick the folder.
3. Pin the button: the puzzle icon in the toolbar, then the pin next to
   Forward Tree.

**Firefox**

1. Download `forward-tree-firefox-<version>.zip`, or run `npm run build` in a
   clone.
2. Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary
   Add-on** and pick the zip (or `dist/firefox/manifest.json`).

Firefox removes a temporary add-on when it closes; a permanent install needs
the signed add-on from Firefox Add-ons.

**Safari** (on a Mac with Xcode)

1. `npm run build:safari` writes an Xcode project to `build/safari/`.
2. Open it, choose the *Forward Tree (macOS)* scheme and run it. The app that
   opens says whether the extension is on, and has a small tree to try.
3. In Safari's settings, turn on *Show features for web developers* under
   Advanced, then **Allow unsigned extensions** under Developer, and enable
   Forward Tree under Extensions.

The Safari build goes through its scenarios in WebKit's web-extension engine,
the one Safari is built on, and has been tried by hand in Safari on a Mac and
on an iPhone: see [Limits](#limits).

The edition for the App Store (`npm run build:safari:store`) is the same
extension without the links for supporting the project: there it is sold, for
one payment. Building it yourself, as above, stays free.

## Keyboard shortcuts

| | macOS | Windows, Linux, ChromeOS |
|---|---|---|
| **Forward**: go forward, or open the tree | <kbd>⌃</kbd> <kbd>⇧</kbd> <kbd>→</kbd> | <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>→</kbd> |
| **Back**: to the page this one was opened from | <kbd>⌃</kbd> <kbd>⇧</kbd> <kbd>←</kbd> | <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>←</kbd> |

On a Mac <kbd>⌃</kbd> is Control, not Command.

These defaults were chosen because nothing else uses them. In
[Chrome's own list of shortcuts](https://support.google.com/chrome/answer/157179),
Forward is <kbd>Alt</kbd> <kbd>→</kbd> on Windows and Linux and <kbd>⌘</kbd> <kbd>]</kbd>
or <kbd>⌘</kbd> <kbd>→</kbd> on a Mac, Back is the same with the left arrow or
<kbd>[</kbd>, and <kbd>Alt</kbd> <kbd>F</kbd> opens the browser's menu; no entry
uses Alt+Shift or Control+Shift with an arrow. The browser's own shortcuts
keep working next to these.

**Changing them**

- **Chrome, Edge, Brave and the like**: open `chrome://extensions/shortcuts`
  (the extension's settings page has a button for it). *Activate the
  extension* is Forward; the other entry is Back.
- **Firefox**: on the extension's settings page, press **Change** and then the
  new keys. Firefox's own page for it is `about:addons` → the gear →
  *Manage Extension Shortcuts*.
- **Safari** has no setting for an extension's shortcuts: the defaults apply.

A shortcut needs <kbd>Ctrl</kbd> or <kbd>Alt</kbd> (on a Mac also <kbd>⌘</kbd>
or <kbd>⌃</kbd>), optionally <kbd>Shift</kbd>, and a letter, a digit, an arrow
or one of a few other keys.

**Using ⌘ → and ⌘ ← on a Mac.** Chrome accepts them for both commands, and
with them you move through the tree with the keys you already use for Back and
Forward. One thing changes: an extension's shortcut is taken by the browser
before the page sees it, so in text fields <kbd>⌘</kbd> <kbd>←</kbd> and
<kbd>⌘</kbd> <kbd>→</kbd> stop moving the cursor to the start and the end of
the line (<kbd>⌃</kbd> <kbd>A</kbd> and <kbd>⌃</kbd> <kbd>E</kbd> still do).

**Inside the tree**

| Key | Does |
|---|---|
| <kbd>↓</kbd> <kbd>↑</kbd> | next and previous page |
| <kbd>→</kbd> or <kbd>Enter</kbd> | open the selected page |
| <kbd>T</kbd> | open it in a new tab |
| <kbd>Esc</kbd> | close the tree |

The arrow keys and <kbd>T</kbd> can be changed on the settings page;
<kbd>Enter</kbd> and <kbd>Esc</kbd> are fixed. More on shortcuts, system by
system, in [`docs/shortcuts.md`](docs/shortcuts.md).

## Settings

Right-click the button and choose **Options**, or use the gear in the tree.

- **Keyboard shortcuts**: the two shortcuts above and the keys used inside the
  tree.
- **Appearance**: follow the system, light or dark; an accent colour, from a
  few presets or any colour.
- **Display**: a tree or a flat list of the next pages; comfortable or compact
  rows; site icons, visit times (with or without seconds) and addresses on or
  off.
- **Sorting and filtering**: oldest visit first (the default), newest first,
  or by title; every page ahead, or only the next step.
- **Backup**: export the settings to a JSON file, import them in another
  browser, or restore the defaults.

Settings are saved with the browser's sync storage, so a browser that syncs
extensions carries them to your other devices.

<p align="center">
  <img src="docs/assets/screenshot-settings.png" alt="The settings page: keyboard shortcuts, appearance, display." width="49%">
  <img src="docs/assets/screenshot-themes.png" alt="The tree in the light theme and in the dark theme with a violet accent." width="49%">
</p>

## Limits

- **The tree lasts as long as the browser session.** It is kept in memory, per
  tab. Closing the tab or the browser drops it; a tab restored after a restart
  starts a new one.
- **A dropped branch is loaded again**, as a new visit. Its scroll position and
  anything typed into it are gone, and a page that was the result of a form you
  sent is asked for again without the form.
- **One tab, one tree.** A link opened in a new tab starts a tree there.
- **Pages an extension may not read** (the browser's own pages, the extension
  stores) are told apart by address only.
- **Browsers**: Chrome 123, Firefox 147 and Safari 26.2 or later. Firefox and
  Safari are that recent because the extension relies on the
  [Navigation API](https://developer.mozilla.org/docs/Web/API/Navigation_API)
  to recognise history entries.
- **Safari is tried by hand, not by the tests.** The Safari build passes its
  scenarios in WebKit's web-extension engine (`npm run test:webkit`), the one
  Safari is built on. Safari itself, around that engine, has been tried by
  hand, on a Mac and on an iPhone, and the extension works in both.
- **On an iPhone the button is one tap further.** Safari keeps the buttons of
  extensions in the menu next to the address (the ⋯ button), and has no
  keyboard shortcuts there. On a Mac and on an iPad the button is in the
  toolbar.
- **No hand-made order.** The settings sort by time or title; dragging branches
  into an order of your own is not offered, because a tab's branches change
  with every click.

## Similar extensions

Several extensions draw a tab's or a browser's history as a tree in a panel of
their own:
[yesterpage](https://github.com/boramalper/yesterpage),
[Histree](https://github.com/smoothers/histree),
[Tree Style History](https://chrome.google.com/webstore/detail/tree-style-history/khcenbpnhbeplojhaolbpldmoppicold)
and, for Firefox, [Trail](https://addons.mozilla.org/en-US/firefox/addon/trail/).
Forward Tree is not a history viewer: it is the Forward button, and shows a
tree only when Forward has more than one answer.

## Building and testing

The extension has no build step: `src/` is what the browser runs. Node.js 22
is needed only for the tests and for packaging.

```sh
npm ci
npm test               # the tree's logic and the settings (node --test)
npm run test:e2e       # the extension in a real Chrome: clicks, Back, popup, settings
npm run test:e2e:like-safari   # the same, without the browser APIs Safari lacks
npm run test:firefox   # the same add-on in Firefox (once: npx puppeteer browsers install firefox)
npm run test:webkit    # the Safari build in WebKit's extension engine (macOS 15.4 or later, with Xcode)
npm run build          # dist/<browser>/ and dist/forward-tree-<browser>-<version>.zip
npm run build:safari   # the Xcode project for Safari, in build/safari/ (macOS with Xcode)
npm run build:safari:store   # the same for the App Store, in build/safari-store/
npm run icons          # redraw src/icons/ from scripts/make-icons.mjs
npm run assets         # retake the pictures of the README, the site and the store listings
npm run video          # film the promotional video (needs ffmpeg)
```

CI ([`ci.yml`](.github/workflows/ci.yml)) runs all of this on every push and
publishes the site. Pushing a tag `v<version>` makes a GitHub release with the
packages for every browser ([`release.yml`](.github/workflows/release.yml)).
Publishing to the stores is described in
[`docs/publishing.md`](docs/publishing.md).

## Repository layout

```
src/               the extension: load this folder unpacked
  manifest.json    Manifest V3, as Chrome reads it (the build adapts it for Firefox and Safari)
  tree.js          the history tree of a tab: plain data and functions, no browser APIs
  background.js    listens to navigations, keeps the trees, drives the button and the shortcuts
  gesture.js       tells the page that leaving it was the user's choice (see how-it-works)
  popup.*          the tree
  options.*        the settings page
  settings.js      the settings: defaults, validation, storage
  ui.*             what popup and options share: colours, texts, links
  edition.js       whether this build asks for support (the App Store one does not)
  _locales/        English and Italian
  icons/           drawn by scripts/make-icons.mjs
safari/            the window of the Safari app: how to turn the extension on, and a tree to try
scripts/           build, packaging, icons, screenshots, the video, the Safari wrapper
test/              unit tests (*.test.mjs), browser tests (e2e*.mjs), a stand-in for Safari (webkit-host.swift)
site/              the website, with the same tree to try, published as it is to GitHub Pages
docs/              how it works, shortcuts, privacy policy, publishing
```

## Contributing

Bug reports and pull requests are welcome: see
[`CONTRIBUTING.md`](CONTRIBUTING.md). Security problems go through
[`SECURITY.md`](SECURITY.md), not public issues.

## Support

Forward Tree is free and open source, with no ads and no telemetry; only the
Safari app on the App Store is sold. Bug reports and test results help. If you
want to support its development, you can do it through
[GitHub Sponsors](https://github.com/sponsors/1vcian) or
[buy me a coffee](https://buymeacoffee.com/1vcian). It is entirely optional.

## License

Forward Tree is **open source** under the [GNU Affero General Public License
v3.0](LICENSE) (AGPL-3.0-only): you may use, modify and share it for any
purpose, commercial ones included; if you distribute it, or let people use a
modified version over a network, you offer them its source under the same
licence. For a closed commercial product the owner can offer other licence
terms for the code he holds the copyright in; contributions from others stay
under AGPL-3.0-only unless their authors agree otherwise. See
[`NOTICE`](NOTICE).

---

<div align="center">

*Forward Tree: the browser forgets the branches you leave. This button does not.*

**[Website](https://1vcian.me/ForwardTree/)** · [Install](#install) · [Sponsor](https://github.com/sponsors/1vcian) · [Buy me a coffee](https://buymeacoffee.com/1vcian)

</div>
