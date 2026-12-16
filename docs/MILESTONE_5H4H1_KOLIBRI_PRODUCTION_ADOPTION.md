# Milestone 5H.4H.1 — Kolibri Beta Content Gateway Compatibility

**Date:** 2026-12-16  
**Active application revision:** `805e59f` on the Moto  
**Kolibri:** `0.20.0-beta1`  
**Decision:** Incomplete; beta remains active at the user's direction. No rollback was performed.

## Current state

The user resumed the 5H.4H production trial after post-reboot recovery and
explicitly prohibited rollback without approval. The beta is still installed
and managed by OFFGRID from `~/nomad-m2b`. The preserved pre-upgrade snapshot
and 0.19.5 runtime remain in place. The existing imported GDL item, “My
Juffrou,” was retained.

The health-checked deployment of `805e59f` returned `{"status":"ok"}`. Mac
Chrome over LAN rendered the Education Platform and signed-in Kolibri channel
library. Opening “My Juffrou” after a fresh navigation still produced a blank
reader panel. Therefore, the 805e59f gateway change did **not** resolve the
reported rendering failure, and the milestone is not accepted.

## Reader request and frame investigation

The browser accessibility tree and DOM confirmed this live hierarchy:

1. OFFGRID `/education` embeds `http://192.168.50.54:39251/kolibri/`.
   Its iframe sandbox is `allow-scripts allow-same-origin allow-forms
   allow-downloads allow-modals allow-popups`.
2. Kolibri embeds the ZIP content document at
   `http://192.168.50.54:39252/zip-lab/content/static/sandbox/sandbox-43a7d7593a8e95db154b.html`.
   Its sandbox is `allow-scripts allow-same-origin`.
3. That sandbox embeds `../h5p/h5p-3bf25ae3e300269b3996.html`; it has no
   additional sandbox attribute. It remains subject to its ancestor sandbox.

The loaded H5P frame had a bundled script and an empty body with no rendered
images. The existing browser report identified an `AdaptiveHttpReader` handler
initialization error with HTTP 403. However, the exact failing XHR/fetch URL,
path, method, `Origin`, `Referer`, `Sec-Fetch-*` headers, cookie availability
(names only), redirects, and the gateway's decision for that request were not
captured. The specific rule causing that earlier 403 is therefore **not
confirmed**. A possible checksum-addressed `/content/storage/...` request was
theory from source inspection, not an observed failed request. The deployed
patch's failure to restore rendering means that theory is insufficient and
must not be treated as root cause.

No evidence shows whether the H5P handler's earlier 403 is the sole cause of
the blank panel or a separate browser error. No server trace was captured to
correlate request/redirect/response events. The resource remains in place.

## Narrow gateway change and result

Commit `805e59f` added a read-only route for the exact two-level,
checksum-addressed `/content/storage/<digit>/<digit>/<32-hex-hash>` file form
on the isolated ZIP gateway. It permits only GET/HEAD, same-origin requests,
and still requires the OFFGRID session authorization check. The ZIP gateway
forwards those requests to the main Kolibri backend on its loopback address;
it does not send OFFGRID or Kolibri cookies upstream. Cross-origin/write
requests, other paths, and unsafe path forms remain rejected. Existing frame
sandbox attributes and the three-origin arrangement were left intact.

Focused policy tests passed 8/8, TypeScript typecheck passed, and the
production build passed. The Moto updater reported a healthy application and
backed up the prior app build inside the retained beta-trial archive. After
fresh navigation, the GDL reader was still blank. Since no failed request was
observed, this change is a secure compatibility allowance, not a verified
root-cause correction.

## Comparison and acceptance status

- **Native beta:** Kolibri 0.20.0-beta1 is detected as Operational, and its
  channel library renders over the actual OFFGRID gateway.
- **Existing 5H.4G three-origin assessment:** its successful video/exercise
  and isolated-preview evidence remains valid for those test resources; it
  does not demonstrate that this imported GDL H5P item works in the production
  gateway.
- **0.19.5 versus beta renderer:** the prior H5P `AdaptiveHttpReader` 403 was
  observed in beta. This focused task did not capture a comparable 0.19.5
  request trace or establish a renderer behavior change as the cause.
- **Mac LAN:** OFFGRID and the Kolibri channel library were reachable with the
  temporary authenticated test session. “My Juffrou” remained blank.
- **Android LAN:** this session did not complete reader verification in
  Android Chrome.
- **Offline, cold cache:** not verified for the actual GDL item because its
  reader did not render.
- **Interactive resource:** not tested; no additional content was imported.
- **Auth, CSRF, LAN controls, lifecycle:** full authenticated/unauthorized
  LAN, post-login CSRF, LAN disable/re-enable, and OFFGRID restart acceptance
  were not completed in this focused session. Earlier health checks and
  restart evidence remain in 5H.4H.
- **Health:** HTTP health endpoint returned 200 / `{"status":"ok"}` after
  deployment and after restoring access settings.
- **Access preferences:** restored to the previous passwordless profile with
  LAN enabled; the temporary saved administrator password was removed.
- **Rollback:** none. The beta, imported GDL item, original runtime, and
  verified pre-upgrade snapshot remain available.

## Diagnostic deployment review block

A temporary opt-in metadata trace was prepared to record the URL path, method,
Origin/Referer/Fetch Metadata, cookie presence and names only, authorization
decision, upstream response code and redirect path. The automatic approval
review rejected running its staged updater because the updater could restore
the previous build if health failed, conflicting with the user's explicit
no-rollback-without-approval instruction. The trace was not deployed or run;
no alternative deployment path was attempted. Temporary staged diagnostics
files were removed. The rejection is not evidence that a rollback occurred.

## Required next work

The milestone remains open until the actual failing request and rejecting
security rule are captured without cookie values, and the existing GDL
resource renders in Android Chrome and Mac Chrome, including cold-cache
offline operation. Then complete the remaining authentication, CSRF, LAN and
lifecycle checks and restore the saved access profile. No further beta
content should be imported unless needed for the specifically requested small
interactive-resource check. Do not roll back without the user's explicit
approval. If a verified security vulnerability appears, contain the affected
Education Platform service and report it promptly.
