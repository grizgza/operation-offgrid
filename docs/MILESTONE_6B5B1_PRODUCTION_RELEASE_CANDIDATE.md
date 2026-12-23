# Milestone 6B.5B.1 — Production Release Candidate Preparation

**Result: CONDITIONAL PASS for local candidate preparation and focused validation. Production migration remains NO-GO.** No Moto/production access, service action, trust installation, migration, restore or rollback occurred.

## Selected candidate

Candidate source revision: `39032f83a24bffdc21ccaec3dfd79b0011860a84` (`39032f8`). Supported upgrade source: `a35452f499538117374483e21d0d40764a9324a6` (`a35452f`).

This is the last code-bearing commit on the reviewed branch. Commits after it are documentation-only; its tracked application/install/script tree matches the current branch's code tree. It was selected after review rather than treating the latest documentation commit or the historical `85f4c82` package as the target. `85f4c82` was used only as a source of already-built Android dependencies after its archive validation and exact root lockfile comparison; its app build/release metadata was discarded and replaced. The product package version remains the repository placeholder `0.0.0`; the candidate label and full Git revision are the release identifiers. A product semver was not invented.

## Source-diff assessment against production

The code-bearing delta from production adds Easy Setup's missing `IconCpu` import, the Settings Application Updates interface and isolated-runtime update API/helpers, a read-only production-layout compatibility planner, and encrypted application-state backup/restore CLI/adapters (including Copyparty configuration and Redis clean-reinitialize support). Candidate `package.json` changes only the build script to copy update resources. `admin/package-lock.json` is byte-identical to production; no dependency additions or lockfile changes were found. No database migration files differ from the production baseline, so this candidate declares no new migration IDs. The Android rehearsal must still verify the exact release's migration ledger against the live 33-row ledger before any migration.

No llama.cpp/KleidiAI binary, Kolibri runtime, Kiwix, Copyparty, CyberChef, EmulatorJS, translation engine or user content is embedded as a replacement in this app package. Those services remain outside the release tree. New browser update APIs positively require marked isolated runtimes and fail closed on the legacy production source install; the production compatibility planner is read-only. Optional-service code and assignments were not changed by this candidate. This is source/package compatibility evidence, not physical optional-service compatibility.

## Local build and package

The candidate was built at the exact commit in a temporary detached worktree using Homebrew Node `v24.24.0` and npm `11.21.3`; the existing compatible `admin/node_modules` was linked read-only for build reuse. `npm run build` completed (including TypeScript compilation). The generated portable payload was combined with the validated Android ARM64 dependency tree from the retained 6A.4 archive. That source archive had SHA-256 `c986c740156ae0000ac7a0a34443862c3de0bfe2703704baf1a781633b104eaa`; its root `package-lock.json` matched the candidate byte-for-byte (`6df391280d681f454372ba33a72c2d62336677ad9b6e1ae63b9dc13ce33175dd`). No candidate native module was compiled on macOS.

| Artifact | Local path | Size | SHA-256 |
|---|---|---:|---|
| Android ARM64/Termux candidate archive | `dist/6b5b1/offgrid-android-arm64-39032f8.tar.gz` | 152,942,325 bytes (145.9 MiB) | `f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde` |
| Portable application payload | `dist/6b5b1/offgrid-39032f8-portable.tar.gz` | 11,389,195 bytes (10.9 MiB) | `ed782cb5db2306d12ad59355954e3d1c3d7d232fe121367f8e9eeddf0743de20` |

The Android archive records revision `39032f8`, Android ARM64, Node `v24.23.0`, ABI `137`, Termux/Bionic provenance, dependencies and native-module inventory. The repository validator passed: 58,241 regular files, 58,240 internal checksums, and 554,146,580 expanded bytes (528.5 MiB). It confirmed the Android `better-sqlite3` and other native ELF architecture checks and rejected foreign `better-sqlite3` prebuilds. The generated local `dist/6b5b1/candidate-manifest.json` records artifact and dependency provenance; SHA-256 sidecars are alongside the local artifacts. The Android archive is a locally prepared candidate, not a production release signature or authorization to install it.

The older 6A.4 archive remains unchanged. Only its production dependency tree and existing native-module/dependency inventory were reused after validating the archive and matching the exact candidate lockfile. Candidate build/install files and release metadata replaced the old app payload. The temporary worktree and temporary assembly tree were removed after verification; the ignored `dist/6b5b1` candidate artifacts were retained for review. No broad cleanup occurred.

## Focused verification

- Exact-candidate production build and TypeScript compilation: passed.
- Focused Node production tests for update backend/management/protected paths and backup/restore/passphrase handling: **43/43 passed**.
- Android package safety, metadata, native ELF and internal checksum validation: passed.
- Source diff: no dependency lockfile changes and no changed database migration files.
- No physical startup, production database migration, Android browser flow, live storage-registry comparison or optional-service runtime check was performed.

Build output retained two non-fatal existing-style warnings: topographic SVG URLs remain for runtime resolution, and several frontend chunks exceed 500 kB. No build error occurred.

## Signing and trust

No permanent production signing key was generated and no production public trust was installed. The archive SHA-256 is an integrity digest, not an authenticity signature. Existing isolated test credentials remain separate and were not used to assert production trust. Before a signed update artifact can be authorized: generate/provision production Ed25519 trust through an independently verified channel; keep the private key offline; define signer identity, rotation/revocation, expiry and anti-downgrade state; test acceptance/rejection using clearly test-only credentials in an isolated fixture; and verify the production package with the new production public trust. Do not place private signing material in the repository, Moto, package or browser flow.

## Android migration compatibility and remaining gates

The source diff shows no new DB migrations and no new npm dependencies. The previous validated Android dependency archive uses Node ABI 137 and the same lockfile, which supports dependency reuse. This does not establish runtime startup or all optional services on the Moto. Persistent production state remains under `$HOME/nomad-m2b`; the candidate archive contains no DB, APP_KEY, local config, user content or service-root data.

Latest accepted Moto storage readings remain 15.22 GiB internal and 51.18 GiB microSD; no physical reading was taken in this milestone. Internal storage is below the 20 GiB warning. The local Android archive has a 528.5 MiB logical extraction, but a migration's peak is higher: target release, package/staging, fresh paired DB/config/key checkpoint, retained old source/dependencies and reserve must be measured by allocated bytes on the Moto. The prior 2 GiB fresh-install allowance is not a migration peak estimate. Downtime remains unmeasured; isolate rehearsal must time writer quiescence through health acceptance.

The independent encrypted 5TB vault copy remains pending. Immediately before any future migration, create and verify a fresh WAL-aware paired checkpoint because the existing archive is a historical point-in-time capture. Revalidate production source/runtime identity, effective APP_KEY source, DB/WAL/ledger, ten canonical storage assignments, listeners and current service versions. The historical inventory did not print assignment paths; this documentation review cannot certify them. Preserve all existing roots (books, Notes attachments, ROMs/BIOS/artwork, maps, ZIMs, GGUFs, translation packs, Kolibri content, Plex integration/media and Copyparty shares). Any migration design that touches or redirects a content root needs independently protected content and separate authorization.

Before production migration, the next physical Android rehearsal must use this candidate archive and a disposable runtime to verify package import, trust/manifest/ABI, source-to-candidate upgrade, current schema/ledger mapping, fresh paired checkpoint, managed start/restart/stop, health and frontend delivery, persistent state, authorization/CSRF/Host/Origin, update interruption recovery, and focused checks for each package-affected optional-service boundary. It must measure peak storage and downtime. The old release and checkpoint must remain retained; the rehearsal must not target production.

**NO-GO blockers:** production signing/trust is not established; managed source-to-release activation is not verified on Android; production paths/assignments and runtime identity are not freshly revalidated; the fresh paired checkpoint and migration-specific recovery rehearsal are pending; independent vault copy is pending; peak storage/downtime and optional-service acceptance remain unmeasured; explicit production migration authorization is absent. Do not proceed to production migration or physical rehearsal automatically.

## Storage closeout

Mac free space was approximately 41 GiB before the milestone and measured 37 GiB after candidate packaging. The retained candidate output directory is 204,492 KiB allocated (about 199.7 MiB); the balance of the observed free-space decrease is unattributed and is not assigned to OFFGRID. No full filesystem scan or cleanup was performed. Moto was not accessed; the latest accepted device readings remain 15.22 GiB internal and 51.18 GiB microSD, so internal space is below the 20 GiB warning and above the 10 GiB large-operation floor. Recheck both devices before any physical rehearsal.

The temporary detached worktree, assembly staging tree and two temporary metadata probes created for this milestone were removed after validation. The local candidate archive, portable archive, manifests and checksums remain in `dist/6b5b1` as this milestone's review deliverables. No pre-existing user documents, recovery artifacts, caches, production data or other project artifacts were removed.
