# 6C Final — Browser-Based Backup Management

**Status: CONDITIONAL PASS for the local implementation; physical Android acceptance and complete service capture remain open.** Production has not been deployed or changed.

## Implemented

Settings → Backup & Recovery uses the existing `.ogb` engine and service adapters. An administrator can select a configured destination, create an encrypted application-state archive, view operation progress/history, import an encrypted archive into private storage, authenticate and inspect it, review service coverage and exclusions, obtain a read-only compatibility plan, and export an authenticated archive. Exports recheck the archive checksum. Creation supports cooperative cancellation; interrupted server operations are marked interrupted on the next start. No restoration, migration, retention scheduling or archive deletion endpoint is exposed.

The passphrase is sent in a same-origin CSRF-protected POST and passed to a worker in memory, never in command arguments or the operation journal. The worker uses the existing AES-256-GCM/PBKDF2 format. Browser requests retain the existing Host/Origin, session and CSRF middleware. With password protection disabled, backup access is restricted to loopback; when enabled, a valid administrator session is required. Imported files are bounded and stored privately pending authentication. No external content is copied.

### Destination setup

A local administrator must provision an **existing independent directory** and explicitly authorize it in `<NOMAD_CONFIG_PATH>/backup-destinations.json` (normally `$NOMAD_HOME/config/backup-destinations.json`). Use mode 0600. Example structure, with a real canonical path substituted:

```json
[{"id":"shared-backups","label":"Shared backup folder","path":"/storage/VOLUME/OFFGRID-Backups"}]
```

Use the actual mounted volume and a directory outside the application and Termux private home. The directory and all path components must be real paths, not symbolic links. Unavailable destinations are never substituted. Check that the chosen shared directory survives Termux removal. The browser does not create or authorize arbitrary paths. Keep the recovery passphrase separately in an approved credential manager.

### Coverage and recovery limits

Browser creation captures the core SQLite snapshot and paired key, environment, registry and authentication configuration. It includes the version-pinned Copyparty configuration when available and valid. It records external assignments rather than copying books, maps, ZIMs, models, ROMs, education content or other shared files.

**A browser-created archive is not a complete production recovery set.** Kolibri requires an offline managed `dbbackup`; Redis requires quiesced producers/workers and an empty-queue attestation. This implementation does not interrupt the running OFFGRID process or claim those attestations. Those services remain partial when installed. Use the [managed backup procedure](MILESTONE_6C2C2_FINAL_SERVICE_COVERAGE.md) and [CLI guide](OFFGRID_BACKUP_CLI_GUIDE.md) for a complete recovery set. The browser never activates restored services. Same-device Kolibri and exact-version service compatibility requirements still apply.

For recovery, authenticate the archive, review the compatibility result and exclusions, and follow the CLI guide against a new isolated target. Reconnect only the original authorized content roots after checking availability. Browser planning uses the current runtime/database profile and does not create a restore target or issue a restore confirmation. Actual restoration requires separate authorization.

## Focused verification

- Node 24 synthetic workspace/engine tests: 7/7 passed, including destination and symlink restrictions, authorization policy, encrypted create/authenticate/import, wrong passphrase, compatibility mismatch, and cancellation during encryption.
- Isolated HTTP application with temporary database, Redis and ports: authenticated archive verification and export succeeded; missing CSRF, cross-origin and unauthenticated protected access were rejected.
- Synthetic Chrome page harness using the actual page and OFFGRID CSS: no horizontal overflow at 360, 390, 768, 1024, 1440 and 1920 px in both themes. The harness substitutes the outer Settings layout and API responses.
- Typecheck and isolated Node 24 production build passed; the build contained the worker, engine and adapters. Existing acceptance evidence was reused.
- Physical Android UI verification was not run. ADB was connected, but internal shared storage was 11,953,252 KiB (about 11.40 GiB), below the 20 GiB warning. A full isolated application copy could cross the 10 GiB threshold; no device installation or service changes were made.

## Storage and closeout

Mac: 32,194,804 KiB available at the initial exact reading; 31,986,532 KiB at closeout (about 30.70 to 30.50 GiB). The isolated build, synthetic databases, Redis data and Chrome profile used task-owned temporary directories, removed after verification. The difference in free blocks is not attributable solely to this task. No retained artifacts, production content or user documents were removed. Moto read-only storage was unchanged by this task.

Remaining acceptance: physically verify the browser workspace in an isolated Android runtime when storage permits, and design/verify managed quiescence orchestration for complete Kolibri/Redis browser backups before declaring full service coverage. Production deployment and any service interruption require separate approval. Candidate `39032f8` and its package are unchanged.
