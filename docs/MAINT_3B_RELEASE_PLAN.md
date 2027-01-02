# MAINT.3B — Publication plan

Publication requires separate owner approval. Proposed server tag `v1.0.9` is GitHub Latest. Publish the server first with the signed fresh installer, both source-specific managed archives, checksums, and the unchanged signed Companion APK. Publish `companion-v1.0.16` separately with the identical APK and Latest disabled. Preserve the existing machine-readable discovery URLs and all previous releases. Do not publish intermediate Server 1.0.8.

The [release notes](releases/OFFGRID_V1_0_9_RELEASE_NOTES.md) describe the public changes. The signed manifests remain inside the respective archives. Release checksums and this inventory are informational and do not establish signing trust.

| Asset | Bytes | SHA-256 |
| --- | ---: | --- |
| offgrid-companion-v1.0.16.apk | 24172861 | cbb5938bf7cc248bbef86bac9cbe934eb2a539f1de6177ffe31a713c70a3e163 |
| offgrid-v1.0.9-android-arm64.tar.gz | 152512082 | 3304f35c09f7474d2e26a2b55e2d342e450b86166f8b1601201611c54b1a3b37 |
| offgrid-managed-c7f8091fd4dc-to-cd9e93082d22-v1.0.9.tar.gz | 151624975 | 20d59bdf7da7eac3d64b6187fd5d38264b5247a1918abef294e173d85824735c |
| offgrid-managed-144e8519aad7-to-cd9e93082d22-v1.0.9.tar.gz | 151624980 | e000bae8998bcd95a8fe41d7ebc142aa507c1d3677184f1186a59800dfd807d2 |

Server revision `cd9e93082d22de7abc5abd69c73f8f5387b0636c`. Server signing SPKI SHA-256 `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`. Companion version code 10017, certificate SHA-256 `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`. Companion artifact is unchanged.

## Supported paths

Companion 1.0.16 verifies installer protocol 1, stable channel, Android ARM64, Node 24 / ABI 137, minimum Companion 1.0.16 and the signed inventory against the independently pinned server key. Release listings are download hints only. Offline import uses the same authentication. Existing installations are protected from fresh installation.

Enrolled Server 1.0.7 revision `c7f8091fd4dcc556404da9f7bee85feb295b8fb8` and 1.0.8 revision `144e8519aad7cb29ed9d5d4ced2d8fa4ee5c0ba2` each have a distinct signed update. Older installations require a separately supported path. Companion 1.0.15 remains pinned to fresh Server 1.0.7; upgrade the Companion to 1.0.16 for fresh 1.0.9. Its existing managed update workflow can use a compatible signed source-specific package.

After authorized publication, use unauthenticated downloads to verify all asset hashes, release pages, stable discovery, Latest behavior, both Companion asset URLs and server compatibility. Check the Companion discovery UI without initiating installation or an unnecessary update. Update public download links to the consolidated latest release only after verification. Preserve the separate Companion discovery endpoint.
