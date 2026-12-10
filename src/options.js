// The options page. Every control saves as soon as it changes.

import { CHOICES, DEFAULTS, RESERVED_KEYS, keyName, load, save, watch } from './settings.js';
import { SOURCE_URL, applyLook, keyLabel, localize, support, text } from './ui.js';

const ACCENTS = ['#1a9c5b', '#3b82f6', '#8b5cf6', '#ec4899', '#f97316', '#6b7280'];
const MAC = /Mac|iPhone|iPad/.test(navigator.platform);

const $ = (id) => document.getElementById(id);
const form = $('form');
let settings = await load();

// --- build the controls --------------------------------------------------------

// Radio groups: one option per allowed value, labelled by the message "<setting><Value>".
for (const box of document.querySelectorAll('.choice')) {
  const name = box.dataset.setting;
  box.setAttribute('role', 'radiogroup');
  for (const value of CHOICES[name]) {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name, value });
    const caption = document.createElement('span');
    caption.dataset.text = name + value[0].toUpperCase() + value.slice(1);
    label.append(input, caption);
    box.append(label);
  }
}

for (const color of ACCENTS) {
  const swatch = Object.assign(document.createElement('button'), { type: 'button', title: color });
  swatch.dataset.accent = color;
  swatch.style.setProperty('--swatch', color);
  swatch.addEventListener('click', () => change({ accent: color }));
  $('accents').insertBefore(swatch, form.elements.accent);
}

localize();
support();
$('source').href = SOURCE_URL;
$('version').textContent = text('optVersion', chrome.runtime.getManifest().version);

// --- show and save -----------------------------------------------------------

function show(next) {
  settings = next;
  applyLook(settings);
  for (const input of form.elements) {
    if (!(input.name in DEFAULTS)) continue;
    if (input.type === 'checkbox') input.checked = settings[input.name];
    else if (input.type === 'radio') input.checked = input.value === settings[input.name];
    else input.value = settings[input.name];
  }
  for (const swatch of $('accents').querySelectorAll('button')) {
    swatch.setAttribute('aria-pressed', String(swatch.dataset.accent === settings.accent));
  }
  for (const button of document.querySelectorAll('button.key')) {
    button.textContent = keyLabel(settings.keys[button.dataset.key]);
    button.classList.remove('recording');
  }
}

let fading;
function say(message) {
  $('status').textContent = message;
  clearTimeout(fading);
  fading = setTimeout(() => ($('status').textContent = ''), 2500);
}

async function change(patch, message = text('optSaved')) {
  show(await save({ ...settings, ...patch }));
  say(message);
}

form.addEventListener('change', (e) => {
  const { name, type, value, checked } = e.target;
  if (name in DEFAULTS) change({ [name]: type === 'checkbox' ? checked : value });
});

show(settings);
watch(show); // changed in another window, or synced from another device

// --- keys inside the popup ---------------------------------------------------

for (const button of document.querySelectorAll('button.key')) {
  button.addEventListener('click', () => {
    button.textContent = text('optKeyPress');
    button.classList.add('recording');

    const stop = () => {
      window.removeEventListener('keydown', onKey, true);
      button.removeEventListener('blur', stop);
      show(settings);
    };
    const onKey = (e) => {
      const key = keyName(e);
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(key)) return; // wait for the real key
      e.preventDefault();
      e.stopPropagation();
      stop();
      if (RESERVED_KEYS.includes(key)) return;
      // A key can do one thing: if it was in use, the two actions trade keys.
      const keys = { ...settings.keys };
      const action = button.dataset.key;
      const taken = Object.keys(keys).find((other) => keys[other] === key);
      if (taken) keys[taken] = keys[action];
      keys[action] = key;
      change({ keys });
    };
    window.addEventListener('keydown', onKey, true);
    button.addEventListener('blur', stop);
  });
}

// --- the browser-wide shortcuts: Forward (the toolbar button) and Back --------
// Firefox lets an extension change them; Chrome keeps that on its own page;
// Safari does not allow changing them at all.

const canUpdate = typeof chrome.commands?.update === 'function';
const hasShortcutsPage = !canUpdate && navigator.userAgent.includes('Chrome/');
const commandRows = [...document.querySelectorAll('.command')];
const note = $('command-note');

async function showCommands() {
  const commands = (await chrome.commands?.getAll?.().catch(() => [])) ?? [];
  for (const row of commandRows) {
    const shortcut = commands.find((c) => c.name === row.dataset.command)?.shortcut;
    row.querySelector('kbd').textContent = shortcut ? readable(shortcut) : text('optCommandUnset');
  }
}

/** The pressed combination in the format of the commands API, '' if it lacks a modifier, null if the key cannot be used. */
const MAC_KEYS = { MacCtrl: '⌃', Ctrl: '⌘', Command: '⌘', Alt: '⌥', Option: '⌥', Shift: '⇧' };
const ARROWS = { Right: '→', Left: '←', Up: '↑', Down: '↓' };

/**
 * A shortcut as people read it. Chrome already gives the Mac's symbols; Safari
 * and Firefox give the words of the manifest, such as "MacCtrl+Shift+Right".
 */
function readable(shortcut) {
  if (!shortcut.includes('+')) return shortcut;
  const keys = shortcut.split('+').map((key) => ARROWS[key] ?? ((MAC && MAC_KEYS[key]) || key));
  return keys.join(MAC ? '' : '+');
}

function shortcutOf(e) {
  const named = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' };
  const plain = ['Comma', 'Period', 'Space', 'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete'];
  const key = /^Key[A-Z]$/.test(e.code)
    ? e.code.slice(3)
    : /^Digit\d$/.test(e.code)
      ? e.code.slice(5)
      : (named[e.code] ?? (plain.includes(e.code) || /^F([1-9]|1[0-2])$/.test(e.code) ? e.code : null));
  if (!key) return null;
  const modifiers = [];
  if (e.ctrlKey) modifiers.push(MAC ? 'MacCtrl' : 'Ctrl');
  if (e.metaKey && MAC) modifiers.push('Command');
  if (e.altKey) modifiers.push('Alt');
  if (!modifiers.length) return '';
  if (e.shiftKey) modifiers.push('Shift');
  return [...modifiers, key].join('+');
}

function recordCommand(name) {
  note.textContent = text('optCommandPress');
  const onKey = async (e) => {
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return; // wait for the real key
    e.preventDefault();
    e.stopPropagation();
    window.removeEventListener('keydown', onKey, true);
    note.textContent = '';
    if (e.key === 'Escape') return;
    try {
      const shortcut = shortcutOf(e);
      if (!shortcut) throw new Error('needs a modifier and a usable key');
      await chrome.commands.update({ name, shortcut });
      say(text('optSaved'));
    } catch {
      note.textContent = text('optCommandInvalid');
    }
    showCommands();
  };
  window.addEventListener('keydown', onKey, true);
}

for (const row of commandRows) {
  const name = row.dataset.command;
  const change = row.querySelector('.change');
  const reset = row.querySelector('.reset');
  if (canUpdate) {
    change.textContent = text('optCommandChange');
    change.addEventListener('click', () => recordCommand(name));
    reset.hidden = false;
    reset.addEventListener('click', async () => {
      await chrome.commands.reset(name);
      showCommands();
    });
  } else if (hasShortcutsPage) {
    change.textContent = text('optCommandChange');
    change.addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));
  } else {
    change.hidden = true;
    note.textContent = text('optCommandFixed');
  }
}

showCommands();
window.addEventListener('focus', showCommands); // back from the browser's own shortcuts page

// --- backup --------------------------------------------------------------------

$('export').addEventListener('click', () => {
  const file = { app: 'forward-tree', version: 1, settings };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2) + '\n'], { type: 'application/json' }));
  link.download = 'forward-tree-settings.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

$('import').addEventListener('click', () => $('import-file').click());

$('import-file').addEventListener('change', async (e) => {
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data?.app !== 'forward-tree' || typeof data.settings !== 'object') throw new Error('not ours');
    await change(data.settings, text('optImported'));
  } catch {
    say(text('optImportFailed'));
  }
});

$('reset').addEventListener('click', () => change(DEFAULTS));
