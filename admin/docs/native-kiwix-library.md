# Native Information Library routing and Moto deployment

## User-confirmed behavior and routing decision

After downloading a ZIM archive, the user confirmed that the existing Information Library dashboard card opens Kiwix correctly. The established native flow is acceptable: the card opens **Settings → Kiwix**, where lifecycle and archive details are available alongside the existing **Open library** link. A new same-origin catalog proxy and dashboard route were unnecessary.

Commit `db39caf` removes only that proxy implementation: its route/controller, special card destination, and Kiwix URL-prefix configuration. Native Information Library cards again use `/settings/kiwix`; the Settings page retains its existing library link. Kiwix continues to bind to `127.0.0.1`. The deployment log diagnostics from `3135664`, the functional startup test, and Retro Gaming refinements from `22a4b36` remain in the release.

## Earlier Android startup failure and retained correction

The first proxy release (`4dd5716`) failed before the HTTP listener opened because Adonis normalizes trailing slashes when registering routes. Its `GET /information-library` and `GET /information-library/` registrations collided with `Duplicate route found. "GET: /information-library" route already exists`. This was an application route-registration error, not a missing Termux `@mdxeditor/editor` dependency or an Android Node/runtime incompatibility. Route and test changes in `3135664` corrected that earlier startup error.

`install/termux_core.sh` retains the startup diagnostics added in `3135664`: each start/restart records the current web-log offset and emits a short, redacted error excerpt for that attempt while preserving the existing automatic rollback behavior.

The production startup regression test now boots the compiled app in isolated storage and ports, verifies HTTP health, queue-worker readiness, Kiwix Settings, expected absence of `/information-library`, SQLite integrity, and (on native Android) that the Information Library card maps to `/settings/kiwix`.

## Verification and deployment

The focused startup regression test passed on the Moto's Termux Node runtime using an isolated app build, temporary database, Redis instance, ports, and scratch directory. It reported one test passed and no failures. The Mac production build and TypeScript typecheck were already passing for the `db39caf` release.

Release `db39caf` (including Retro Gaming refinements from `22a4b36`) was deployed through the existing Termux rollback-aware procedure. The release archive SHA-256 was `462eb135911d6f7fd817b1a2c7671a22e0f405f7de1b133c96caf304a4c4dd02`. The final device marker is `commit=db39caf includes=22a4b36,db39caf`.

Physical checks after deployment:

- Managed Redis, web, download worker, and Kiwix all reported running; process inspection found exactly one of each. Redis returned `PONG`.
- Android localhost and Mac LAN health probes returned HTTP 200. Kiwix Settings returned HTTP 200, and the Information Library card API returned `/settings/kiwix`.
- `/information-library` returned HTTP 404, confirming the unnecessary proxy route is absent.
- Kiwix remained healthy on its loopback listener; its catalog endpoint returned HTTP 200 XML with one record. The Kiwix port was unreachable directly over the phone's LAN address.
- `/api/kiwix` reported one installed archive (331,421,691 bytes). A read-only before/after inventory fingerprint matched exactly: one file, 331,421,691 bytes, SHA-256 manifest `68561712f3a9c53fd478c563140ea1bdea5e0d21ebc04b2ab06ef52649e880c4`.
- SQLite `integrity_check` returned `ok`.
- The device remained healthy after deployment, and only one managed web, worker, Redis, and Kiwix process remained.

Two updater attempts stopped before modifying the production release because of errors in the temporary deployment script (an absent optional environment file was sourced unconditionally, then the core manager was invoked without `bash`). A later attempt reached and passed app and Kiwix health checks, but its temporary assertion incorrectly parsed Kiwix's XML catalog as JSON; the established rollback restored the previous release. The corrected run used the optional-env-file behavior of `termux_core.sh`, invoked that manager through Bash, and validated the catalog as XML. The successful run completed all checks and did not require rollback.

The user's successful Kiwix open-after-download confirmation is retained as acceptance of the existing flow. No ZIM archive, ROM, artwork, database content, credential, storage assignment, or runtime setting was moved or removed by the release.
