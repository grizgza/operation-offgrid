# APK.6B.CLOSEOUT.5B — Authenticated local distribution import

**CONDITIONAL PASS for isolated qualification. Public distribution NO-GO.** Physical deployment requires separate owner approval. No device enrollment, server activation or release publication was performed.

## Correction and security

When the original download is unavailable, Maintenance offers Select Original Installer for the retained OFFGRID 1.0.3 Android ARM64 distribution. The system document picker works offline. The Companion copies into private staging, bounds the size, checks the pinned length and SHA-256, and publishes only a complete verified copy. Interrupted or invalid copies never become the cached installer. A download integrity failure does not offer import as a bypass.

The existing authenticated Termux adapter independently checks the original archive pin, Ed25519 signature against the pinned production fingerprint, source revision, launcher and supervisor binding, full release inventory and SQLite integrity. Enrollment retains its private identity, trusted key, authenticated source payload and interruption journal. No incoming update establishes trust. Error messages distinguish download availability, package mismatch, storage and verifier stages. The adapter returns only fixed diagnostic codes, with exit status and elapsed time shown in the Companion.

The correct version is identified by its independently pinned archive identity. An unrecognized archive is reported as damaged or not the required version; its untrusted contents are not used to assert a version.

## Qualification

- 15 focused Python tests passed, including invalid signature, wrong source revision and missing or unexpected installed files.
- 50 JVM tests reported zero failures and one existing skip. The import suite ran all 7 tests, including HTTP 404 and offline classification, interrupted and oversized input, wrong or tampered bytes, insufficient storage, and the retained authentic 1.0.3 archive.
- The full-payload isolated qualification passed using the retained signed legacy distribution and Android target payload. It verified enrollment, a subsequent signed managed update and database preservation. The target contained 58,288 files and 59 symlinks.
- The isolated runtime used ephemeral signing keys, simulated native execution and services. The JVM tests exercise import logic, not Android's document picker or actual network callbacks.
- Release assembly and lint passed with zero lint errors and 29 warnings. APK alignment, v3 signature, certificate, package name and version were verified.

## Candidate identities

| Artifact | SHA-256 |
| --- | --- |
| Companion 1.0.13, version code 10014 | `ced025ceda2e0804892c4fa5e0b2e7fc6498d57089e72b223b50567564e66654` |
| OFFGRID 1.0.5 fresh | `7fc1fda75b495cca5cf72d2ab4fe40057ee6fd312cbc39ac79447c627cbffed0` |
| OFFGRID 1.0.5 managed from 1.0.3 | `311e3f651f22e903171f1353a0a0f15246df8a1f4e33e8b293dc34a360d323ca` |

Permanent Companion certificate SHA-256 `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`. Production server signing fingerprint `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`. Previous server and Companion artifacts remain preserved. The first signed 1.0.13 intermediate predates the diagnostic adapter changes and is retained separately under `artifacts/closeout5b-intermediate`; only the checksum above identifies the final candidate.

## Future managed installations

Fresh unified installations enroll from their already authenticated distribution directory. The private runtime descriptor, pinned key, signed manifest, signature and source payload are retained for subsequent updates. The update driver validates these records and the active release locally. Routine managed updates do not need to retrieve a historical installer. The fresh Android installer path remains physically unverified.

## Proposed physical deployment

1. Obtain explicit owner approval. Recheck signatures, pinned hashes, source identity, live inventory, SQLite and storage. Require at least 3 GiB free plus the actual checkpoint safety reserve.
2. Update Companion 1.0.12 to 1.0.13 in place. Preserve OFFGRID, Termux, Kolibri and all data.
3. Check eligibility. Select the retained original signed 1.0.3 archive when the download is unavailable. Record the sanitized stage, exit, duration and callback result. Authenticate and explicitly confirm enrollment.
4. Inspect and prepare the signed 1.0.5 managed package. Review the checkpoint and obtain explicit activation approval.
5. Activate, then verify launcher and process identity, HTTP health, SQLite, settings, update history and backup destination UI. Create and verify a small encrypted backup and inspect recovery without restoring over production.
6. Stop on unexpected failure and preserve journals and checkpoints. Do not automatically roll back.

The driver bounds each stop/start command at 180 seconds. Plan for several minutes of downtime; physical downtime is unmeasured. Enrollment and preparation should not interrupt the server. No wipe, reinstall or public publication is authorized.

## Storage and limitations

Mac available space was 11,834,488 KiB before the build and 11,016,264 KiB at the final sample. Net change was 818,224 KiB including build caches and concurrent volume activity. Moto internal availability was 72,201,224 KiB before qualification and 72,207,984 KiB at the final sample. No device writes were made. The full-payload temporary runtime and import test copies were removed on exit. Peak storage was not sampled. The intermediate signed APK is retained. Physical import, enrollment, activation and backup acceptance remain pending. Hotspot testing remains deferred.
