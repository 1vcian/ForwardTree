// Passing the user's click on to the page.
//
// Chrome's Back button skips a page that sent the user somewhere else without
// ever being clicked or typed on: a defence against pages that trap Back. A
// page reached with Back has not been touched since, so loading a remembered
// branch from it would make Back jump right over it afterwards, to whatever
// came before.
//
// Running a script in the page while the browser is still handling the user's
// click on our button or popup counts as that interaction. The script does
// nothing. Call this first, before anything is awaited: in a service worker the
// click is gone after the first `await`.

const PATIENCE_MS = 400; // a page that is stuck must not hold the user back

export function touch(tabId) {
  const done = chrome.scripting.executeScript({ target: { tabId }, injectImmediately: true, func: () => {} }).then(
    () => true,
    () => false, // a page we may not run scripts in
  );
  return Promise.race([done, new Promise((resolve) => setTimeout(resolve, PATIENCE_MS, false))]);
}
