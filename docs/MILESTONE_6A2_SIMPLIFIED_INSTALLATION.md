# Milestone 6A.2 — Simplified Installation and Prerequisite Management

**Disposition: PASS for the focused local-package installation scope; ready for
6A.3.** No application release was deployed to production and no production
service was restarted or modified.

## Baseline and revisions

- Production application remains `a35452f499538117374483e21d0d40764a9324a6`
  in `$HOME/nomad-m2b`.
- Installer implementation: `1ea1458a50be1b77984f4d18fc9ad1bb2b190e9b`.
- The installation package contains application revision
  `a35452f499538117374483e21d0d40764a9324a6`; its installer revision is
  `1ea1458a50be1b77984f4d18fc9ad1bb2b190e9b`.
- A host-side refresh-script change removes macOS provenance xattrs while
  repacking and supports macOS BSD `realpath` without `-m`.

The package refresh changes installer documentation/files only. It does not
rebuild the application or native dependencies.

## Implementation

`install/install_offgrid_termux.sh` is the one-command friendly entry point
once the package archive, matching checksum sidecar and launcher are present in
Termux Downloads. It validates official Termux, ARM64, Node 24/ABI 137, required
commands, archive integrity, ports and storage; displays the destination and
asks before installation. It installs only missing Termux packages after
explicit confirmation. It never runs `pkg upgrade`, silently replaces Node,
Python or Redis, or compiles the application on device. An already-installed
package whose command is unexpectedly missing is reported for manual repair.

The low-level installer uses safe archive-member/link validation, refuses
existing or protected destinations, validates the embedded manifest and
Android native modules, initializes only a new runtime, then starts services
and checks health. Stage output is concise; database initialization details
remain in the private runtime log. It prints the local address and exact
runtime-specific start/stop/restart/status/diagnostics command.

Storage selection is explicit. The default isolated mode creates a private
HOME under the new runtime and stores the database/configuration there. It does
not inherit production/shared HOME or discover removable-storage roots. Shared
Termux HOME requires explicit consent. Existing storage assignments are never
copied or silently redirected. The user guide is
[ANDROID_INSTALLATION_GUIDE.md](ANDROID_INSTALLATION_GUIDE.md), and the copy
inside the package is `install/ANDROID_INSTALL.txt`.

The refresh packager now omits macOS xattrs (`tar --no-xattrs`) so Android tar
does not emit harmless unknown Apple provenance header warnings. The final
repacked archive is a new artifact; no existing archive was overwritten.

## Focused verification

### Automated checks

- `bash scripts/test-prebuilt-installation.sh`: 8 focused checks passed,
  covering private/shared HOME mapping, invalid modes, target boundaries and
  protected roots, explicit shared-storage authorization, port validation,
  and the absence of full Termux upgrade commands in the friendly launcher.
- `python3 scripts/test-android-production-archive.py --self-test`: 5/5
  archive-safety tests passed, including traversal, unsafe links, private
  environment material and native binary-target classification.
- `bash -n` passed for changed shell scripts; `git diff --check` passed.
- The final archive validation passed: application revision `a35452f`, Node
  `v24.23.0`, module ABI `137`, 58,233 files (58,232 checksummed), and
  554,396,141 bytes of regular-file payload.

### Physical isolated Moto installation

On the Moto G Power (2026), Android 16/API 36, Termux 0.118.3, ARM64, the
friendly launcher installed the local archive into the separate
`$HOME/offgrid-6a2-acceptance` runtime. Production at `$HOME/nomad-m2b` remained
up and healthy. The wrapper selected free test ports 18081 (web) and 16380
(Redis) because production uses 8080 and 6379.

Measured package and runtime facts:

- Device-tested archive: 152,955,809 bytes (145.9 MiB), SHA-256
  `e2dfd1ce68a19aaf2de30f0483a6720c9a21adc3ba0e1c177e4be30b802915cb`.
- Device-tested installed runtime: 728,058 KiB (711.0 MiB).
- Installer log elapsed time: approximately 79 seconds from setup log start to
  success, including extraction, migrations, seeding and managed startup.
- Final repacked archive without Apple xattrs: 150,463,690 bytes (143.5 MiB),
  SHA-256 `2fbd302d01f54215eac13bee5ec629d345a63287044e5cc0228737ceb06edfa6`.
  It has the same application revision, file manifest and installer contents;
  it was archive-validated locally but not installed a second time because
  only archive metadata changed.

The device accepted checksum verification, extraction, native SQLite and
esbuild module loading, migrations and seeding. The isolated database passed
SQLite integrity (`ok`), with 33 migrations and 7 seeded service rows. Redis
returned `PONG`; managed web, worker and Redis reported running; isolated
health returned HTTP 200. The production health endpoint returned HTTP 200
before and after. Android Chrome visibly rendered the isolated Command Center
and File Manager. `/home`, `/files`, `/settings/access`, and `/settings/apps`
returned HTTP 200; `/` redirected to the application route. The File Manager
showed the isolated seeded Books assignment as unavailable and preserved it,
with no fallback volume. A root-discovery check reported eight isolated roots,
zero removable roots, and all eight unavailable.

A managed restart succeeded; all three managed processes returned, isolated
health stayed HTTP 200, and SQLite integrity remained `ok`. The isolated
runtime was then stopped with its own supervisor; its web endpoint became
unavailable, while production remained HTTP 200. No other runtimes were
stopped. The prior 6A.1 isolated runtime remains retained.

The final refresh script no longer emits Apple's xattr headers in a new
archive. The physical installation was made from the preceding refreshed
archive, which produced harmless `tar: Ignoring unknown extended header
keyword 'LIBARCHIVE.xattr.com.apple.provenance'` messages; installation and
embedded checksums still passed. The final archive avoids that packaging noise.

On the physical Moto, the friendly installer refused the existing isolated
target without changing it. A second run was cancelled at the final confirmation;
the proposed directory was not created. Production still returned HTTP 200 and
the isolated endpoint remained stopped. No destructive failure path or cleanup
was performed.

## Offline and remaining limits

The installation used the already-installed prerequisites and a local archive;
the friendly installer did not access a remote package repository. This
supports the local-package path when prerequisites are present, but a physical
radio-disabled installation was not tested because disabling network radios
would interrupt the active production LAN. If prerequisites are absent, Termux
must access its configured package repository after the user confirms the
specific package list. A full offline prerequisite bundle remains deferred to
6D.

The archive is a fresh-install prototype, not an upgrade tool. Optional
service engines and content are provisioned separately. Android boot
automation, battery optimization and release upgrade/rollback management are
not part of this milestone.

## Readiness

The one-command local installer, explicit prerequisite consent, runtime
selection and storage separation have been implemented and exercised on
Android. The package now has a concise user guide and a reproducible no-xattr
refresh path. Proceed to 6A.3 for broader Android distribution/installer
integration; retain the source-based installation workflow as the recovery and
development path.
