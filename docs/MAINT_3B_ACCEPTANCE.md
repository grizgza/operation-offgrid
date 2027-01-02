# MAINT.3B — Server 1.0.9 signing and physical acceptance

**CONDITIONAL PASS. NO-GO for public distribution pending physical Retro Games acceptance.** No release was published. The signed candidates are retained; Companion 1.0.16 was not rebuilt.

## Signing and qualification

The production server key was checked against the independent Ed25519 SPKI pin `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`. The fresh installer and both managed envelopes passed signature and complete payload inventory verification. Production content scans found no private-key headers or SSH2 test fixtures. The APK v3 signature, permanent certificate and version code 10017 were verified without rebuilding it.

Both exact source revisions passed independent synthetic managed-update qualification, with 58,181 files and 59 symlinks. The fixture database was preserved. Services and native probes were mocked. A focused JVM-only test of the unchanged Companion policy accepted the actual signed 1.0.9 installer and rejected an older Companion and a downgrade. The installed-installation guard remains intact.

## Physical deployment

The Moto began on Companion 1.0.16 and managed Server 1.0.8. The Companion verified the signed 1.0.8 source update, prepared a recovery checkpoint and completed activation. The launcher reported managed health verified. Diagnostics reported revision `cd9e93082d22de7abc5abd69c73f8f5387b0636c`, and the live settings page reported version 1.0.9. HTTP health returned 200 over USB and LAN.

The updater requires a verified final checkpoint, successful health and process checks, and a read-only SQLite integrity check with the same schema before reporting complete. Its transaction completed. Existing storage settings remained visible, with 10 assignments, 3 locations and a ROM directory. No manual changes were made to accounts, keys, storage assignments or existing content. Independent before/after key or account fingerprints were not collected.

Activation began at 23:51:27 UTC and was observed complete about 5 minutes later. The precise downtime was not measured. HTTP remained available during early verification and was healthy after activation. Preparation and activation each took several minutes.

## Physical Retro Games limitation

The production installation had no EmulatorJS runtime. Opening Retro Games redirected to its setup page. A first-time setup attempt failed because Termux lacked `bsdtar` from libarchive. The installer removed its temporary stage. No EmulatorJS runtime was activated. The owner was asked whether to authorize the additional Termux dependency. No approval is recorded here. No Termux package was installed.

The new library appearance, footer, scrolling and actual game launch/exit therefore remain physically unverified. Previous physical isolated-runtime evidence and the MAINT.3A synthetic desktop/mobile screenshots remain available. No gameplay result is claimed for this deployment. Desktop LAN health passed, but desktop library presentation was likewise blocked by the missing runtime.

The live indexed API returned 48 games from 551 indexed games. Five USB-forwarded responses took 250.9, 231.2, 199.2, 183.5 and 208.2 ms. Cursor pagination returned a second page with no overlap, console filtering and search passed, and recent sorting was requested. These are API timings, not browser paint or scroll measurements. The earlier 628/559 ms browser opening measurements came from an isolated runtime and cannot establish a direct performance comparison.

## Storage and cleanup

Mac free space was 11,775,364 KiB before work and 10,922,048 KiB after cleanup. The decrease includes the three signed artifacts, the retained unsigned build archive and normal filesystem activity. Peak free space was not continuously sampled. Build and verification temporary directories were removed automatically. The task-created Moto transfer was removed after its checksum was revalidated.

Moto internal/shared free space was 70,182,084 KiB before and 68,757,152 KiB after cleanup. Removable storage remained at 55,426,688 KiB free. The delta includes retained managed release and recovery material; exact attribution was not measured. Existing artifacts and recovery checkpoints remain protected. The private setup screenshot is retained locally outside Git.

## Next gate

With owner authorization for the missing dependency, use the supported Termux and EmulatorJS setup workflow. Then check Light, Dark and System, footer, mobile layout, artwork and placeholders, search and scrolling, microSD discovery, and one game launch/exit. Capture private screenshots and compare browser timings where practical. Recheck storage settings and retain the existing signed artifacts if no correction is needed.

The [publication plan](MAINT_3B_RELEASE_PLAN.md) and [release notes](releases/OFFGRID_V1_0_9_RELEASE_NOTES.md) are drafts. Publication and final freeze require completion of the remaining physical checks and explicit owner approval.
