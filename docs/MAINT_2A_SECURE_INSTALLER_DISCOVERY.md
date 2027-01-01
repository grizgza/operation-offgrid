# MAINT.2A — Secure installer discovery

**Result — CONDITIONAL PASS.** Unsigned JVM qualification and lint passed. Signing and physical acceptance require separate owner approval. The proposed Companion is 1.0.16, version code 10017. No release APK was signed or deployed.

## Design

The existing installer contains an Ed25519-signed format-1 distribution manifest binding the complete file inventory, Android ARM64 platform, Node 24/ABI 137, version and revision. The Companion independently pins the production public-key fingerprint. GitHub release listings supply candidate locations only. The Companion downloads or imports a bounded archive, verifies its signed inventory, then checks authenticated compatibility before offering installation. The Termux adapter rechecks the full archive digest, signature, inventory, version and revision before executing the installer.

Future format-1 manifests must include signed `installerProtocol: 1`, `minimumCompanionVersion` as a canonical numeric version, and `releaseChannel: "stable"`. The existing format, signature algorithm and key remain unchanged. The fresh-candidate builder now writes these fields and accepts explicit protocol and minimum Companion arguments. Publishers must select the correct minimum for each release.

The frozen 1.0.7 and 1.0.8 manifests lack these fields. Only their exact independently recorded archive SHA-256 and revision pairs receive the protocol-1 legacy interpretation. Their signatures and inventories must still verify. No other field-less installer is accepted. The frozen 1.0.8 artifacts remain unchanged.

Discovery considers up to five stable candidates from the first 100 GitHub releases, newest first. It can try a lower candidate when a signed installer requires a newer Companion or unsupported protocol. Invalid signatures, malformed metadata, mismatched signed versions, and unavailable downloads stop selection. The user initiates downloads. HTTPS redirects are restricted to the existing GitHub allowlist. Resumed downloads require an exact range response and undergo full verification. Local document imports use the same verifier.

The minimum supported server is 1.0.7. A successfully verified version is recorded locally as a high-water mark. Older fresh installers are rejected. Clearing Companion data resets that local mark, while the Termux installation conflict checks still prevent replacement of an existing installation. Managed updates retain their independent source, signing and lifecycle checks.

## Qualification

Unsigned `:app:testDebugUnitTest` and `:app:lintDebug` passed using the retained toolchain. All 56 unit tests passed with zero skips when the retained signed fixtures were supplied. Lint reported 31 warnings and no errors. Tests covered the actual 1.0.7 and 1.0.8 installers, a separately signed synthetic future installer, invalid signature and inventory, wrong trust, unsupported protocol and architecture, minimum Companion version, malformed metadata, downgrade, discovery filtering, unavailable download selection and existing-installation conflict guards.

No physical installation or device-side picker test was performed. The existing-installation safeguard remains in force. The managed-update discovery implementation was preserved.

## Proposed signing and physical acceptance

After owner approval, build and sign only Companion 1.0.16 with the permanent APK identity. Verify its certificate, version code, checksum, release lint and tests. Keep Server 1.0.8 and prior signed artifacts unchanged. On an isolated compatible Android environment, verify native picker import of the exact signed 1.0.8 installer, rejection of damaged and incompatible files, and a clean installation followed by managed-update discovery. On the existing Moto, use an in-place Companion update only after separate approval and preflight, then confirm existing-installation recognition, health and the absence of a fresh-install action. Do not wipe or reinstall the active server. Public discovery of 1.0.8 requires an approved public release and is not yet verified.

## Storage and limits

Mac available space was 11,866,568 KiB at entry and approximately 11,844,592 KiB at closeout. Qualification reused the retained SDK and Gradle cache. A future signed build is estimated to need up to 2 GiB temporarily; recheck the 10 GiB start threshold and 5 GiB projected reserve before building. No emulator images were downloaded. A task-created Python bytecode file was removed.

Moto shared storage reported 70,210,492 KiB and 70,210,484 KiB in two read-only closeout measurements. No entry measurement was collected for this non-deployment milestone. No Moto changes were made. Existing working-tree artifacts and evidence were preserved.
