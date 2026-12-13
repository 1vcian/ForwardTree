# Publishing

How a new version goes out: to GitHub, to the site, and to each store.

## 1. Make the release

1. Set the new version in [`src/manifest.json`](../src/manifest.json) and in
   `package.json`. The stores refuse a version they have already seen.
2. Run the checks: `npm test`, `npm run test:e2e`,
   `npm run test:e2e:like-safari`, `npm run test:firefox` and, on a Mac,
   `npm run test:webkit`.
3. If the interface changed, retake the pictures: `npm run assets`.
4. Commit, then tag and push:

   ```sh
   git tag v1.0.0
   git push origin main v1.0.0
   ```

The tag starts [`release.yml`](../.github/workflows/release.yml), which checks
that the tag matches the manifest, builds, and publishes a GitHub release with:

| File | For |
|---|---|
| `forward-tree-chrome-<version>.zip` | Chrome Web Store, Edge Add-ons, loading unpacked |
| `forward-tree-firefox-<version>.zip` | Firefox Add-ons |
| `forward-tree-safari-<version>.zip` | the web extension inside the Safari app |
| `forward-tree-safari-xcode-<version>.zip` | the Xcode project for the App Store, unsigned |

The same zips are made locally by `npm run build`, in `dist/`.

## 2. The site

The site is the `site/` folder, published to GitHub Pages by
[`ci.yml`](../.github/workflows/ci.yml) on every push to `main`. The first time,
check that the repository's **Settings → Pages → Source** is *GitHub Actions*;
the workflow tries to turn it on by itself.

Its address is the one of the account's Pages site followed by `/ForwardTree/`:
<https://1vcian.me/ForwardTree/>. The privacy policy the stores ask for is
`privacy.html` there. If the address is ever different, change it in
`README.md`, `docs/privacy.md` and `package.json`.

## 3. The stores

The listing texts, the screenshots at each store's sizes and the step-by-step
notes are the maintainer's working material and are not in this repository
(`npm run assets` writes the pictures into `store-assets/`, which git
ignores). What follows is what each store receives and what is particular
about it.

### Chrome Web Store

The listing: <https://chromewebstore.google.com/detail/forward-tree/innipnmfmagelbnpcjppnlghgkllhknc>.

Upload `forward-tree-chrome-<version>.zip`. The name and the short description
come from the package, in English and Italian. Because the extension asks for
access to all sites, expect the longer review Google announces for broad host
permissions; the reasons for each permission are in the
[privacy policy](privacy.md) and in [how it works](how-it-works.md). The same
zip works for Microsoft Edge Add-ons.

### Firefox Add-ons

The listing: <https://addons.mozilla.org/firefox/addon/forward-tree/>.

Upload `forward-tree-firefox-<version>.zip`. To the question about code
generators, minifiers and bundlers the answer is *no*: the package is `src/`
as written, and only the manifest is rewritten, by
[`scripts/build.mjs`](../scripts/build.mjs).

The add-on's id is `forward-tree@1vcian.me`, set in the build. It must not
change between versions, or Firefox treats the update as another add-on.

AMO runs its linter on the upload. To run the same linter beforehand:
`npx web-ext lint --source-dir dist/firefox`. It is not part of this project's
checks.

### Safari: Mac App Store and App Store

The listing: <https://apps.apple.com/app/id6845750097>, one app for Mac, iPhone and iPad,
named *Forward Tree for Safari*.

A Safari extension is distributed inside an app. This needs a Mac with Xcode
and an Apple Developer Program membership.

`npm run build:safari` ([`scripts/safari.sh`](../scripts/safari.sh)) passes the
Safari build to Apple's converter, which writes an Xcode project with a macOS
app and an iOS app to `build/safari/`. The script then replaces what the
converter gets wrong for a store submission:

- the app's window, which the converter fills with one line of text: ours
  ([`safari/`](../safari)) says whether the extension is on, gives the steps
  to turn it on with a button that opens Safari's settings, and has a small
  tree to try. An app that only says "enable me" risks a refusal for minimum
  functionality (App Review guideline 4.2);
- the app's icons, which the converter enlarges from the extension's 128-pixel
  icon: they are drawn again at every size, the iOS one without transparency;
- the version, set to the manifest's;
- the oldest systems the apps install on: iOS 26.2 and macOS 14, the first
  whose Safari can run the extension.

The project is generated from `src/` every time and is not kept in git: the
signing team has to be chosen again in Xcode after each generation.

**The edition for the App Store** is made by `npm run build:safari:store`, in
`build/safari-store/`. There the app is sold, so this edition does not ask for
support: the sponsor and coffee links are left out of the popup and the
settings (see [`src/edition.js`](../src/edition.js)). Archive that project for
the stores; `build/safari/` is the edition anyone can build for themselves.

The converter warns that Safari does not support two keys of the manifest,
and both are expected. `open_in_tab`: Safari opens the settings page its own
way. `persistent`: the Safari build loads its background script from a
background page and says `"persistent": false`, which a Manifest V3 extension
has no need to say; but the App Store's check at upload refuses an iOS
extension with a background page whose manifest does not say it.

That check also limits the extension's description, in every language of
`_locales/`, to 112 characters.

**Safari itself is tried by hand.** The extension passes its scenarios in
WebKit's web-extension engine (`npm run test:webkit`), which is not Safari's
own toolbar, popup and settings: version 1.0.0 was tried in Safari on a Mac
and on an iPhone, and works in both. Before a submission, run the macOS
scheme, enable the extension in Safari's settings, go through
the scenario in the README with the extension's background console open, press
the two shortcuts, check that the app's window says *On in Safari*, and do the
same on an iPhone.
