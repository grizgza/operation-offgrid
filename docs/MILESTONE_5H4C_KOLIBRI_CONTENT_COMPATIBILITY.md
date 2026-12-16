# Milestone 5H.4C — Kolibri content rendering and cross-origin compatibility

## Finding

The confirmed gateway defect was an incomplete path allowlist. The browser
requested local Kolibri content files at paths such as
`/content/storage/4/5/457c808d652e79dc1b510838530943ac.png` on the Kolibri
origin (port 39251). The gateway accepted only `/kolibri/` there, so it
rejected those same-origin thumbnail and media requests before forwarding them
to the private Kolibri backend. The gateway's rejection branch returns HTTP
403 with a plain-text message. The browser showed the affected image elements
as complete with zero natural width.

The pinned Kolibri 0.19.5 source generates content-file URLs from the configured
URL path prefix and stores them in the two-level, checksum-based `content/storage`
layout. The live browser's generated URLs were root-relative, exposing the
missing gateway route. The exact path form and filename validation are visible
in Kolibri's [0.19.5 content path implementation](https://github.com/learningequality/kolibri/blob/v0.19.5/kolibri/core/content/utils/paths.py).
This was a gateway compatibility failure, rather than a failed CORS check or a
frame-header rejection. The separate ZIP-content route was not the source of
the broken image requests.

The production Education settings endpoint reported Kolibri `0.19.5` running
and healthy, with its existing content assignment set to the removable
microSD volume `FF72-BBDE`, available and writable, with about 52 GiB free.
The current signed-in learner's Library showed no downloaded items. The
Explore Libraries screen showed remote catalog content that requires internet
access. Therefore, this session could reproduce the gateway path failure but
could not verify the existence or offline playback of the user's actual
downloaded lesson files. No content, accounts, progress, assignments or
network settings were changed.

## Correction

The Kolibri gateway now recognizes only its exact content-file URL shape on
the Kolibri application origin: two single-digit shard directories followed
by a 32-character hexadecimal checksum, the optional upstream `-data` suffix,
and an alphanumeric file extension. Requests must be `GET` or `HEAD` and same
origin. When Fetch Metadata is absent, the request must carry a Kolibri-origin
referer. The existing OFFGRID session authorization still runs before the
private backend is contacted. The backend remains bound to `127.0.0.2`.

The fix does not admit arbitrary `/content/` paths, writes, alternate hosts,
cross-origin reads, encoded traversal, or non-checksum filenames. Existing
range forwarding and the response `Content-Range` and `Accept-Ranges` headers
remain in the gateway. Redirects from this route stay on the Kolibri origin
and within the same checksum-file route. Kolibri cookies are not accepted or
set for media responses. Theme HTML injection and the application-specific
frame policy remain limited to the trusted `/kolibri/` application route.

The separate `/zip-lab/` listener, its cookie-free requests, private backend,
and frame-ancestor policy remain unchanged. No global CSP, CORS, CSRF,
authentication, or frame protections were relaxed. OFFGRID credentials are
still passed only to the OFFGRID authorization endpoint, not to Kolibri.

## Differential compatibility checks

| Configuration | Observation |
| --- | --- |
| Native Kolibri backend from Termux | A request to the private `127.0.0.2:39253` backend for the same checksum path returned `404 Not Found` with Kolibri headers. This listener remained private and was not exposed to LAN clients. |
| Production gateway as a top-level browser page | Opening `/kolibri/` from a separate top-level Chrome tab returned the existing `403 Cross-origin gateway request rejected`. The route is intentionally constrained to its trusted application origin and parent workspace. |
| Embedded OFFGRID Education workspace | Android Chrome loaded the Education shell and Kolibri sign-in page over LAN. Mac Chrome loaded the authenticated Kolibri Library inside the workspace, displaying an empty learner Library and an internet-required remote catalog. The observed checksum request returned the same upstream `404` as the private backend. |

The differential confirms the gateway was the source of the missing-resource
`403` behavior, while the named checksum file is absent from Kolibri's local
store. No installed lesson package was available to compare rendering across
all three configurations. The gateway's intentional top-level restriction is
preserved.

## Focused verification

| Area | Result |
| --- | --- |
| Kolibri 0.19.5 running on the Moto | Verified by the authenticated OFFGRID service-status endpoint. |
| Content storage assignment | Removable microSD `FF72-BBDE`, available and writable; approximately 52 GiB free. |
| Actual learner library | Empty for the current signed-in learner. Remote Explore Libraries content is labelled as requiring internet. |
| Reported thumbnail request | Root-relative `/content/storage/<digit>/<digit>/<32-hex-checksum>.png`; browser image rendered with zero natural width before correction. Gateway policy rejected the route with its 403 path rejection before backend forwarding. |
| Content-path policy tests | Pass for same-origin GET/HEAD, both ordinary and `-data` file names. Rejects writes, cross-origin callers, ZIP-origin callers, malformed checksum paths and traversal. |
| Kolibri ZIP policy | Existing `/zip-lab/` GET/HEAD-only and origin checks retained. |
| TypeScript typecheck | Passed. |
| Production build | Passed. Existing Vite asset-not-found and large-chunk warnings remain unrelated. |
| Actual installed local lesson file, media type and file existence | Not verified because the current learner Library had no downloaded items. |
| Offline lesson interaction and progress persistence | Not verified for the same reason. No network mode changes were made. |

The Mac Chrome LAN inspection also showed repeated LevelDB write errors from
the browser's ad-blocking extension. Those errors are in the local browser
profile and are not evidence of an OFFGRID or Kolibri server failure. No
credential or cookie values were captured.

## Compatibility and security notes

Kolibri application assets and APIs remain under `/kolibri/` on port 39251.
Checksum-addressed local content files are served through the restricted
read-only path exception on that same origin. Interactive ZIP lessons remain
on port 39252 under `/zip-lab/`. Kolibri backends remain private on
`127.0.0.2:39253` and `127.0.0.2:39252`. The OFFGRID parent stays on its
existing application origin. Gateway handling continues to preserve MIME,
range and streaming headers, and revalidates redirects against the source
origin and path class.

This focused correction covers resources stored as Kolibri checksum-addressed
content files. Images, audio, video, PDF, EPUB, ordinary API responses and
interactive HTML5/H5P packages were not all present in the active production
learner library, so their end-to-end rendering remains unverified in this
milestone. The pre-existing isolated ZIP security and playback tests documented
in 5H.1B remain useful supplemental evidence, not a substitute for testing the
user's installed lessons.

## Deployment and physical verification

Revision `a92ceb4` was deployed to the Moto G Power (2026) on December 15,
2026. The source archive checksum was verified in Termux. The Android build
reused the installed ARM64 dependencies. Its first attempt hit Node's default
1 GiB heap limit before the existing release was stopped. A retry with a 2 GiB
V8 heap completed in 48.23 seconds. The deployment then stopped the prior
managed release, started the new release, passed the application health check,
and reported `SQLITE_INTEGRITY=ok`. The previous source remains at
`nomad-src-5h4b-8eb0427` as the rollback source. No package or OS upgrades were
made.

Android Chrome opened the deployed Education workspace over LAN and rendered
the embedded Kolibri home facility and sign-in page. Mac Chrome over LAN
rendered the authenticated Kolibri Library. It displayed the user's empty
Library and the remote catalog's internet requirement. The direct top-level
Kolibri gateway navigation was rejected by the existing origin policy. That
behavior is consistent with the protected embedded-workspace architecture.
The application health endpoint returned HTTP 200 over LAN.

Focused LAN checks to the observed `/content/storage/4/5/457c808d652e79dc1b510838530943ac.png`
path returned the upstream Kolibri 404 page for an unauthenticated same-origin
read, confirming the gateway forwarded the request. A POST and a cross-site
GET both returned gateway HTTP 403. The separately isolated ZIP gateway and
backend configuration were unchanged. The backend remains bound to
`127.0.0.2`; no direct Kolibri backend listener was opened to the LAN.

Cold-cache offline rendering, lesson interaction, progress persistence, and
end-to-end thumbnail/media playback could not be verified because the current
learner Library has no downloaded lesson files. No WAN or mobile-data settings
were changed. No screenshot is claimed for local content that is not installed.
