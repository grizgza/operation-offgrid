# Milestone 5H.4D — Kolibri remote library connectivity and content playback

## Outcome

The production integration was investigated on the Moto G Power and from Mac
Chrome over LAN. The confirmed blocker for importing the tested public
resources is a content database schema mismatch: the installed Kolibri 0.19.5
only registers schema version 5, while the Studio catalog supplied schema 6.
The real download request was accepted by Kolibri, but its background metadata
import failed before the content files could be fetched. This is not evidence
of an OFFGRID gateway defect. No application correction or deployment was
appropriate; the Moto continues to run application revision `a92ceb4`.

The generic “Could not connect to this device” and Video.js source errors were
seen for two resource pages, but the tested items were not locally imported.
Consequently, this run cannot establish whether the same resources would play
after a compatible content import. It also cannot satisfy the milestone's
actual downloaded-content or cold-cache offline acceptance criteria.

## Remote library architecture and request evidence

The Education workspace embeds Kolibri through the production gateway. Browser
requests for Kolibri UI, learner APIs, channel browsing, and content requests
remain same-origin under `/kolibri/` on port 39251. The native Kolibri service
and its import worker make the upstream Studio HTTPS requests. A browser
content-request POST creates a queued download; the worker separately imports
metadata and retrieves content files. Installed checksum-addressed files use
the narrow same-origin `/content/storage/<shard>/<shard>/<checksum>` route
corrected in 5H.4C. Interactive ZIP content continues to use the isolated
`/zip-lab/` origin on port 39252.

| Request/observation | Result | Meaning |
| --- | --- | --- |
| Kolibri backend request to `https://studio.learningequality.org/api/public/info/?v=3` | Connection succeeded; log recorded “Success! We connected…” | Moto DNS/TLS/backend reachability to Studio worked during the check. |
| `GET /kolibri/api/content/remotechannel/kolibri_studio_status/` | Intermittent HTTP 500 appeared in older log entries; later requests returned HTTP 200 | Transient status failures were observed but their cause was not isolated. They do not explain the deterministic schema-6 importer exception. |
| Browser `POST /kolibri/api/content/contentrequest/` for the disposable Global Digital Library item | HTTP 201 | Kolibri accepted the request; it did not mean the file was downloaded. |
| Kolibri download worker metadata import | Failed with `AttributeError: Unknown content schema 6 requested` | Failure precedes resource transfer and local playback. |
| Diagnostic request for a sandbox JS bundle on `/zip-lab/` with `Origin: null` | HTTP 403 from the ZIP gateway; private Kolibri backend returned 404 for the named absent file | Expected cross-origin policy rejection and missing local artifact; not evidence that the tested library items were blocked by the production gateway. No security rule was loosened. |

No cookies, credentials, or authorization tokens are included in this report.
The failed sandbox request was a separately observed diagnostic probe, not a
request shown to cause either resource-page error.

The pinned Kolibri 0.19.5 implementation declares
`CONTENT_SCHEMA_VERSION = VERSION_5`; its lazy schema registry rejects a
request for version 6 as unknown. The installed runtime's source and traceback
confirmed this exact behavior. The release-pinned source is available in
[Kolibri 0.19.5 schema version definitions](https://github.com/learningequality/kolibri/blob/v0.19.5/kolibri/core/content/constants/schema_versions.py)
and [content database schema bridge](https://github.com/learningequality/kolibri/blob/v0.19.5/kolibri/core/content/schema/sqlalchemybridge.py).
The failure is upstream compatibility between the Studio export and this
installed Kolibri version. Upgrading Kolibri, migrating the content schema, or
patching its importer would be a separate compatibility change and was not
attempted.

## Six-channel compatibility matrix

All six requested English channels were visible in Explore Libraries in Mac
Chrome over LAN. “Discovery” here means the channel appeared in the real remote
catalog; it does not claim successful resource playback.

| Channel | Catalog / metadata | Exact resource tested | Result |
| --- | --- | --- | --- |
| Touchable Earth (en) | Visible; folder metadata including country folders loaded | No individual resource playback | Not tested beyond discovery and folder browsing |
| Free English with Hello Channel | Visible; folder listing loaded | `Lesson 1` | Player showed “Could not connect to this device”; Video.js reported no supported source. Content was not imported locally. |
| Global Digital Library - Book Catalog | Visible; book catalog metadata loaded | `My Juffrou` (about 2 MB) | Item page opened; request returned 201; worker failed importing schema 6. Temporary request was removed. |
| Stanford Digital MEdIC Coronavirus Toolkit | Visible | `Hand Washing 20 Seconds - Stanford Digital MEdIC Coronavirus Toolkit` | Player showed the connectivity error and no supported source. Content was not imported locally. |
| Pratham Books' StoryWeaver | Visible in the catalog | No individual resource playback | Not tested beyond discovery. |
| PhET Interactive Simulations | Visible in the catalog | No individual resource playback | Not tested beyond discovery. |

There is no reliable before/after success matrix because no fix was made and
no actual content transfer completed. Resource-level playback from all six
channels remains unverified. The UI dialog was reproduced, but an exact
frontend source line mapping that dialog to a specific network request was not
confirmed; the import traceback is the confirmed failure in the attempted
download path.

## Native, gateway, and embedded comparison

| Path | Result |
| --- | --- |
| Native Kolibri backend | Its backend TLS call to Studio succeeded. The installed schema registry rejected the schema-6 metadata during import. No direct LAN exposure of the private backend was introduced. |
| Production gateway | Mac Chrome browsed remote channel metadata and submitted a content request through `/kolibri/`. The request reached Kolibri and returned 201. No observed evidence implicated the 5H.4C checksum file rule in this schema importer failure. |
| Embedded production Education workspace | Android Chrome over LAN rendered the actual Kolibri sign-in screen after the page settled. Mac Chrome over LAN rendered Explore Libraries and the tested item pages. The queued item failed at backend schema import. |
| Direct top-level gateway navigation | Remains intentionally rejected by the existing origin policy. It was not relaxed for diagnostics. |

The controlled comparison was partial: this task did not disable the gateway,
create a second Kolibri instance, or compare a locally installed copy of the
same resources. Those comparisons would not resolve the observed deterministic
schema incompatibility and could risk creating duplicate mutable state.

## Offline content and storage

The user had no verified locally installed copy of the selected resources
available to test. The disposable `My Juffrou` request was removed after its
metadata import failed. The pre-existing `DIGITAL DISCOVERY 2: Search Engine
Results Page` queue entry was preserved. No existing learning content,
accounts, progress, assignments, or ZIM/ROM data were modified.

Because no item completed download, SD-card placement, checksum verification,
resource rendering, playback, and cache-disabled offline operation could not
be verified. Existing microSD assignment and previous 5H.4C findings are
unchanged. The application was not redeployed.

## Security and corrective action

No gateway correction was justified. Existing authentication, host/origin
validation, CSRF, range forwarding, checksum-path restriction, private backend
binding, ZIP-origin isolation, and frame protections were left untouched. The
diagnostic ZIP request with `Origin: null` was denied as designed; no CORS or
frame policy changes were made.

Recommended next step is a separately reviewed Kolibri/Studio content-schema
compatibility update, using a disposable channel and a pinned compatible
Kolibri release or an official importer upgrade. Only after import succeeds
should actual resource playback and offline verification be repeated. The
release should be chosen against the real Studio schema, with a backup and
rollback plan; this milestone did not upgrade or patch Kolibri.

## Verification and closeout

- Kolibri focused unit tests: **7/7 passed**.
- Kolibri theme regression tests: **3/3 passed**.
- TypeScript typecheck: passed.
- Production build: passed. Existing unresolved branding SVG-at-build-time and
  large-chunk warnings remain.
- Application health on Moto: HTTP 200.
- OFFGRID SQLite integrity: `ok`.
- Kolibri SQLite integrity: `ok`.
- Physical Android Chrome: Education workspace and Kolibri sign-in rendered.
- Mac Chrome over LAN: remote catalog, folders, and item pages rendered;
  actual resource completion and playback did not pass because import failed.
- Android build/deployment: not repeated because there is no application code
  change; deployed revision remains `a92ceb4`.
- Network settings were not changed. Temporary download request was removed;
  existing queue entry was preserved.

The Japa unit test runner initially could not bind its default local test port
inside the sandbox. It passed when rerun with approved local test-runner access.
No production files were changed for this investigation.
