# Keyboard shortcuts

Forward Tree has two shortcuts that work anywhere in the browser, and a few
keys that work inside the tree.

## The defaults

| | macOS | Windows | Linux, ChromeOS |
|---|---|---|---|
| **Forward**: go forward, or open the tree when there is a choice | <kbd>⌃</kbd> <kbd>⇧</kbd> <kbd>→</kbd> | <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>→</kbd> | <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>→</kbd> |
| **Back**: to the page the current one was opened from | <kbd>⌃</kbd> <kbd>⇧</kbd> <kbd>←</kbd> | <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>←</kbd> | <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>←</kbd> |

On a Mac, <kbd>⌃</kbd> is the Control key. It is not Command (<kbd>⌘</kbd>).

The Forward shortcut is the same as clicking the button. With several branches
ahead it opens the tree, and the keys below take over.

## Why these keys

A shortcut of an extension must not take a key the browser or the system
already uses. These were checked against
[Chrome's list of keyboard shortcuts](https://support.google.com/chrome/answer/157179):

| Keys | Already used for | |
|---|---|---|
| <kbd>Alt</kbd> <kbd>→</kbd> / <kbd>Alt</kbd> <kbd>←</kbd> | the browser's Forward and Back, on Windows and Linux | left alone |
| <kbd>⌘</kbd> <kbd>→</kbd> / <kbd>⌘</kbd> <kbd>←</kbd>, <kbd>⌘</kbd> <kbd>]</kbd> / <kbd>⌘</kbd> <kbd>[</kbd> | the browser's Forward and Back on a Mac; in a text field, the first pair moves to the end and the start of the line | left alone |
| <kbd>Alt</kbd> <kbd>F</kbd> | opens the browser's menu on Windows and Linux | left alone |
| <kbd>⌃</kbd> <kbd>→</kbd> / <kbd>⌃</kbd> <kbd>←</kbd> | macOS: move between desktops (Mission Control) | left alone |
| <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>→</kbd> / <kbd>←</kbd> | nothing in the list | **the default on Windows, Linux, ChromeOS** |
| <kbd>⌃</kbd> <kbd>⇧</kbd> <kbd>→</kbd> / <kbd>←</kbd> | nothing in the list | **the default on macOS** |

The browser's own Back and Forward shortcuts keep working as before.

Two things to know:

- On **Windows**, <kbd>Alt</kbd> <kbd>Shift</kbd> pressed on their own switch
  the keyboard language when more than one is installed. If that gets in the
  way, choose other keys.
- A **Linux** desktop may have given these keys to something of its own
  (window tiling, workspaces). The desktop wins: the browser never sees the
  keys. Choose others, in the browser or in the desktop's settings.

## Changing them

**Chrome, Edge, Brave, Vivaldi, Opera**

1. Open `chrome://extensions/shortcuts` (in Edge, `edge://extensions/shortcuts`).
   The **Change** buttons on the extension's settings page open it for you.
2. Find Forward Tree. *Activate the extension* is Forward; *Back, to the page
   this one was opened from* is Back.
3. Click the pencil and press the new keys. Leave the scope on *In Chrome*.

**Firefox**

On the extension's settings page, press **Change** next to a shortcut and then
the new keys; **Reset** brings the default back. Firefox's own page does the
same: `about:addons`, the gear at the top, *Manage Extension Shortcuts*.

**Safari**

Safari has no setting for an extension's shortcuts. The defaults apply.

**What a shortcut can be.** <kbd>Ctrl</kbd> or <kbd>Alt</kbd> (on a Mac also
<kbd>⌘</kbd> or <kbd>⌃</kbd>), optionally <kbd>Shift</kbd>, and then a letter, a
digit, an arrow, or one of: comma, period, Home, End, Page Up, Page Down,
Space, Insert, Delete. The browser refuses the rest.

## Putting them on ⌘ → and ⌘ ←

On a Mac you can give Forward <kbd>⌘</kbd> <kbd>→</kbd> and Back
<kbd>⌘</kbd> <kbd>←</kbd>, the keys the browser itself uses. Chrome accepts
them. You then go back and forward through the tree with the keys you already
know, and the tree opens by itself when there is a choice.

The price: the browser takes an extension's shortcut before the page sees the
keys. In text fields, <kbd>⌘</kbd> <kbd>←</kbd> and <kbd>⌘</kbd> <kbd>→</kbd>
will no longer move the cursor to the start and the end of the line.
<kbd>⌃</kbd> <kbd>A</kbd> and <kbd>⌃</kbd> <kbd>E</kbd> do the same thing and
keep working, and so do <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>←</kbd> and
<kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>→</kbd> for selecting to the start and the end.

If that bothers you, there is no better pair on a Mac: <kbd>⌘</kbd> <kbd>]</kbd>
and <kbd>⌘</kbd> <kbd>[</kbd> cannot be used, because brackets are not among
the keys an extension may take, and <kbd>⌥</kbd> <kbd>→</kbd> and
<kbd>⌥</kbd> <kbd>←</kbd> have a cost of their own in text fields, where they
move by word. The defaults are the combination that takes nothing away.

## Inside the tree

| Key | Does | Can be changed |
|---|---|---|
| <kbd>↓</kbd> | next page | yes |
| <kbd>↑</kbd> | previous page | yes |
| <kbd>→</kbd> | open the selected page | yes |
| <kbd>T</kbd> | open it in a new tab | yes |
| <kbd>Enter</kbd> | open the selected page | no |
| <kbd>Esc</kbd> | close the tree | no |

When the tree opens, the page that the browser's own Forward would open is
already selected: <kbd>Enter</kbd> straight away is a plain Forward.

With the mouse: a click opens a page; <kbd>Ctrl</kbd>-click, <kbd>⌘</kbd>-click
or a middle click opens it in a new tab.

To change a key, press its button on the settings page and then the key you
want. <kbd>Enter</kbd>, <kbd>Esc</kbd> and <kbd>Tab</kbd> cannot be taken.
