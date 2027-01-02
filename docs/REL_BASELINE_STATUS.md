# REL baseline preparation

Server 1.0.11 and Companion 1.0.17 (10018) are the intended public baseline.
The server payload is built from revision
`40dcdfe5b6a4f880b8140546a7e055d1bd6c36d1`.
No public release has been created.

## Qualification

- Signed fresh installer SHA-256
  `451dbc6a0f37630c05faa2e4d9e37abd61ca2d5659ff45cde5e12b1545961b8e`.
- Private 1.0.10 to 1.0.11 bridge SHA-256
  `871c2559d48c66b55c5b682ef4c40475c539b0d90f007d908d984f3b6e433a1a`.
  Do not publish this bridge. Its source revision is
  `ad31c95dcd881d9461f8c49e41d2ec2efb799c27`.
- The actual signed bridge passed isolated activation and interruption recovery
  with a synthetic database and mocked services. Native probes were disabled.
- The fresh archive passed production signature, payload and compatibility
  metadata verification. The focused Companion JVM test inspected that exact
  signed archive and rejected the older Companion version.
- Ten updater tests and six release-tool tests passed. Multi-source and
  skipped-version migrations use synthetic fixtures, not released future
  versions. Release APK build and lint passed with 0 errors and 31 warnings.

## Physical acceptance

The Moto reported Companion 1.0.16 and HTTP 200 before deployment.
The Companion release APK is unsigned until the owner enters the permanent
keystore password locally. Do not publish or install an unsigned APK.
After signing, verify the certificate, version and checksum, install in place,
and use the supported managed update workflow with the private bridge.
Verify identity, health, SQLite integrity and preserved configuration.
Do not wipe, reinstall or roll back OFFGRID or Kolibri.

## Storage

The one-time exception applied only to this release. Mac free space was
approximately 9.13 GiB before packaging, 7.44 GiB at a sampled point during
qualification and 8.76 GiB afterward. The 5 GiB reserve was maintained.
Moto shared storage reported approximately 63.69 GiB free. No cleanup of
historical artifacts was performed.
