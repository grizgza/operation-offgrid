# Milestone 5H.4G.1 — Final Kolibri Beta Integration Verification

**Assessment date:** 2026-12-16
**Previous assessment:** `dc592af`
**Production OFFGRID:** `a92ceb4`
**Production Kolibri:** 0.19.5
**Candidate:** Kolibri 0.20.0-beta1

## Outcome

The final integration acceptance is **not complete**. The source review exposed a blocking constraint before an isolated, actual OFFGRID application instance could be started safely: the live production Kolibri owns the fixed gateway/backend ports, and the current implementation has no per-instance port override. Stopping or reconfiguring production to free those ports would violate the explicit preservation requirement. No production process, account, setting, data, content or assignment was changed.

The earlier 5H.4G results remain valid for its disposable preview, offline video/exercise, theme and migration/restore checks. They do not satisfy the G.1 requirement to exercise the actual OFFGRID application gateway and lifecycle. Beta1 is **not approved for production**.

## What was checked

| Requirement | Result | Evidence / limitation |
| --- | --- | --- |
| Actual OFFGRID gateway source | **Inspected; runtime verification blocked.** | The real gateway is `admin/app/services/kolibri_gateway.ts`. It checks the OFFGRID session through `/api/kolibri/authorize`, filters forwarded cookies, validates Host/Origin/Fetch Metadata, and forwards to Kolibri on `127.0.0.2`. No simplified gateway was used for G.1 runtime claims. |
| Authorized/unauthorized content and CSRF | **Source-reviewed; not exercised in an isolated actual app.** | Routes are in the normal Adonis router middleware stack, including `require_admin_middleware` and Shield. Gateway policy tests cover permitted origins, read-only content routes, cookies and cross-origin writes. They do not prove the actual session, CSRF token, or service-to-service behavior at runtime. |
| OFFGRID credentials isolated from Kolibri | **Source-reviewed; runtime not reverified.** | The gateway sends only the `nomad-session` cookie to the OFFGRID authorization endpoint. It forwards only Kolibri cookies to Kolibri and does not forward the OFFGRID cookie or Authorization header. The prior G.4 browser same-origin isolation result remains separate evidence. |
| Passwordless LAN | **Not reverified through actual OFFGRID.** | The real listener derives its binding from saved LAN/auth settings in `bin/server.ts` and `access_network.ts`. No isolated actual app was launched. G.4's preview-harness result is not substituted. |
| Authenticated LAN and unauthorized LAN | **Not tested.** | These require the real OFFGRID authentication middleware and an isolated app instance. No production credentials were used. |
| LAN disable/re-enable | **Not tested.** | Production network access settings were deliberately left untouched. |
| Actual app lifecycle and status | **Source-reviewed; runtime verification blocked.** | `bin/server.ts` invokes `nativeKolibri.autoStart()` at app readiness and registers `nativeKolibri.shutdown()` on termination. The service exposes start/stop/restart/status, but no isolated OFFGRID instance was run, so status accuracy, browser-driven app restart, recovery and duplicate-process behavior were not claimed. |
| Android/Mac Chrome against actual app | **Not tested for G.1.** | G.4's browser checks targeted the disposable preview and must not be represented as actual gateway/lifecycle verification. |

## Confirmed isolation constraints and version handling

The OFFGRID runtime supports separate `NOMAD_HOME`, `NOMAD_STORAGE_PATH`, `DB_FILENAME`, `NOMAD_CONFIG_PATH` and `NOMAD_LOG_PATH`, so app files and state can in principle be separated. However, `admin/app/services/kolibri_gateway_policy.ts` hard-codes the Kolibri-facing ports `39251` and `39252` and backend ports `39253` and `39252`. The active production instance already listens on `127.0.0.2:39253` and the Kolibri gateway ports. A second actual application instance would collide unless the implementation gains a carefully scoped port configuration and all app/gateway/backend references use it consistently.

The native service installer is also pinned to `KOLIBRI_VERSION = '0.19.5'`; its installer lock is pinned to that release, and `status()` reports the constant when an environment is installed rather than reading the version in that environment. A beta environment manually staged under the runtime could therefore be presented as 0.19.5. This is a confirmed version-reporting limitation for an upgrade test. G.1 made no application correction because doing so without then running the actual isolated Moto instance would leave the requested correction unverified.

The existing production Kolibri listener remained present on its loopback ports during this source review. Production was not stopped, pointed at another database, or used as the beta backend. No beta1 artifact or temporary app instance was installed for G.1. No task-created ADB forward, temporary content, account or listener was created in this assessment.

## Focused checks

The existing actual OFFGRID gateway policy test file passed **7/7** with the configured `unit` suite:

```text
node ace test unit --files tests/unit/kolibri_integration.spec.ts
7 passed
```

It exercises host/port allowlisting, iframe origin and write rules, ZIP-origin read-only framing, checksum-addressed content reads, path traversal rejection, frame ancestor policy, cookie allowlisting and duplicate-cookie rejection. It does not exercise LAN binds, authentication, session middleware, CSRF tokens, live backend requests, service status, or restart.

## Exact work required before the final integration can pass

1. Add test-instance port overrides for the OFFGRID HTTP listener, Kolibri application gateway, ZIP gateway, Kolibri app backend and ZIP backend. Keep production defaults unchanged; validate port ranges and prevent collisions at startup.
2. Make the configured runtime version discoverable and report the installed Kolibri version accurately. Keep the production installer pinned to 0.19.5 unless a separate approved upgrade changes the release lock.
3. Build a disposable Android application instance with distinct application database, credential/config directory, logs, Kolibri runtime/data, storage fixture and ports. Use a test-only administrator and password; do not clone or enter production credentials.
4. Run the actual Adonis routes, middleware, `NativeKolibriService`, and `kolibri_gateway.ts` through passwordless and authenticated LAN cases. Verify unauthorized access and CSRF rejection, authorized content, LAN disable/re-enable, OFFGRID restart, Kolibri restart/status and process cleanup from Android and Mac Chrome.
5. Preserve the G.4 evidence rather than repeating its offline content, theme, migration and rollback assessments unless a G.1 code change affects them.

These are testability/integration prerequisites; **no production upgrade procedure is authorized or recommended now**. The 5H.4G report already documents the artifact checksum, observed footprints, backup-size estimate, consistent snapshot procedure and full-restore rollback requirements. If future checks pass and a stable release is approved, use that procedure: preserve the complete 0.19.5 environment; take and verify a consistent database/config/content snapshot; retain the old runtime; migrate only a clone first; verify content, accounts and progress; and roll back by restoring the matching application, database, configuration and content snapshot as a set. Never downgrade the beta database in place.

## Closeout

- No application or production changes were made.
- No beta deployment or production upgrade was attempted.
- No Kolibri or OFFGRID process was stopped or restarted for G.1.
- The pre-existing `PUBLIC_DOMAIN_EBOOKS_REPORT.md` was preserved.
- The previous G.4 evidence is retained in [MILESTONE_5H4G_KOLIBRI_BETA_INTEGRATION_READINESS.md](MILESTONE_5H4G_KOLIBRI_BETA_INTEGRATION_READINESS.md).

**Recommendation:** keep production on OFFGRID `a92ceb4` and Kolibri 0.19.5. Complete the isolated actual-application port/version support and G.1 runtime checks before reconsidering beta1. This milestone remains **blocked for review**, not a passing final integration acceptance.
