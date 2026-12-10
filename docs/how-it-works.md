# How it works

Forward Tree is small: about eleven hundred lines of plain JavaScript, with no
dependencies and no build step. This page explains what it keeps, how it
follows a tab, and the places where a browser makes that harder than it looks.

## The parts

| File | What it is |
|---|---|
| [`src/tree.js`](../src/tree.js) | The history tree of one tab. Plain data and plain functions; it never touches a browser API, so the same file runs in the extension and in the unit tests. |
| [`src/background.js`](../src/background.js) | The glue to the browser: listens to navigations, feeds them to the tree, keeps one tree per tab, paints the button, handles the click, the shortcuts and the popup's requests. A service worker in Chrome, an event page in Firefox, a background page in Safari. |
| [`src/gesture.js`](../src/gesture.js) | One function, `touch`: see [Why Back would skip a page](#why-back-would-skip-a-page). |
| [`src/popup.*`](../src/popup.js) | The tree you see. It asks the background for the tree of its tab and tells it which page was picked. |
| [`src/options.*`](../src/options.js), [`src/settings.js`](../src/settings.js) | The settings page, and the settings themselves: defaults, validation, storage, export and import. |

## What a tree holds

For each tab there is one state, with two views of the same pages:

- **`n`, the tree.** Every page seen in the tab. A page's parent is the page it
  was opened from. The browser forgets a branch when you go back and click
  something else; the tree does not.
- **`hist`, `keys` and `pos`, the browser's own list.** The tab's back/forward
  list as far as the extension knows it: the pages in order, the browser's key
  for each entry, and which one is on screen. This is what tells the extension
  when the browser's real Forward and Back can be used, which restore a page as
  you left it, instead of loading the page again.

A page in the tree keeps its address, title, site icon address and the time of
its last visit. Nothing else.

The state lives in `chrome.storage.session`: in memory, shared with nothing,
gone when the browser closes. It is stored there, and not just in a variable,
because Chrome stops an extension's service worker after half a minute of
quiet; the tree has to outlive it. A tab's tree is capped at 300 pages: beyond
that the oldest pages that are neither in the browser's list nor holding a
branch together are forgotten.

## Following a tab

The background script listens to `webNavigation.onCommitted` (a new document),
`onHistoryStateUpdated` (`pushState` and `replaceState`) and
`onReferenceFragmentUpdated` (`#fragment` links), for the top frame only. Each
event of a tab is handled strictly after the previous one.

An event's address is not enough to know what happened. Three questions matter:

1. *Is this a page we already know?* Going back to a search and opening the
   search again look the same by address.
2. *Did the browser add an entry to its list, or replace the current one?*
   `pushState` adds, `replaceState` replaces, and the events for the two are
   identical.
3. *Was it Back or Forward, and which one?*

The [Navigation API](https://developer.mozilla.org/docs/Web/API/Navigation_API)
answers all three. Every entry of a tab's history has a `key` that stays the
same when you leave the entry and come back, and the page knows how it was
reached (`push`, `replace`, `reload` or `traverse`). So after each event the
extension runs a few lines in the page, with `scripting.executeScript`, that
read `navigation.currentEntry.key`, the list of keys, and
`navigation.activation.navigationType`. That is all it reads from a page, and
it is the reason for the `scripting` permission and for access to all sites.

With the key in hand, `tree.apply()` decides:

| What happened | What the tree does |
|---|---|
| The key is one we know | Move to that entry: it was Back, Forward, a reload, or a `replaceState`. |
| A page we loaded ourselves (see below) | Move to that page of the tree, and put it in the browser's list. |
| Back or Forward to an entry without a known key | Find it by address among the neighbours; failing that, it is an entry older than the extension, and it is slotted in before or after the current page. |
| The current entry was replaced | Update its address. No new page. |
| Anything else | A new page, child of the current one. Opening the same link twice from the same page is one branch, not two. |

Pages an extension may not read (the browser's own pages, the extension stores)
give no key, and browsers without the Navigation API give none at all. The
tree then falls back to what `webNavigation` says (the `forward_back`,
`reload` and redirect flags) and to comparing addresses. It works, with less
certainty about `pushState` against `replaceState`.

### Where the browser does not report moves inside a page

Safari has `onCommitted` but neither `onHistoryStateUpdated` nor
`onReferenceFragmentUpdated`: an extension is not told about `pushState`,
`replaceState` and `#fragment` moves. There the page reports them itself. The
function that reads the entry key also leaves, once per document, listeners
on the Navigation API, which send the kind of move (a push, a replace, a
traverse), the address and the entry's key to the background script. The
message is accepted only from the top frame of a tab, and only in a browser
that lacks the events.

One move can still happen before those listeners exist: a page that tidies its
own address while it loads. So the function also returns the entry the
document started in (`navigation.activation.entry`) and the address at the
time of asking; if they differ from what the browser reported, the tree
records the first entry and then the move.

### What Safari's engine gets wrong

Two things were found by running the Safari build in WebKit (Safari 26.5's),
and the code allows for both:

- **Back and Forward to a page kept in the browser's cache** are reported
  with the id of the document being left, not of the one shown. Asking that
  document for its entry gets no answer at all. The extension then asks the
  tab's top frame, and believes the answer only if that document began at the
  address the browser reported.
- **`history.pushState()` and `replaceState()` do not reach the Navigation
  API's list.** The `navigate` event fires, with the right kind of move, but
  `currententrychange` does not, and `navigation.currentEntry` goes on naming
  the entry the page was on, or nothing at all after Back or Forward onto an
  entry made this way. (`navigation.navigate()` and `#fragment` links are
  listed as they should be.) So the page reports a move when
  `currententrychange` says so, or else when a navigation that stayed in the
  document ends; and the tree trusts the kind of move over the key. A push
  with a key it already knows, a replace with the key of another entry, a
  traverse with no key: in each the key is put aside, and the tree goes by
  kind and address, as it does for pages that give no key.

`npm run test:webkit` runs these paths in WebKit itself (see [Tests](#tests)),
and `npm run test:e2e:like-safari` runs the whole Chrome suite on a copy of the
extension from which the missing APIs have been removed.

## The button

After every event the button of the tab is repainted, because a browser resets
a tab's button when the tab navigates:

- no page ahead: the dimmed icon, no popup;
- one page ahead: the coloured icon, no popup, so the click reaches the
  background script;
- more: the coloured icon, the count as a badge, and the popup.

**Going forward.** If the page wanted is the next entry of the browser's list,
the extension calls `tabs.goForward`: the browser restores the page with its
scroll position, and from its back/forward cache when it can. Otherwise the
browser dropped the page, and the extension loads its address with
`tabs.update`. Before doing so it notes which page of the tree it is loading
(`tree.expect`), so that when the navigation commits, `apply` moves to that
page instead of adding a new one.

**Going back.** The Back command goes to the parent of the current page. If the
parent is the previous entry of the browser's list, which is the usual case,
it calls `tabs.goBack`. After a page was picked from deep in the tree it is
not: the browser's list reads *search, deeper page*, while the tree says the
deeper page belongs under a result. Then the parent is loaded with
`location.replace`, which puts it in the list *in place of* the current entry.
The list now reads *search, result*, the deeper page is ahead in the tree, and
both Back buttons agree again.

## Why Back would skip a page

Chrome's Back button
[skips a page that sent the user somewhere else without being clicked or typed on](https://chromium.googlesource.com/chromium/src/+/main/docs/history_manipulation_intervention.md).
It is a defence against pages that trap you by redirecting forward as soon as
you return to them.

A navigation started by an extension with `tabs.update` counts, for that rule,
as started by the page. And a page you have just returned to with Back has not
been touched since. So the extension's main case would trigger the rule
exactly: back on the search, pick a remembered result from the tree, press
Back, and Chrome would jump over the search to whatever came before it.

The click on the extension's button *is* the user's interaction; it just
happened in the toolbar and not in the page. `touch()` in
[`gesture.js`](../src/gesture.js) passes it on: while the browser is still
handling the click on the button, the shortcut, or a row of the popup, it runs
an empty script in the page, which Chrome counts as an interaction with it. In
the service worker this has to be the first thing the event listener does,
before anything is awaited, because the worker's notion of "the user just
clicked" ends there. When the extension already knows that the click will not
load anything, it leaves the page alone.

`test/e2e.mjs` checks this with real clicks and Chrome's own Back, with the
service worker stopped at the moment of the click.

## Browser differences

One source, three manifests. [`scripts/build.mjs`](../scripts/build.mjs) copies
`src/` and adapts the manifest:

| | Chrome and Chromium | Firefox | Safari |
|---|---|---|---|
| Background | service worker, ES module | event page (`background.scripts`), ES module | background page that loads the module |
| Minimum version | 123 (`light-dark()` in CSS) | 147 (Navigation API) | 26.2 (Navigation API) |
| Naming the page to read | by document id | by frame | by document id, or by frame when that gets no answer |
| Moves inside a page | reported by the browser | reported by the browser | reported by the page |
| Changing the shortcuts | on the browser's own page | from the settings page (`commands.update`) | not possible |
| Badge text colour | set | set | not available |
| Extra manifest keys | | add-on id, no data collection | |
| Tested | in the browser | in the browser | in WebKit's extension engine, and by hand in Safari |

For Safari, [`scripts/safari.sh`](../scripts/safari.sh) passes the build to
Apple's `safari-web-extension-converter`, which wraps it in an Xcode project
with a macOS app and an iOS app. The app's window is ours
([`safari/`](../safari)): it says whether the extension is on, how to turn it
on, and has a small tree to try. What Safari offers was read from
[WebKit's interface definitions](https://github.com/WebKit/WebKit/tree/main/Source/WebKit/WebProcess/Extensions/Interfaces)
and then checked in WebKit's extension engine, and by hand in Safari on a Mac
and on an iPhone.

[`src/edition.js`](../src/edition.js) says whether a build asks for support.
`scripts/build.mjs safari --store` writes the edition for the App Store, where
the app is sold: the same code with that switch off, which takes the sponsor
and coffee links out of the popup and the settings.

## Tests

- `test/tree.test.mjs`, `test/settings.test.mjs`: the tree and the settings,
  with `node --test`. The tree's tests replay sequences of navigations,
  including the awkward ones: redirects, pages that rewrite their address,
  single-page apps, history older than the extension, the same page twice in
  the list.
- `test/e2e.mjs`: the extension loaded into Chrome for Testing by Puppeteer,
  browsing a small local site (`test/site.mjs`). It clicks links, uses Back and
  Forward, stops the service worker, opens the popup, changes the settings.
- `test/e2e-firefox.mjs`: the Firefox build installed in Firefox, for the parts
  that differ: the event page, the Navigation API there, changing a shortcut
  from the settings page.

- `LIKE_SAFARI=1` (`npm run test:e2e:like-safari`): the Chrome suite again, on
  a copy of the extension without the APIs Safari lacks, and in the App Store
  edition.
- `test/e2e-webkit.mjs` (`npm run test:webkit`, macOS 15.4 or later): the
  Safari build, unchanged, loaded into WebKit's web-extension engine by a
  small program that plays the browser
  ([`test/webkit-host.swift`](../test/webkit-host.swift): one window, one tab,
  `WKWebExtensionController`). It browses the same local site and looks at
  what Safari would show: the button's badge and label, the popup, the
  shortcuts, the settings page.

That is Safari's engine without Safari around it. Safari itself has no
automated test here: its extensions cannot be loaded without the signed app or
a manual switch in Safari's settings. It has been tried by hand instead, on a
Mac and on an iPhone.
