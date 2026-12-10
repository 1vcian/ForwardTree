// Unit tests for the tree itself: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as tree from '../src/tree.js';

// A tab to browse in. Each call is one committed navigation, one second apart.
function tab() {
  const st = tree.create();
  let time = 1_000_000;
  const event = (url, more) => ({ url, time: (time += 1000), sameDoc: false, back: false, reload: false, redirect: null, ...more });
  return {
    st,
    wait: (ms) => (time += ms),
    now: () => time,
    open: (url, key, more) => tree.apply(st, event(url, { key, type: key ? 'push' : null, ...more })),
    back: (url, key, more) => tree.apply(st, event(url, { key, back: true, type: key ? 'traverse' : null, ...more })),
    push: (url, key) => tree.apply(st, event(url, { key, sameDoc: true })),
    // A move inside a page that the page itself reported, with the kind of move (Safari).
    moved: (url, how, key) => tree.apply(st, event(url, { key, sameDoc: true, type: how, back: how === 'traverse' })),
  };
}

const here = (st) => tree.current(st).url;
const ahead = (st) => tree.options(st).map((n) => n.url);
const list = (st) => st.hist.map((id) => st.n[id].url);
const count = (st) => Object.keys(st.n).length;

test('the first page is the root', () => {
  const { st, open } = tab();
  open('/search', 'k1');
  assert.equal(here(st), '/search');
  assert.deepEqual(ahead(st), []);
  assert.equal(tree.next(st), null);
});

test('going back and opening another link makes a second branch', () => {
  const { st, open, back } = tab();
  open('/search', 'k1');
  open('/one', 'k2');
  back('/search', 'k1');
  assert.deepEqual(ahead(st), ['/one']);
  assert.equal(st.n[tree.next(st)].url, '/one');

  open('/two', 'k3');
  back('/search', 'k1');
  assert.deepEqual(ahead(st), ['/one', '/two'], 'both branches, oldest visit first');
  assert.deepEqual(list(st), ['/search', '/two'], 'Chrome only kept the last one');
  assert.equal(st.n[tree.next(st)].url, '/two');
});

test('branches are ordered by the time of the last visit', () => {
  const { st, open, back } = tab();
  open('/search', 'k1');
  open('/one', 'k2');
  back('/search', 'k1');
  open('/two', 'k3');
  back('/search', 'k1');
  open('/one', 'k4'); // the first link again
  back('/search', 'k1');
  assert.deepEqual(ahead(st), ['/two', '/one']);
  assert.equal(count(st), 3, 'the same link twice is one branch');
});

test('a page we loaded from the tree is the same page, not a new one', () => {
  const { st, open, back, now } = tab();
  open('/search', 'k1');
  open('/one', 'k2');
  open('/one/deeper', 'k3');
  back('/one', 'k2');
  back('/search', 'k1');
  open('/two', 'k4');
  back('/search', 'k1');

  const deeper = Object.values(st.n).find((n) => n.url === '/one/deeper');
  assert.ok(tree.ahead(st, deeper.id));
  tree.expect(st, deeper.id, now());
  open('/one/deeper', 'k5');
  assert.equal(tree.current(st), deeper);
  assert.equal(count(st), 4);
  assert.deepEqual(list(st), ['/search', '/one/deeper']);
  assert.equal(st.jump, null);

  back('/search', 'k1'); // Chrome's Back skips /one: it is not on Chrome's list
  assert.deepEqual(ahead(st), ['/one', '/two']);
  assert.ok(!tree.ahead(st, tree.current(st).id), 'the current page is not ahead of itself');
});

test('Back goes to the page this one was opened from', () => {
  const { st, open, back, now } = tab();
  open('/search', 'k1');
  open('/one', 'k2');
  assert.ok(tree.backIsParent(st), "after a normal click the browser's Back is the right one");
  open('/one/deeper', 'k3');
  back('/one', 'k2');
  back('/search', 'k1');
  assert.ok(tree.backIsParent(st), 'nothing behind the first page: leave it to the browser');
  open('/two', 'k4');
  back('/search', 'k1');

  // Pick the deeper page straight from the tree: the browser's list is now search -> deeper.
  const deeper = Object.values(st.n).find((n) => n.url === '/one/deeper');
  tree.expect(st, deeper.id, now());
  open('/one/deeper', 'k5');
  assert.equal(tree.parent(st).url, '/one');
  assert.ok(!tree.backIsParent(st), "the browser's Back would return to the search");

  // Our Back loads the parent in place of the current entry.
  tree.expect(st, tree.parent(st).id, now(), true);
  open('/one', 'k5', { type: 'replace' });
  assert.equal(here(st), '/one');
  assert.deepEqual(list(st), ['/search', '/one']);
  assert.deepEqual(ahead(st), ['/one/deeper']);
  assert.equal(count(st), 4, 'no page was added or lost');
  assert.ok(tree.backIsParent(st), "from here the browser's Back is right again");

  back('/search', 'k1');
  assert.deepEqual(ahead(st), ['/two', '/one'], '/one was visited last');
});

test('the same page can sit twice in the list of the browser', () => {
  const { st, open, back, now } = tab();
  open('/search', 'k1');
  open('/one', 'k2');
  tree.expect(st, tree.parent(st).id, now()); // the search again, as a new entry after /one
  open('/search', 'k3');
  assert.deepEqual(list(st), ['/search', '/one', '/search']);
  assert.equal(count(st), 2);
  back('/one', 'k2');
  back('/search', 'k1');
  assert.equal(st.pos, 0, 'each entry keeps its own key');
  assert.equal(count(st), 2);
});

test('a jump that never committed is forgotten', () => {
  const { st, open, back, wait, now } = tab();
  open('/search', 'k1');
  open('/one', 'k2');
  back('/search', 'k1');
  tree.expect(st, tree.options(st)[0].id, now());
  wait(60_000);
  open('/elsewhere', 'k3');
  assert.deepEqual(list(st), ['/search', '/elsewhere']);
  assert.equal(count(st), 3);
});

test('replacing the current entry changes its address, nothing else', () => {
  const { st, open, back, push } = tab();
  open('/search', 'k1');
  open('/inbox', 'k2');
  open('/inbox/1', 'k3');
  back('/inbox', 'k2');
  push('/inbox?sort=date', 'k2'); // replaceState: same key
  assert.equal(here(st), '/inbox?sort=date');
  assert.deepEqual(ahead(st), ['/inbox/1']);

  open('/login', 'k9', { type: 'replace' }); // location.replace to another origin: new key
  assert.equal(here(st), '/login');
  assert.deepEqual(ahead(st), ['/inbox/1']);
  assert.equal(count(st), 3);

  open('/login', 'k9', { type: 'reload', reload: true });
  assert.equal(count(st), 3);
});

test('pushState adds a page', () => {
  const { st, open, back, push } = tab();
  open('/app', 'k1');
  push('/app/a', 'k2');
  back('/app', 'k1', { sameDoc: true, type: null });
  push('/app/b', 'k3');
  back('/app', 'k1', { sameDoc: true, type: null });
  assert.deepEqual(ahead(st), ['/app/a', '/app/b']);
});

test('without keys, back and forward are matched by address', () => {
  const { st, open, back, now } = tab();
  open('chrome://one/');
  open('chrome://two/');
  open('chrome://three/');
  back('chrome://two/');
  assert.equal(st.pos, 1);
  back('chrome://one/');
  assert.equal(st.pos, 0);
  back('chrome://three/'); // a jump of two, from Chrome's history menu
  assert.equal(st.pos, 2);
  assert.equal(count(st), 3);

  // The same address on both sides: Back is the likelier one...
  const twice = tab();
  twice.open('chrome://a/');
  twice.open('chrome://b/');
  twice.open('chrome://a/');
  twice.back('chrome://b/');
  twice.back('chrome://a/');
  assert.equal(twice.st.pos, 0);
  // ...unless we pressed Forward ourselves.
  twice.open('chrome://b/');
  assert.deepEqual(list(twice.st), ['chrome://a/', 'chrome://b/']);
  twice.open('chrome://a/');
  twice.back('chrome://b/');
  twice.st.fwd = twice.now();
  twice.back('chrome://a/');
  assert.equal(twice.st.pos, 2);
  assert.equal(twice.st.fwd, 0);
});

test('history from before we were watching is added around the current page', () => {
  const { st, open, back, now } = tab();
  open('/b', 'kb'); // installed here, with /a behind and /c ahead in Chrome's list
  back('/a', 'ka');
  assert.deepEqual(list(st), ['/a', '/b']);
  assert.deepEqual(ahead(st), ['/b'], 'the older page became the parent');

  back('/b', 'kb');
  st.fwd = now();
  back('/c', 'kc');
  assert.deepEqual(list(st), ['/a', '/b', '/c']);
  assert.equal(here(st), '/c');
  assert.equal(st.n[tree.current(st).p].url, '/b');
});

test("the page's own list of entries settles the direction", () => {
  const { st, open, back } = tab();
  open('/b', 'kb');
  back('/c', 'kc', { keys: ['ka', 'kb', 'kc'], index: 2 }); // forward, though nothing told us so
  assert.deepEqual(list(st), ['/b', '/c']);
  assert.equal(here(st), '/c');
});

test('a page that redirects when revisited keeps its place', () => {
  const { st, open, back } = tab();
  open('/search', 'k1');
  open('/account', 'k2');
  open('/done', 'k3');
  back('https://login.example/', 'k8', { redirect: 'server' }); // session expired
  assert.deepEqual(list(st), ['/search', 'https://login.example/', '/done']);
  assert.equal(st.pos, 1);
  assert.equal(count(st), 3);
});

test('titles and icons go to the page they belong to', () => {
  const { st, open } = tab();
  open('/one', 'k1');
  assert.equal(tree.describe(st, { url: '/other', title: 'Late title' }), false);
  assert.equal(tree.describe(st, { url: '/one', title: 'One', favIconUrl: '/icon.png' }), true);
  assert.equal(tree.describe(st, { url: '/one', title: 'One', favIconUrl: '/icon.png' }), false, 'nothing new');
  const shown = tree.view(st);
  assert.equal(shown.title, 'One');
  assert.equal(shown.icon, '/icon.png');
  assert.equal(tree.view(tree.create()), null);
});

test('the view nests the pages ahead', () => {
  const { st, open, back } = tab();
  open('/search', 'k1');
  open('/one', 'k2');
  open('/one/deeper', 'k3');
  back('/one', 'k2');
  back('/search', 'k1');
  const shown = tree.view(st);
  assert.equal(shown.url, '/search');
  assert.equal(shown.c[0].url, '/one');
  assert.equal(shown.c[0].c[0].url, '/one/deeper');
  assert.equal(st.n[shown.next].url, '/one');
});

test('a tab that never stops browsing stays bounded', () => {
  const { st, open, back } = tab();
  open('/search', 'k0');
  for (let i = 1; i <= 500; i++) {
    open(`/result/${i}`, `k${i}`);
    back('/search', 'k0');
  }
  assert.equal(count(st), 300);
  assert.equal(here(st), '/search');
  assert.equal(ahead(st).at(-1), '/result/500', 'the newest branches are the ones kept');

  const line = tab();
  for (let i = 0; i < 500; i++) line.open(`/page/${i}`, `k${i}`);
  assert.ok(count(line.st) <= 300);
  assert.equal(here(line.st), '/page/499');
  assert.equal(line.st.hist.length, 100);
});

test('Safari: a page reports its moves, and its keys follow them', () => {
  const { st, open, moved } = tab();
  open('/search', 'k1');
  open('/app', 'k2');
  moved('/app/a', 'push', 'k3');
  moved('/app/a2', 'replace', 'k3');
  moved('/app', 'traverse', 'k2');
  moved('/app/b', 'push', 'k4');
  moved('/app', 'traverse', 'k2');
  assert.deepEqual(ahead(st), ['/app/a2', '/app/b']);
  assert.equal(count(st), 4);
});

test('Safari: history.pushState leaves the page naming a stale entry, and the kind of move decides', () => {
  const { st, open, back, moved } = tab();
  open('/search', 'k1');
  open('/app', 'k2');
  // pushState and replaceState: the page still names the entry it began in.
  moved('/app/a', 'push', 'k2');
  assert.deepEqual(list(st), ['/search', '/app', '/app/a']);
  moved('/app/a2', 'replace', 'k2');
  assert.deepEqual(list(st), ['/search', '/app', '/app/a2'], 'a replace, not a return to /app');
  assert.equal(count(st), 3);
  // Back to the entry the list does know, and another push from there.
  moved('/app', 'traverse', 'k2');
  assert.equal(here(st), '/app');
  moved('/app/b', 'push', 'k2');
  assert.deepEqual(list(st), ['/search', '/app', '/app/b']);
  moved('/app', 'traverse', 'k2');
  assert.deepEqual(ahead(st), ['/app/a2', '/app/b']);
  // Forward to an entry the list never had: the page names none at all.
  moved('/app/b', 'traverse', null);
  assert.equal(here(st), '/app/b');
  assert.equal(st.pos, 2);
  // Back to another document's page, then forward to the pushed entry: a new
  // document commit there has no key either, only its address.
  back('/app', 'k2');
  back('/search', 'k1');
  assert.equal(here(st), '/search');
  // A page brought back from the cache also reports the move itself, after the browser did.
  moved('/search', 'traverse', 'k1');
  assert.equal(here(st), '/search');
  assert.deepEqual(list(st), ['/search', '/app', '/app/b']);
  assert.equal(count(st), 4);
});
