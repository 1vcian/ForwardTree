// The model to try on the site: a browser with a search and the pages under
// it, three levels deep, and the tree the extension would keep for it. Every
// page opened from another is a branch of it, and going back cuts nothing off.
//
// The window of the Safari app has the same model with fewer pages, in its own
// words and in two languages (safari/Resources/Script.js): what changes in how
// one works belongs in the other.

'use strict';

// A block, so that none of these names lands on `window`.
{
  const HINTS = {
    open: 'Open one of the results.',
    back: 'Now go back, with the arrow on the left.',
    another: 'Open a different result.',
    press: 'Your browser would remember only the last one. Press the arrow with the number.',
    pick: 'Choose where to go.',
    done: 'That is all it does. Go deeper if you like: the tree keeps every page you open.',
  };

  /** The sites: each has an icon of its own colour (.site-… in site.css). */
  const SITES = { search: 'Search', trails: 'Alpine Trails', journal: 'Mountain Journal', rail: 'Slow Rail', weather: 'Mountain Weather' };

  /** Each page: its site, its title, and the pages it links to. */
  const PAGES = {
    search: ['search', 'day hikes in the Dolomites', ['loop', 'ten', 'train', 'weather']],

    loop: ['trails', 'Tre Cime loop: route and timing', ['map', 'hut', 'season']],
    map: ['trails', 'Tre Cime loop: map and GPX', ['parking', 'lakes']],
    parking: ['trails', 'Parking at Rifugio Auronzo', []],
    lakes: ['trails', 'A longer way round, by the lakes', []],
    hut: ['trails', 'Rifugio Locatelli: lunch with a view', []],
    season: ['trails', 'When the trail is free of snow', []],

    ten: ['journal', 'Ten day hikes for every level', ['seceda', 'sorapis', 'torri']],
    seceda: ['journal', 'Seceda: the ridge in every photo', ['cable']],
    cable: ['journal', 'The cable car from Ortisei', []],
    sorapis: ['journal', 'Lago di Sorapis: go early', ['croci']],
    croci: ['journal', 'The path from Passo Tre Croci', []],
    torri: ['journal', 'Cinque Torri: an easy loop', []],

    train: ['rail', 'Reaching the Dolomites by train', ['night', 'bus']],
    night: ['rail', 'Night trains to Bolzano', []],
    bus: ['rail', 'Buses from Dobbiaco to the trails', ['times']],
    times: ['rail', 'Summer timetable', []],

    weather: ['weather', 'Dolomites: the next five days', ['storms', 'webcams']],
    storms: ['weather', 'Afternoon storms: when to turn back', []],
    webcams: ['weather', 'Webcams above 2000 m', []],
  };

  const $ = (id) => document.getElementById(id);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  let demo;
  const here = () => demo.pages[demo.at];
  /** The pages opened from this one, in the order they were last opened. */
  const ahead = (page) => page.next.map((id) => demo.pages[id]).sort((a, b) => a.time - b.time);
  const title = (page) => PAGES[page.name][1];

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
    visit(page);
  }

  /** Go to a page as its newest visit: branches are listed in the order they were last opened. */
  function visit(page) {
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
    visit(demo.pages[id]);
    $('demo-forward').focus();
  }

  /** Where the visitor is in the walk: the name of the hint to show. */
  function step() {
    if (demo.open) return 'pick';
    if (demo.done) return 'done';
    if (here().next.length > 1) return 'press';
    if (here().from !== null) return 'back';
    return here().next.length ? 'another' : 'open';
  }

  /** What each step asks to press, where it is one thing. */
  const CUES = { open: '.link', another: '.link:not(.seen)', back: '#demo-back', press: '#demo-forward' };

  const favicon = (name) => el('span', `favicon site-${PAGES[name][0]}`);

  /** A line of the tree: the page you are on, or one to go to. */
  function row(page, tag) {
    const line = el(tag, tag === 'button' ? 'row' : 'row here');
    const time = el('time', '', new Date(page.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    line.append(favicon(page.name), el('span', 'name', title(page)), time);
    if (tag === 'button') {
      line.type = 'button';
      line.addEventListener('click', () => pick(page.id));
    } else {
      line.title = 'You are here';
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

  /** What the page shows: the search with its results, or a title and the links it has. */
  function contents(page) {
    const [site, heading, to] = PAGES[page.name];
    const links = to.map((name) => {
      const link = el('button', 'link');
      link.type = 'button';
      link.classList.toggle('seen', page.next.some((id) => demo.pages[id].name === name));
      link.append(favicon(name), el('span', 'site', SITES[PAGES[name][0]]), el('span', 'title', PAGES[name][1]));
      link.addEventListener('click', () => follow(name));
      return link;
    });
    if (page.name === 'search') return [el('p', 'query', heading), ...links];
    return [el('p', 'site', SITES[site]), el('h3', '', heading), el('div', 'lines'), ...links];
  }

  function draw() {
    const page = here();
    const next = ahead(page);

    $('demo-back').disabled = page.from === null;
    $('demo-forward').classList.toggle('dim', !next.length);
    $('demo-forward').setAttribute('aria-expanded', String(demo.open));
    $('demo-badge').hidden = next.length < 2;
    $('demo-badge').textContent = next.length;

    $('demo-favicon').className = `favicon site-${PAGES[page.name][0]}`;
    $('demo-address').textContent = title(page);
    $('demo-page').replaceChildren(...contents(page));

    $('demo-popup').hidden = !demo.open;
    $('demo-popup').replaceChildren(...(demo.open ? [row(page, 'div'), branch(next)] : []));

    const now = step();
    $('demo-hint').textContent = HINTS[now];
    $('demo-restart').hidden = demo.pages.length === 1;

    // The next thing to press is marked (.cue in site.css). This is the site's
    // own: on a page with much else to read, it is what says the model works.
    for (const cue of $('try').querySelectorAll('.cue')) cue.classList.remove('cue');
    if (CUES[now]) $('try').querySelector(CUES[now]).classList.add('cue');
  }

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
  $('try').hidden = false; // the page keeps it out of sight until this script has run
}
