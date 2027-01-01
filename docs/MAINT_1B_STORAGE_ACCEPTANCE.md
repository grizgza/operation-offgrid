# MAINT.1B — Storage initialization acceptance

**Result — PASS for the scoped physical acceptance.** Public distribution remains subject to owner approval.

## Candidate and qualification

Server 1.0.8 was built from `144e8519aad7cb29ed9d5d4ced2d8fa4ee5c0ba2`. Companion 1.0.15 was unchanged. A subsequent import-formatting-only change resolves the remaining changed-line lint diagnostic in the development checkout. The signed artifacts retain their original revision and were not rebuilt.

| Signed artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| offgrid-v1.0.8-android-arm64.tar.gz | 152512380 | 7a447005d41e1f29b70912da99911c3f23e82dd56c976f08229488144ac8164b |
| offgrid-managed-c7f8091fd4dc-to-144e8519aad7-v1.0.8.tar.gz | 151606755 | fb9309a448d29ef8b73cbe91a39fb9b235888df277485bb8bd46c604db97611c |

The permanent Ed25519 public-key fingerprint is `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`. Both signed packages and payloads were verified; production content inspection found no prohibited entries. No private signing material is included in this report.

The focused storage tests passed 15/15 and TypeScript checking passed. ESLint still reports pre-existing diagnostics in the touched files. Compared with the pre-maintenance baseline, per-rule counts did not increase. The final changed-line check found no diagnostics after the import formatting change. The isolated managed update qualification passed against a synthetic installation using the authenticated source payload, an ephemeral signing key and mocked services/native probes. It covered 58,176 files and 59 symlinks and preserved its test database.

## Physical acceptance

The supported Companion managed-update workflow verified the signed source-compatible update, prepared it and completed activation. Companion reported installed server 1.0.8, revision `144e8519aad7`. HTTP health returned 200 after restart. The completed transaction required the updater's SQLite integrity and schema-preservation checks. The legacy browser update-status endpoint returned 503 by design; the Companion transaction workflow was used.

The actual storage interface distinguished private storage, Android internal shared storage and microSD. Internal shared storage was recommended. The owner-authorized individual Books initialization and Initialize All Missing Folders workflow completed. The UI required explicit authorization, and the server verified write access. The resulting category folders were writable. Existing microSD ROM storage remained writable. An explicitly authorized empty Books folder opened in File Manager. The File Manager authorization dialog warned that reachable LAN clients can access the selected folder when authentication is disabled. No other folder was newly authorized for File Manager.

After a Companion restart, storage assignments, reported directory states and File Manager authorizations matched the pre-restart snapshot. Existing assignments and content were not migrated. The backup management endpoint returned HTTP 200. This check did not create or authenticate a new backup.

Before/after storage settings and focused UI screenshots are retained locally under `dist/maint1b/evidence/`. They are excluded from Git because physical screenshots can contain private details.

## Companion compatibility and release strategy

The 1.0.15 fresh installer policy pins version 1.0.7, its URL, size, digest and revision. It cannot install 1.0.8 directly as a fresh installation. After installing 1.0.7, the existing managed-update catalog can discover a stable `v1.0.8` release containing the correctly named source-to-target asset. Download discovery is a hint only; the server authenticates the signed manifest against its independently enrolled key and checks source compatibility before activation. The same signed package was accepted locally on the Moto. Public discovery remains publication-dependent and has not been tested for this unpublished version.

For a future Companion, use independently pinned signing trust to verify a release catalog with explicit platform, source revisions, artifact names, sizes, digests and compatibility requirements. Retain server-side signature and source checks. Do not derive trust from the downloaded package. No Companion changes were made.

## Storage and cleanup

Mac free space was 12,491,136 KiB before work and 11,870,524 KiB at closeout. The retained candidate/evidence directory occupied approximately 480,168 KiB. Other filesystem activity and allocation changes prevent exact attribution of the volume delta. Build and qualification started above the 10 GiB threshold; available space temporarily fell below it during qualification.

Moto shared/data free space was 71,659,900 KiB before and 70,213,988 KiB after. Removable storage reported 55,426,688 KiB free at closeout. The device delta includes retained managed-update and recovery data and cannot be attributed exactly. Only the task-created shared transfer was removed after its SHA-256 matched the retained signed copy. Active data, recovery checkpoints, signed artifacts and user content were retained.

## Limitations

Physical qualification covered the connected writable storage configuration. Permission rejection, disconnected storage and protected paths were covered by focused automated tests rather than destructive physical changes. The public release has not been published. No wipe, reinstall, rollback or Kolibri modification was performed.
