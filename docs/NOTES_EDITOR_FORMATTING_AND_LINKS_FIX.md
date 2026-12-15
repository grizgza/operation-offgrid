# Notes editor headings and links

## Cause and correction

The heading plugin already generated the correct Markdown and heading elements.
The CSS reset gave all six levels the same 16px, normal-weight appearance.
Scoped Notes styles now set sizes, weights, line heights and margins for H1–H6.
The existing list and checklist rules remain in place.

The toolbar used CreateLink without the link dialog plugin. Enabling the
plugin restored the editing commands, but physical Android Chrome testing
showed the upstream popover opening and immediately dismissing after focusing
its input. The supported custom LinkDialog hook now presents a native modal
using the same MDXEditor link commands. It validates addresses before saving
and supports editing and removal. Internal note links continue through the
workspace navigation handler without opening a modal. External links remain
explicitly openable from link details.

## Verification

The final deployed application revision is `40e04c529142166859e8fb7e175ad64836d384ad`.
The heading styles and initial link integration are in `57afdf1` and
`8a3dcf2`, the mobile dialog correction in `dd5fb47`, and the internal
navigation correction in `40e04c5`.

Mac Chrome checks used disposable notes and blocked external HTTPS requests.
All six heading commands produced the expected elements, with computed sizes
30, 25, 21, 18, 16 and 14px. Paragraph conversion, bold, italic and strikethrough
were checked visually and in saved Markdown. Bulleted, numbered and checklist
toolbar commands produced UL, OL and checkbox-list elements. Undo and redo
reversed and reapplied the list change. Nested lists and checked/unchecked
items rendered. Link creation, editing, removal, unsafe-address rejection,
internal note navigation and reload persistence passed. Light and dark themes
were checked.

Android Chrome on the physical Moto verified the six rendered heading sizes,
no horizontal overflow, paragraph conversion, the in-viewport link dialog,
unsafe-address rejection, and link creation and reload persistence with Wi-Fi
and mobile data disabled. The automated touch test used form submission as a
fallback when the mobile keyboard intercepted the simulated tap on Save.
Manual keyboard/touch acceptance beyond those checks remains useful.

The checksum-verified Termux deployment reused existing dependencies and
retained rollback. Health returned HTTP 200 and SQLite integrity returned
`ok`. Wi-Fi and mobile data were restored, airplane mode remained off, and
both disposable notes were removed. Existing notes and storage assignments
were preserved.

Production build, TypeScript typecheck and three focused formatting tests
passed. No unrelated service checks or full regression suite were run.

## Screenshots

- [Before heading correction](screenshots/notes-format-before.png)
- [Dark editor](screenshots/notes-format-dark.png)
- [Light editor](screenshots/notes-format-light.png)
- [Dark link dialog](screenshots/notes-link-dialog-dark.png)
- [Android editor](screenshots/notes-format-android.png)
- [Android link dialog](screenshots/notes-link-android.png)
