# Milestone 8 — Final release

## Disposition

**CONDITIONAL PASS for local release preparation. Production remains NO-GO.**
The feature freeze remains in effect. The separately approved migration target
is `39032f8`, and its existing archive was not changed. The newer package below
is a distinct final-release artifact, not a replacement migration target.

## Security and trust review

- Authentication uses the existing administrator gate and persistent session
  registry. Session expiry, explicit revocation and background-read activity
  handling were verified in Milestone 7. Cookie settings are HTTP-only and
  SameSite Lax. Preserve the configured secure-cookie and LAN policies.
- API requests retain Host/Origin and fetch-site validation, CSRF middleware,
  and administrator authorization. Passwordless LAN access requires explicit
  confirmation. Storage access remains constrained to authorized roots.
- Diagnostics use the native supervisor and sanitized output. Legacy Docker
  Dozzle configuration remains available for Docker deployments; the native
  Settings workspace does not require port 9999.
- Encrypted backups reuse the existing engine. Browser restoration and
  production activation remain disabled. Application-state archives reference
  external libraries without backing up their contents.
- The browser can perform read-only production signature review only on the
  explicitly identified ARM64 Termux legacy runtime. The host supplies
  `OFFGRID_PRODUCTION_SIGNER_ID`, `NOMAD_ENV_FILE`, and the runtime identity.
  The existing adapter verifies the live process, `nomad-m2b`, environment,
  production key namespace, permissions and Ed25519 signature. Review uses the
  fixed private `update/incoming/production-review.tar.gz` path. The endpoint
  requires the existing administrator/CSRF protections, or local access when
  authentication is disabled. Missing or invalid trust fails closed. No browser
  path prepares, activates or restores production.
- The separate Termux migration driver requires production trust and signed
  target binding before preparation and activation. It preserves paired
  checkpoints and leaves failed activation in recovery-required state. This
  local integration has no production key or installed trust. Physical driver
  verification, signing and authorization remain outstanding.

## Branding and licensing

The brand guide remains the authority for Olive & Sandstone, local assets and
light/dark styling. The release build contains both local topographic assets.
The upstream mailing-list subscription is absent from the application source.
The Apache 2.0 license and Crosstalk Solutions LLC attribution are retained.
The package includes LICENSE, NOTICE and an inventory of production package
license metadata; bundled native resource license files are retained. Optional
engines and content retain their own licenses and require separate review
when distributed. Package metadata is an inventory, not a legal opinion.

## Release artifact

- Source `a48a28772a42ed5e1b2bd6f8f46a98a5436ea4e1`
- Local archive `dist/8-final/offgrid-android-arm64-a48a287.tar.gz`
- Compressed 153,020,121 bytes (145.93 MiB); extracted file payload
  554,659,989 bytes (528.96 MiB).
- SHA-256 `fcdd93812fd6f60e1596abb7277eebde119f79a2864d705fbdc4b0d5ac1b7a79`
- Android ARM64 / Node 24 / ABI 137. Built with Node 24.24.0, reusing only
  verified Android native dependencies from `39032f8`. The source lockfile and
  dependency declarations match. 58,275 files, 58,274 checksums verified.
- Manifest and checksum sidecars accompany the archive. It is not production
  signed or physically installed. The package is a local distributable outside
  Git; preserve it and its sidecars together. Optional engines, content and
  user data are excluded.

## Verification

Node 24 typecheck and production build passed. Android archive validation
passed, including native ELF/ABI checks, archive containment and checksums.
The new production-review argument test passed 1/1. An isolated HTTP test
confirmed administrator, CSRF, cross-origin and non-Termux rejection for the
review endpoint. Existing production trust
and migration driver suites passed 9/9 and 6/6 using isolated fixtures. The
packaged trust adapter, verifier, migration driver, local brand assets and
license files were checked. Vite reported its existing large chunks and
runtime-resolved topographic URLs; the packaged assets were present.

## Storage

Mac available space was 27,183,352 KiB before packaging and 27,059,068 KiB
afterward, approximately 25.92 and 25.81 GiB. The net change includes normal
filesystem allocation and is not exclusively attributable to the archive.
Temporary build extraction was confined to the task-owned temporary directory
and removed on completion. The Moto reported 12,425,452 KiB available
(11.85 GiB) on shared storage. This is below the 20 GiB warning threshold.
No Moto build, installation or content transfer was performed. A post-task
read-only measurement was 26,972,044 KiB on the Mac (25.72 GiB) and
12,425,396 KiB on the Moto (11.85 GiB). Moto storage was unchanged to
measurement precision for this task. No retained artifacts were removed.

## Physical release checklist

- [ ] Confirm fresh Android ARM64 installation with the separately approved
  package, sufficient peak space, Node ABI and optional-service prerequisites.
- [ ] Verify offline startup, managed reboot/autostart and battery/background
  behavior on a suitable isolated device.
- [ ] Verify bounded service crash recovery, network changes, LAN listener
  recovery and safe SD removal/reconnection.
- [ ] Verify authenticated and passwordless LAN policy, CSRF, session expiry,
  logout/revocation and private native listeners on the physical device.
- [ ] Verify browser backup creation, inspection and planning on Android using
  synthetic state; no browser restoration.
- [ ] Complete disposable offline disaster recovery with synthetic state and
  external content reconnection in an independently isolated Android environment.
- [ ] Verify deferred physical AI cancellation, embeddings, offline chat,
  Qwen2.5 and Qwen3.5 compatibility, and sustained behavior where applicable.
- [ ] Complete outstanding Android educational playback and known Downloads
  defect disposition; preserve previously accepted Mac evidence.
- [ ] Obtain independent encrypted backup copy on the external vault, validate
  recovery pair, generate and protect production signing key in that vault,
  install verified public trust only with approval, and revalidate preflight.
- [ ] Obtain separate approval for physical driver verification and actual
  production migration. Retain `39032f8` as the approved target until explicitly
  superseded. No automatic rollback.

## Remaining gates

External vault and independent backup copy, production signing and trust
installation, physical driver verification, isolated disaster recovery,
remaining Android acceptance and explicit migration approval remain open.
No production deployment, restart, restoration, cleanup or signing occurred.
