# Milestone 6B.4B — Secure Browser Update Backend Integration

**Result: CONDITIONAL PASS for local development and disposable isolated fixtures. Production update remains NO-GO.**

Baseline: `f374201`. Production revision remains `a35452f`. This milestone changes local source only. It did not deploy to, update, restart, roll back, or inspect mutable state on the Moto. No Kolibri runtime or production signing key was used.

## Implemented integration

The existing staged updater remains the only update engine. Settings → Application Updates now has these narrowly scoped routes:

| Method and route | Operation |
| --- | --- |
| `GET /api/application-updates/status` | Sanitized release, journal, detached-job and readiness summary. |
| `POST /api/application-updates/authorization/challenges` | Create a short-lived operation challenge bound to the browser session and runtime. |
| `POST /api/application-updates/authorization/grants` | Verify fresh admin password or local owner code plus exact confirmation, then issue a one-use grant. |
| `PUT /api/application-updates/packages` | Stream an octet-stream package into private staging under a generated UUID. |
| `POST /api/application-updates/packages/:id/validate` | Invoke the existing updater's non-executing signature, payload, compatibility, migration and storage checks. |
| `POST /api/application-updates/transactions` | Queue preparation in the detached runner. |
| `GET /api/application-updates/transactions/:id` | Sanitized durable transaction and runner status. |
| `POST /api/application-updates/transactions/:id/activate` / `cancel` | Queue a separately authorized updater operation. |
| `GET /api/application-updates/transactions/:id/recovery` | Inspect the recorded checkpoint and possible write loss; read-only. |

There is no browser restore or recovery mutation route. Global session, admin, Origin/Host validation and Shield CSRF middleware remain in the request path. No global authentication or session lifetime settings changed.

## Eligibility and authorization

The backend independently checks the canonical runtime root, private regular marker/descriptor files, matching runtime ID, explicit production-target disable marker, isolated-test-only trust purpose, supported active-release symlink contained under the runtime, private trusted public key, and installed updater. On Android it accepts only the marked `~/offgrid-update-6b3a-*` test layout and enumerated protected paths. On development it accepts only a marked fixture under the OS temporary directory. Legacy source installs, production, missing/ambiguous markers, path overlaps and unsupported trust fail closed. Frontend disabled buttons are not treated as a security control.

For password-protected configurations, a fresh administrator password is verified against the current admin session. For passwordless configurations, the browser must first have an OFFGRID session; a local helper prints a random one-use code only in the device owner's Termux terminal. The code is represented on disk only by a salted verifier and expires after two minutes. Challenges are capped at three per session per minute, code attempts consume a challenge after five failures, and password attempts are capped at five per session per minute. Grants are one-use, two-minute, bound to runtime, operation, package digest or transaction, and SHA-256 of the requesting session cookie. The grant ID and session fingerprint are carried into the private detached job and updater transaction journal; raw cookie and grant-token values are not journaled.

**Transport limitation:** the existing LAN app can use unencrypted HTTP. A local code proves a device-side action, but cannot prevent an on-path LAN observer from reading the subsequent browser submission, cookie, or grant. This implementation does not claim transport confidentiality. Production update must remain blocked until the production transport and path/trust design is explicitly addressed; this milestone did not weaken TLS, LAN, CSRF, Host, Origin or authentication settings.

## Package and execution controls

- Upload is streamed (no whole-archive memory buffer), requires a declared content length, and is capped at 512 MiB. Free space is checked before transfer and periodically during it with a 256 MiB reserve. Paths are server-generated; the package area and records must be private, regular, non-symlinked and contained by the runtime. Duplicate digests reuse the existing staged package.
- Validation calls the existing pinned Python updater with a fixed argument vector (`shell: false`). It rejects symlinked archives and validates the signed container before extracting payload files only into private temporary review storage. Package code/native modules are not executed during review.
- Preparation rechecks package bytes/digest and storage preflight. The detached runner accepts only fixed operations, validates its own runtime marker, job identity, authorization identifiers and digest, takes a single-operation lock, and invokes the existing updater with argv arrays and no shell. Durable job state survives web-process shutdown. Runner contention becomes a recorded failure instead of a stuck queued job.
- Private update storage is checked component by component: existing ancestors must be private real directories, and symlinked directory ancestors are rejected before reads or writes. The owner-code helper and detached runner repeat this check independently. A disposable runner test confirms a symlinked incoming directory cannot redirect reads outside the isolated runtime.
- The existing updater journals the authorization grant ID and session fingerprint on prepare/activation/cancel when invoked by this browser backend. CLI/previous test invocation remains compatible when those optional audit fields are absent. Activation rechecks the pointer and checkpoint space before stopping the app. Preflight rejection leaves a prepared transaction intact rather than falsely marking a healthy runtime recovery-required.
- The browser reconnects only while an operation is active, with bounded increasing delays. It follows detached queued/running state even while the journal still shows `prepared`; it stops polling when there is no job or preparation is ready. It never declares completion based merely on a reconnection or HTTP 200.
- Recovery details are sanitized and read-only. No automatic rollback was added.

Build packaging now copies both Python helpers into `build/resources/update`, where the compiled service resolves them. No new runtime dependency was added.

## Verification

| Verification | Result |
| --- | --- |
| Focused UI/API boundary and disposable authorization/runner tests | **8/8 passed.** Includes one-use/expiry behavior, session-bound grant metadata, authorization mismatch rejection, detached runner allowlisting, runner-lock contention, production-readiness fail-closed checks, shared CSRF/Host middleware wiring and absence of restore mutation route. |
| Existing isolated updater integration suite | **24/24 passed.** Reused suite now also asserts session/grant audit metadata reaches prepared and activated fixture journals. The first sandboxed attempt could not bind the fixture health server; the suite passed on the approved local-loopback test retry. |
| Signed package validation checks | **3 passed:** valid package is checked without execution, tampered signature rejected, symlink package rejected. |
| TypeScript typecheck | Passed with Node 24. |
| Production application build | Passed with Node 24; helpers were present in built resources. Existing unresolved topographic asset and large bundle advisories remain. |
| `git diff --check` | Passed. |
| Browser visual review | Local disposable-source preview inspected in both themes at 360×800, 390×844, 768×1024, 1024×768, 1440×900, 1920×1080, plus the normal desktop window. DOM widths stayed within the viewport (no horizontal overflow). The dark and light themes, disabled source-runtime controls, synthetic progress and recovery-required states, focus movement, and mobile navigation were inspected. Browser console error list was empty. Screenshots were inspected inline but the browser tool did not provide a workspace file export, so no screenshot binaries are included in the repository. |
| Browser live mutation flow | **Not performed.** The preview used an unmarked source runtime and correctly showed update actions disabled. Automated tests cover the owner-code and detached-runner helpers; a full browser upload/validation/prepare flow against a marked runtime remains for 6B.4C. No browser-driven activation was attempted. |
| Moto ADB/storage | Fresh read-only measurement unavailable: `adb devices -l` failed because the local ADB daemon could not install its smartsocket listener (`Operation not permitted`). Prior reported Moto free space is approximately 17.93 GiB and is stale; this is below the 20 GiB warning threshold. No device action or package transfer occurred. |

## Production blockers and next step

Production is explicitly unsupported: no adapter for `$HOME/nomad-m2b` and `$HOME/.nomad_env`, no production signing trust, no production authorization policy, no live production CSRF/session/Host/Origin exercise, and no optional-service compatibility sign-off. The passwordless code-over-HTTP limitation also needs a transport decision. No update controls are enabled for a production/source runtime. Do not deploy from this milestone. Continue with 6B.4C only in isolated fixtures; production readiness and deployment require separate design, evidence and approval.

## Storage closeout

| Device/filesystem | Before | After | Disposition |
| --- | ---: | ---: | --- |
| Mac volume containing checkout | 23 GiB free (rounded) | 23 GiB free (rounded) | No material change visible at `df -h` precision. Reused `admin/build` (35 MiB at closeout); no additional package archive was created. |
| Moto shared/Termux storage | Prior report ~17.93 GiB, not fresh | Not measurable | ADB startup failed with `Operation not permitted`; warn: prior figure is below 20 GiB and stale. No large operation was run on device. |

The browser-preview runtime under `/private/tmp/offgrid-6b4b-preview` used about 280 KiB; it was stopped and the task-created directory was removed after review. Task-created Python bytecode caches totalled about 32 KiB and were removed. The pre-existing npm cache and recovery/source artifacts were preserved. No production artifacts or user content were removed. No storage cleanup was performed.
