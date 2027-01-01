# APK.6C.4 — Public release publication

**PASS — APK.6C complete.** The owner accepted the substitute fresh-picker evidence and the intermittent Stop verification limitation, and authorized publication. Both stable releases are public.

## Published releases

| Release | Asset | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| [OFFGRID Server 1.0.7](https://github.com/grizgza/operation-offgrid/releases/tag/v1.0.7) | [Fresh installer](https://github.com/grizgza/operation-offgrid/releases/download/v1.0.7/offgrid-v1.0.7-android-arm64.tar.gz) | 152519014 | `1723620df5b9619fd5d6c44d9a3e608ece1f65969f43c7d59f981abbf3a83fb5` |
| Server 1.0.7 | [Managed update](https://github.com/grizgza/operation-offgrid/releases/download/v1.0.7/offgrid-managed-5085b6178b0b-to-c7f8091fd4dc-v1.0.7.tar.gz) | 151616836 | `30d3bd154f25a5a80fc2b6759372b3e05eb78d9222ee94257fd9a60ff3596dce` |
| [OFFGRID Companion 1.0.15](https://github.com/grizgza/operation-offgrid/releases/tag/companion-v1.0.15) | [Signed APK](https://github.com/grizgza/operation-offgrid/releases/download/companion-v1.0.15/offgrid-companion-v1.0.15.apk) | 24156477 | `fb398edc4d46bb72c7973690fdfcce10326e5dc767c301fca1ee21e494d18d10` |

Server tag points to `c7f8091fd4dcc556404da9f7bee85feb295b8fb8`. Companion tag points to `5e65d4814eac248fe8c98ea09ebcf0e1401b70c9`. APK version code is 10016. Server was published first and remains GitHub Latest. Companion was published as a separate stable release with Latest disabled.

## Verification

- Preflight matched frozen sizes and SHA-256 values. APK v3 signature and permanent certificate matched the approved pin. Both server signatures verified against the independently pinned Ed25519 identity. The unified update verified against the enrolled 1.0.6 source.
- Fresh and managed payload scans each inspected 58,176 files with zero private-key header or SSH2 test-suite findings.
- GitHub draft asset digests and sizes matched before publication. Unauthenticated public downloads of all three assets were streamed and SHA-256 checked against the frozen inventory. Matching bytes preserve the verified signatures and authenticated internal manifests.
- Both releases appeared in the unauthenticated stable release catalog. The existing Companion reported no newer compatible managed update or Companion release, as expected for the installed versions. No update or fresh installation was initiated.
- Public documentation was pushed to the default branch and the seven updated files were verified through unauthenticated raw downloads. The documentation commit is `8d3ec92`.

## Supported paths and limitations

Fresh setup requires compatible ARM64 Android, Termux, Node 24 / ABI 137 and adequate storage. Companion 1.0.15 pins the exact signed 1.0.7 installer. The managed update supports enrolled OFFGRID 1.0.6 revision `5085b6178b0b3122e3567f1c6da51c0745bbc122` only. Earlier versions require separately qualified intermediate paths. Never run fresh setup over an existing installation.

The owner accepted isolated signed-installer evidence in place of the native picker test on the managed Moto. The existing-installation safeguard remains in place. An intermittent Stop verification message remains unexplained. Use Refresh status and inspect the displayed state before another operation. Native SSH2 import, client construction, SFTP API and in-memory key parsing passed. No remote SFTP transfer was tested. Hotspot, deliberate partial-start reproduction and full production restore remain deferred.

## Storage and scope

No builds, Moto installation changes, rollbacks or release asset replacements were performed. Mac available space was 13,587,216 KiB before preflight and 13,546,768 KiB at closeout. Moto shared storage was 67,000,992 KiB available at closeout; no initial reading was taken in this milestone. Changes include concurrent activity. The task-created 24,156,477-byte APK upload copy, verification caches and clean pushed documentation worktree were removed. No retained artifacts were deleted.
