// The window of the Safari app: how to turn the extension on, and a small
// working model of it to try before that.
//
// The app (ViewController.swift) calls app.show() with what it knows:
//
//   { platform: 'mac' | 'iphone' | 'ipad', enabled: true | false, version: '1.0.0' }
//
// `enabled` is left out while Safari has not answered. Opened in a browser,
// the page reads the same from its address, so it can be seen without Xcode:
//
//   Main.html?platform=mac&enabled=false&lang=it

'use strict';

// --- the words ---------------------------------------------------------------------

const TEXTS = {
  en: {
    tagline: 'A Forward button that remembers every branch.',
    setup: 'Turn it on in Safari',
    setupOn: 'Forward Tree is on',
    stateOn: 'On in Safari',
    stateOff: 'Off in Safari',
    stepsMac: [
      "Open Safari's settings on the **Extensions** tab.",
      'Tick **Forward Tree** in the list.',
      "Click its arrow in Safari's toolbar and choose **Always Allow on Every Website**: it follows each tab wherever you browse.",
    ],
    stepsPhone: [
      'Open **Settings**, then **Apps**, **Safari**, **Extensions**.',
      'Turn on **Forward Tree**.',
      'Under Permissions, choose **Allow** for all websites: it follows each tab wherever you browse.',
    ],
    openMac: 'Open Safari Settings',
    openPhone: 'Open Safari Extensions',
    settingsFailed: 'The settings did not open from here: open them by hand, as in step 1.',
    whereMac: "The arrow sits in Safari's toolbar. If it is missing, choose View > Customize Toolbar and drag it in.",
    whereIphone: 'In Safari, the arrow is in the menu next to the address (the ⋯ button): open it, then choose Forward Tree.',
    whereIpad: "In Safari, the arrow is in the toolbar, next to the address.",
    keyboard: 'Keyboard',
    keyForward: 'Forward, or open the tree',
    keyBack: 'Back to the page this one was opened from',
    demoTitle: 'Try it here',
    demoIntro: 'Safari keeps one way forward: go back, open another link, and the first one is gone. Forward Tree keeps them all.',
    back: 'Back',
    forward: 'Forward Tree',
    here: 'You are here',
    hintOpen: 'Open one of the results.',
    hintBack: 'Now go back, with the arrow on the left.',
    hintAnother: 'Open a different result.',
    hintPress: 'Safari would remember only the last one. Press the arrow with the number.',
    hintPick: 'Choose where to go.',
    hintDone: "That is all it does. In Safari, the same arrow sits in the toolbar.",
    restart: 'Start over',
    privacy: 'Nothing leaves your device: no servers, no accounts, no statistics.',
    privacyLink: 'Privacy policy',
    source: 'Source code',
    version: 'Version $1',
    query: 'day hikes in the Dolomites',
    pages: {
      search: ['Search', 'day hikes in the Dolomites'],
      loop: ['Alpine Trails', 'Tre Cime loop: route and timing'],
      map: ['Alpine Trails', 'Tre Cime loop: map and GPX'],
      ten: ['Mountain Journal', 'Ten day hikes for every level'],
      train: ['Slow Rail', 'Reaching the Dolomites by train'],
    },
  },
  it: {
    tagline: 'Un pulsante Avanti che ricorda ogni ramo.',
    setup: 'Attivala in Safari',
    setupOn: 'Forward Tree è attiva',
    stateOn: 'Attiva in Safari',
    stateOff: 'Non attiva in Safari',
    stepsMac: [
      'Apri le impostazioni di Safari, pannello **Estensioni**.',
      "Spunta **Forward Tree** nell'elenco.",
      'Clicca la sua freccia nella barra di Safari e scegli **Consenti sempre su ogni sito web**: segue ogni pannello ovunque navighi.',
    ],
    stepsPhone: [
      'Apri **Impostazioni**, poi **App**, **Safari**, **Estensioni**.',
      'Attiva **Forward Tree**.',
      'In Autorizzazioni scegli **Consenti** per tutti i siti web: segue ogni pannello ovunque navighi.',
    ],
    openMac: 'Apri le impostazioni di Safari',
    openPhone: 'Apri le estensioni di Safari',
    settingsFailed: 'Le impostazioni non si sono aperte da qui: aprile a mano, come al punto 1.',
    whereMac: 'La freccia è nella barra di Safari. Se manca, scegli Vista > Personalizza barra strumenti e trascinala dentro.',
    whereIphone: "In Safari la freccia è nel menu accanto all'indirizzo (il pulsante ⋯): aprilo, poi scegli Forward Tree.",
    whereIpad: "In Safari la freccia è nella barra, accanto all'indirizzo.",
    keyboard: 'Tastiera',
    keyForward: "Avanti, o apri l'albero",
    keyBack: 'Indietro, alla pagina da cui questa è stata aperta',
    demoTitle: 'Provala qui',
    demoIntro: 'Safari ricorda una sola strada in avanti: torni indietro, apri un altro link, e la prima è persa. Forward Tree le conserva tutte.',
    back: 'Indietro',
    forward: 'Forward Tree',
    here: 'Sei qui',
    hintOpen: 'Apri uno dei risultati.',
    hintBack: 'Ora torna indietro, con la freccia a sinistra.',
    hintAnother: 'Apri un altro risultato.',
    hintPress: "Safari ricorderebbe solo l'ultimo. Premi la freccia con il numero.",
    hintPick: 'Scegli dove andare.',
    hintDone: 'Fa solo questo. In Safari la stessa freccia è nella barra.',
    restart: 'Ricomincia',
    privacy: 'Niente esce dal dispositivo: nessun server, nessun account, nessuna statistica.',
    privacyLink: 'Privacy',
    source: 'Codice sorgente',
    version: 'Versione $1',
    query: 'escursioni di un giorno nelle Dolomiti',
    pages: {
      search: ['Ricerca', 'escursioni di un giorno nelle Dolomiti'],
      loop: ['Alpine Trails', 'Giro delle Tre Cime: percorso e tempi'],
      map: ['Alpine Trails', 'Giro delle Tre Cime: mappa e GPX'],
      ten: ['Mountain Journal', 'Dieci escursioni per ogni livello'],
      train: ['Slow Rail', 'Raggiungere le Dolomiti in treno'],
    },
  },
};

const asked = new URLSearchParams(location.search);
const language = (asked.get('lang') ?? navigator.language).slice(0, 2);
const t = TEXTS[language] ?? TEXTS.en;
document.documentElement.lang = TEXTS[language] ? language : 'en';

const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Text with **bold** parts, as nodes. */
function rich(text) {
  return text.split('**').map((part, i) => (i % 2 ? el('strong', '', part) : part));
}

for (const node of document.querySelectorAll('[data-text]')) node.textContent = t[node.dataset.text];

// --- turning it on -----------------------------------------------------------------

const native = window.webkit?.messageHandlers?.controller;

const app = {
  show({ platform, enabled, version }) {
    const mac = platform === 'mac';
    document.body.dataset.platform = platform;

    $('setup-title').textContent = enabled ? t.setupOn : t.setup;
    $('state').hidden = typeof enabled !== 'boolean';
    $('state').textContent = enabled ? t.stateOn : t.stateOff;
    $('state').classList.toggle('on', enabled === true);

    $('steps').replaceChildren(...(mac ? t.stepsMac : t.stepsPhone).map((step) => {
      const item = el('li');
      item.append(...rich(step));
      return item;
    }));
    $('open-settings').textContent = mac ? t.openMac : t.openPhone;
    $('open-settings').classList.toggle('quiet', enabled === true);
    $('where').textContent = { mac: t.whereMac, ipad: t.whereIpad }[platform] ?? t.whereIphone;
    $('version').textContent = version ? t.version.replace('$1', version) : '';
  },

  settingsDidNotOpen() {
    $('settings-failed').hidden = false;
  },
};
window.app = app;

$('open-settings').addEventListener('click', () => {
  $('settings-failed').hidden = true;
  if (native) native.postMessage('open-settings');
  else app.settingsDidNotOpen();
});

// --- the model to try --------------------------------------------------------------
//
// A browser with five pages and the tree the extension would keep for it: every
// page opened from another is a branch of it, and going back cuts nothing off.
//
// The site has the same model with more pages, in its own words
// (site/demo.js): what changes in how one works belongs in the other.

const LINKS = { search: ['loop', 'ten', 'train'], loop: ['map'], map: [], ten: [], train: [] };
const SITE = { search: 'search', loop: 'trails', map: 'trails', ten: 'journal', train: 'rail' };

let demo;
const here = () => demo.pages[demo.at];
/** The pages opened from this one, in the order they were last opened. */
const ahead = (page) => page.next.map((id) => demo.pages[id]).sort((a, b) => a.time - b.time);
const title = (page) => t.pages[page.name][1];

function restart() {
  const now = Date.now();
  demo = { pages: [{ id: 0, name: 'search', from: null, next: [], time: now }], at: 0, open: false, done: false, latest: now };
  draw();
}

function go(id) {
  demo.at = id;
  demo.open = false;
  draw();
}

/** Follow a link: a page already opened from here is the same branch again. */
function follow(name) {
  let page = ahead(here()).find((next) => next.name === name);
  if (!page) {
    page = { id: demo.pages.length, name, from: demo.at, next: [], time: 0 };
    demo.pages.push(page);
    here().next.push(page.id);
  }
  open(page);
}

/** Go to a page as its newest visit: branches are listed in the order they were last opened. */
function open(page) {
  page.time = Math.max(Date.now(), demo.latest + 1); // strictly later than the one before, however fast the clicks
  demo.latest = page.time;
  go(page.id);
}

function back() {
  if (here().from !== null) go(here().from);
}

/** The button: nothing ahead, nothing happens; one page, go there; more, show them. */
function forward() {
  const next = ahead(here());
  if (next.length === 1) return go(next[0].id);
  demo.open = next.length > 1 && !demo.open;
  draw();
  if (demo.open) $('demo-popup').querySelector('button').focus();
}

function pick(id) {
  demo.done = true;
  open(demo.pages[id]);
  $('demo-forward').focus();
}

function hint() {
  if (demo.open) return t.hintPick;
  if (demo.done) return t.hintDone;
  if (here().next.length > 1) return t.hintPress;
  if (here().from !== null) return t.hintBack;
  return here().next.length ? t.hintAnother : t.hintOpen;
}

const favicon = (page) => el('span', `favicon site-${SITE[page.name]}`);

function row(page, tag) {
  const line = el(tag, tag === 'button' ? 'row' : 'row here');
  const time = el('time', '', new Date(page.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  line.append(favicon(page), el('span', 'name', title(page)), time);
  if (tag === 'button') {
    line.type = 'button';
    line.addEventListener('click', () => pick(page.id));
  } else {
    line.title = t.here;
  }
  return line;
}

function branch(pages) {
  const list = el('ul');
  for (const page of pages) {
    const item = el('li');
    item.append(row(page, 'button'));
    if (page.next.length) item.append(branch(ahead(page)));
    list.append(item);
  }
  return list;
}

function content(page) {
  const [site, heading] = t.pages[page.name];
  const links = LINKS[page.name].map((name) => {
    const link = el('button', 'link');
    link.type = 'button';
    link.dataset.page = name;
    const seen = page.next.some((id) => demo.pages[id].name === name);
    link.classList.toggle('seen', seen);
    link.append(favicon({ name }), el('span', 'site', t.pages[name][0]), el('span', 'title', t.pages[name][1]));
    link.addEventListener('click', () => follow(name));
    return link;
  });
  if (page.name === 'search') return [el('p', 'query', t.query), ...links];
  return [el('p', 'site', site), el('h3', '', heading), el('div', 'lines'), ...links];
}

function draw() {
  const page = here();
  const next = ahead(page);

  $('demo-back').disabled = page.from === null;
  $('demo-forward').classList.toggle('dim', !next.length);
  $('demo-forward').setAttribute('aria-expanded', String(demo.open));
  $('demo-badge').hidden = next.length < 2;
  $('demo-badge').textContent = next.length;

  $('demo-favicon').className = `favicon site-${SITE[page.name]}`;
  $('demo-address').textContent = title(page);
  $('demo-page').replaceChildren(...content(page));

  $('demo-popup').hidden = !demo.open;
  $('demo-popup').replaceChildren(...(demo.open ? [row(page, 'div'), branch(next)] : []));

  $('demo-hint').textContent = hint();
  $('demo-restart').hidden = demo.pages.length === 1;
}

$('demo-back').setAttribute('aria-label', t.back);
$('demo-back').title = t.back;
$('demo-forward').setAttribute('aria-label', t.forward);
$('demo-forward').title = t.forward;
$('demo-back').addEventListener('click', back);
$('demo-forward').addEventListener('click', forward);
$('demo-restart').addEventListener('click', restart);

// Escape, or a click anywhere else, closes the tree.
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !demo.open) return;
  demo.open = false;
  draw();
  $('demo-forward').focus();
});
document.addEventListener('click', (event) => {
  if (!demo.open || event.target.closest('#demo-popup, #demo-forward')) return;
  demo.open = false;
  draw();
});

restart();
app.show({
  platform: asked.get('platform') ?? (/iPad/.test(navigator.userAgent) ? 'ipad' : /iPhone/.test(navigator.userAgent) ? 'iphone' : 'mac'),
  enabled: asked.has('enabled') ? asked.get('enabled') === 'true' : undefined,
  version: asked.get('version') ?? '',
});
