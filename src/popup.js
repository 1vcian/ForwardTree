// The popup: the tree of pages ahead of the current one. It only opens when
// there is more than one way forward.

import { keyName, load } from './settings.js';
import { touch } from './gesture.js';
import { COFFEE_URL, SPONSOR_URL, applyLook, localize, text } from './ui.js';

const MAX_INDENT = 7;

const root = document.getElementById('tree');
const pages = new Map();

const tabId =
  Number(new URLSearchParams(location.search).get('tab')) ||
  (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;

const settings = await load();
applyLook(settings);
document.documentElement.toggleAttribute('data-address', settings.address);
document.documentElement.toggleAttribute('data-no-icons', !settings.icons);
localize();

document.getElementById('sponsor').href = SPONSOR_URL;
document.getElementById('coffee').href = COFFEE_URL;
document.getElementById('settings').addEventListener('click', () => chrome.runtime.openOptionsPage());

const view = await chrome.runtime.sendMessage({ type: 'tree', tab: tabId });

if (view?.c.length) {
  const here = el('div', 'here');
  here.title = text('here');
  here.append(...line(view, false));
  root.append(here, branch(arrange(view.c), 1));

  // Start on the page Chrome's own Forward would open, so Enter means "plain
  // forward". If that page is hidden by the settings, start on its branch.
  const holds = (page, id) => page.id === id || page.c.some((child) => holds(child, id));
  const usual = view.c.find((page) => holds(page, view.next)) ?? view.c.reduce((a, b) => (b.t > a.t ? b : a));
  (rowOf(view.next) ?? rowOf(usual.id)).focus();
} else {
  root.append(el('p', 'empty', text('empty')));
}

// --- what to show --------------------------------------------------------------

function name(page) {
  return page.title || page.url.replace(/^https?:\/\/(www\.)?/, '');
}

function order(list) {
  const by = {
    oldest: (a, b) => a.t - b.t || a.id - b.id,
    newest: (a, b) => b.t - a.t || b.id - a.id,
    title: (a, b) => name(a).localeCompare(name(b), undefined, { sensitivity: 'base', numeric: true }) || a.id - b.id,
  };
  return [...list].sort(by[settings.sort]);
}

/** The pages ahead, filtered and laid out as the settings ask. */
function arrange(list) {
  const alone = (page) => ({ ...page, c: [] });
  const everyone = (group) => group.flatMap((page) => [page, ...everyone(page.c)]);
  if (settings.depth === 'next') return list.map(alone);
  if (settings.layout === 'list') return everyone(list).map(alone);
  return list;
}

// --- drawing -----------------------------------------------------------------

function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

function clock(ms) {
  const date = new Date(ms);
  const today = date.toDateString() === new Date().toDateString();
  const time = { hour: '2-digit', minute: '2-digit', ...(settings.seconds && { second: '2-digit' }) };
  return date.toLocaleString([], today ? time : { day: 'numeric', month: 'short', ...time });
}

function favicon(page) {
  const blank = () => el('span', 'icon');
  if (!page.icon) return blank();
  const img = el('img', 'icon');
  img.alt = '';
  img.addEventListener('error', () => img.replaceWith(blank()));
  img.src = page.icon;
  return img;
}

/** The parts of one line: favicon, title (and address), time. */
function line(page, withTime = settings.time) {
  const parts = [];
  if (settings.icons) parts.push(favicon(page));
  const label = el('span', 'name');
  label.append(el('span', 'title', name(page)));
  if (settings.address) label.append(el('span', 'address', page.url.replace(/^https?:\/\//, '')));
  parts.push(label);
  if (withTime) {
    const time = el('time', '', clock(page.t));
    time.dateTime = new Date(page.t).toISOString();
    parts.push(time);
  }
  return parts;
}

function row(page) {
  pages.set(page.id, page);
  const button = el('button', 'row');
  button.dataset.id = page.id;
  button.title = page.url;
  button.append(...line(page));
  return button;
}

function branch(list, depth) {
  const plain = settings.layout === 'list' || depth > MAX_INDENT;
  const ul = el('ul', plain ? 'plain' : '');
  for (const page of order(list)) {
    const li = el('li');
    li.append(row(page));
    if (page.c.length) li.append(branch(page.c, depth + 1));
    ul.append(li);
  }
  return ul;
}

function rowOf(id) {
  return root.querySelector(`.row[data-id="${id}"]`);
}

// --- picking a page ----------------------------------------------------------

async function open(button, newTab) {
  const page = pages.get(Number(button.dataset.id));
  if (newTab) {
    chrome.tabs.create({ url: page.url, active: false, openerTabId: tabId });
    return;
  }
  // The page learns that the user is the one leaving it (see gesture.js),
  // before the background script is asked to load the page picked.
  await touch(tabId);
  await chrome.runtime.sendMessage({ type: 'go', tab: tabId, id: page.id });
  window.close();
}

root.addEventListener('click', (e) => {
  const button = e.target.closest('.row');
  if (button) open(button, e.ctrlKey || e.metaKey);
});

root.addEventListener('auxclick', (e) => {
  const button = e.target.closest('.row');
  if (button && e.button === 1) open(button, true);
});

document.addEventListener('keydown', (e) => {
  // Ignore the shortcut that opened the popup while its keys are still held down.
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  const rows = [...root.querySelectorAll('.row')];
  const at = rows.indexOf(document.activeElement);
  const key = keyName(e);
  const { down, up, open: go, tab } = settings.keys;
  if (key === down || key === up) {
    e.preventDefault();
    rows[(at + (key === down ? 1 : -1) + rows.length) % rows.length]?.focus();
  } else if (at >= 0 && key === go) {
    e.preventDefault();
    open(rows[at], false);
  } else if (at >= 0 && key === tab) {
    e.preventDefault();
    open(rows[at], true);
  }
});
