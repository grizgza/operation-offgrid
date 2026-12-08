# Security

The native Command Center listens on loopback by default. Non-loopback binding requires an explicit opt-in and local administrator enrollment. Run `node ace.js admin:setup` from the production build directory to enroll with a hidden terminal prompt. Setup is local and uses a password chosen by the operator.

The server applies an administrator-session check to routed application pages, APIs and event streams. The public login and dependency health check are limited exceptions, and bundled static assets are served without a session. Sessions are server-side and have a two-hour lifetime. Login regenerates the session ID, and logout invalidates the current session. Passwords are stored as salted scrypt hashes. Login attempts are limited to ten per minute per server process, including failed attempts. The rate limiter uses process memory and resets on restart. CSRF checks apply to state-changing routes. The two event subscription endpoints require an authenticated session and exact same-origin browser requests. Loopback host checks prevent requests addressed to arbitrary hostnames on the loopback listener.

## LAN and HTTP

Plain HTTP sends passwords, cookies and page contents without transport encryption. Anyone able to observe or alter traffic on the LAN may read or tamper with it. Use loopback or a trusted HTTPS reverse proxy for sensitive access, enable secure cookies with HTTPS, and keep Redis and service listeners private. Keep this development release off public networks. LAN access requires `NOMAD_ALLOW_LAN=true` and a non-loopback `HOST` after enrollment.

Back up the private configuration directory and database together. The session encryption key and administrator hash files use mode 0600. Keep them under the user's private Termux storage. Retain the matching key to keep persisted configuration and sessions readable. To recover a lost administrator password, stop the server, back up configuration to a private directory, move the administrator file and sessions directory out of the active configuration, rerun local enrollment and restart. Existing session files should stay out of the active session store after recovery.

## Scope and reporting

Milestone 2 covers the core's access controls and dependency triage. Optional app input handling, hosted metadata and archive workflows still need the later hardening review. Docker access remains privileged in explicit legacy deployments. Keep Docker and optional services disabled where they are unnecessary. See the [dependency audit](DEPENDENCY_AUDIT.md) for current findings and mitigations.

Report suspected security issues privately to the repository maintainer through the repository's private vulnerability reporting channel if enabled. Include the affected version, environment, impact and relevant redacted logs. Avoid posting credentials, private content or sensitive system metadata in public issues.
