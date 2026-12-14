# Operation OFFGRID Security

Operation OFFGRID is an independent native adaptation derived from Project N.O.M.A.D. This document describes the current native Command Center; optional service integrations and external providers have their own trust boundaries.

The native Command Center defaults to loopback with authentication disabled for new installations. Existing administrator credentials remain usable and authentication stays enabled for previously enrolled installations. Use **Settings → Access** to set, change, or remove the administrator password and to enable authentication. A password may be retained when authentication is disabled. To remove a password, disable authentication and select removal before saving.

With authentication enabled, routed pages, APIs and new event streams require an administrator session. Login and the dependency health check stay public. Static assets are served separately. Sessions are server-side with a two-hour lifetime. Login regenerates the session ID. Saving access settings invalidates earlier sessions and closes existing event streams. Passwords use salted scrypt hashes. The server permits up to ten login attempts per minute per process. CSRF checks and host validation apply in both modes. The event subscription endpoints continue to require exact same-origin browser requests.

## LAN and HTTP

LAN access is a separate, persistent opt-in. Enable it in **Settings → Access**, then restart to open the network listener. Disabling LAN access blocks new direct LAN requests after saving. Restart to return the listener to loopback. If authentication is disabled on a LAN listener, the settings form and API require explicit confirmation. Anyone who can reach an unauthenticated listener can manage this server and its data. Keep the listener on networks you trust and avoid public port forwarding.

Plain HTTP exposes passwords, cookies and data to anyone able to observe or alter traffic on the network. Use HTTPS on an appropriately configured reverse proxy for sensitive access. Keep Redis and optional service listeners private. The access setting controls the Command Center listener. A separately configured reverse proxy or port forwarding arrangement needs its own access controls.

Back up the private configuration directory and database together. The app key and administrator settings file use mode 0600 in private Termux storage. If you lose the password, stop the server, keep a private backup of the administrator settings and session files, and move those files out of the active configuration. Start on loopback for recovery. You can then set a new password in Settings or run `node ace.js admin:setup` from the production build directory. Keep the application key in place.

## Scope and reporting

Milestone 2 covers the core's access controls and dependency triage. Optional app input handling, hosted metadata and archive workflows still need the later hardening review. Docker access remains privileged in explicit legacy deployments. Keep Docker and optional services disabled where they are unnecessary. See the [dependency audit](DEPENDENCY_AUDIT.md) for current findings and mitigations.

Report suspected security issues privately to the repository maintainer through the repository's private vulnerability reporting channel if enabled. Include the affected version, environment, impact and relevant redacted logs. Avoid posting credentials, private content or sensitive system metadata in public issues.
