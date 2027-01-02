# MAINT.5 — Public maintenance release

**PASS.** Server 1.0.10 and Companion 1.0.16 are public. Server 1.0.10 is GitHub Latest.

- [Server release](https://github.com/grizgza/operation-offgrid/releases/tag/v1.0.10)
- [Companion release](https://github.com/grizgza/operation-offgrid/releases/tag/companion-v1.0.16)
- [Companion APK](https://github.com/grizgza/operation-offgrid/releases/download/v1.0.10/offgrid-companion-v1.0.16.apk)
- [Fresh installer](https://github.com/grizgza/operation-offgrid/releases/download/v1.0.10/offgrid-v1.0.10-android-arm64.tar.gz)

All nine server-release assets and the separate Companion APK were downloaded
without authentication and matched their frozen SHA-256 and sizes. The public
distribution signature verified against the independently pinned server key.
The APK certificate and local signature were checked before publication, and
the public APK matched that exact artifact. Public release listings expose the
expected stable installer and Companion entries and all three source-specific
managed updates. GitHub Latest resolves to the server release.

Fresh installations use Companion 1.0.16 and the signed ARM64 installer.
Enrolled 1.0.7, 1.0.8 and 1.0.9 at their qualified revisions use their matching
managed package. Older or unrecognized installations require separate review.
The previous releases remain available. No intermediate server releases were
published. Existing installations must not use the fresh installer.

Known limitations include intermittent Stop verification messaging, with
Refresh as the supported reconciliation step. Offline EmulatorJS setup needs
a working extractor or trusted packages in advance. Backup inspection does
not restore production data. Prior physical and isolated qualification remains
recorded in [MAINT.4B.R3](MAINT_4B_R3_ACCEPTANCE.md).
