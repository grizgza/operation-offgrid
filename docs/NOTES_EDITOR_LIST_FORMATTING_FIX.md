# Notes editor list formatting

## Root cause

A disposable Markdown note reproduced the issue in the deployed editor.
MDXEditor rendered `ul`, `ol` and `li` elements, including nested lists and
task items with `role="checkbox"` and `aria-checked`. The Markdown and list
plugin were already present. Computed styles showed `list-style-type: none`
and zero inline padding on both list containers. Tailwind's preflight resets
list styling. MDXEditor's task-item CSS additionally applies a negative
1rem inline margin and draws the checkbox with pseudo-elements, placing
top-level tasks against the editor border.

## Correction

The Notes content stylesheet restores disc, nested circle/square and decimal
markers with outside indentation. Ordered lists have extra space for
multi-digit markers. Task lists keep their marker-free presentation and
interactive MDXEditor pseudo-elements. The top-level task gutter is 1rem
from the editor border, with a 0.625rem gap between the 1rem checkbox and
text. Nested structural items retain their indentation without extra markers.
Checkbox borders use the current theme's text color. Rules are scoped to
the Notes editing surface, with a mobile content gutter adjustment.

The editor, list plugin, toolbar, Markdown serialization and autosave code
are unchanged.

## Verification

Application revision `9ff28cd89971e33478588e3f4cd9e0717c4d4606` was deployed
to the Moto using the checksum-verified Termux build with existing
dependencies. The prior `e48f159` release and database backup remain available
for rollback. Application health passed and SQLite integrity returned `ok`.

- Production build, typecheck and the focused Notes styling test passed.
- Mac Chrome showed disc and nested markers, sequential decimal numbers,
  and aligned checkboxes in both themes. The browser reported no horizontal
  overflow or runtime exceptions.
- Physical Android Chrome showed the same list styles, including wrapped
  text and nested tasks, without horizontal overflow.
- Checkbox interaction and autosave survived a browser reload in both
  browsers. Mac Chrome toolbar actions switched a bullet list to numbered
  and checklist modes, and undo/redo restored the expected list types.
- The disposable note was deleted after testing and its API read returned
  404. No existing notes or storage assignments were changed.

## Screenshots

- [Before, Mac Chrome](screenshots/notes-list-before.png)
- [After, dark theme](screenshots/notes-list-dark.png)
- [After, light theme](screenshots/notes-list-light.png)
- [After, physical Android Chrome](screenshots/notes-list-android.png)

Verification used the existing MDXEditor version. No other browser engines
were physically tested. Temporary ADB forwarding and deployment files were
removed. Network and authentication settings were left unchanged.
