# Operation OFFGRID v1.0.0 — production release readiness

**Decision: NO-GO for activation.** Release preparation is complete to the
extent possible without the encrypted vault or further authorization. Milestone
8 remains CONDITIONAL PASS. Feature freeze continues. v1.0.0 is the release
label; the existing package metadata retains the repository's `0.0.0`
placeholder. No package was rebuilt or relabeled.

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

## Current read-only preflight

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

1. When the vault is mounted and verified encrypted/writable, authorize the
   independent copy of the existing archive. Verify size and SHA-256, retain
   both microSD copies, and recheck backup currency. Separately protect external
   content if any proposed operation would touch it. No production backup
   recreation is currently indicated by the accepted coverage review.
2. Explicitly authorize Ed25519 key generation **inside the encrypted vault
   only**, private-key custody, and separately the public-key trust installation
   in the private production trust directory. Verify the key identity and
   signed package binding without exposing the private key. No test signer.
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
