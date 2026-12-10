// The user's settings: what exists, the defaults, and how they are stored.
// Read by the popup, edited by the options page.

export const DEFAULTS = Object.freeze({
  theme: 'system', // system | light | dark
  accent: '#1a9c5b',
  layout: 'tree', // tree | list
  density: 'comfortable', // comfortable | compact
  icons: true,
  time: true,
  seconds: true, // show the visit time to the second
  address: false,
  sort: 'oldest', // oldest | newest | title
  depth: 'all', // all | next (only the pages one step ahead)
  // Keys inside the popup, as KeyboardEvent.key (letters in lower case).
  // Enter always opens the selected page and Esc always closes the popup.
  keys: Object.freeze({ down: 'ArrowDown', up: 'ArrowUp', open: 'ArrowRight', tab: 't' }),
});

export const CHOICES = Object.freeze({
  theme: ['system', 'light', 'dark'],
  layout: ['tree', 'list'],
  density: ['comfortable', 'compact'],
  sort: ['oldest', 'newest', 'title'],
  depth: ['all', 'next'],
});

/** Keys that keep their fixed meaning in the popup and cannot be reassigned. */
export const RESERVED_KEYS = ['Enter', 'Escape', 'Tab', 'Shift', 'Control', 'Alt', 'Meta'];

/** The name we store for a pressed key. */
export const keyName = (event) => (event.key.length === 1 ? event.key.toLowerCase() : event.key);

/**
 * Whatever was stored or imported, made safe to use: unknown settings are
 * dropped and invalid values are replaced by the default.
 */
export function clean(raw) {
  const given = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const [name, fallback] of Object.entries(DEFAULTS)) {
    const value = given[name];
    if (name === 'keys') out.keys = cleanKeys(value);
    else if (name === 'accent') out.accent = /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
    else if (CHOICES[name]) out[name] = CHOICES[name].includes(value) ? value : fallback;
    else out[name] = typeof value === 'boolean' ? value : fallback;
  }
  return out;
}

function cleanKeys(given) {
  const keys = {};
  for (const action of Object.keys(DEFAULTS.keys)) {
    const key = given?.[action];
    const valid = typeof key === 'string' && key.length > 0 && key.length <= 20 && !RESERVED_KEYS.includes(key);
    if (!valid) return { ...DEFAULTS.keys };
    keys[action] = key;
  }
  // Two actions on one key cannot both work.
  return new Set(Object.values(keys)).size === Object.keys(keys).length ? keys : { ...DEFAULTS.keys };
}

// Synced with the browser profile where the browser offers it.
const area = () => chrome.storage.sync ?? chrome.storage.local;

export async function load() {
  const stored = await area()
    .get('settings')
    .catch(() => ({}));
  return clean(stored.settings);
}

export async function save(settings) {
  const cleaned = clean(settings);
  await area().set({ settings: cleaned });
  return cleaned;
}

/** Call `listener` with the new settings whenever they change, here or on another device. */
export function watch(listener) {
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.settings) listener(clean(changes.settings.newValue));
  });
}
