# Operation OFFGRID v1.0.0 public distribution

## Identity

- Stable tag `v1.0.0` remains at `d04be0e`. Production application
  `3a9bd838cfa97c404f3c8becd44e483dbbc8450c` passed deployment at
  `430c83c`, with conditional operational acceptance. Subsequent v1.0.1
  maintenance is deployed separately and is not a stable tagged release here.
- The fresh bundle uses the authenticated v1.0.0 application payload from the
  production managed envelope. Compiled asset provenance is `a48a287`;
  managed tooling provenance is `c24d996`. The public installer is separate
  from the managed-upgrade envelope.
- Asset `offgrid-v1.0.0-android-arm64.tar.gz`, 150,337,468 bytes.
  SHA-256 `b1781639924f0b13034edcdd1fd96a7307b3ef3062c56606c95e335a26da3670`.
  The adjacent `.sha256` file is intended for publication too.
- Ed25519 SPKI SHA-256
  `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.
  The signed distribution manifest covers the installer, payload and public
  key. The private key remains inside the encrypted signing vault.

## Verification

The exact bundle passed local signature, pinned fingerprint, file checksums,
full payload inventory and link containment checks. The payload contains
58,277 regular files and 59 symlinks. Five focused synthetic tests passed.
Android ARM64 Termux with Node 24 / ABI 137 is required. Optional services and
content are provisioned separately.

The initial isolated Moto attempt stopped at the approved storage guard
during a redundant copy, before activation. The revised public installer
moves the verified extraction into its release staging location on the same
filesystem, avoiding that second full tree. The revised bundle passed the isolated Moto installation and lifecycle test.
Installation took 70 seconds. The lowest sampled free space was 1,894,504 KiB,
against 3,155,036 KiB before transfer, approximately 1.20 GiB consumed at peak.
The test verified HTTP health, existing-destination refusal and managed
start/stop/restart/status. Android Chrome rendered the Command Center. With
browser cache disabled and external requests blocked, the page rendered from
29 local requests. Device-wide radios were not disabled. The isolated
services were stopped and production health remained HTTP 200.

The existing production `offgrid` command was preserved. The isolated test
exercised the bundled command wrapper with a private binding. Installation of a
new global command on a device without an existing command remains unverified
on physical hardware. See the [physical evidence](evidence/offgrid-public-v100-physical.txt)
and [local-only browser result](evidence/offgrid-public-v100-local-only.txt).

## Publication

The owner approved publication of [v1.0.0](https://github.com/grizgza/operation-offgrid/releases/tag/v1.0.0)
as the latest stable release. The existing annotated tag remains at
`d04be0e` (tag object `db60442`). The 136 temporary transport assets were
removed, leaving only the two intended public installation assets.

An unauthenticated download of the 150,337,468-byte installer and 102-byte
checksum sidecar passed SHA-256 verification against the physically accepted
bundle. The public GitHub API reports v1.0.0 as Latest, non-draft and stable.
The recommended Android download is
[`offgrid-v1.0.0-android-arm64.tar.gz`](https://github.com/grizgza/operation-offgrid/releases/download/v1.0.0/offgrid-v1.0.0-android-arm64.tar.gz).
The 58,277-file payload was scanned for sensitive filenames and private-key
markers. No credential, database, backup or key filenames were found. The
bundled upstream `ssh2` dependency includes public test fixtures with
test-only SSH private-key examples, plus parser source containing PEM marker
strings. The production signing key and production state are not included.
These upstream dependency fixtures are distinct from task-created test
artifacts. Removing them would change the physically accepted signed payload.
The release notes and getting-started guide identify the fresh
bundle rather than GitHub's automatically generated source archives. Existing
installations must follow the [upgrade guidance](../GETTING_STARTED.md) and
[release guide](OFFGRID_FINAL_RELEASE_GUIDE.md); a fresh installer refuses
to overwrite its target.

The complete bundle and checksum were uploaded to the unpublished GitHub
draft. Both were downloaded again and the archive SHA-256 verified against
the sidecar. GitHub also reports the expected archive size and digest.
Publication remains subject to owner approval.

After acceptance, the owner-approved isolated Moto runtime and transferred
test archive were removed. Available internal space increased from
1,893,008 KiB to 3,151,940 KiB across the retirement. Both approved paths
were confirmed absent and production health returned HTTP 200. The Mac
development volume reported 18 GiB available after verification.
