# OFFGRID release closeout

**Current disposition:** 6B completed the production migration to `39032f8`
at `fb0bdbb`. The separate `3a9bd83` upgrade remains NO-GO. The historical
gates below describe the earlier release closeout. See the
[production readiness report](OFFGRID_V1_PRODUCTION_RELEASE_READINESS.md)
for the current managed-upgrade requirements and storage estimate.

The planned development roadmap is implementation-complete. Milestone 8 is
accepted as CONDITIONAL PASS. The feature freeze remains in force. Deployment
and operational acceptance are separate owner-authorized activities.

## Release identities

| Identity | Role |
|---|---|
| `a35452f` | Current production source, using `$HOME/nomad-m2b` and `$HOME/.nomad_env` according to the accepted deployment record. Revalidate live identity before a future migration. |
| `39032f8` | Approved migration candidate. Its unchanged Android package is `dist/6b5b1/offgrid-android-arm64-39032f8.tar.gz`, SHA-256 `f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde`. The isolated source-to-candidate rehearsal passed. |
| `3a9bd83` | Final development release checkpoint. Its application code was packaged at `a48a287`; the subsequent checkpoint adds documentation and focused test coverage. The separate local Android package and manifest are recorded in [Milestone 8](MILESTONE_8_FINAL_RELEASE.md). It is not the approved migration target. |

## Recommended sequence

1. Complete the outstanding protection and authorization gates below.
2. Prefer the rehearsed `a35452f` → `39032f8` migration using the supported
   Termux driver and a production-signed package bound to that exact pair.
   Preserve the legacy release and paired checkpoint. The browser cannot
   activate production updates.
3. If adopting the final release afterward, separately validate the managed
   `39032f8` → final package upgrade, including signatures, schema, dependencies,
   state preservation and recovery. Obtain separate deployment approval.
   A direct `a35452f` → final release could reduce transitions, but requires
   its own target binding, migration-driver compatibility review and isolated
   physical rehearsal. Neither path to the final package is currently approved.
   Do not substitute it for `39032f8`.

## Release gates

- [ ] **Independent protection** — copy the existing authenticated encrypted
  production backup to the approved mounted encrypted HDD vault. Verify its
  SHA-256 against the retained microSD copy, archive integrity and read-only
  restoration plan. Confirm backup currency and take an immediate paired
  pre-migration checkpoint under the approved procedure. Preserve external
  content assignments and independently protect the actual libraries.
- [ ] **Production signing and trust** — after vault availability and explicit
  approval, generate the Ed25519 key only in the encrypted vault, retain the
  private key there, and separately authorize installation of the public key
  in the validated private trust directory. Verify signer identity and package
  binding. Test keys are never production trust.
- [ ] **Driver verification** — review and checksum the host-side Termux
  migration driver and trust adapter. Obtain authorization for any physical
  driver verification; local 6/6 driver and 9/9 trust tests do not establish
  live production execution. Revalidate runtime identity, storage, configuration,
  APP_KEY, database integrity and external assignments at preflight.
- [ ] **Migration authorization** — obtain explicit owner approval for the
  exact signed candidate and managed maintenance window. Use the paired
  checkpoint and recorded failure procedure. Stop on failure and request
  separate recovery approval. No automatic rollback or database downgrade.
- [ ] **Android acceptance** — verify the approved deployed revision, health,
  SQLite integrity, service state, LAN and private listeners, storage assignments,
  existing content and progress, authentication and session controls. Complete
  the remaining physical checks listed in the [Milestone 8 checklist](MILESTONE_8_FINAL_RELEASE.md#physical-release-checklist)
  when safely authorized. Reuse earlier evidence for unchanged behavior.
- [ ] **Independent disaster recovery** — complete the disposable offline Android
  recovery exercise only when a genuinely separate environment and sufficient
  storage are available, with explicit synthetic-restoration approval. Verify
  offline prerequisites, startup, restored synthetic state and content
  reconnection. Never uninstall or restore production for this exercise.

## Evidence and preservation

The [6B physical rehearsal](MILESTONE_6B5B2_PHYSICAL_MIGRATION_REHEARSAL.md)
covers the approved candidate with synthetic state. The [6D report](MILESTONE_6D_COMPLETE_DISASTER_RECOVERY.md)
records the remaining independent recovery gap. The [6C.2D closeout](MILESTONE_6C2D1_PRODUCTION_BACKUP_CLOSEOUT.md) and
[coverage matrix](OFFGRID_BACKUP_COVERAGE_MATRIX.md)
records backup coverage and limitations. The [acceptance matrix](OFFGRID_CONSOLIDATED_ACCEPTANCE_MATRIX.md)
distinguishes verified evidence from deferred physical checks.

Keep verified packages, recovery checkpoints, user content and untracked
documents intact. No deployment, service interruption, restoration, rollback,
cleanup or signing-key generation is authorized by this closeout.
