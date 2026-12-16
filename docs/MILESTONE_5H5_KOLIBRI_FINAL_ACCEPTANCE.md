# Milestone 5H.5 — Final Education Platform Acceptance

## Current production state (updated for 5H.5C)

- Kolibri 0.20.0-beta1
- Moto release `6b9fe2c50cb75cdd065584d5fbdedfcf0875731b` (includes approved patch `8a0dfb5`)
- Runtime `~/nomad-m2b`
- The managed beta1 runtime is a patched same-version clone; original beta1 and Kolibri 0.19.5 runtime remain preserved.
- Health returned HTTP 200; OFFGRID and Kolibri SQLite integrity returned `ok`. Kolibri listeners remain loopback-only; no rollback occurred.

The release fixed two confirmed routing problems. Prefixed H5P package paths retain `/kolibri/` when forwarded to the application backend. Root-relative application thumbnail requests are forwarded through the configured prefix. Hexadecimal shard characters are accepted only when they match the leading characters of the checksum.

## Physical and browser acceptance

| Requirement | Evidence and result |
|---|---|
| Mac Chrome over LAN, My Juffrou | User confirmed the reader works and pages navigate. |
| Moto Chrome, My Juffrou | Pending direct user confirmation. |
| Moto touch interaction | Pending. |
| Digital Discovery 2 presentation | Package HTTP retrieval and checksum were verified. Presentation, embedded controls and fullscreen interaction remain pending. |
| Offline rendering in a fresh browser session | Pending. Earlier localhost package requests were online and do not establish offline browser operation. |
| No required browser content failures | Full browser network trace was unavailable. The current Mac reader works by user report. |
| External content availability | Not exhaustively tested. |

The H5P handler asset returned 200 JavaScript through the LAN ZIP gateway and native ZIP service. Both My Juffrou and Digital Discovery 2 package requests returned 200 application/octet-stream through the prefixed ZIP gateway. A HEAD request returned 200 and a range request returned 206. A request without browser provenance was rejected with 403.

## Content compatibility matrix

No additional content was downloaded during this acceptance. Prior imported resources remain untouched.

| Type | Available evidence | Final status |
|---|---|---|
| Video | Earlier beta1 assessment verified offline SD-hosted video playback in an isolated preview, not this production acceptance run. | Production playback pending |
| PDF | No representative production PDF was opened in this run. | Pending |
| Illustrated book | My Juffrou renders and page navigation works in Mac Chrome over LAN by user confirmation. | Mac LAN passed; Android/offline pending |
| HTML5 simulation | No production simulation was opened in this run. | Pending |
| Interactive exercise | Earlier isolated preview verified exercise playback and learner progress. Production exercise interaction was not repeated. | Production pending |

## Security, storage and lifecycle

The path fixes retain the checksum-shaped allowlist, GET/HEAD restrictions, OFFGRID authorization check, Host allowlist, origin and Referer checks, and ZIP-origin sandbox policy. The ZIP gateway does not forward Kolibri cookies. The Moto's package listener remains loopback at 127.0.0.2. No settings or user content were changed during these checks.

The current report's evidence does not establish all remaining production acceptance conditions:

- Session-specific revocation of the previously exposed browser session was not verified.
- Authenticated LAN, CSRF behavior, LAN disable/re-enable, managed Kolibri restart and OFFGRID restart need focused acceptance.
- Learner progress persistence in the current production beta installation was not tested during this run.
- Physical browser sandbox isolation and all resource requests were not exhaustively traced.

The original passwordless LAN configuration remains unchanged. No credentials were reset.

## Missing thumbnails

Corrected by [5H.5A](MILESTONE_5H5A_KOLIBRI_CONTENT_INTEGRITY.md). The 131,072-byte stat value describes a cache directory. Its SQLite metadata alone does not prove an interrupted transfer. Studio served the four PNGs at their canonical paths. The prefixed remote paths returned 404. The user subsequently verified downloaded Chif 5 playback from Library, with a separate failure in Downloads.

## Staging inventory

The read-only inventory is preserved in [5H4H4 staging inventory](5H4H4-staging-inventory.csv). It covers 1,317 archive members across 51 top-level paths. The archive contained 50,297,015 bytes of regular-file data. The observed filesystem allocation for singly linked files was up to 53,047,296 bytes. This is the maximum currently identified recoverable space, not reclaimed space.

All inventoried regular file contents matched the staging archive checksums. No pre-extraction inventory or birth-time evidence proves that every path was newly created or excludes prior files overwritten during extraction. No affected paths were removed, moved or overwritten after discovery. Cleanup remains deferred to the storage footprint assessment and requires explicit approval.

## Recommendation

### 5H.5C browser acceptance update

The user reports PASS in Mac Chrome over LAN for My Juffrou, Listen, Watch,
Practice and Create. Chif 5 passes from Library and still fails from Downloads.
Android playback/touch, cold-cache offline rendering and outstanding
session/security/lifecycle checks remain pending. Backend range checks are
recorded in [5H.5C](MILESTONE_5H5C_KOLIBRI_REMOTE_URL_PRODUCTION.md), and are
not substituted for browser playback results. Overall acceptance remains
**incomplete**; do not roll back without explicit approval.
