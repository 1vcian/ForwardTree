# Contributing to Forward Tree

Thank you! Bug reports, test results and pull requests are all welcome.

## Reporting a bug

Open an issue with what you did, what you expected and what happened: the
browser and its version, the operating system, and the pages involved if you
can share them (or what kind of site it is: a single-page app, a site that
redirects, a page behind a login). The exact sequence of clicks matters more
than anything else: "search, first result, Back, second result, Back, button".

## Pull requests

- **One change per pull request**, with the test that proves it: a bug fix
  comes with a test that fails without the fix; a new feature with a test of
  what it promises. Keep the existing tests green.
- **Everything in English**: code, comments, commit messages, docs. The
  extension's own texts are translated in `src/_locales/`; a new text goes into
  every language there.
- **No build step and no dependencies in the extension.** What is in `src/` is
  what the browser runs: plain JavaScript modules, HTML and CSS. The tools in
  `package.json` are only for testing and for making the pictures.
- **The tree's logic stays in [`src/tree.js`](src/tree.js)**, free of browser
  APIs, so that it can be tested with `npm test`. How the pieces fit together
  is in [`docs/how-it-works.md`](docs/how-it-works.md).
- Commits say what changed and why.

The checks, as CI runs them:

```sh
npm ci
npm test               # the tree and the settings
npm run test:e2e       # the extension in a real Chrome
npm run test:e2e:like-safari   # the same, without the browser APIs Safari lacks
npm run test:firefox   # and in Firefox (once: npx puppeteer browsers install firefox)
npm run test:webkit    # and in WebKit's extension engine, for Safari (macOS with Xcode)
npm run build          # dist/ for Chrome, Firefox and Safari
```

## Licence of contributions

Forward Tree is fully open source under the GNU AGPL-3.0-only (see [`LICENSE`](LICENSE)).
By submitting a pull request, you agree to license your contributions under the same
AGPL-3.0-only licence. No separate CLA is required.

## Security

Please do not open a public issue for a security problem. How to report
one is in [`SECURITY.md`](SECURITY.md).
