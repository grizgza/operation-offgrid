# APK.6B.CLOSEOUT.4 — Unified installation and updates

**CONDITIONAL PASS for isolated qualification. Public distribution NO-GO.** Physical migration and activation require separate owner approval. The active Moto installation was not modified.

## Architecture

The signed Companion can enroll the supported 1.0.3 fresh-install generation using the original signed distribution. The original archive is pinned independently of the incoming update. The enrollment tool verifies the publisher fingerprint, signed manifest, complete installed payload and launcher/supervisor binding before creating a private runtime identity and trusted-key store. The journal retains identity across retries. Incomplete staging is retained for inspection.

Fresh 1.0.5 installations initialize the same descriptor and trust records. A stable launcher verifies the active signed release authorization and pinned supervisor identity. Companion 1.0.12 recognizes the stable launcher while retaining the existing pins. The server update driver validates exact source, target version, platform, ABI and database schema. It stages and verifies signed payloads, checkpoints configuration and SQLite, then requires explicit activation. Interrupted operations retain journals and checkpoints. Explicit forward reconciliation verifies the signed transaction and process state. No automatic rollback is provided.

The same signing identities remain in use. The signer is pinned independently in the enrollment tooling and launcher. No browser production activation was enabled. The existing source-specific historical updater and isolated prototype remain restricted. Same-UID filesystem compromise is outside the trust boundary. Database schema changes and supervisor changes require separate qualification.

## Isolated results

- 12 focused Python tests passed, covering enrollment, fresh initialization, identity/key rejection, tampering, source mismatch, storage failure, repeated updates and interrupted activation/recovery.
- A full Android payload from the signed 1.0.3 distribution was enrolled and updated to the 1.0.5 payload in an isolated temporary runtime using ephemeral test keys. Database fixture content was preserved.
- The signed 1.0.5 fresh payload was separately enrolled and its descriptor and launcher identity verified in an isolated temporary runtime.
- Signed fresh and managed package signatures and complete inventories passed. The managed manifest matches the declared 1.0.3 source.
- Android release assembly, unit tests and lint passed. The JVM suite reported 43 tests, one skipped. Lint reported 0 errors and 28 warnings.

The isolated service lifecycle and native execution were simulated on macOS. Android native execution, real account behavior, actual device downtime and physical installation remain unverified. Prior partial-start recovery remains physically unconfirmed. Hotspot testing remains deferred.

## Server candidate identities

Source revision `de6a0135f25ed085fce0d6312edca3a5e27c11b7`.

| Artifact | SHA-256 |
| --- | --- |
| OFFGRID 1.0.5 fresh | `7fc1fda75b495cca5cf72d2ab4fe40057ee6fd312cbc39ac79447c627cbffed0` |
| OFFGRID 1.0.5 managed from 1.0.3 | `311e3f651f22e903171f1353a0a0f15246df8a1f4e33e8b293dc34a360d323ca` |

Production Ed25519 SPKI fingerprint `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`. The prior 1.0.4 envelope remains unqualified and ineligible. Previous signed artifacts are preserved.

## Signed Companion

Companion 1.0.12, version code 10013, 24,103,155 bytes.

- SHA-256 `0aacd557e40cc325d4ab48840f22fbbf180a820143cac76fbc9e851d962a10e7`
- Permanent certificate SHA-256 `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`
- APK v3 signature and alignment passed. Package identity is `com.glowview.offgrid`.
- Bundled Python tools and shell adapters match the reviewed source. Previous signed artifacts remain preserved.

## Gated Moto deployment

1. Obtain explicit owner approval for the in-place Companion update, enrollment and managed activation. Verify the candidate checksum and certificate again before transfer. Do not wipe or reinstall OFFGRID or Termux.
2. Install Companion 1.0.12 over the existing Companion using Android's package installer. Verify existing settings, status and launcher identity. Check available space and SQLite integrity through the read-only preflight.
3. In Maintenance, choose Check eligibility. The Companion verifies the original pinned 1.0.3 distribution and installed release. Enroll only after the owner confirms. Enrollment creates private metadata and retains the authenticated source payload. It does not stop the server.
4. Select the signed managed 1.0.5 file through the Companion file picker. Verify its signature, exact source, version and storage estimate. Prepare the checkpoint. Review and explicitly confirm activation. The driver stops services, checkpoints again, switches the verified release and launcher, restarts and verifies health and process identity.
5. Verify 1.0.5, HTTP health, SQLite integrity, launcher and Companion lifecycle, settings, accounts, storage assignments, backup destinations, optional services, content and update history. Open Backup & Recovery, configure a dedicated destination, create and verify a small encrypted backup and inspect recovery without restoring over the active installation.

Allow at least 3 GiB free on the device for the Companion cache, source authentication, update staging and retained payloads, plus additional space for the actual database and configuration checkpoints. The package declares a 2 GiB minimum; the driver also calculates the actual staging and checkpoint requirement. Recheck space before proceeding. The stop/start commands each have a 180-second limit. Plan for several minutes of downtime; physical duration is unmeasured.

If interrupted, preserve all journals and checkpoints. Check transaction status in Maintenance and use the explicit reconciliation action only after reviewing the reported state. Partial or ambiguous processes require owner inspection. Recovery can finish the verified forward transition or resume the unchanged source when no switch occurred. No automatic rollback, database restore or Kolibri changes are authorized.

## Storage and retention

Mac available space was 13,768,700 KiB near the start and 13,241,484 KiB at the latest check. Net volume consumption was approximately 515 MiB, including retained builds and artifacts; other volume activity may affect this estimate. Moto internal availability was 71,899,856 KiB initially and 72,309,124 KiB at the latest read. MicroSD remained at 53,664,896 KiB. No task writes were made to the Moto. Temporary isolated runtime and verification directories were removed automatically. Signed artifacts and earlier diagnostic evidence remain retained locally.

## Readiness checklist

- [x] Architecture, enrollment, fresh integration and signed update driver implemented.
- [x] Isolated full-payload qualification and focused regressions passed.
- [x] Server 1.0.5 fresh and source-specific managed signatures and inventories verified.
- [x] Companion release build, tests and lint passed.
- [x] Permanent Companion signature, version and checksum verified.
- [ ] Explicit owner approval for physical deployment.
- [ ] Physical migration, update and backup acceptance.
- [ ] Explicit public distribution approval.

No release assets have been published.
