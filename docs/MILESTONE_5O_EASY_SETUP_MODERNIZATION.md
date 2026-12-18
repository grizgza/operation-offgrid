# Milestone 5O — Easy Setup Modernization

Status: implementation included in the later Moto release `f5137e5`; production
provisioning acceptance remains open as recorded in 5J.2.

Development baseline: `a62b0137ffcb3cdb9a4ea4ff8da5257479c6dc18`.

Production remains at `d29d3cb`. This work does not change the running Moto installation or service data.

## What changed

Easy Setup now starts with five editable profiles: Core, Essential, Digital Basecamp, Expedition and Custom. A profile populates service selections as a starting point; users can change individual capabilities before proceeding. Content guidance differs by profile, while downloads are never silently preselected; changing profiles clears now-inapplicable draft downloads. Existing services are read from OFFGRID’s service catalog and native service managers. Cards distinguish installed/running, installed/stopped, available, unavailable and unsupported states. Books and Translation also show their indexed document and installed-language counts. Built-in Maps, File Manager, Books/Documents and Notes are distinguished from optional engines. Data Tools and Retro Gaming are available through their supported Settings workflows; unsupported runtime modes are not offered as installable services.

Optional Information Library, Education, AI, Data Tools, Retro Gaming and Translation selections link to the existing Kiwix, Kolibri, model, CyberChef, EmulatorJS and translation settings pages. Selecting a capability does not falsely report that its engine has been installed. A remote Ollama address is validated when remote AI setup is enabled. No copyrighted content is bundled or offered.

Map regions, Kiwix archives, reference tiers and recommended AI models remain selectable through existing catalogs and provisioning APIs. The review step lists each request, known catalog download sizes, missing-size counts and a warning that extraction overhead is not consistently reported. Unitless size strings are treated as unknown. Engine package sizes are not presented as measured when the native catalogs do not expose them. An unavailable catalog shows a recoverable message, and offline users can review setup without starting downloads.

The wizard reads the unified storage registry and counts physical volumes once. It shows internal and removable capacity and permits choosing only currently configured, available, writable folders for the supported Books, Documents, ROMs and Translation Models assignments. The existing saved assignments are retained by default. Changes are saved only after explicit review confirmation through the existing `/api/storage` endpoint; Easy Setup neither moves nor deletes files. Download totals are not compared against one volume when the existing service destinations may differ or are not reported to this page.

Before provisioning, users see the selected profile, capability states, downloads, storage destinations and known sizes, then confirm explicitly. Requests use existing map, ZIM, Wikipedia and model APIs sequentially. A failed request is surfaced with an actionable message; it is not reported as installed. “Stop adding requests” prevents later requests from being submitted and directs the user to Downloads to manage already-submitted background jobs. The completion page links back to service setup, additional content and Home.

## Focused verification

| Check | Result |
| --- | --- |
| Profiles and capability state helpers | 4 focused tests passed |
| Catalog size parsing and unknown-size handling | Covered in the focused tests; passed |
| TypeScript | `npm run typecheck` passed under Node 24 |
| Production build | `npm run build` passed under Node 24 |
| Whitespace and patch validation | `git diff --check` passed |
| Android/Mac browser rendering | Not performed; this change was not deployed and no live browser verification is claimed |
| Production service provisioning | Not performed; no live service or content was changed |

The build reports existing unresolved topographic SVG build-time paths and the existing large JavaScript chunk warning; neither blocked the build.

## Supported workflows and boundaries

- Kiwix, Kolibri, native AI models, CyberChef, EmulatorJS and Translation continue through their existing Settings and native lifecycle workflows.
- Content requests are only submitted through existing OFFGRID APIs. Easy Setup does not fabricate per-service progress or install status.
- Background downloads already submitted cannot be canceled by this page. The UI states that they can be managed in Downloads.
- Service engine sizes, temporary extraction headroom and some content destination capacities are not available from the current catalog/service APIs. The page identifies these limits instead of inventing estimates.
- Accessibility and responsive styling use the existing OFFGRID semantic classes. Physical phone, tablet and desktop screenshots remain for later browser acceptance.

## Files and data preservation

No production deployment, database migration, runtime restart, live Kolibri/AI change, storage file movement, content deletion, cleanup or rollback occurred. Existing service assignments are only submitted if the user changes them and confirms the review. The user’s three pre-existing untracked documents are preserved and are not part of this change.

## Deployment follow-up

This report's implementation-time status above was accurate when 5O was
completed. Commit `16af862` is an ancestor of the later deployed source
revision `f5137e5`, so the modernized wizard is present on the Moto. The
isolated 5J.1 package served the Easy Setup page successfully, and 5J.2
re-ran its four profile/capacity helper tests. The wizard has not yet been
accepted through an authenticated production provisioning of a disposable
content item; no live install or content request was started during 5J.2.
