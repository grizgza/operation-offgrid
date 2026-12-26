# Operation OFFGRID v1.0.0

The production managed upgrade passed at `430c83c`. The application is
`3a9bd83`, with compiled assets from `a48a287` and managed tooling
`c24d996`. The exact signed upgrade and signer fingerprints are recorded in
the [provenance manifest](offgrid-v1.0.0-provenance.json).

The release includes the native Android/Termux runtime, managed service
supervision, native service diagnostics, configurable persistent session
policy, encrypted application-state backup management, and signed managed
upgrade tooling. External libraries remain separately managed. Browser
restoration and production activation remain disabled.

Production health, database integrity, configuration, storage assignments,
Home rendering and paired checkpoints passed. Physical authentication,
backup first use, reboot and network/storage disruption checks remain
conditional. Full independent offline disaster recovery remains deferred
until a separate suitable Android environment is available.

See the [release closeout](../OFFGRID_RELEASE_CLOSEOUT.md) and
[operations guide](../OFFGRID_FINAL_RELEASE_GUIDE.md).
