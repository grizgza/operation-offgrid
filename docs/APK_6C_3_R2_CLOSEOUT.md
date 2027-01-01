# APK.6C.3.R2 — Final acceptance closeout

**Publication recommendation — NO-GO pending acceptance of the fresh-picker evidence substitute or a separate-device test.** The owner accepts the intermittent Stop verification issue as a non-release-blocking limitation. No underlying cause or correction has been established.

## Physical checks

- The Moto remains on Companion 1.0.15 (10016) and managed OFFGRID 1.0.7. The launcher displayed Running with managed server and local health verified. USB HTTP health returned 200.
- The supported launcher does not offer Guided installation while this healthy managed installation is recognized. The setup wizard also checks for an existing installation and blocks setup on conflict. The native fresh-installer picker was therefore not exercised on the Moto. No safeguard was bypassed and no installation was initiated.
- The minimum substitute is the APK.6C.2 evidence that 53 release tests passed against the actual signed installer and legacy fixture, the signed APK matches the tested DEX and permanent certificate, and the signed fresh archive passed full pinned-key and inventory verification. Isolated enrollment using the signed installer also passed. This does not prove Android file-picker interaction. To close that gap, use a separate compatible Android device with no OFFGRID installation and select the exact signed archive, stopping at Verified installer ready. Alternatively, the owner can explicitly accept the documented substitute.
- In the installed ARM64 Termux runtime, a local read-only Node check located SSH2 under the active managed release, loaded it, constructed a Client, checked the SFTP and key-parser APIs, and parsed an ephemeral in-memory PKCS#1 RSA key. It returned SSH2_NATIVE_PASS. No key was stored or printed and no SSH connection was opened. An initial SPKI parsing probe failed because that representation was not accepted; the supported PKCS#1 probe passed. This check does not qualify a remote SFTP transfer.

## Accepted evidence and limitations

The [focused lifecycle report](APK_6C_3_R1_ACCEPTANCE.md) records five Start/Stop cycles, three Restarts and encrypted backup authentication and recovery inspection. The original Stop verification failure remains unexplained. If Stop reports that the requested state could not be verified, use **Refresh status**. Check the displayed state before taking another action. If Stopped, Start is available; if status remains uncertain, preserve diagnostics and seek support. Do not repeatedly issue lifecycle commands.

Post-release maintenance should capture sanitized before/after identity, lock state, health, command exit and receipt classification if the issue recurs. Preserve the existing identity checks. No timeout or lifecycle code change is authorized by this closeout.

## Frozen inventory

All three hashes were recomputed and match the accepted [candidate inventory](releases/offgrid-v1.0.7-candidate-manifest.json). The APK retains the permanent certificate and the server archives retain the independently pinned signing identity.

| Release | Public asset | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| `companion-v1.0.15` | `offgrid-companion-v1.0.15.apk` | 24156477 | `fb398edc4d46bb72c7973690fdfcce10326e5dc767c301fca1ee21e494d18d10` |
| `v1.0.7` | `offgrid-v1.0.7-android-arm64.tar.gz` | 152519014 | `1723620df5b9619fd5d6c44d9a3e608ece1f65969f43c7d59f981abbf3a83fb5` |
| `v1.0.7` | `offgrid-managed-5085b6178b0b-to-c7f8091fd4dc-v1.0.7.tar.gz` | 151616836 | `30d3bd154f25a5a80fc2b6759372b3e05eb78d9222ee94257fd9a60ff3596dce` |

## Publication plan

After explicit approval, create and inspect drafts titled **OFFGRID Server 1.0.7** (`v1.0.7`) and **OFFGRID Companion 1.0.15** (`companion-v1.0.15`). Use only the assets above, with SHA-256 values in the notes. Use the [server release notes](releases/OFFGRID_V1_0_7_RELEASE_NOTES.md) and describe the Companion's guided setup and controls in the Companion notes. Verify the server tag against `c7f8091fd4dcc556404da9f7bee85feb295b8fb8` and the Companion tag against the qualified candidate commit `5e65d48`. Avoid replacing existing tags. Publish the stable server release first and mark it Latest, then publish the stable Companion release. Setup and maintenance discover releases from the release list, not solely Latest.

Proposed download base URLs are
`https://github.com/grizgza/operation-offgrid/releases/download/v1.0.7/`
for both server assets and
`https://github.com/grizgza/operation-offgrid/releases/download/companion-v1.0.15/`
for the APK. Append the exact filenames in the inventory table.

After publication, verify unauthenticated HTTPS downloads, sizes, hashes, signatures, exact asset names and release-list discovery. Check the Companion's pinned fresh policy and managed source matching. Check local selection on a separate safe device if the substitute remains unaccepted. Confirm unavailable-download handling and record the results without changing the frozen artifacts.

Fresh setup requires compatible ARM64 Termux, Node 24 / ABI 137 and sufficient storage. Companion 1.0.15 explicitly pins the 1.0.7 fresh installer; a future fresh version needs a reviewed policy update. The managed archive supports only enrolled 1.0.6 revision `5085b6178b0b3122e3567f1c6da51c0745bbc122`. Older installations require separately qualified intermediate paths. Never run the fresh installer over an existing installation.

## Readiness checklist

- [x] Signed candidates and hashes match accepted inventory
- [x] Pinned fresh policy and signed archive verification qualified in isolation
- [x] SSH2 test fixtures excluded from signed server payloads; runtime checked on ARM64
- [x] Managed update, health, lifecycle and backup acceptance recorded
- [x] Owner accepts intermittent Stop verification limitation
- [ ] Native picker tested on separate safe device or owner accepts substitute
- [ ] Explicit owner publication approval
- [ ] Public download and discovery checks after publication

Hotspot testing, deliberate intermittent partial-start reproduction and full production restore remain deferred. No releases were created or published.

## Storage

Mac free space was 13,835,076 KiB at preflight. Moto shared storage was 66,998,724 KiB at preflight. These checks required no builds or persistent test files. The final samples were 13,579,856 KiB free on the Mac and 67,001,360 KiB on Moto shared storage. Changes include concurrent filesystem activity. Private and removable free-space totals were not independently measured.
