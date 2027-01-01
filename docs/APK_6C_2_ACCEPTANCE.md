# APK.6C.2 — Release packaging and installer compatibility

**CONDITIONAL PASS.** Both publication blockers are corrected and isolated qualification passed. Physical deployment and public publication require separate owner approval. APK.6B acceptance remains intact.

## Corrections

Companion 1.0.15 uses an explicit stable-release policy for the signed 1.0.7 installer. The filename, tag, URL, size, SHA-256, revision, Android ARM64 and Node ABI checks are pinned alongside the independent Ed25519 key fingerprint. Local selection uses the same verification. This narrowly scoped policy requires a new Companion policy for a future fresh installer. The existing signed metadata authenticates a downloaded bundle, but does not independently authorize a new release version, URL and size.

The production staging build now removes the upstream SSH2 test suite from the extracted dependency tree. The reported 30 private-key header candidates were under SSH2 test fixtures, including host and parser test keys. They were not the OFFGRID signing identity. SSH2 runtime code, public verification keys and license notices remain. A streaming content check rejects private key headers and SSH2 test files in both archive types. Both signing builders now enforce the same check before signing.

## Candidate identities

See the [candidate inventory](releases/offgrid-v1.0.7-candidate-manifest.json) for exact asset names, sizes, SHA-256 values and public signing fingerprints. The server revision is `c7f8091fd4dcc556404da9f7bee85feb295b8fb8`. The signed update accepts only enrolled revision `5085b6178b0b3122e3567f1c6da51c0745bbc122` (1.0.6). The candidate manifest is an unsigned inventory. The fresh distribution and managed archive carry their authenticated manifests and signatures internally.

## Qualification

- Both signed server archives passed content inspection with zero findings across 58,176 files each.
- Fresh installer signature, file hashes and payload inventory passed against the pinned production public key.
- The actual signed managed archive passed production signature and full payload inventory verification. SSH2 client and SFTP exports remained available on the host.
- Isolated enrollment using the actual signed fresh installer produced the expected managed identity and was idempotent. The Android installer shell and native services were not executed.
- Isolated managed-chain qualification passed through 1.0.5 and 1.0.6 to 1.0.7 with database preservation. This used ephemeral test signing keys, simulated services and mocked native probes.
- Companion release build and lint passed. All 53 release unit tests passed with no skips, including actual signed installer and legacy fixture checks. Synthetic tampering and untrusted-key tests passed. Lint reported 31 warnings.
- The signed APK verified with the permanent certificate, version code 10016 and matching tested DEX. Its compiled policy contains the 1.0.7 filename, checksum and revision and excludes the 1.0.6 filename.
- Three release-content regression tests passed. The previous signed 1.0.6 archives failed the new check as expected.

## Supported paths

Fresh installation requires compatible ARM64 Termux with Node 24 / ABI 137 and sufficient storage. Offline selection requires the exact signed 1.0.7 installer. The routine managed package supports enrolled 1.0.6 at the exact revision above. It does not directly upgrade 1.0.0, 1.0.3, 1.0.4 or 1.0.5. Any legacy path requires separately qualified authenticated intermediate packages. Do not publish or promise such a chain without verifying availability.

The configured download URL is `https://github.com/grizgza/operation-offgrid/releases/download/v1.0.7/offgrid-v1.0.7-android-arm64.tar.gz`. Stable release metadata and the exact asset size must match. Companion catalog discovery expects the separate `companion-v1.0.15` tag and `offgrid-companion-v1.0.15.apk` asset. Live download and discovery checks require later publication approval.

## Storage recovery

Before authorized removal the Mac reported 5.55 GiB free. The four approved directories were revalidated and removed. Their prior allocated total was approximately 7.15 GiB. The immediate free-space increase was approximately 14.45 GiB, including concurrent filesystem activity. The difference is not attributable to this cleanup. The retained SDK, Gradle cache, AVD and signing stores were preserved. Gradle offline release and test dependency checks passed with SDK downloads disabled. Qualification peaked near 5 GiB of temporary files, leaving ample space above the 5 GiB reserve. Temporary qualification directories were cleaned by their test harnesses. Current free space is recorded at closeout.

Removed paths relative to the Android worktree

- `android-companion/.toolchains/android-sdk`
- `android-companion/.toolchains/gradle-cache`
- `android-companion/app/build/intermediates`
- `android-companion/app/build/tmp`

The Google APIs emulator image can be reinstalled if needed. The retained default AVD remains. No Priority 2 cleanup or archival was performed.

## Proposed physical acceptance

Obtain owner approval before deployment. Verify current 1.0.14 / 1.0.6 identity, signing trust, SQLite, configuration, storage and recovery checkpoints. Install Companion 1.0.15 in place and apply the signed routine 1.0.6-to-1.0.7 update. Verify managed identity, health, SQLite, settings, backup discovery and update history. Stop and preserve evidence on unexpected failure.

Verify the signed fresh installer with the Companion's local selection workflow. A true fresh-install physical check requires a separate compatible clean device or independently isolated Android test environment. Do not wipe or reinstall the accepted Moto. Verify managed metadata on that separate device if available. No physical update or fresh installation was performed in this milestone.

## Readiness

- [x] Storage reserve, retained toolchain and approved cleanup verified
- [x] Signed candidates and content checks verified locally
- [x] Isolated fresh enrollment and managed update qualification passed
- [x] Companion release lint and unit tests passed
- [ ] Owner approval for physical update and separate fresh-install evidence
- [ ] Physical acceptance
- [ ] Owner approval for public release and public download checks

Hotspot testing and intermittent partial-start physical reproduction remain deferred. No release assets were published.
