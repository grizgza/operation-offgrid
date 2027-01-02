# OFFGRID release process

## Public assets

For the initial 1.0.11 public baseline, upload the Companion APK, fresh
installer and `SHA256SUMS` only. The private 1.0.10 bridge is not a public
asset. Subsequent releases normally upload four files to the server release

- `offgrid-companion-v{version}.apk`
- `offgrid-v{version}-android-arm64.tar.gz`
- `offgrid-server-v{version}-managed.tar.gz`
- `SHA256SUMS`

For an update that cannot safely share a payload, use
`offgrid-server-v{source}-to-v{target}-managed.tar.gz` for a single
qualified source. Use the legacy `offgrid-managed-{sourceRevision}-to-{targetRevision}-v{version}.tar.gz`
name for a single source when existing Companions must discover it. The
separate `companion-v{version}` release retains the identical APK for
Companion update discovery. Mark the server release Latest. Do not attach
standalone PEM, JSON or SIG files. Signed metadata and signatures are inside
the archives. Checksums are for convenience and never establish trust.

## Compatibility and recovery

The signed `supportedFrom` list contains exact installation types and full
revisions. The server authenticates the manifest and payload, checks the
current revision, runtime, database schema and version, and checkpoints data
before switching. Recovery checks the recorded source against the signed
list and revalidates the retained package and checkpoints. Filenames and
GitHub release listings are discovery hints only.

For schema or configuration changes, the signed `migrationPlans` map
contains a plan per exact source revision. Database steps run in order in a
transaction, with integrity checks and migration receipts. Configuration
steps support explicit top-level JSON renames and defaults. The stopped
server is checkpointed before changes; interrupted migrations resume forward
from the signed plan and journal. Unsupported configuration formats require
a separately qualified migration implementation. Never automatically restore
or roll back production data.

Pass `--migration-plans` to the managed builder (or set `migrationPlans`
in the release plan). Each source needs a recovery-qualified report bound to
the same plan hash. Migration qualification requires a sanitized database
fixture, preservation SELECTs and, where applicable, JSON configuration
fixtures. Older sources without the migration engine require a bridge.

A universal package is permitted only when every source already has
multi-source recovery support and has an independently passing recovery and
data-preservation qualification for the same target and source set. Older
servers have singleton-only recovery. They need a source-specific bridge
update before they can safely receive a universal package. Never bypass this
gate. Companion 1.0.16 and earlier discover only legacy revision-named
updates. Users must first update to Companion 1.0.17 or newer for readable
names, or receive a single-source legacy-named bridge. A new Companion can
discover a universal package before the server knows whether its source is
supported; the server must verify it before offering activation.

## Preparation and publication

Prepare a reviewed JSON plan outside the release output directory. Paths are
relative to the plan. Required fields are `version`, `revision` (full
commit), `archive`, `archiveSha256`, `qualification` (target PASS report),
`sources` (full revision to version mapping), `sourceQualifications`
 (PASS report paths), `companionApk`, `companionVersion`,
`companionVersionCode`, `companionSha256`, `minimumCompanion` and `notes`.
Set `sourceSpecificName` or `legacyDiscoveryName` only for a single source.
The APK must already be signed with the permanent identity. Reuse it when
unchanged. Set `OFFGRID_APKSIGNER` and `OFFGRID_AAPT` to the retained SDK
tools if they are not on PATH. Existing builders require the mounted,
encrypted production signing vault. No private key is copied to the output.

For each source, use `qualify-offgrid-managed-source.py` with
`--verify-recovery` and repeat `--also-from-revision` for every other source
in a universal set. Its source update and key must be authenticated. Reports
bind the source and target archive; the builder also checks that each source
contains the recovery capability. These are isolated synthetic tests with
mocked services, so apply the risk policy below for physical acceptance.

Run `python3 scripts/offgrid-release.py prepare PLAN.json NEW_DIRECTORY --sign`.
The command uses the existing signing builders sequentially, verifies the
signed artifacts and writes checksums. It refuses existing output directories
and insufficient storage. An interrupted preparation can leave partial
outputs for inspection. Run `verify NEW_DIRECTORY` to repeat verification.
After owner authorization, `publish NEW_DIRECTORY --publish` stages the
exact files as drafts, verifies GitHub's asset digests, then publishes the
server and Companion releases. Existing identical Companion releases are
reused. Failures leave drafts or published releases for review, without
replacing assets. Verify public downloads and discovery after publication.
No release is published by preparation or verification.

## Risk-based testing

- Routine patches need focused regression tests, build verification and
  relevant smoke checks.
- Feature changes need targeted integration and physical checks of affected
  functionality.
- Architecture, security, signing or migration changes need comprehensive
  qualification of all supported source paths and interruption recovery.

Reuse accepted evidence for unchanged functionality. Preserve historical
releases and their filenames. Never roll back OFFGRID or Kolibri without
explicit owner authorization.
