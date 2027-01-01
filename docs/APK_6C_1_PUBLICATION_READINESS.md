# APK.6C.1 publication readiness

**NO-GO.** APK.6B remains accepted at 069b645 for the tested physical workflow. Public installation with the frozen candidates is not ready. No release was created, no artifact was rebuilt, and the Moto was not changed.

## Blocking findings

1. Companion 1.0.14 embeds the 1.0.5 installer name, tag, size and SHA-256 in its setup policy. Inspection of the signed APK's DEX confirms the 1.0.5 filename and hash and no 1.0.6 filename. Its download and local selection checks will reject the 1.0.6 installer. Publishing a 1.0.6 release cannot change this policy. The managed update catalog is separate from fresh setup.
2. Streaming inspection of both signed server payloads found 30 private-key header candidates each under the ssh2 dependency's test fixtures, including `node_modules/ssh2/test/fixtures/id_rsa`. These appear to be upstream test keys, not production signing keys. They conflict with the requirement to exclude test-only secrets. No key contents are recorded here. Both signed server archives would need replacement to remove them.

Do not publish these candidates. Obtain owner approval for a narrowly scoped new server build and qualification that excludes test fixtures without removing required runtime files, and a new signed Companion that pins the resulting fresh installer. Preserve signing identities and requalify the managed source path and offline selection. No correction or signing was performed in this milestone.

## Frozen inventory

The hashes below match the accepted evidence. Sizes are logical bytes.

| Local artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `android-companion/artifacts/offgrid-companion-1.0.14-signed.apk` | 24156477 | `0a7bdf34370b4a2f49b8e6b3ae02b14f84b6ff19318fa0965b3a826a0b7e5811` |
| `dist/apk6b/closeout6-v106/offgrid-v1.0.6-android-arm64.tar.gz` | 152619188 | `012fd734fed2ef23f7880a827aa2848e1efbd52ae7add71d50d1e23e4ad63bc9` |
| `dist/apk6b/closeout6-v106/offgrid-managed-de6a0135f25e-to-5085b6178b0b-v1.0.6.tar.gz` | 151714599 | `157f83ccfbf47fce453f5ddf94bbebb7cc452c012ec34a704c40372ecd6346be` |

APK version code 10015, verified APK v3 signature and certificate SHA-256 `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`. Both server manifest signatures verified against the independent Ed25519 SPKI pin `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`. Server revision `5085b6178b0b3122e3567f1c6da51c0745bbc122`. The fresh manifest's file hashes and managed payload hash match. The managed archive accepts only prebuilt revision `de6a0135f25ed085fce0d6312edca3a5e27c11b7` (1.0.5).

Retain the signed distribution manifest and signature, public key, installer scripts and payload checksum inside the fresh bundle. The managed bundle contains its signed manifest and payload. Adjacent release manifest, checksums and qualification summary are local verification records. Upstream LICENSE and NOTICE and dependency license files are present in the payload. See [Companion notices](../android-companion/THIRD_PARTY_NOTICES.md). APK filename inspection found no key-store or environment files. The streamed server header check does not establish absence of all personal data or secrets; repeat a full release-content review on replacements.

## Proposed publication sequence after remediation and approval

The public repository currently lists only stable `v1.0.0`. No 1.0.6 download or discovery can be verified publicly yet. Proposed server tag `v1.0.6` and title **OFFGRID Server 1.0.6** require requalification first. The proposed fresh asset is `offgrid-v1.0.6-android-arm64.tar.gz` with its matching .sha256 sidecar. The managed asset must follow the catalog's `offgrid-managed-<source>-to-<target>-v1.0.6.tar.gz` pattern. Its exact name and hashes above describe the blocked candidate only. Attach corresponding verified checksums and public provenance. Never attach unsigned intermediates or private evidence.

Propose a separate `companion-v<approved-version>` release titled **OFFGRID Companion <approved-version>**, with the signed APK named `offgrid-companion-v<approved-version>.apk` for catalog discovery, its checksum and public notices. Freeze exact versions, names, sizes and hashes after qualification. Do not silently replace an existing release or tag. Obtain explicit owner publication approval first. Publish the stable server release first, then verify its public asset URLs, sizes, hashes and signatures, followed by the Companion release. Check the public release catalog, fresh download and offline import, signed update source matching and Companion discovery. Verify HTTPS redirects and clear unavailable-download handling. These checks depend on publication and remain open.

Fresh installation and managed updates are separate. The signed update supports enrolled 1.0.5 at the exact revision above. No direct 1.0.3, 1.0.4 or 1.0.0 upgrade is supported by this package. Legacy enrollment needs the authenticated original distribution and a separately qualified compatible update; do not advertise a public migration chain until its artifacts and workflow are available and verified. Never run the fresh installer over an existing installation.

## Storage and retention

Mac available space was 4,941,892 KiB at review start and 5,001,680 KiB at the latest sample. Large builds remain below the 10 GiB threshold. Moto shared storage was 68,728,740 KiB available in the read-only sample. Private and removable volumes were not measured in this review. No large copies, device changes or cleanup were performed. Changes in free space include concurrent activity.

The external HDD and APFS vault were mounted and `hdiutil` reported the intended sparsebundle encrypted and writable. Recheck mount identities and encryption before any approved archive write. Proposed archive-only candidates are the following inactive artifacts, with originals retained pending a separate removal decision.

| Source | Logical bytes | Role |
| --- | ---: | --- |
| `dist/apk6b/closeout6-v106/offgrid-android-arm64-5085b61.tar.gz` | 153139074 | Unsigned build input and qualification provenance |
| `dist/apk6b/unified-v105/offgrid-v1.0.5-android-arm64.tar.gz` | 152608074 | Superseded signed installer and enrollment history |
| `dist/apk6b/unified-v105/offgrid-managed-5fe86739853c-to-de6a0135f25e-v1.0.5.tar.gz` | 151708781 | Historical managed migration package |

Potential logical source savings after a separately approved and verified removal would be 457455929 bytes. These files may be needed for recovery or historical qualification. Before any archive or removal proposal is executed, verify references, sidecars, recovery dependencies, hashes and ownership. Archive directly to the encrypted vault, verify inventory and hashes, and record restoration details. No archive or deletion is authorized here.

## Readiness checklist

- [x] Frozen artifact hashes, APK signature, server signatures and source compatibility checked locally
- [x] Prior physical acceptance and backup evidence retained
- [x] Public discovery policy and release catalog reviewed
- [x] Attribution files located and test fixture issue identified
- [ ] Correct and qualify the fresh installer policy and server payload content
- [ ] Verify final release inventory, public downloads and discovery after approved publication
- [ ] Obtain explicit owner authorization for release creation and publication

Hotspot testing and physical reproduction of intermittent partial startup remain deferred. Browser backup verification and recovery planning do not qualify a production restore. See the [release notes draft](releases/OFFGRID_V1_0_6_RELEASE_NOTES.md).
