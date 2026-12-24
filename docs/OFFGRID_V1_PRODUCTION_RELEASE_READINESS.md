# Operation OFFGRID v1.0.0 — production release readiness

## Trust installation and live preflight — NO-GO

The approved public key was **not installed**. The live Termux supervisor
runs from the legacy `nomad-src-ai-a35452f/admin` checkout with
`$HOME/nomad-m2b` and the persistent environment file. All 906 tracked
`admin` blobs match the approved Git tree `a35452f499538117374483e21d0d40764a9324a6`.
However, the live checkout has no `admin/release.json` or build revision
metadata. The pinned migration driver's `live_state` requires the former
and rejected the source revision. A directory name and tracked-source match
do not establish the provenance of the running build.

Automatic approval review rejected the proposed trust write while this
identity gate remains unresolved. The rejected action was not executed.
No production key, release pointer, database, configuration, permissions or
service was changed. No activation, checkpoint creation or migration ran.
The existing public-key and signed-package verification succeeded locally
in the prior checkpoint; live production trust acceptance and live negative
signature tests remain unverified. Browser activation remains disabled.

Read-only checks found HTTP 200 on the Moto loopback health endpoint,
SQLite integrity `ok`, schema 0 and 33 migration rows. The runtime
configuration and APP_KEY file are present; effective process-key pairing
was not independently established. The static storage registry resolved
two assigned locations as readable and writable; two additional assigned
references did not resolve through the stored location list. Dynamic
removable-volume discovery may resolve them. Full external assignment
availability is therefore still unconfirmed. No assignment was changed.

The mounted encrypted Mac vault copy and shared microSD copy each match
56,915,659 bytes and SHA-256
`80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a`.
The signed candidate matches SHA-256
`01aee39b24c889cc1cd729e6029a22a5ed54793121fe6ee0727a18285dee6016`;
the local Ed25519 SPKI fingerprint matches
`43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.
The public key remains absent from the production trust directory.

Moto private free space was 12,573,360,128 bytes (11.71 GiB), below the
20 GiB warning threshold; microSD reported 53,670,272 KiB (51.18 GiB).
Mac Data volume reported 26,297,656 KiB (25.08 GiB); the mounted encrypted
vault had 145,872 KiB free. Paired database/configuration/environment files
totaled 47,803,646 bytes. The driver's storage calculation is 2,699,701,950
bytes including a 2 GiB margin. Adding the 554,146,580-byte expanded release
gives a conservative 3,253,848,530-byte peak, leaving approximately
8.68 GiB from the measured free space. The signed 4 GiB requirement exceeds
the calculated driver minimum; recheck private free space and state size
at the actual gate. No trusted staging was moved to microSD.

Before any migration, authorize and review a narrow legacy identity
attestation correction that binds the actual running build to the exact
approved revision without inventing release metadata. Validate that correction
and the production trust path before retrying installation. Resolve the two
storage references, verify effective APP_KEY pairing and recheck the live
source, checkpoint capacity and signed package. The driver must pass its
identity gate. A fresh paired checkpoint requires the separately authorized
managed maintenance window. Only then request explicit authorization for
`a35452f499538117374483e21d0d40764a9324a6` →
`39032f83a24bffdc21ccaec3dfd79b0011860a84`, bound to the signed package
SHA-256 above. No automatic rollback or restoration is authorized.

## Earlier preparation evidence

The following sections record prior preparation and estimates. The live
preflight disposition above supersedes their earlier gate descriptions.

**Decision: NO-GO for activation.** Release preparation is complete to the
extent possible without the encrypted vault or further authorization. Milestone
8 remains CONDITIONAL PASS. Feature freeze continues. v1.0.0 is the release
label; the existing package metadata retains the repository's `0.0.0`
placeholder. No package was rebuilt or relabeled.

## Interim encrypted vault and signing

The owner approved replacing the unavailable HDD dependency with a 512 MiB
AES-256 APFS sparsebundle on the Mac. The requested original image remains
preserved. The verified replacement is
`~/Documents/ChatGPT/OFFGRID-Secure/Offgrid-Production-Vault-2.sparsebundle`,
mounted at `/Volumes/OFFGRID Production Vault`. The original image could not
be independently unlocked. The replacement was detached and successfully
unlocked again using the native prompt. No passphrase was saved by the
automation. macOS reported the destination outside iCloud ubiquitous storage
and the mounted image encrypted, writable and APFS. The vault is on the Mac
SSD and provides an independent copy from the Moto, with shared Mac disk
failure risk. A separate external HDD copy remains desirable when available.

The existing encrypted backup was copied from the shared microSD path and
independently verified at 56,915,659 bytes, SHA-256
`80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a`.
Both microSD copies remain untouched. No decrypted backup contents were copied.

The production Ed25519 private key is confined to the encrypted vault.
The public key ID is `offgrid-prod-43ea1c72102a1b0de058af0b` and its SHA-256
SPKI fingerprint is
`43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.
The signed package is `candidate-39032f8/offgrid-production-39032f8.tar.gz`
inside the vault, 153,096,810 bytes, SHA-256
`01aee39b24c889cc1cd729e6029a22a5ed54793121fe6ee0727a18285dee6016`.
The payload SHA-256 is
`a8be295a6321df647adcc416b9fb7df6cf69caa2db74553b8edcfae1cfab4f6d`.
The existing signature verifier and pinned driver manifest validation passed
locally for the exact source/target pair and declared schema 0. All 58,241
regular file hashes and 59 symlink entries were verified. The original
candidate archive remains unchanged. The signed manifest reserves 4 GiB
with a 2 GiB safety margin. Confirm the actual paired-state size and peak
allocation against this bound at live preflight.

The vault had 149,364,736 bytes available after signing. The Mac had
26,405,472 KiB available. The Moto reported 12,429,632 KiB internal and
53,670,272 KiB microSD available. Loopback health returned HTTP 200.
These readings precede any production trust installation or migration.

**Activation remains NO-GO.** Public trust has not been installed on the
Moto. Live Termux identity, schema/ledger, trust, storage and assignment
checks require authorized access and installed public trust. No production
service was stopped, restarted or modified.

## Identity and sequence

| Role | Identity | Evidence |
|---|---|---|
| Production | `a35452f` | Last accepted deployment record, legacy source layout with `$HOME/nomad-m2b` and `$HOME/.nomad_env`. Live health is HTTP 200. Private process CWD and revision could not be independently read through ADB. |
| Approved migration target | `39032f8` | `dist/6b5b1/offgrid-android-arm64-39032f8.tar.gz`, 152,942,325 bytes. Local SHA-256 matches the candidate manifest. |
| Final development release | `3a9bd83` | Application code packaged from `a48a287` as `dist/8-final/offgrid-android-arm64-a48a287.tar.gz`, 153,020,121 bytes, SHA-256 `fcdd93812fd6f60e1596abb7277eebde119f79a2864d705fbdc4b0d5ac1b7a79`. Later changes are documentation, tests and a legacy comment. This is not a production-signed update. |

The approved candidate SHA-256 is
`f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde`
as recorded in the candidate manifest and verified locally. Preserve both
packages and their sidecars.

Prefer the previously rehearsed `a35452f` → `39032f8` path for the first
production migration. The isolated Android rehearsal passed with synthetic
state, a test signer, zero migrations and a paired checkpoint. The host
migration driver is pinned to this exact pair. A subsequent managed upgrade to
the final application requires separate compatibility, signing, recovery and
physical validation and approval. The source-to-final direct path would avoid
one activation and checkpoint cycle, but the driver rejects a different target;
it has not been physically rehearsed. It would require a separately reviewed
driver/manifest binding and exact-path isolated rehearsal. Do not substitute
the final package for the approved candidate.

The source comparison found no changed database migration files or lockfile
between production and either target. The final package changes runtime
supervision, LAN recovery, sessions, diagnostics, storage and backup handling
beyond the rehearsed candidate. Reuse the earlier rehearsal only for its
specific path and unchanged boundaries.

## Earlier read-only preflight (before interim vault authorization)

- ADB sees the Moto, ARM64. Loopback `/api/health` returned 200. Redis is
  loopback-bound; the observed Kolibri gateway listeners include the current
  Wi-Fi address, with native listeners on loopback. This does not verify
  authenticated access, SQLite integrity, or exact process CWD.
- The Android shell cannot access Termux private files or process CWD
  (`run-as` reports the package is not debuggable). The driver has only
  prepare/activate/cancel operations, and its production context requires
  the installed production signer. No driver mutation was invoked. The
  existing 6/6 driver and 9/9 trust fixture results remain valid for local
  testing. A live identity, ledger and trust verification remains required
  through authorized foreground Termux access before migration.
- Internal shared free space was 12,425,440 KiB (11.85 GiB), below the
  20 GiB warning. MicroSD `/storage/FF72-BBDE` had 53,670,272 KiB
  (51.18 GiB). Mac free space was approximately 25.7 GiB. These are
  point-in-time readings; private Termux free capacity must be checked again
  at the authorization gate.
- The existing shared microSD encrypted archive is 56,915,659 bytes and
  currently matches SHA-256
  `80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a`.
  Its recorded partial classification reflects coverage limits described in
  [6C.2D closeout](MILESTONE_6C2D1_PRODUCTION_BACKUP_CLOSEOUT.md).
  It references external libraries and does not back up their content.
- Neither `/Volumes/5TB HDD` nor `/Volumes/OFFGRID Archive` is mounted.
  No vault copy, key generation or trust installation occurred. Do not write
  to an unmounted vault path.

## Storage and downtime

For the approved candidate, the expanded inventory is 554,146,580 bytes.
A signed wrapper has not been produced. Budget approximately 160 MB for the
wrapper and 153 MB for the payload until actual signed sizes are known.
Two wrapper copies, payload scratch and expanded release total approximately
1.03 GB (0.96 GiB), plus **two** paired DB/config checkpoints, SQLite/WAL
headroom, verification scratch and reserve. As a conservative planning
allowance use at least 1.1 GiB + twice the measured paired-state size + a
2 GiB reserve, then confirm against the signed manifest and actual filesystem
allocation. The driver also requires at least 10 GiB free and a signed
requirement sufficient for its calculated minimum. Its hard stop cannot be
bypassed by an operator confirmation. Do not move trusted staging to microSD.

A later second stage must retain the first release and checkpoints. Budget its
own package, scratch, expanded release and paired checkpoints in addition to
the first stage's retained allocation. The final expanded inventory is
554,659,989 bytes; a similar incremental allowance is an estimate only. A direct
path requires new driver-specific validation and its own exact budget.

The isolated rehearsal took 63 seconds for preparation and 17 seconds for
the activation command. The latter is an upper bound for that test's activation
window, not a measured production outage. Allow a maintenance window for
quiescence, final checkpoint, activation, health and targeted checks. Actual
production downtime is unknown until the live state and startup times are
validated. Abort before interruption if the approved window is insufficient.

## Required approvals and gates

1. The interim encrypted copy has passed verification. Confirm backup
   currency and take an immediate paired pre-migration checkpoint under the
   approved procedure. Separately protect any external content a proposed
   operation would touch. Retain the microSD copies and interim vault.
2. Obtain explicit approval to install only the verified public key in the
   private production trust directory on the Moto. Revalidate its fingerprint
   and the signed package using the production trust adapter. Never transfer
   the private key or use a test signer.
3. Authorize read-only Termux identity/driver validation and, if needed, a
   separately scoped isolated physical driver exercise. Verify canonical
   runtime, actual process CWD, persistent environment and APP_KEY pairing,
   database integrity/ledger, active dependencies, storage assignments and
   service health. Check the exact signed target and free-space budget.
4. Obtain explicit approval for the exact `a35452f` → `39032f8` managed
   production migration and maintenance window. The driver must retain the
   original source and paired checkpoints, verify signatures and revalidate
   after quiescence. Keep external roots and optional runtimes unchanged.
   On failure preserve evidence and request separate restoration or rollback
   approval. No automatic rollback or in-place database downgrade.
5. Verify post-activation health, SQLite integrity/ledger, account and
   configuration persistence, navigation, LAN/private listener boundaries,
   storage assignments and affected service paths. Complete deferred physical
   checks in the [release checklist](MILESTONE_8_FINAL_RELEASE.md#physical-release-checklist)
   with separate authorization where required. Independently exercise offline
   disaster recovery only in a genuinely isolated environment with synthetic
   state and sufficient storage, with explicit restoration approval.

The browser remains unable to activate production updates. This report does
not authorize production deployment, restart, restoration, rollback, cleanup,
permission changes, signing-key generation or trust installation. No such
operations were performed.
