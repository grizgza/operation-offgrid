# Milestone 5J.4B — Controlled Deployment and Conditional Functional Acceptance

**Disposition:** the approved consolidated application corrections are deployed. Functional acceptance is conditional and explicitly partial; this report does not claim that every historical or outstanding physical check passed.

| Reference | Result |
|---|---|
| Production before deployment | `f5137e5` |
| Deployed production source | `a35452f499538117374483e21d0d40764a9324a6` |
| Candidate source archive | 27,524,024 bytes; SHA-256 `06e037218c512b1c89751a74ee16d6c8802ba9a83a75bd3158744bf491f76539` |
| Prepared fresh-install package | Revision `a35452f`; unchanged, not used to update production; SHA-256 `caf7fff8f0d5b2fbf2ca29626c9647587af7696bc9d62de4478318e6013c7411` |
| Production runtime | `$HOME/nomad-m2b`; persistent environment file `~/.nomad_env` |
| Session revocation | 3,203 file-store session records destroyed through Adonis `SessionCollection.destroy`; zero of those records remained |
| Database migration | None |
| Kolibri restart/upgrade | None |
| Rollback | None; current and prior source releases remain retained |

## Source review and deployment

The application change since production is limited to the 5J.2 mobile header correction in `admin/inertia/layouts/AppLayout.tsx`: the redundant “Command Center” label is hidden below the `sm` breakpoint, and the back link retains the accessible name “Back to Command Center.” The other tracked source changes since `f5137e5` are focused assertions for that layout and Android archive package hygiene. No authentication, Kolibri, storage, database or service behavior was changed.

The 26.25 MiB source archive was created from commit `a35452f`, checksum-verified on the Moto, and extracted to a fresh immutable source directory. It reused the existing Termux Node `v24.23.0` ARM64 dependency tree. Compiler preflight, TypeScript typecheck and production build passed on-device. The stable source alias was switched only after those checks. The existing managed core stop/start procedure produced a short application interruption. No automatic rollback logic was used.

Preflight confirmed production health HTTP 200, SQLite integrity `ok`, `$NOMAD_HOME=/data/data/com.termux/files/home/nomad-m2b`, the active `f5137e5` source, the retained `d29d3cb` source, 51 existing backup entries, the patched Kolibri beta runtime, and the unchanged environment-file SHA-256. Post-deployment checks confirmed the stable alias resolves to `nomad-src-ai-a35452f`, Node 24/ARM64, HTTP 200 on loopback and LAN, SQLite integrity `ok`, managed Redis/web/worker running, and the environment file unchanged. The old `f5137e5` and `d29d3cb` source trees remain available. No database migration ran.

## Focused acceptance results

| Area | Result |
|---|---|
| Production health and managed core | PASS: `/api/health` returned `{"status":"ok"}` locally and at `192.168.50.54`; Redis, web and worker report running. |
| SQLite and persistent runtime | PASS: integrity check `ok`; production root and environment file preserved; no migrations. |
| Mobile header correction | PASS at source/build level: the physical Android production bundle contains the accessible back-link label and mobile visibility class. The authenticated page was not visually reopened after session revocation. |
| Existing navigation | Source and production bundle build passed. Protected navigation requires a fresh sign-in; no login UI test was repeated. |
| Storage availability | PASS for availability checks: internal shared storage and microSD `FF72-BBDE` both report readable/writable. No files were created or changed. |
| Kolibri LAN gateways | PASS for listener/authentication boundary: Android socket inspection showed gateways on `192.168.50.54:39251` and `:39252`; requests with expected embedding Referer reached the OFFGRID sign-in gate (HTTP 401). The Kolibri backend remains bound to `127.0.0.2:39253`; direct access at the LAN address failed (HTTP `000`). No Kolibri restart occurred. |
| Unauthorized access | PASS: unauthenticated `/home` returned 302 to login; a real protected API GET (`/api/custom-service-cards`) returned 401. |
| Cross-origin mutation / CSRF boundary | PASS for the live origin guard: a disposable cross-site PUT to `/api/settings/access` returned 403 before the handler; the administrator settings file hash was unchanged. A same-origin invalid-token mutation with an authenticated user session was not exercised. |
| OFFGRID sessions | PASS for server-side revocation: 3,203 session files were processed through the configured Adonis file-store session-destroy API; 17 held unexpired readable records before revocation; zero records/files remained for those IDs. No identifiers or values were emitted. The configured session age was not used as evidence. |
| Accounts and credentials | PASS for preservation: administrator settings hash unchanged; no password or secret rotation. Existing users were signed out as authorized. |
| LAN disable/re-enable | Not tested. The test requires changing the saved LAN listener setting and restarting the service twice. No setting was changed without separate approval. |
| Authenticated LAN page access | Previously confirmed by the owner in 5J.3A. Not rechecked after this deployment because session revocation signed out all users and the owner requested no login retesting. |
| Android Kolibri lesson playback | Not verified after deployment. It requires a fresh OFFGRID/Kolibri browser sign-in; no credentials were requested or entered. |

The store records for every preexisting session ID were destroyed, so the old session cookies have no server-side session state to authenticate against. The post-revocation protected-route checks returned their expected unauthenticated responses. A new browser session must sign in again.

## Explicit defect disposition and known issues

The project owner accepts deferring Chif 5 playback from Kolibri Downloads. The defect remains **unresolved and visible in the acceptance matrix**; this deployment made no Kolibri changes and no additional defect investigation was performed. Verified evidence remains: Chif 5 plays from Library (previous user confirmation); its completed microSD MP4 is 4,343,637 bytes with a matching content-addressed checksum; and the native Kolibri route returned HTTP 206 `video/mp4` with valid byte-range headers. These facts do not demonstrate successful playback from Downloads.

## Outstanding acceptance and operational boundaries

- Authenticated CSRF-token rejection and authenticated post-deployment LAN navigation still lack a fresh test. The live cross-origin origin guard and unauthenticated protected-route rejection passed.
- LAN listener disable/re-enable was not tested because it would require two controlled production setting changes and service restarts. The saved preference remains `authEnabled=true`, `lanEnabled=true`, `unauthenticatedLanConfirmed=false`.
- Android Education lesson playback remains unverified after session revocation.
- A full source release recovery switch has not been rehearsed. Current and prior source trees and existing backups are retained, not described as restore-tested.
- The Android prebuilt installer remains a fresh-install prototype; it was not used to update the source-based production installation. A migration-safe prebuilt update path and restore rehearsal belong to future installation/recovery work.
- Automatic Kolibri LAN listener recovery after network changes remains deferred to Milestone 7C. This deployment did not restart Kolibri.
- The owner-accepted Chif 5 Downloads defect remains deferred, not fixed.

## Recommendation

**Conditional acceptance: GO to Milestone 6A with the above explicit carryovers.** The accepted Chif 5 defect is a documented deferral, not a resolved feature. The new production release is healthy and the targeted safety checks passed. Do not describe consolidated acceptance as complete: authenticated CSRF-token testing, LAN toggle behavior, and Android lesson playback remain unverified. Any later LAN toggle test must first be approved with its exact setting changes and two service interruptions; no such changes were made here.
