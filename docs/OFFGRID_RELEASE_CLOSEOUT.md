# Operation OFFGRID v1.0.0 — consolidated release closeout

**Production deployment PASS. Final physical acceptance CONDITIONAL.** The
feature freeze remains in force. Production runs `3a9bd83` in
`$HOME/nomad-m2b`. The managed upgrade was accepted at `430c83c`.
This closeout adds read-only evidence and documentation only.

## Release identity and published tag

- Application source `3a9bd838cfa97c404f3c8becd44e483dbbc8450c`.
- Compiled asset provenance `a48a28772a42ed5e1b2bd6f8f46a98a5436ea4e1`. The
  verified build was reused; do not claim it was rebuilt at the application
  documentation checkpoint.
- Managed-upgrade tooling `c24d99674a3b88246b15ba7be86bc694913ce44c`.
- Signed `39032f8` → `3a9bd83` envelope, 152,900,965 bytes,
  SHA-256 `075f633b0b9d5ac35d0d47d93ec9a944e48dbadda2e9fa78839458d66e01ea9c`.
  Production signer SPKI SHA-256
  `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.
- Annotated tag `v1.0.0` is published at accepted closeout commit `d04be0e`.
  The [provenance manifest](releases/offgrid-v1.0.0-provenance.json) pins the
  actual application, tools and signed artifact.
  The separate fresh-install archive is not the signed upgrade envelope.

## Acceptance

| Area | Evidence and disposition |
|---|---|
| Deployment, trust and recovery pairs | PASS. Reuse [production activation](OFFGRID_V1_PRODUCTION_RELEASE_READINESS.md) and its [evidence](evidence/offgrid-v1-production-activation.json). Active identity, health, SQLite, 33-row ledger, configuration, APP_KEY, both checkpoints and 13 storage roots passed. |
| Backup & Recovery | PARTIAL physical. Local GET of Settings page returned 200. The private backup workspace does not yet exist. The overview initializer would create private directories, so it was not invoked. No backup, import, verification or restore was started. Existing focused isolated tests remain the evidence for those operations. |
| Persistent sessions | CONDITIONAL. Production authentication is disabled and passwordless LAN is explicitly configured. No session registry was present. Persistent authenticated sessions, expiry, logout and revocation were verified in isolated tests; physical verification requires owner approval to enable authentication and use a managed restart. Do not change access settings for this closeout. |
| Service Logs & Metrics | PASS for read-only endpoint availability. HTTP 200 returned service states and bounded log counts. Web uptime and memory were available; CPU and most other process metrics were unavailable in this sample. No raw log content was retained. Physical redaction and authenticated LAN display remain unverified. |
| Storage diagnostics | PASS for read-only discovery. The removable location reported available and the internal free-space reading was returned. No SD disconnect, reassignment or low-space injection occurred. |
| Operational reliability | PARTIAL. Watchdog reported present; boot entry absent and battery optimization unverified. No reboot, force-stop, crash injection, network interruption or SD removal was performed. |
| Independent disaster recovery | PARTIAL. The full offline clean-Termux recovery exercise remains outstanding until a separate suitable Android environment and capacity are available. Prior synthetic OFFGRID/Kolibri evidence remains valid for its scope. |

[Sanitized physical results and exact historical paths](evidence/offgrid-v1-closeout-physical.json)
record the read-only checks. Existing accepted browser, security and lifecycle
tests are reused. The encrypted Mac vault was mounted and its backup hash
matched the recorded `80df5dea…` value. It is independent of the Moto, but
shares the Mac's internal disk failure domain. The backup predates v1; the
fresh paired checkpoints are local to the Moto. A new independently protected
v1 state backup requires separate authorization. External content is not
included in application-state backups.

## Outstanding owner actions

1. If desired, authorize a controlled Backup & Recovery first-use and encrypted
   backup verification window, including any required passphrase entry and
   managed quiescence for services. Never share passphrases in chat.
2. Authorize a temporary authentication policy change and managed restart only
   if physical session persistence, expiry, logout and revocation are to be
   tested. Restore the original access policy afterward.
3. On an authorized device window, verify Termux:Boot, battery/background
   settings, reboot survival, bounded crash recovery, LAN reconnection and safe
   SD removal/reconnection. Use an isolated low-storage fixture.
4. Provide a separate Android profile or device for offline disaster recovery,
   and authorize synthetic restoration. Never uninstall production Termux.
   Retain an independently encrypted backup on a separate physical device.

## Storage retention

The read-only `du -sk` inventory records 78 source trees at 7.44 GiB gross
and six historical test roots at 13.50 GiB gross. These are allocation
estimates, not guaranteed reclaimable bytes. All source trees remain
protected. The two largest unresolved test roots are

- `$HOME/offgrid-update-6b3a-20261218-6b3d-44ac931` — 5,942,663 KiB.
- `$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e` — 4,112,973 KiB.

Together they represent at most 9.59 GiB gross for future review. The other
four test roots retain candidate, recovery or validation evidence and stay
protected. The full exact-path inventory is in the physical evidence file.
No process cwd reference was observed, but Android limits process visibility
and this does not establish absence of symlink, dependency or recovery
references. No path is approved for deletion. See the subsequent [retention review](OFFGRID_RELEASE_RETENTION_REVIEW.md).

The Mac's `dist/6b-final` holds the signed envelope and must be retained.
`dist/6b5b1` holds the previous candidate; `dist/6d-recovery` holds
recovery material. Review `dist/6b4c` (79,272 KiB) and historical
`dist/android-arm64` (818,564 KiB) for verified external archival only after
checking references, unique evidence and archive integrity. Preserve
`dist/8-final` until its fresh-install role is independently accounted for.
Do not relocate active builds, user content or recovery artifacts.

Closeout free space was 34,816,052 KiB on Mac Data, 7,703,656 KiB on Moto
internal and 53,520,896 KiB on microSD. The Moto is below the 10 GiB
large-operation threshold. No cleanup, permission change, reboot, restoration
or service interruption was authorized or performed. Before any future
retirement, verify archive hashes, ownership, links, active references and
recovery dependencies and obtain approval for the exact manifest.

## Historical pre-deployment closeout

The following record predates the accepted production upgrade. Its status and instructions are historical.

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
