// Small things the popup and the options page both need.

import { ASKS_FOR_SUPPORT } from './edition.js';

export const SPONSOR_URL = 'https://github.com/sponsors/1vcian';
export const COFFEE_URL = 'https://buymeacoffee.com/1vcian';
export const SOURCE_URL = 'https://github.com/1vcian/ForwardTree';

/** Point the support links at their pages. An edition that does not ask for support has none: see edition.js. */
export function support() {
  if (!ASKS_FOR_SUPPORT) return document.querySelectorAll('[data-support]').forEach((node) => node.remove());
  document.getElementById('sponsor').href = SPONSOR_URL;
  document.getElementById('coffee').href = COFFEE_URL;
}

export const text = (name, ...values) => chrome.i18n.getMessage(name, values.map(String)) || name;

/** Fill in the translated texts: data-text sets the content, data-title the tooltip. */
export function localize(root = document) {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  for (const node of root.querySelectorAll('[data-text]')) node.textContent = text(node.dataset.text);
  for (const node of root.querySelectorAll('[data-title]')) {
    node.title = text(node.dataset.title);
    node.setAttribute('aria-label', node.title);
  }
}

/** Apply the theme, accent colour and density from the settings to this page. */
export function applyLook(settings) {
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.dataset.density = settings.density;
  root.style.setProperty('--accent', settings.accent);
  root.style.setProperty('--on-accent', luminance(settings.accent) > 0.4 ? '#000000' : '#ffffff');
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const KEY_LABELS = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ' ': 'Space' };

/** How a stored popup key is shown to the user. */
export const keyLabel = (key) => KEY_LABELS[key] ?? (key.length === 1 ? key.toUpperCase() : key);
