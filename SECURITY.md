# Security policy

## Supported versions

Security fixes go only into the current version: the latest release on
<https://github.com/1vcian/ForwardTree/releases> and, once the listings are
live, the version the browser stores serve. Older releases get no fixes.

## Reporting a vulnerability

Report it privately through GitHub: on the repository's **Security** tab,
choose **Report a vulnerability**
(<https://github.com/1vcian/ForwardTree/security/advisories/new>). Only the
owner sees the report. Do not describe the problem in a public issue.

In the report, please include:

- what an attacker can do, and from where (a web page, another extension, a
  settings file given to someone to import);
- the steps to reproduce it, and the smallest test case you have;
- the versions involved: the extension, the browser and the operating system.

## Scope

In scope: everything in `src/`, which is the whole extension. It can read the
address, title and history entry of every page you visit, so anything that
lets a web page read another tab's tree, change the extension's settings, make
the extension open an address the user did not pick, or run code in the
extension's own pages, is a vulnerability.

Out of scope: bugs in the browser; attackers who already control the browser
profile or the computer; the tools used for testing (`package.json`), which are
not part of the extension.

What the extension stores and what it reads from pages is in the
[privacy policy](docs/privacy.md); how it works is in
[`docs/how-it-works.md`](docs/how-it-works.md).
