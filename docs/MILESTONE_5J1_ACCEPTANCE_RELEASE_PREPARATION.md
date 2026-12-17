# Milestone 5J.1 — Acceptance Release Preparation

## Additional requirement: automatic Plex availability status

The Command Center now starts a Plex reachability check from a React effect,
after rendering has begun. It uses the existing authenticated
`/api/custom-service-cards/:id/check-availability` endpoint, whose server-side
implementation checks the saved Plex address at `/identity`. The browser does
not supply a target address, Plex token or account credential. Existing private
LAN target validation, DNS pinning, redirect rejection and authentication
remain in force.

The browser request has a 3-second Axios timeout. The backend bounds the whole
operation to 3 seconds, including address resolution, and gives the remaining
budget to the identity request. Reachability is only an identity response; it
does not claim that media playback works.

Results are held in an in-memory, per-tab cache for 60 seconds. Concurrent
checks for the same server origin share one request. The configured address is
stored with each card result; when that address changes, the old result is
discarded and a new check starts. The card's **Check now** action forces a
request past a valid cached result. There is no polling timer or background
service. Returning to the Command Center after its component is mounted again
uses the cache until expiry, then checks the server again.

The Plex card shows neutral **Unknown** or **Checking**, green **Available**,
and muted red **Unavailable** states using OFFGRID semantic tokens. Its status
row reserves a fixed minimum height, so state changes do not change card
geometry. The normal **Open Plex** action remains available for every status.
Other custom-card availability behavior is unchanged.

### Focused verification

Command run with Node 24 from `admin/`:

```sh
node ace test --no-assets --files=tests/unit/service_card_order_and_plex.spec.ts --files=tests/unit/offgrid_dashboard.spec.ts
```

Result: **9 tests passed**. Coverage includes:

- Async check initiation after Command Center render and preservation of the
  Open action.
- Private LAN target allow/deny rules and `/identity` response classification
  for success, authentication-required, redirect and server-error outcomes.
- 60-second cache expiry, same-origin request deduplication, forced manual
  refresh and invalidation after an address change.
- Caching and retry after an unavailable/timed-out outcome.
- Client and server 3-second timeout configuration, neutral/error semantic
  status tokens, and a reserved status-row height.

`npm run typecheck` also passed. The test runner requires a local listener on
port 3333; the first sandboxed attempt was denied, and the same focused command
passed when run with the authorized local-network permission.

### Acceptance still pending

These automated tests do not substitute for live browser/device presentation
checks. No reachable Plex server, deliberately unreachable server, timeout,
offline-LAN browser, or light/dark browser screenshot was exercised in this
verification. Those remain for consolidated acceptance. The code path uses
only the saved local Plex address and does not require internet access, but
offline LAN presentation is not claimed as physically verified here.

No production deployment or service restart was performed. The existing 5J.1
production approval gate remains in force.
