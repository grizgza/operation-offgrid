# APK.6B.CLOSEOUT.5 — Authorized physical deployment

**FAIL for deployment acceptance. Public distribution NO-GO.** Deployment stopped at the enrollment eligibility check as required by the owner’s stop-on-failure instruction. No release assets were published.

## Preflight and deployment

- Isolated qualification at Closeout 4 passed, including 12 focused Python tests, full-payload isolated qualification, Android release build, 43 JVM tests (one skipped), and lint with zero errors.
- The connected Moto’s existing 1.0.3 signed-source inventory, launcher binding, supervisor files and SQLite integrity passed the read-only preflight. Source revision `5fe86739853ca0a05781116825dccee11c7712ed`, SQLite user version 0. No managed enrollment metadata was present.
- Storage exceeded the 3 GiB deployment gate. The existing server was Stopped in the Companion, with no managed processes or local health response. An initial auxiliary probe used the wrong default port and is not health evidence.
- Companion 1.0.12 (10013) installed in place successfully over 1.0.11. The installed version was confirmed. The permanent certificate fingerprint is `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`.
- **Enrollment failed at Check eligibility.** The UI reported “Could not verify the original OFFGRID distribution. Check connectivity and available storage.” The app catches multiple exceptions under this message. The precise download, verification or filesystem failure is unconfirmed. No enrollment confirmation was performed.
- Server 1.0.3 was not updated. No preparation, activation, restart, reboot, or new backup was performed. No rollback, wipe, Termux reinstall or Kolibri changes occurred. Existing source and signing artifacts were preserved.

## Verified candidate identities

| Artifact | SHA-256 |
| --- | --- |
| Companion 1.0.12 (10013) | `0aacd557e40cc325d4ab48840f22fbbf180a820143cac76fbc9e851d962a10e7` |
| Server 1.0.5 fresh | `7fc1fda75b495cca5cf72d2ab4fe40057ee6fd312cbc39ac79447c627cbffed0` |
| Server 1.0.5 managed from 1.0.3 | `311e3f651f22e903171f1353a0a0f15246df8a1f4e33e8b293dc34a360d323ca` |

Server production signing fingerprint `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`. Candidate artifacts were verified locally; the server was not deployed.

## Storage and timing

Mac available at final check 11,733,996 KiB. Moto internal available 71,898,052 KiB at the live preflight check and 72,208,168 KiB at the final sample. These are sampled values and do not establish task-attributable growth or peak usage. Temporary USB forwarding and the local preflight server were stopped. No server activation downtime occurred. Total deployment and activation durations were not measured.

## Release readiness

- [x] Isolated qualification and artifact authentication
- [x] Live source inventory, launcher and SQLite preflight
- [x] In-place Companion 1.0.12 installation
- [ ] Successful eligibility check and authenticated enrollment
- [ ] Managed preparation, checkpoint and activation
- [ ] Post-update health, SQLite, lifecycle and reboot acceptance
- [ ] Physical backup destination and encrypted backup acceptance
- [ ] Public distribution approval

## Owner review

Investigate the enrollment acquisition failure before resuming. The current UI does not distinguish HTTP, network, checksum and local I/O errors. The original signed source was independently verified over USB during preflight, but that does not establish that the Companion’s separate release download succeeded. Preserve the installed Companion and server, and do not activate or roll back automatically. Partial-start physical recovery remains unconfirmed and hotspot testing remains deferred.
