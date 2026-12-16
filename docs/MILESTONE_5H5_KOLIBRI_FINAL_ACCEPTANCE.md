# Milestone 5H.5 — Final Education Platform Acceptance

## Current production state

- Kolibri 0.20.0-beta1
- Moto release f6d878a
- Runtime `~/nomad-m2b`
- Native Kolibri address remains 127.0.0.2
- Health returned HTTP 200 and OFFGRID SQLite integrity returned ok after deployment.
- Original Kolibri 0.19.5 runtime and verified pre-upgrade snapshot remain preserved. No rollback occurred.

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

The additionally reported PNG `0b40fb11bfe3156ae08c95bd9500fdc1.png` is absent as a complete file from the configured content store. Read-only inspection found only `0/b/0b40fb11bfe3156ae08c95bd9500fdc1.png.chunks` at 131,072 bytes. The native backend returned 404 for the complete file path. This confirms an incomplete content transfer for this asset, rather than a hexadecimal shard rejection. The prior three missing PNGs also returned 404, and available inspection showed no complete local files. Their upstream availability and import completeness remain unknown. A fourth local PNG under a hexadecimal shard returned 200 after the prefix correction. My Juffrou renders, so missing thumbnails are nonblocking for the confirmed Mac reader flow. No content files were modified.

## Staging inventory

The read-only inventory is preserved in [5H4H4 staging inventory](5H4H4-staging-inventory.csv). It covers 1,317 archive members across 51 top-level paths. The archive contained 50,297,015 bytes of regular-file data. The observed filesystem allocation for singly linked files was up to 53,047,296 bytes. This is the maximum currently identified recoverable space, not reclaimed space.

All inventoried regular file contents matched the staging archive checksums. No pre-extraction inventory or birth-time evidence proves that every path was newly created or excludes prior files overwritten during extraction. No affected paths were removed, moved or overwritten after discovery. Cleanup remains deferred to the storage footprint assessment and requires explicit approval.

## Recommendation

The H5P path compatibility correction is accepted for Mac Chrome over LAN. Overall Education Platform acceptance remains **incomplete** until physical Android interaction, offline browser operation, representative production formats and the remaining security/lifecycle checks are verified. Retain beta1 and its rollback resources pending that work. Do not mark the untested items passed.
