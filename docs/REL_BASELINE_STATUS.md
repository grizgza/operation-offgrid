# REL baseline preparation

Server 1.0.11 and Companion 1.0.17 (10018) are the intended public baseline.
The server payload is built from revision
`40dcdfe5b6a4f880b8140546a7e055d1bd6c36d1`.
The candidates are assembled and verified locally. No public release has been created.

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
- The signed Companion APK passed signature and alignment verification.
  Permanent certificate SHA-256:
  `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`.
  APK SHA-256:
  `9028f62d3ac68400077baa62edc003a654a79f36a01e382f33eae545ffd2b61c`.

## Physical acceptance

The Moto reported Companion 1.0.16 and HTTP 200 before deployment.
Companion 1.0.17 was installed in place. The supported file picker verified
the private bridge, checkpoint preparation completed, and activation reported
complete. A refreshed diagnostic probe reported the target revision, HTTP
available and the operation lock idle. Activation checks SQLite integrity
before reporting completion. No database migration was required for this
bridge. Existing configuration and content were retained. The exact
task-created transfer was removed after its checksum was rechecked; the signed
bridge remains retained privately. No rollback or clean installation occurred.

The public candidate set contains only the signed APK, fresh installer and
`SHA256SUMS`. The private bridge is not a public asset. Publication requires
separate owner authorization.

## Storage

The one-time exception applied only to this release. Mac free space was
approximately 9.13 GiB before packaging, 7.44 GiB at a sampled point during
qualification and 8.52 GiB after assembly. The 5 GiB reserve was maintained.
Moto shared storage went from approximately 63.69 GiB free before deployment
to 62.36 GiB after activation and transfer removal. The retained checkpoint and
release account for part of the increase. No historical artifacts were removed.

## Result

PASS for the private baseline preparation and physical transition. Future
universal source paths remain subject to per-source qualification. Public
distribution is ready for the owner's separate publication authorization.
