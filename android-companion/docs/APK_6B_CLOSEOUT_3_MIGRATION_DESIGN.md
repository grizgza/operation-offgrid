# APK.6B.CLOSEOUT.3 — Production update compatibility

**Decision — FAIL for production update readiness. Public distribution NO-GO.** Owner architecture review is required before implementation. Checkpoint `2deeb17` packaging results are accepted. No active installation was modified.

## Confirmed discrepancy

The historical managed upgrade is a specific transition from revision `14c660c` to `6e9598a` on the `nomad-m2b` runtime with the home environment, preinstalled trusted key, pinned supervisor and a verified live process. Its driver and bootstrap enforce these identities. The general transaction prototype requires an isolated-test marker and explicitly excludes production. The production trust adapter only verifies context and signatures.

Companion's signed fresh installer instead creates `offgrid-prebuilt`, a versioned release pointer, private configuration and data, and copies the supervisor. It authenticates the distribution using a pinned Ed25519 public-key fingerprint. The wrapper binds the launcher to the new root. The fresh installer does not create a managed runtime descriptor, managed installation UUID, trust store or production migration journal. Physical inspection of the installed 1.0.3 revision `5fe86739853ca0a05781116825dccee11c7712ed` confirmed these records are absent.

This is an architectural gap between installation generations. Fresh installation authenticates its own distribution but never enrolls the runtime in the older managed updater. The missing records are not sufficient to explain eligibility on their own. The historical driver's root, source, target and supervisor assumptions differ. Copying records or relabeling the isolated updater cannot establish identity or support. The 1.0.4 signed envelope is unqualified and ineligible for production activation.

The fresh launcher pins its release revision. Companion 1.0.11 also pins launcher hashes and the supervisor hash in its probe and control adapters. A changed launcher or supervisor is rejected unless a separately signed Companion explicitly supports it. A pointer switch alone cannot maintain lifecycle compatibility.

## Proposed design for owner review

This is substantial security-sensitive work. No migration or installer implementation is authorized by this design report.

- Introduce a production enrollment and update driver limited to the explicitly supported fresh-install generation. Its read-only preflight validates the canonical private root, launcher binding, release pointer, authenticated source inventory, supervisor identity, runtime ABI, ownership, permissions, database integrity and configuration paths. Reject ambiguous, modified or unsupported installations. Define the threat model for same-UID modifications and require owner confirmation for enrollment.
- Authenticate enrollment tooling and its public key using the permanent production signing fingerprint pinned independently in the verified bootstrap. Verify the signed original release inventory against installed files, allowing only documented installation-generated files. Do not trust a key supplied by the update envelope. Do not import historical installation IDs. Preserve a valid existing managed identity where independently verified; otherwise generate a new random local identity once under a durable enrollment journal.
- Create a versioned descriptor and private trusted-key store with canonical root, active pointer, revision, schema, configuration references and identity. Use exclusive locking, private permissions, atomic writes and durable journal transitions. Bind retries to the same identity and authenticated source. Refuse conflicting or damaged metadata and surface recovery-required states. Do not overwrite existing keys or silently regenerate identity.
- Add a supported source-specific production update path using signed manifests, independent trusted keys, exact source and target checks, staged inventory verification, storage preflight and explicit activation approval. Preserve configuration, keys, SQLite, accounts, assignments, backup destinations, optional services and content. Journal quiescing, pointer changes, startup and health verification. Keep prior releases and verified recovery material. Interrupted activation requires inspected, owner-directed recovery. No automatic rollback.
- Update fresh-install generation to initialize equivalent metadata from the authenticated distribution, using the same validation rules and a new local identity. Ensure future update compatibility does not require administrator commands. Retain a no-clobber policy for existing installs.
- Use a stable authenticated launcher capable of validating the active release against trusted metadata. Assess a narrowly scoped Companion update for the new launcher and supervisor identities. Existing 1.0.11 hash pins cannot be broadened by server changes alone. Preserve old supported identities. Use a new signed server version, at least 1.0.5, for modified signed contents. Preserve the permanent Companion identity if a new APK is needed.

## Qualification gates

Use isolated representative fixtures, never the active runtime, for enrollment and update. Test valid 1.0.3 enrollment, repeated enrollment, interruption at every durable step, missing or damaged records, path and identity mismatches, untrusted keys, tampered packages and incompatible sources. Check fail-closed behavior and unchanged source data on rejection. Exercise a signed update, journal and health verification, configuration and database preservation, launcher and Companion controls. Verify a fresh installation initializes trusted metadata. Test recovery-required handling without automatic rollback. Record independent fixture results and signing identities before proposing deployment.

No new implementation or qualification tests have been run. Earlier package verification and focused backup tests remain accepted. Automatic partial-start recovery remains regression-tested and physically unconfirmed. Hotspot testing remains deferred.

## Gated physical deployment

After isolated qualification, prepare the new signed artifacts and a device-specific plan. Recheck the current installation identity, disk space and database integrity read-only. Estimate peak space including package, staged release, database snapshot and retained release. Present exact checksums, enrollment trust source, steps, expected downtime based on qualification, interruption and recovery procedure for owner approval. Only then enroll and activate through the supported path. No wipe, reinstall or unapproved rollback. Verify health, SQLite, launcher and Companion status, settings, update history, and UI backup configuration, encrypted verification and recovery inspection.

The current signed 1.0.4 fresh package and unqualified envelope remain preserved. No new signed artifacts or physical activation are authorized at this design gate. No release assets were published.

## Readiness

- [x] Architectural discrepancy identified and migration design prepared.
- [ ] Owner review of production enrollment, trust and launcher design.
- [ ] Implementation and isolated migration/update qualification.
- [ ] Fresh-install qualification and new signed artifacts.
- [ ] Owner approval of exact physical deployment.
- [ ] Physical deployment and backup UI acceptance.
- [ ] Public distribution approval.

Mac available space was 17,842,784 KiB at design review. Moto internal and microSD available space were 71,899,856 and 53,664,896 KiB respectively. No builds or device writes occurred during this design review.
