# MAINT.4B — Proposed public release

**GO for owner publication approval.** Do not publish until the owner explicitly authorizes distribution. The accepted candidates are Server 1.0.10 and the unchanged Companion 1.0.16 (version code 10017).

## Inventory

| Asset | Bytes | SHA-256 |
| --- | ---: | --- |
| offgrid-companion-v1.0.16.apk | 24172861 | cbb5938bf7cc248bbef86bac9cbe934eb2a539f1de6177ffe31a713c70a3e163 |
| offgrid-v1.0.10-android-arm64.tar.gz | 177260997 | b8be9ff174c22474b2f613f765b4805a5f31e8fca778805d801a084634f10ed5 |
| offgrid-managed-c7f8091fd4dc-to-ad31c95dcd88-v1.0.10.tar.gz | 151547632 | 8368ee8318ce7c78b0725bfa6472eb432ff8ed2b66336bfc0c1dade6a5559133 |
| offgrid-managed-144e8519aad7-to-ad31c95dcd88-v1.0.10.tar.gz | 151547641 | 178e0eaacd6d3412c2ba2bb07a2fadb592ce46ed128b3e260204012e5c5b4584 |
| offgrid-managed-cd9e93082d22-to-ad31c95dcd88-v1.0.10.tar.gz | 151547623 | cbf65685c2d4b49c5d4b96d766a444332791eb96e6b13e7f6a551da8712c465c |

Server archives are in the local ignored `dist/maint4b` directory. The unchanged APK is `android-companion/artifacts/offgrid-companion-1.0.16-signed.apk`, to be uploaded under the name above. Signed metadata and signatures are contained in each archive. Never publish private signing material or device diagnostics.

## Paths and trust

Fresh installation uses Companion 1.0.16 and the signed ARM64 fresh installer. Installer protocol 1, stable channel, Android ARM64, Node 24 / ABI 137 and minimum Companion 1.0.16 are verified against the independently pinned server signing key. Offline import uses the same checks. Existing installations cannot use the fresh installer to upgrade.

Enrolled 1.0.7 (`c7f8091fd4dc`), 1.0.8 (`144e8519aad7`) and 1.0.9 (`cd9e93082d22`) each require the matching signed managed package. The public baseline is 1.0.7; 1.0.8 and 1.0.9 packages support those qualified revisions where already installed. Do not imply support for older or unrecognized installations. Companion 1.0.15 can use the existing managed-update workflow when the matching package is accepted, but its fresh installer is pinned to 1.0.7. Update the Companion for fresh 1.0.10 installation.

## Publication order

1. With owner approval, create `v1.0.10` titled “Operation OFFGRID Server 1.0.10”. Attach the fresh archive, three source-specific updates, identical Companion APK and a checksum inventory. Designate the server release Latest. Include the [release notes](releases/OFFGRID_V1_0_10_RELEASE_NOTES.md).
2. Publish `companion-v1.0.16` titled “Operation OFFGRID Companion 1.0.16” with the identical APK and its checksum. Disable Latest for this release. Preserve previous releases and discovery endpoints.
3. Without authentication, download every asset and compare hashes, verify signed metadata and compatibility, and check the server Latest designation and separate Companion discovery. Exercise nondestructive Companion discovery. Verify links and source-specific update selection without activating an update. Stop for owner review on any discrepancy.

Known limitations include the previously documented intermittent Stop verification message, for which Refresh reconciles status. Live missing-dependency provisioning was qualified in isolation. Offline EmulatorJS setup still requires a functional extractor or previously available trusted packages. Recovery inspection does not restore production data.
