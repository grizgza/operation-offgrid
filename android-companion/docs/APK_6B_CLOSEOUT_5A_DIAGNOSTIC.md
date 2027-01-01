# APK.6B.CLOSEOUT.5A — Enrollment investigation

**Public distribution NO-GO.** Diagnostic work only. The physical Companion remains 1.0.12 and the server remains 1.0.3. No enrollment retry or activation was performed.

## Findings and confidence

The configured public acquisition URL is unavailable. An unauthenticated GET and HEAD of the exact URL returned HTTP 404 without redirects. The GitHub API returned 200 for the repository, 404 for the v1.0.3 release, and listed only v1.0.0 in the release inventory. This is a confirmed broken acquisition dependency at investigation time.

The precise exception on the Moto is **unconfirmed**. Closeout 5 captured only the generic eligibility message, and retained Companion logs contained no exception class. The catch in `UnifiedEnrollmentCard` covers acquisition, transport setup and execution. It does not preserve the exception. If the cached pinned bundle was absent or invalid and the device received the observed 404, `UnifiedEnrollment.acquire` would reject at `require(c.responseCode == 200)` with an IllegalArgumentException before creating the Termux transport. Other exceptions in the catch remain possible. The device's response code and cache state were not captured. No exact physical rejection inside the Python verifier has been established.

## Expected and observed

| Identity | Expected | Observed |
| --- | --- | --- |
| Legacy bundle SHA-256 | `f6167c977fd81fa2e2b70b8a17eabd1c0f14f8a6218909791aa478a53589a05c` | Local bundle matched, 152,591,755 bytes; live preflight accepted it |
| Revision | `5fe86739853ca0a05781116825dccee11c7712ed` | Live preflight returned the same revision |
| Manifest SHA-256 | `8d7c915cf10e149084855208dbe1a697a68d64a70e6b2320e942dd22fbbd7c04` | Local signed manifest; physical manifest was supplied by the read-only probe |
| Signature SHA-256 | `2926cd4289cb14e07063dae79d7824cfab2722290122d10126c7614e433db3d4` | Local signature verified with Node crypto, exit 0 |
| Signing SPKI fingerprint | `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af` | Local key matched the independent pin; physical verifier returned the pinned signer |
| Launcher SHA-256 | `20345e47b0df9a84e0cd9ab124bbabbc599e8cb5ba8407c30961169d687ce339` | Live preflight accepted launcher and binding |
| Payload SHA-256 | `474e250328f66d02d449e91c627f30570a03072cdda420ce18b16dfd5f2f758e` | Signed local manifest value; verified by the live preflight |

Closeout 5 ran the signed Python preflight with the independently supplied local bundle. Exit 0 returned the expected revision, signer and SQLite schema version 0. Its `verify_release` compares every signed payload file, link and directory and rejects extra entries, and `inspect` also checks the supervisor, binding, configuration and SQLite integrity. Thus no missing, changed or unexpected release files were detected at that time. No per-file physical inventory was retained. The successful independent probe does not prove the Companion ran that verifier. The UI returned the generic exception message, with no command exit or callback recorded for the failed attempt. No enrollment was confirmed.

## Isolation and coverage

The full-payload qualification constructs a runtime directly from the local archive, uses ephemeral signing keys and simulated service/native execution. It calls the Python enrollment functions directly and never exercises Android acquisition, public release availability, redirect policy or the Companion-to-Termux callback. Synthetic unit fixtures likewise provide the bundle locally. The 12 focused tests passed again.

A local HTTP fixture reproduced the observed 404 response and the equivalent response-code gate rejected it before transport; a 200 control passed that gate. This models the condition and does not reproduce the unrecorded physical exception or execute the Android UI. The original URL was independently checked without downloading an asset.

The release verifier is strict about immutable release contents. Mutable config, database, logs, Redis and runtime state belong outside the release tree; installed dependencies inside the signed release remain covered. The physical preflight found no evidence of legitimate runtime mutations breaking this check. Do not relax inventory checks or trust metadata from an incoming update.

Fresh unified installation uses the locally verified distribution directory for `enroll-fresh`, so it does not use the legacy Companion download path. It still invokes the same immutable-release comparison and requires the pinned signing identity. The isolated fresh test is synthetic and does not establish Android native installation or first-run behavior. Managed update verification remains separately signed and source-bound. No broader integrity defect is established.

## Proposed correction for owner review

Provide a supported local import of the original signed 1.0.3 distribution for legacy enrollment, optionally retaining download where an authenticated asset is available. Verify the exact existing pinned length and SHA-256 before transport and retain the independent Termux signature, full inventory, launcher and source checks. Do not infer trust from the update package. Add stage-specific sanitized errors for HTTP status, redirect rejection, checksum, I/O and command callback without logging tokens or URLs containing credentials.

Scope appears limited to Companion acquisition/UI and tests if confirmed; a new signed Companion would be required for deployment. No server artifact change is currently justified. Qualify offline import, wrong or truncated files, missing assets, redirects, callback failures, valid legacy enrollment, actual installer-generated layouts and mutable-data separation. Test fresh installation and subsequent signed updates on an isolated Android environment before requesting another physical deployment.

## Missing evidence and limits

A retained device-side exception/status or a separately authorized instrumented reproduction would be needed to confirm the exact Moto branch. Neither is available from the captured evidence. No retry was authorized. Physical fresh-install qualification remains unconfirmed. Hotspot testing remains deferred.

## Storage and preservation

At closeout, Mac available space was 11,839,948 KiB; Moto internal 72,201,860 KiB and microSD 53,664,896 KiB. No large builds or device writes were performed for this investigation. The local test fixtures used temporary directories removed on exit. Existing evidence and checkpoints remain local and unchanged. No release assets were published.
