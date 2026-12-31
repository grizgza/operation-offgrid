# APK.6B.CLOSEOUT.2

**CONDITIONAL PASS for source and package verification. Public distribution NO-GO.** The managed deployment and physical backup UI acceptance remain blocked.

## Source and tests

The accepted correction was reviewed, committed and pushed as `2e73efbb9194c7a9aea4c43ecf557bdf65311dc5`. It reuses the storage picker and explicitly authorizes and write-tests a destination. Runtime directories, symlinks and Termux app-specific storage remain protected. Existing destinations, backup authentication and recovery restrictions are preserved.

Nine storage tests, two destination registration tests, isolated HTTP authorization and containment tests, and server typecheck passed. Client typecheck produced the same 32 diagnostics as the unchanged baseline. The Android native build and web build passed. Companion 1.0.11 remains unchanged.

## Candidate identities

| Artifact | SHA-256 |
| --- | --- |
| Companion 1.0.11 (10012) | `e4f65cb2d73a9f7bbb6593de05fea5b6a5de99dea866f05a430c2294878f5360` |
| Fresh server 1.0.4 | `d1d430df4bdb0dcfe76bf5d46d19138862279237e4e83c4cb554d6e03fb08acc` |
| Unqualified managed envelope | `dfdc250b14ba5704a73d432532e53050884a3eb9b3599cf47868081adc922de2` |

The fresh package and envelope were signed using the permanent production identity, SPKI SHA-256 `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`. Signature and full payload inventory checks passed for both. Each contains 58,285 files and 59 symlinks. Native execution was not verified by the Mac package verifier. Local release manifests, checksums and notes are under `dist/apk6b/final-v104/`. Previous signed artifacts remain intact. No assets were published.

## Deployment blocker

Read-only physical inspection found the existing 1.0.3 release and preserved configuration, application key and backup settings. SQLite integrity was OK, schema version 0, with 34 migration ledger rows. The installation lacks the managed runtime descriptor and production trusted-key directory.

The existing production managed driver is pinned to a different source and target and a legacy runtime root. The isolated updater explicitly requires an isolated-test marker and disallows production targeting. The signed envelope passed generic manifest checks against a declared fixture and full inventory verification. That does not qualify it for production activation. It is marked unqualified and must not be installed. No guard was bypassed and no production update was activated.

### Deployment plan after qualification

1. Establish and review a supported production migration path for this exact fresh-install identity, including authenticated trust provisioning and transactional preservation of configuration, database, application key and backup destinations.
2. Verify the path against an isolated representative installation, including failure handling and preservation checks. Recheck the live identity, available storage, SQLite integrity and existing settings without changing them.
3. Present the qualified package checksum and exact activation procedure to the owner for approval. Only after approval, use the supported managed path. No clean install or rollback is authorized.
4. Verify version, HTTP health, SQLite integrity, Companion compatibility, Command Center and settings. Through the normal UI select and authorize a new dedicated shared folder, verify writability, save, create and authenticate a small encrypted backup, inspect recovery and history, and confirm persistence. Check protected and inaccessible paths are rejected. Companion permission does not grant Termux filesystem access; Termux must have its existing supported Files and media permission where required.

No physical backup UI test was performed on 1.0.4 because the update was not activated. Existing backups were left unchanged. Previous accepted evidence remains applicable to unchanged functionality. Partial-start automatic recovery remains regression-tested and physically unconfirmed. Hotspot testing is deferred.

## Storage

Mac available space was approximately 20 GiB before packaging and 19,120,336 KiB afterward. Moto internal available space was 71,900,068 KiB at the final USB check, versus 71,900,068 KiB at the initial check. The read-only Termux preflight reported 73,625,452,544 bytes. The earlier microSD observation was 53,664,896 KiB available. No device package was transferred or activated. Packaging and verification scratch directories were removed automatically. Local signed packages are retained.

## Readiness

- [x] Reviewed and pushed focused correction and preserved prior evidence.
- [x] Focused tests and release build passed.
- [x] Permanent signer and candidate payload verified.
- [ ] Supported production managed update qualified.
- [ ] Owner approval for activation.
- [ ] Physical 1.0.4 deployment and backup UI verification.
- [ ] Owner approval for public distribution.

No release publication, rollback or clean installation was performed.
