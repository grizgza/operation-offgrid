# MAINT.2B — Companion signing and physical acceptance

**PASS for the approved scope.** Public distribution requires separate owner approval.

## Signed candidate

- Companion 1.0.16, version code 10017, package `com.glowview.offgrid`
- Local artifact `android-companion/artifacts/offgrid-companion-1.0.16-signed.apk`
- Size 24,172,861 bytes
- SHA-256 `cbb5938bf7cc248bbef86bac9cbe934eb2a539f1de6177ffe31a713c70a3e163`
- APK v3 signature verified, one signer, permanent certificate SHA-256 `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`
- ZIP alignment verified with 16 KiB native-library alignment. Signed DEX matched the tested release build and contained the installer protocol, minimum Companion and release-channel policy.

The signing store was opened through a private OS password prompt and its certificate was checked against the permanent pin before signing. No signing credentials are recorded here.

## Qualification and device acceptance

Release build and lint succeeded. All 56 release JVM tests passed with zero skips using the retained signed fixtures. Release lint reported 31 warnings and no errors. The existing notification API warning is guarded by the API-level permission policy. The JavaScript warning concerns the existing WebView, the storage-path warning concerns the fixed Termux integration, and the release-only monochrome icon warning concerns the unchanged launcher resource. Remaining warnings concern existing Kotlin extensions, storage estimation and API cleanup. None blocked this release.

The Moto accepted the signed APK as an in-place update from 1.0.15. It reported 1.0.16 / 10017 and recognized managed Server 1.0.8. Start, Stop and Restart succeeded through the Companion. HTTP health returned 200 after startup and restart, and the Command Center opened. The native official-release check reported no compatible managed update advertised. The 1.0.8 candidate is unpublished. Storage assignments and File Manager authorization matched the previous accepted snapshot. The existing dark UI setting remained visible.

A focused read-only device check verified SQLite integrity, the pinned Ed25519 key, the active signed release manifest and its revision pointer. The server was left running. The managed transaction screen reported no pending update. No server update or fresh installation was initiated.

The existing-installation safeguard prevented exercising the fresh wizard picker on the Moto. The release tests verified the exact signed 1.0.7 and 1.0.8 installers, a separately signed synthetic future manifest, tamper and compatibility rejection, and discovery selection. Signed APK DEX verification confirms the tested policy was included. Native picker acceptance on a separate clean device remains deferred.

## Future server compatibility

A stable GitHub release named `vX.Y.Z` may advertise `offgrid-vX.Y.Z-android-arm64.tar.gz`. The listing is only a download hint. The format-1 distribution manifest must be signed by the independently pinned production Ed25519 key and bind every installer file by SHA-256. It must identify Android ARM64, Node 24/ABI 137, a full revision, the production signer, `installerProtocol: 1`, `minimumCompanionVersion` no newer than the installed Companion and `releaseChannel: "stable"`. The builder supports the protocol and minimum-version parameters.

The frozen 1.0.7 and 1.0.8 installers are accepted through exact digest/revision exceptions after signature verification. Later field-less installers are rejected. A local high-water mark prevents older fresh installers after a newer verified candidate. Existing installations remain protected by the Termux conflict checks. Managed update discovery continues to require compatible source identity and signed update verification.

Server 1.0.8 artifacts were not rebuilt. Their SHA-256 values remain `7a447005d41e1f29b70912da99911c3f23e82dd56c976f08229488144ac8164b` (fresh) and `fb9309a448d29ef8b73cbe91a39fb9b235888df277485bb8bd46c604db97611c` (managed).

## Storage and disposition

Mac free space was 11,839,376 KiB at entry and approximately 11,815,296 KiB at closeout. The projected build peak was 2 GiB using the retained toolchain, above the required reserve. Moto shared/data free space was 70,209,664 KiB before and 70,182,352 KiB after. The decrease includes the in-place APK update and normal device activity. Task-created temporary signing and screen files were removed. Existing artifacts and recovery data were retained.

Recommend GO for owner review of public release. Publication and unauthenticated discovery of the new release remain unverified until separately authorized. No releases were published.
