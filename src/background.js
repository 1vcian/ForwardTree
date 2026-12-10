// Forward Tree: a Forward button that remembers every branch.
//
// This file is the glue to the browser. It listens to the navigations of each
// tab, feeds them to the tree (tree.js), and makes the toolbar button act on it:
//   no page ahead      the button is dimmed
//   one page ahead     a click goes there, like the browser's own Forward
//   several ahead      a click opens the popup with the tree
// It also offers a Back of its own, for a keyboard shortcut: see back().

import { touch } from './gesture.js';
import * as tree from './tree.js';

const PROBE_MS = 1500;

// Safari reports new documents, but not the moves inside one (pushState,
// replaceState, #fragment). There the page tells us itself: see probe().
const SEES_MOVES_IN_PAGE = Boolean(chrome.webNavigation.onHistoryStateUpdated);
const ICON = {
  on: { 16: 'icons/arrow-16.png', 32: 'icons/arrow-32.png' },
  off: { 16: 'icons/arrow-dim-16.png', 32: 'icons/arrow-dim-32.png' },
};

// --- state -----------------------------------------------------------------
// One tree per tab, kept in chrome.storage.session: it outlives this service
// worker (Chrome stops it when idle) and is cleared when the browser closes.

const states = new Map();
const queues = new Map();
const slot = (tabId) => `tab:${tabId}`;

async function stateOf(tabId) {
  if (!states.has(tabId)) {
    const stored = (await chrome.storage.session.get(slot(tabId)))[slot(tabId)];
    if (!states.has(tabId)) states.set(tabId, stored ?? tree.create());
  }
  return states.get(tabId);
}

const save = (tabId) => chrome.storage.session.set({ [slot(tabId)]: states.get(tabId) });

/** Run the jobs of one tab strictly one after the other, in the order the events arrived. */
function queue(tabId, job) {
  const run = (queues.get(tabId) ?? Promise.resolve()).then(job).catch((e) => console.warn('Forward Tree:', e));
  queues.set(tabId, run);
  return run;
}

// --- recording navigations ---------------------------------------------------

/**
 * Ask the page which history entry it is. The Navigation API gives every entry
 * a key that survives back/forward, which is the only reliable way to tell
 * "went back to that page" from "opened the same URL again", and pushState from
 * replaceState. Pages we may not read (chrome://, the Web Store) and browsers
 * without the Navigation API answer null, and the tree falls back to comparing URLs.
 */
function probe(tabId, documentId, url) {
  const ask = async (target) => {
    const frames = await chrome.scripting.executeScript({ target, injectImmediately: true, args: [!SEES_MOVES_IN_PAGE], func: readEntry });
    return frames.length ? { page: frames[0].result ?? null } : null;
  };
  const answer = (async () => {
    // Firefox only has the frame.
    if (!documentId) return (await ask({ tabId, frameIds: [0] }))?.page ?? null;
    // Chrome names the exact document, so a page that is already navigating
    // away cannot answer for the next one.
    const named = await ask({ tabId, documentIds: [documentId] });
    if (named) return named.page;
    // Safari, for a page it brings back from its cache on Back and Forward,
    // names the document that is being left, and nobody answers. (Chrome
    // rejects an id it does not know: that ends in the catch below.) Ask the
    // frame then, and believe it only if its document began at this address.
    const page = (await ask({ tabId, frameIds: [0] }))?.page ?? null;
    return (page?.began ?? page?.url) === url ? page : null;
  })().catch(() => null);
  const giveUp = new Promise((resolve) => setTimeout(resolve, PROBE_MS, null));
  return Promise.race([answer, giveUp]);
}

/** Runs in the page: which history entry it is. With `watch`, it also starts reporting the moves inside the page. */
function readEntry(watch) {
  const nav = window.navigation;
  if (!nav) return null;
  // Safari does not enter what history.pushState() adds in the list of the
  // Navigation API: on such an entry there is no current entry at all.
  const entry = () => ({ key: nav.currentEntry?.key ?? null, index: nav.currentEntry?.index ?? -1, keys: nav.entries().map((e) => e.key) });
  if (watch && !globalThis.forwardTreeWatches) {
    // Once per document: report its pushState, replaceState and #fragment moves.
    // `currententrychange` says so when the list follows the move; when it does
    // not, the end of a navigation that stayed in this document does.
    globalThis.forwardTreeWatches = true;
    let under = null; // the kind of the move under way, until it is reported
    const report = (how) => {
      under = null;
      chrome.runtime.sendMessage({ type: 'moved', url: location.href, how, page: entry() }).catch(() => {});
    };
    const ended = () => under && report(under);
    nav.addEventListener('navigate', (e) => (under = e.destination.sameDocument ? e.navigationType : null));
    nav.addEventListener('currententrychange', (e) => e.navigationType && report(e.navigationType)); // without a type, only the entry's state changed
    nav.addEventListener('navigatesuccess', ended);
    nav.addEventListener('navigateerror', ended);
  }
  // `first` is the entry this document started in and `began` its address; `url` is where it is now.
  const first = nav.activation?.entry;
  const type = nav.activation?.navigationType ?? null;
  if (!nav.currentEntry && !type) return null;
  return { ...entry(), type, first: first?.key ?? null, began: first?.url ?? null, url: location.href };
}

/** Feed one navigation to the tab's tree, with what the page says about its history entry. */
function feed(tabId, ev, ask) {
  queue(tabId, async () => {
    const st = await stateOf(tabId);
    const page = await ask();
    // Where no event tells of the moves inside a page, one may have happened
    // before we could ask: a script that tidies the page's own address, say.
    // Then the entry the document started in is recorded, and the move after it.
    const early = !SEES_MOVES_IN_PAGE && !ev.sameDoc && page?.first && (page.first !== page.key || page.url !== ev.url);
    const index = early ? page.keys.indexOf(page.first) : page?.index;
    // How the document was reached says nothing about a later move inside it: only the page's own report does.
    const type = ev.sameDoc ? (ev.how ?? null) : page?.type;
    tree.apply(st, { ...ev, key: early ? page.first : page?.key, type, keys: page?.keys, index });
    if (early) {
      tree.apply(st, { url: page.url, time: ev.time, sameDoc: true, back: false, reload: false, redirect: null, key: page.key, type: null, keys: page.keys, index: page.index });
    }
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (tab) tree.describe(st, tab);
    await save(tabId);
    await paint(tabId, st);
  });
}

function record(sameDoc) {
  return (d) => {
    // Only the page the user sees: no iframes, no prerendered pages.
    if (d.frameId !== 0 || (d.documentLifecycle ?? 'active') !== 'active') return;
    const flags = d.transitionQualifiers ?? [];
    const ev = {
      url: d.url,
      time: d.timeStamp,
      sameDoc,
      back: flags.includes('forward_back'),
      reload: d.transitionType === 'reload',
      redirect: flags.includes('server_redirect') ? 'server' : flags.includes('client_redirect') ? 'client' : null,
    };
    feed(d.tabId, ev, () => probe(d.tabId, d.documentId, d.url));
  };
}

chrome.webNavigation.onCommitted.addListener(record(false));
chrome.webNavigation.onHistoryStateUpdated?.addListener(record(true));
chrome.webNavigation.onReferenceFragmentUpdated?.addListener(record(true));

/** The same, for a move reported by the page (see probe()). */
function moved(tabId, { url, how, page }) {
  const sane = typeof url === 'string' && ['push', 'replace', 'traverse'].includes(how) && Array.isArray(page?.keys);
  if (!sane) return;
  feed(tabId, { url, time: Date.now(), sameDoc: true, back: how === 'traverse', reload: false, redirect: null, how }, () => page);
}

// A navigation that failed never commits: forget that we were waiting for it.
chrome.webNavigation.onErrorOccurred.addListener((d) => {
  if (d.frameId !== 0) return;
  queue(d.tabId, async () => {
    const st = await stateOf(d.tabId);
    if (!st.jump && !st.fwd) return;
    st.jump = null;
    st.fwd = 0;
    await save(d.tabId);
  });
});

// Titles and favicons arrive after the navigation itself.
chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (change.title === undefined && change.favIconUrl === undefined) return;
  queue(tabId, async () => {
    if (tree.describe(await stateOf(tabId), tab)) await save(tabId);
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  states.delete(tabId);
  queues.delete(tabId);
  chrome.storage.session.remove(slot(tabId));
});

chrome.tabs.onReplaced?.addListener((addedId, removedId) => {
  queue(removedId, async () => {
    states.set(addedId, await stateOf(removedId));
    states.delete(removedId);
    queues.delete(removedId);
    await save(addedId);
    await chrome.storage.session.remove(slot(removedId));
  });
});

// --- the button --------------------------------------------------------------

const label = (node) => node.title || node.url.replace(/^https?:\/\/(www\.)?/, '');

/** Make the toolbar button of one tab show what a click will do. */
async function paint(tabId, st) {
  const ahead = tree.options(st);
  const many = ahead.length > 1;
  const title = many
    ? chrome.i18n.getMessage('titleMany', [String(ahead.length)])
    : ahead.length
      ? chrome.i18n.getMessage('titleOne', [label(ahead[0])])
      : chrome.i18n.getMessage('titleNone');
  // With an empty popup Chrome sends the click to onClicked instead.
  await Promise.all([
    chrome.action.setIcon({ tabId, path: ahead.length ? ICON.on : ICON.off }),
    chrome.action.setPopup({ tabId, popup: many ? `popup.html?tab=${tabId}` : '' }),
    chrome.action.setBadgeText({ tabId, text: many ? String(ahead.length) : '' }),
    chrome.action.setTitle({ tabId, title }),
  ]).catch(() => {}); // the tab is gone
}

/** Load a page that is already in the tree. tree.apply() recognises the navigation and moves to it. */
async function load(tabId, st, node, replace = false) {
  tree.expect(st, node.id, Date.now(), replace);
  const started = replace
    ? // In place of the current entry of the browser's list, as location.replace() does.
      chrome.scripting.executeScript({ target: { tabId }, func: (url) => location.replace(url), args: [node.url] })
    : chrome.tabs.update(tabId, { url: node.url });
  return started.then(
    () => true,
    () => {
      st.jump = null;
      return false;
    },
  );
}

/** Go to a page ahead of the current one. Without a node: whatever the browser has ahead. */
async function go(tabId, st, node) {
  if (!node || tree.next(st) === node.id) {
    // The browser still has this page on its own list: its Forward restores
    // scroll position and form contents, so use it.
    st.fwd = Date.now();
    const went = await chrome.tabs.goForward(tabId).then(() => true, () => false);
    if (!went) st.fwd = 0;
    if (went || !node) return save(tabId);
  }
  // The browser dropped this page when another branch was opened: load it again.
  await load(tabId, st, node);
  await save(tabId);
}

/**
 * Go back to the page the current one was opened from.
 *
 * That is nearly always where the browser's own Back goes. The exception is a
 * page picked from deep inside the tree: the browser would return to where you
 * picked it, not to the page it belongs under. Then the parent is loaded in
 * place of the current entry, so the browser's list follows the tree again.
 */
async function back(tabId, st) {
  if (tree.backIsParent(st)) return chrome.tabs.goBack(tabId).catch(() => {});
  const up = tree.parent(st);
  if (!(await load(tabId, st, up, true))) await load(tabId, st, up); // a page we cannot script: load it as a new entry
  await save(tabId);
}

chrome.action.onClicked.addListener((tab) => {
  // The click may load a page: let the current one know it was the user (see
  // gesture.js). When we already know there is nothing ahead, leave it alone.
  const known = states.get(tab.id);
  if (!known || tree.options(known).length) touch(tab.id);
  queue(tab.id, async () => {
    const st = await stateOf(tab.id);
    const ahead = tree.options(st);
    if (ahead.length > 1) {
      // The page changed under the button and the popup was not set yet.
      await paint(tab.id, st);
      await chrome.action.openPopup?.({ windowId: tab.windowId }).catch(() => {});
      return;
    }
    await go(tab.id, st, ahead[0]);
  });
});

chrome.commands?.onCommand.addListener((command, tab) => {
  if (command !== 'back' || !tab) return;
  const known = states.get(tab.id);
  if (!known || !tree.backIsParent(known)) touch(tab.id);
  queue(tab.id, async () => back(tab.id, await stateOf(tab.id)));
});

// The popup asks for the tree and tells us which page was picked. A page may
// only report its own moves, and only where the browser does not.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const { type, tab, id } = message ?? {};
  const ours = !sender.tab || sender.url?.startsWith(chrome.runtime.getURL(''));
  if (!ours) {
    if (type === 'moved' && !SEES_MOVES_IN_PAGE && sender.frameId === 0) moved(sender.tab.id, message);
    return false;
  }
  if (type === 'tree') {
    queue(tab, async () => reply(tree.view(await stateOf(tab))));
  } else if (type === 'go') {
    queue(tab, async () => {
      const st = await stateOf(tab);
      if (tree.ahead(st, id)) await go(tab, st, st.n[id]);
      reply(true);
    });
  } else {
    return false;
  }
  return true; // reply comes later
});

chrome.action.setBadgeBackgroundColor({ color: '#5f6368' });
chrome.action.setBadgeTextColor?.({ color: '#ffffff' }); // not in Safari
