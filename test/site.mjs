// A tiny site for the browser tests to browse: a search page, some results,
// redirects, a page that rewrites its URL and a single-page app.

import http from 'node:http';

const page = (title, body = '') => `<!doctype html><meta charset="utf-8"><title>${title}</title><h1>${title}</h1>${body}`;

const ROUTES = {
  '/search': () =>
    page(
      'Search results',
      ['one', 'two', 'three', 'to-one', 'js-replace', 'strip?utm=1', 'app'].map((p) => `<p><a id="${p.replace(/\W.*/, '')}" href="/${p}">${p}</a>`).join('') +
        '<p><a id="far" href="FAR/landing">far</a>',
    ),
  '/one': () => page('Result one', '<a id="deeper" href="/one/deeper">deeper</a>'),
  '/one/deeper': () => page('Result one, deeper'),
  '/two': () => page('Result two'),
  '/three': () => page('Result three'),
  '/landing': () => page('Landing'),
  // Replaces itself before it finishes loading: one history entry, not two.
  '/js-replace': () => page('Redirecting', '<script>location.replace("/three")</script>'),
  // Cleans its own URL, as many sites do with tracking parameters.
  '/strip': () => page('Stripped', '<script>history.replaceState(null, "", "/strip")</script>'),
  // A single-page app.
  '/app': () =>
    page(
      'App',
      `<script>
        const show = () => (document.title = 'App ' + location.pathname);
        window.push = (path) => (history.pushState(null, '', path), show());
        window.replace = (path) => (history.replaceState(null, '', path), show());
        addEventListener('popstate', show);
      </script>`,
    ),
};

function serve(links) {
  const server = http.createServer((req, res) => {
    const path = req.url.split('?')[0];
    if (path === '/to-one') return res.writeHead(302, { location: '/one' }).end();
    const route = ROUTES[path] ?? (path.startsWith('/app/') ? ROUTES['/app'] : null);
    if (!route) return res.writeHead(404).end('not found');
    res.writeHead(200, { 'content-type': 'text/html' }).end(route().replaceAll('FAR', links.far));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** Start the site on two origins, so that some navigations cross to another one. */
export async function startSite() {
  const links = {};
  const servers = [await serve(links), await serve(links)];
  links.site = `http://127.0.0.1:${servers[0].address().port}`;
  links.far = `http://localhost:${servers[1].address().port}`;
  return { ...links, close: () => servers.forEach((server) => server.close()) };
}
