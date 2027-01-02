# MAINT.4B.R3 — Server 1.0.10 acceptance

**PASS for the qualified scope. GO for owner publication review.** Publication remains unapproved. Companion 1.0.16 and all previous signed artifacts remain unchanged.

## Storage

The owner approved a one-time exception to the 10 GiB starting threshold. The 5 GiB reserve remained in force. Packaging was sequential, reusing the authenticated Android ARM64 native payload and rebuilding the application from the qualified revision. No Android build or toolchain download was performed.

| Measurement | Available |
| --- | --- |
| Mac before packaging | 10,019,524 KiB (9.55 GiB) |
| Lowest sampled Mac space | 7,702,280 KiB (7.35 GiB) |
| Mac after signing and qualification | approximately 9,375,160 KiB |
| Mac after physical acceptance, before task staging removal | 9,161,040 KiB |
| Mac after task staging removal | 9,424,204 KiB |
| Moto shared before | 68,430,708 KiB |
| Moto shared after transfer removal | 66,997,456 KiB |
| Moto removable before and after | 55,426,688 KiB |

The signed output set occupies 631,903,893 bytes. Available space also reflects concurrent filesystem activity and retained managed-update checkpoints. The task-created, checksum-verified USB transfer was removed after activation. Task-created isolated staging was removed after verification. Net available space decreased by 595,320 KiB on the Mac and 1,433,252 KiB on shared Moto storage. These deltas are not exact task-only allocations. No historical cache or archive was deleted. Moto shared space exceeds the 20 GiB warning threshold.

## Qualification

The signed server revision is `ad31c95dcd881d9461f8c49e41d2ec2efb799c27`. The production archive has 58,183 files, 58,182 checksum entries and 59 symlinks. Android ARM64 ELF and Node 24 / ABI 137 were verified. The production signing key matches the independently pinned SPKI SHA-256 `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.

Each actual signed managed envelope was verified against the pinned key, its exact source revision and its full payload. Independent isolated qualification passed for enrolled 1.0.7, 1.0.8 and 1.0.9, including SQLite fixture preservation. These tests used synthetic installations, ephemeral fixture signing and mocked native services. Signed fresh enrollment also passed in isolation.

The frozen Companion policy accepted the actual signed 1.0.10 fresh installer and rejected incompatible Companion versions and a downgrade in the compiled policy probe. The APK was not rebuilt. Certificate SHA-256 is `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`.

Fifteen isolated dependency tests passed, covering functional and missing extractors, necessary dependencies, targeted installation, offline/repository failure, conflicting or changed plans, cancellation and interrupted retry. An additional integration test passed through the production helper into verified EmulatorJS activation using a local archive and simulated package tools. These tests do not establish live repository behavior on a missing-dependency Moto.

## Physical acceptance

The supported 1.0.9 → 1.0.10 managed update completed on the Moto. The Companion displayed installed revision `ad31c95dcd88` and transaction completion. Preparation took approximately 371 seconds from UI request to observed prepared state. Activation took approximately 256 seconds to observed completion. USB HTTP polling observed a brief outage with an estimated upper bound of 30 seconds at the sampling interval. These are observed timings, not exact server-side durations.

The updater checks SQLite integrity and schema against its checkpoint before completing. HTTP health returned OK after restart. Existing configuration, data, signing trust and storage assignments were retained through the managed update; no fresh installation or restore was performed. This milestone did not independently fingerprint every account, key or content file.

The running EmulatorJS API reported version 4.2.3 and dependency ready. No package installation was needed on the device. A representative game reached a playing state with a canvas and no footer, and returning restored the library and footer. Existing visual and performance acceptance is reused from MAINT.3B.R1. The live missing-dependency installation path remains isolated-only.

See [publication plan](MAINT_4B_RELEASE_PLAN.md). No releases were published.
