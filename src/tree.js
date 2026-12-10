// The history tree of one tab. Plain data and plain functions: nothing here
// touches chrome.*, so the same file runs in the background script and in tests.
//
// A state holds two views of the same pages:
//   n     every page we saw, as a tree: a page's parent is the page it was
//         opened from. The browser forgets a branch when you go back and click
//         something else; the tree does not.
//   hist  the browser's own back/forward list for the tab, as far as we know
//         it: the pages in order, with `pos` pointing at the one on screen and
//         `keys` holding the browser's key for each entry. It tells us when the
//         browser's real Back and Forward can be used instead of loading a page again.

const PENDING_MS = 10_000; // how long a navigation we started may take to commit
const HIST_MAX = 100; // browsers keep about 50 entries per tab; past this they are surely gone
const NODE_MAX = 300; // per tab

export const create = () => ({ n: {}, seq: 1, hist: [], keys: [], pos: -1, jump: null, fwd: 0 });

export const current = (st) => st.n[st.hist[st.pos]] ?? null;

/** The page the browser's own Forward button would open, if we know it. */
export const next = (st) => st.hist[st.pos + 1] ?? null;

/** The page the current one was opened from. */
export const parent = (st) => st.n[current(st)?.p] ?? null;

/** Would the browser's own Back button open the current page's parent? */
export const backIsParent = (st) => {
  const up = parent(st);
  return !up || st.hist[st.pos - 1] === up.id;
};

const byTime = (st, ids) => ids.map((id) => st.n[id]).sort((a, b) => a.t - b.t || a.id - b.id);

/** The pages one step forward from the current one, oldest visit first. */
export const options = (st) => {
  const cur = current(st);
  return cur ? byTime(st, cur.c) : [];
};

/** Everything that grows from the current page, nested, for the popup. */
export function view(st) {
  const cur = current(st);
  if (!cur) return null;
  const show = ({ id, url, title, icon, t, c }) => ({ id, url, title, icon, t, c: byTime(st, c).map(show) });
  return { ...show(cur), next: next(st) };
}

/** Is `id` somewhere in the tree that grows from the current page? */
export function ahead(st, id) {
  const cur = current(st);
  for (let node = st.n[id]; cur && node && node.p != null; node = st.n[node.p]) {
    if (node.p === cur.id) return true;
  }
  return false;
}

/** Record the tab's title and favicon on the current page. Returns true if anything changed. */
export function describe(st, { url, title = '', favIconUrl = '' }) {
  const cur = current(st);
  if (!cur || cur.url !== url) return false;
  const icon = favIconUrl.length < 2048 ? favIconUrl : ''; // skip huge data: icons
  if (cur.title === title && cur.icon === icon) return false;
  cur.title = title;
  cur.icon = icon;
  return true;
}

/**
 * Note that we are about to load `id`, a page already in the tree, so that
 * apply() moves to it instead of adding a page. With `replace` the load takes
 * the place of the current entry in the browser's list instead of following it.
 */
export function expect(st, id, time, replace = false) {
  st.jump = { id, url: st.n[id].url, t: time, replace };
}

/**
 * Record one committed navigation of the tab's main frame.
 *
 * ev = {
 *   url, time,
 *   sameDoc   pushState / replaceState / #fragment: the document did not change
 *   back      the browser flagged it as a back/forward move
 *   reload    the browser flagged it as a reload
 *   redirect  'server' | 'client' | null
 *   key       the page's Navigation API key for its history entry: unique per
 *             entry and stable across back/forward. Missing on pages an
 *             extension cannot read (chrome://, the Web Store, ...)
 *   type      how the document was reached, as the page reports it:
 *             'push' | 'replace' | 'reload' | 'traverse'. Null for sameDoc.
 *   keys, index   the page's own list of entry keys and its place in it
 * }
 */
export function apply(st, ev) {
  const cur = current(st);
  if (!cur) {
    const root = add(st, null, ev);
    st.hist = [root.id];
    st.keys = [ev.key ?? null];
    st.pos = 0;
    return;
  }

  // A page that reports its own move says what kind of move it was. If the
  // entry it names does not fit that, its list did not follow the move (Safari,
  // after history.pushState): the key is of another entry, and is left out.
  if (ev.sameDoc && ev.type && !fits(st, ev)) ev = { ...ev, key: null, keys: null, index: -1 };

  const traverse = ev.back || ev.type === 'traverse';
  const fresh = (t) => t > 0 && ev.time - t < PENDING_MS;

  // Did we cause this navigation ourselves?
  const wentForward = traverse && fresh(st.fwd);
  const ours = !traverse && fresh(st.jump?.t) && (!ev.sameDoc || ev.url === st.jump.url) ? st.jump : null;
  if (traverse || !fresh(st.fwd)) st.fwd = 0;
  if (ours || !ev.sameDoc || !fresh(st.jump?.t)) st.jump = null;

  // A page of the tree that we loaded again: it takes the place of the current
  // entry, or becomes a new entry after it.
  const jump = st.n[ours?.id];
  if (jump && ours.replace) {
    st.hist[st.pos] = jump.id;
    st.keys[st.pos] = ev.key ?? null;
    return touch(jump, ev);
  }

  // An entry we already know: either the one on screen (reload, replaceState,
  // same-origin redirect) or one reached with back/forward.
  const known = ev.key ? st.keys.indexOf(ev.key) : -1;
  if (known >= 0) return land(st, known, ev);

  if (traverse) return rejoin(st, ev, wentForward ? 1 : -1);
  if (!jump && replaces(st, ev)) {
    if (ev.key) st.keys[st.pos] = ev.key;
    return touch(cur, ev);
  }

  // A new entry. Opening the same link twice is still one branch, not two.
  const again = cur.c.map((id) => st.n[id]).find((node) => node.url === ev.url);
  enter(st, jump ?? again ?? add(st, cur.id, ev), ev);
}

/**
 * Does the entry a page names fit the kind of move it reports? A push makes a
 * new one, a replace keeps the current one, a traverse lands on one we know
 * (the current one too: a page brought back from the browser's cache reports a
 * move that the browser has already told us about).
 */
function fits(st, ev) {
  const at = ev.key ? st.keys.indexOf(ev.key) : -1;
  if (ev.type === 'push') return Boolean(ev.key) && at < 0;
  if (ev.type === 'replace') return at === st.pos;
  return at >= 0;
}

// --- moves -----------------------------------------------------------------

function add(st, parentId, ev) {
  const node = { id: st.seq++, p: parentId, c: [], url: ev.url, title: '', icon: '', t: ev.time };
  st.n[node.id] = node;
  if (parentId != null) st.n[parentId].c.push(node.id);
  return node;
}

function touch(node, ev) {
  if (node.url !== ev.url) {
    node.url = ev.url;
    node.title = '';
  }
  node.t = ev.time;
}

function land(st, index, ev) {
  st.pos = index;
  if (ev.key) st.keys[index] = ev.key;
  touch(st.n[st.hist[index]], ev);
}

/** A new entry in the browser's list: everything that was ahead of us is dropped from it (not from the tree). */
function enter(st, node, ev) {
  st.hist.length = st.keys.length = st.pos + 1;
  st.hist.push(node.id);
  st.keys.push(ev.key ?? null);
  if (st.hist.length > HIST_MAX) {
    st.hist.shift();
    st.keys.shift();
  }
  st.pos = st.hist.length - 1;
  touch(node, ev);
  prune(st);
}

/** Without a key from the page we can only guess whether the browser replaced the current entry. */
function replaces(st, ev) {
  const cur = current(st);
  if (ev.type) return ev.type !== 'push';
  if (ev.reload) return true;
  if (ev.sameDoc) return !(ev.key && st.keys[st.pos]) && ev.url === cur.url;
  return ev.redirect === 'client' && ev.time - cur.t < 1000;
}

/** A back/forward move to an entry whose key we do not know. */
function rejoin(st, ev, dir) {
  // The page lists its neighbouring entries: if the one we just left is among
  // them, the direction is certain. Otherwise `dir` is our best guess.
  const left = st.keys[st.pos];
  const was = left && ev.keys ? ev.keys.indexOf(left) : -1;
  const sure = was >= 0 && ev.index >= 0 && was !== ev.index;
  if (sure) dir = ev.index > was ? 1 : -1;

  // 1. An entry with this URL that has no key yet: the nearest one, preferring `dir`.
  let best = -1;
  let cost = Infinity;
  st.hist.forEach((id, i) => {
    const step = i - st.pos;
    const wrongWay = Math.sign(step) !== dir;
    if (!step || st.n[id].url !== ev.url || (st.keys[i] && ev.key) || (sure && wrongWay)) return;
    const c = Math.abs(step) + (wrongWay ? 0.5 : 0);
    if (c < cost) [best, cost] = [i, c];
  });
  if (best >= 0) return land(st, best, ev);

  // 2. The neighbouring entry, which the server now redirects somewhere else.
  if (ev.redirect === 'server' && st.hist[st.pos + dir] != null) return land(st, st.pos + dir, ev);

  // 3. An entry we never saw: it is older than our tracking, or we missed it.
  insert(st, ev, dir);
}

/** Slot an unknown entry into the browser's list right before or after the current page. */
function insert(st, ev, dir) {
  const here = current(st);
  let node;
  if (dir > 0) {
    node = add(st, here.id, ev);
    const after = st.n[st.hist[st.pos + 1]];
    if (after?.p === here.id) move(st, after, node.id);
    st.pos++;
  } else {
    const before = st.hist[st.pos - 1] ?? null;
    node = add(st, before, ev);
    if (here.p === before) move(st, here, node.id);
  }
  st.hist.splice(st.pos, 0, node.id);
  st.keys.splice(st.pos, 0, ev.key ?? null);
  prune(st);
}

function move(st, node, parentId) {
  const old = st.n[node.p];
  if (old) old.c = old.c.filter((id) => id !== node.id);
  node.p = parentId;
  st.n[parentId].c.push(node.id);
}

/** Keep a tab's tree bounded: forget the oldest pages that are neither on the browser's list nor holding a branch together. */
function prune(st) {
  const kept = new Set(st.hist);
  for (let extra = Object.keys(st.n).length - NODE_MAX; extra > 0; extra--) {
    let oldest = null;
    for (const node of Object.values(st.n)) {
      const inner = node.c.length > 0 && node.p != null;
      if (kept.has(node.id) || inner) continue;
      if (!oldest || node.t < oldest.t) oldest = node;
    }
    if (!oldest) return;
    const up = st.n[oldest.p];
    if (up) up.c = up.c.filter((id) => id !== oldest.id);
    for (const id of oldest.c) st.n[id].p = null;
    delete st.n[oldest.id];
  }
}
