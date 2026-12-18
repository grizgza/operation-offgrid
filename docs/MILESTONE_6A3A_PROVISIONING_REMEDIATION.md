# Milestone 6A.3A — Fresh Provisioning Remediation

**Disposition: CONDITIONAL PASS.** The isolated CyberChef installation now
initializes in Android Chrome and passes the requested focused operations.
The earlier “Decompressing malware…” screen could not be reproduced after
restarting the isolated runtime, so its exact cause is not confirmed and no
source correction was justified. Easy Setup's `IconCpu` source correction is
present and was already physically verified in the isolated release; it still
awaits production deployment.

## Scope and preservation

- Production remained at revision `a35452f` under `$HOME/nomad-m2b`.
- Read-only inspection found no production changes. Production `/api/health`
  returned HTTP 200 after the isolated test runtime was stopped.
- No production process, configuration, data, CyberChef files, Kiwix files or
  ZIMs were changed. No radios were disabled and no large content was added.
- The isolated runtime was `$HOME/offgrid-6a2-acceptance`, with web port
  18081, Redis port 16380, and its previously configured Kiwix port 18082.
  Its managed Redis, web and worker processes were stopped after the browser
  verification; supervisor status showed no managed processes and isolated
  `/api/health` became unavailable. Kiwix was not started during this follow-up.

## CyberChef investigation

The fresh install used the pinned CyberChef 11.7.0 release. The source installer
in `admin/app/services/native_cyberchef.ts` pins archive SHA-256
`8860c4eea8b35e6a1d2ab1ad34a207494787fdce4141f7b60b8b3837fb3a7acd`, validates
the archive before extraction, and checks the entry point and required files.
The isolated installation contained 135 files and occupied 81,884 KiB.

The comparison with the existing production installation was read-only. Both
CyberChef trees reported version 11.7.0, 135 files, the same measured size, and
identical per-file SHA-256 inventories. Representative matching fingerprints:

| Asset | Bytes | SHA-256 |
| --- | ---: | --- |
| `CyberChef_v11.7.0.html` | 75,001 | `4e20a6b6418a99c3c62cd8d02678d56c28d3074381ee704e81a0006ae2a8891f` |
| `assets/main.js` | 13,695,062 | `6bb31bde4c9ef6a38af6d9be1ca7d110e897276476efcba73a24009572dae418` |
| `assets/main.css` | 664,082 | `7f43bab5e41318ae2d9bbd19a10230d2f32043e3d73d16f67f2643222554ef28` |

Android Chrome initially showed the unresolved “Decompressing malware…” state
in 6A.3. On follow-up, after only the isolated OFFGRID runtime was started,
CyberChef rendered its complete interface and 506-operation catalog. DevTools
showed local HTML, JavaScript, CSS, fonts and images returning successful
responses with the expected MIME types; no failed network requests or
JavaScript exceptions were captured. The only console notice was Chrome's
deprecated `apple-mobile-web-app-capable` metadata warning. The served entry
page retained its same-origin frame restriction (`X-Frame-Options: SAMEORIGIN`
and `frame-ancestors 'self'`) and local script policy; static assets kept their
own restrictive frame headers. No CSP weakening or external dependency was
needed. Worker-backed application startup completed sufficiently for the
operations to run. The browser cache was not explicitly disabled, so cache
behavior was not isolated as a variable.

This evidence rules against a damaged archive, incomplete extraction, a
persistent asset-path/MIME failure, or a reproducible CSP/browser exception.
It does not establish whether the original screen was a first-load delay, a
transient runtime condition, or another temporary cause: the isolated restart
and browser reload were not separated as causal experiments. No CyberChef
code, theme, asset, service workflow or production file was changed.

## Focused Android Chrome verification

The installed local release was opened through the isolated OFFGRID workspace.
The following transformations completed in the browser with automatic baking:

| Operation | Input | Observed output |
| --- | --- | --- |
| Base64 encode | `OFFGRID` | `T0ZGR1JJRA==` |
| Base64 decode | `T0ZGR1JJRA==` | `OFFGRID` |
| SHA-256 | `OFFGRID` | `b728e01ff9e26d28c0613ec7d93020eb63399aa61f01ea5f14cee09a418258d4` |
| JSON formatting | `{"offgrid":true,"services":["offline","local"]}` | Indented object and array output |

The sample inputs were processed by the locally installed CyberChef bundle.
No external request or server-side transformation was required. This was a
focused physical smoke check, not exhaustive CyberChef acceptance. Production
CyberChef was not modified or retested through authenticated UI.

## Easy Setup correction and package inputs

`IconCpu` remains included in the Tabler icon import in
`admin/inertia/pages/easy-setup/index.tsx`; the already accepted 6A.3 physical
wizard flow passed after the correction. The Android package pipeline builds
the application from `admin/build`, and `scripts/package-production.sh` copies
that build output. A future package produced after compiling the current source
therefore includes the correction. The existing production revision/package
`a35452f` predates it; deployment is still pending. This milestone did not
rebuild or deploy a package.

## Provisioning status and remaining gaps

| Area | Evidence and disposition |
| --- | --- |
| Easy Setup | Isolated Android wizard rendered and completed the accepted Essential content plan. `IconCpu` source correction is accepted, not deployed. |
| Kiwix | Five small ZIMs were downloaded in 6A.3; FreeCodeCamp opened and rendered through the isolated library. No reinstall or redownload was done here. Offline-radio playback remains explicitly unverified. |
| CyberChef | Isolated install and focused Android Chrome operations pass. The original transient decompression screen has no confirmed cause. |
| EmulatorJS/ROMs | Not installed in this fresh runtime: no authorized disposable ROM fixture/library was available. Existing EmulatorJS service acceptance evidence remains separate and is not repeated. |
| Translation | Not installed in this fresh runtime because no authorized language-pack destination was configured. Existing Bergamot and translation acceptance evidence remains separate. |
| Maps | Catalog and selection UI were already exercised, but no small PMTiles fixture was available; smallest regional content was hundreds of MiB or larger. No archive was downloaded. |
| AI | No model was installed or selected; inference was not tested. Existing AI acceptance evidence is unchanged. |
| Kolibri | Correctly absent from the isolated runtime. Production Kolibri and its content were not modified. |
| Offline operation | Not tested with Wi-Fi/mobile data disabled. Radios were left untouched to preserve the production LAN. Offline recovery/prerequisite validation remains deferred to 6D. |
| Optional-service failure paths | Partial download, cancellation/interruption and repeat-install cases remain unverified across the complete provisioner set; focused existing unit coverage is not generalized to those paths. |

These are explicit physical acceptance gaps rather than newly confirmed
provisioning defects. 6A.4 can proceed as a **conditional acceptance** milestone
with the gaps carried forward. Large collections or device storage changes
still require the applicable approval and safe isolated destination.

## Verification and closeout

- Production source/runtime identifier remained `a35452f`; no production
  deployment or restart occurred.
- Production health: HTTP 200 at `/api/health` after isolated shutdown.
- Isolated supervisor: Redis/web/worker each reported no managed process after
  stop; isolated `/api/health` was unavailable as expected.
- No automated tests or package builds were needed because no code changed.
- `docs/MILESTONE_6A3_OPTIONAL_SERVICE_PROVISIONING.md`,
  `docs/ANDROID_INSTALLATION_GUIDE.md`,
  `docs/OFFGRID_CONSOLIDATED_ACCEPTANCE_MATRIX.md`, and `PROJECT_STATUS.md`
  record this follow-up and the remaining conditional status.
