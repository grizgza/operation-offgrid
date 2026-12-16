# Milestone 5H.4H.2 — Read-Only Kolibri Reader Diagnostics

**Date:** 2026-12-16  
**Application:** `805e59f`  
**Kolibri:** 0.20.0-beta1  
**Result:** Incomplete; no production configuration or service changes made.

## Reproduction and current evidence

The previous Mac Chrome session rendered the Education Platform and GDL
channel, but “My Juffrou” showed a blank reader. In 5H.4H.1 the same item
remained blank after a fresh navigation using the deployed `805e59f` gateway.
The 5H.4H.1 screenshot and report document that observation. This turn did
not reproduce a fresh browser network trace because the Chrome DevTools
Network panel and its preserved request log were not exposed through the
available browser-control interface.

The live frame hierarchy observed in that session was:

| Frame | URL | Sandbox |
| --- | --- | --- |
| OFFGRID parent | `/education` | N/A |
| Kolibri | `http://192.168.50.54:39251/kolibri/` | `allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-popups` |
| ZIP content sandbox | `http://192.168.50.54:39252/zip-lab/content/static/sandbox/sandbox-43a7d7593a8e95db154b.html` | `allow-scripts allow-same-origin` |
| H5P document | `../h5p/h5p-3bf25ae3e300269b3996.html` | No additional sandbox attribute; inherited the ancestor sandbox |

The H5P document's visible body was empty and had a bundled H5P script, with no
rendered image elements. The earlier browser console report recorded an
`AdaptiveHttpReader` initialization error with HTTP 403. It did not preserve
the request details. The frame values above are DOM-observed; URL, method,
status, initiator, response MIME/body, redirect chain, Origin, Referer,
Fetch-Metadata headers, cookie presence, CSP/CORS errors, and failed-resource
list were not obtained in this read-only pass.

## Read-only network check

A temporary ADB forward to the existing app listener (`tcp:18080` → `tcp:8080`)
was created as permitted, but a host-side health probe through that forward
could not connect. The forward was removed immediately. No native Kolibri
forward was created because the reachable loopback backend address and a
working USB-forwarding path were not validated in this pass. Direct native
rendering therefore remains untested. No gateway policy or origin setting was
weakened.

## Content and gateway analysis

The prior inspection of `kolibri_gateway_policy.ts` and
`kolibri_gateway.ts` found that the deployed app permits only the scoped
Kolibri and ZIP paths, performs OFFGRID session authorization, filters
upstream cookies, and restricts the added content-storage route to
checksum-shaped GET/HEAD paths. The root cause of the observed 403 cannot be
identified from source alone. The checksum-path allowance in `805e59f` did not
make the actual reader render, so it is not accepted as a fix.

This pass did not inspect production Kolibri records or read files from the
assigned microSD path. The reported 2 MB import size is not sufficient proof
that every file needed by the renderer is present. No educational database or
content files were opened or modified. The integrity, renderer type, resource
references, file inventory, sizes and hashes remain unknown.

No native-versus-gateway comparison was possible. The successful isolated
beta assessment concerned its own test resources and does not establish that
this imported GDL H5P package renders through the production path. A beta
renderer regression, missing/corrupt package asset, generated URL mismatch,
gateway policy/session denial, redirect behavior, CSP, sandbox, and a separate
browser error remain possible; none is confirmed.

## Root cause and next evidence required

**Confirmed root cause:** not established. The first failure preventing actual
content rendering is unknown. In particular, the reported H5P 403 is not
proven to be the root cause rather than a separate failed request.

The next diagnostic pass needs a Mac Chrome DevTools Network capture with
Preserve log and Disable cache enabled while opening “My Juffrou.” For each
failure, retain URL/path, method/status, initiator, MIME, redirect chain,
response body, relevant request headers, and cookie **presence/names only**;
redact all cookie values. Capture Console CSP/CORS exceptions alongside it.
Then correlate the exact request to the 805e59f policy branch and upstream
status. Read-only Kolibri metadata and SD file-list/hash checks require a
working Termux-side command path; direct native comparison additionally
requires a verified USB forward to the current listener. These gaps must be
resolved before any proposed correction is justified.

## State and safety

- No OFFGRID or Kolibri rollback, deployment, restart, policy update, database
  write, content extraction, or content deletion occurred.
- Kolibri 0.20.0-beta1, “My Juffrou,” the verified pre-upgrade snapshot and
  original 0.19.5 runtime remain untouched.
- The prior passwordless/LAN-enabled access preference remains as restored in
  5H.4H.1.
- The temporary ADB forward was removed.
- No correction is proposed until the failing request and rejecting condition
  are confirmed. No application change is implemented by this assessment.
- Production health for this turn could not be rechecked via USB because the
  forward failed. The last successful health check after the 5H.4H.1 deploy
  returned HTTP 200; recheck after the next approved diagnostic session.
- `PUBLIC_DOMAIN_EBOOKS_REPORT.md` was left untouched.
