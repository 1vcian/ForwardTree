# Privacy policy

In force from 10 December 2026. The same text is published at
<https://1vcian.me/ForwardTree/privacy.html>, which is the address given to the
browser stores.

Forward Tree does not collect, send, sell or share any data. It has no server,
no account, no analytics and no ads. Everything it remembers stays in your
browser, and this page lists all of it.

## What it keeps, and where

- **The pages of each tab.** To draw the tree, the extension remembers the
  address, the title, the address of the site icon and the time of the pages
  you visit in a tab. This is kept in the browser's session storage for
  extensions, which is in memory: it is deleted when you close the tab, and all
  of it when you close the browser. It is never written to a file by the
  extension and never leaves the browser.
- **Your settings.** Theme, colours, layout, sorting and keys are saved in the
  browser's storage for extension settings. If you have turned on your
  browser's sync, the browser copies them to your other devices through your
  own browser account. They contain nothing about the pages you visit.

## What it reads from pages

One thing: the identifier that the browser gives to each entry of a tab's
history (the Navigation API's entry key), and how the page was reached (a new
page, a reload, or Back and Forward). This is how the extension tells "went
back to that page" from "opened the same address again". It does not read the
content of pages, forms, passwords or cookies. In Safari, which
does not tell extensions about the moves a page makes inside itself (as
single-page sites do), the extension also listens for the page's own notice of
them, and reads the same identifier then.

## Network

The extension sends nothing anywhere. The only thing it loads is the icon of
each site in the tree, shown in the popup: the same icon as on the site's tab,
from the address the site declared, usually straight from the browser's cache.
That request goes to a site you visited in that tab and carries nothing from
the extension. The setting "Site icons" turns it off. The links to GitHub
Sponsors, Buy Me a Coffee and the source code open only if you click them.

## Permissions

- **webNavigation**: to know when a tab goes to another page, and whether it
  was a new page, a redirect, a reload, or Back and Forward.
- **scripting** and **access to all sites**: to read the history entry
  identifier described above, on whatever site you are browsing; to tell the
  browser that leaving a page was your choice, so that its Back button does not
  skip that page afterwards; and, for the Back shortcut, to load the page you
  came from in place of the current one.
- **storage**: to keep the tree for the session and your settings.

## Private windows

The extension works in private or incognito windows only if you allow it in the
browser's settings. There it behaves the same way: the tree is in memory and is
gone when the window closes.

## Changes and contact

If this policy changes, the new text is published here and on the site, with
its history in this repository. Questions:
[open an issue](https://github.com/1vcian/ForwardTree/issues).
