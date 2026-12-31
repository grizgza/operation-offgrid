# APK.6B.CLOSEOUT.1 — Backup destination usability

**CONDITIONAL PASS for the focused source correction. Public distribution — NO-GO.**

## Findings

The existing backup workspace reads an administrator-provisioned
`backup-destinations.json` and only selects already authorized directories.
Storage Management detects Termux storage aliases and physical volumes, and
its browser validates permitted folder paths. Its content assignments and
File Manager authorizations are separate from backup authorization. Neither
previously wrote the backup destination configuration.

OFFGRID's picker runs on the server in Termux. Android must grant Termux
access to the selected shared location. Companion permissions and Android
Storage Access Framework grants to another application do not give Termux
filesystem access. App-specific Termux storage is not an independent backup
destination because it can be removed with Termux.

## Focused correction

Backup & Recovery now offers Configure Backup Destination. The user selects
an existing shared folder using the existing storage picker and confirms
authorization. The server resolves the selection within the detected
storage boundary, rejects protected paths and symlinks, checks actual write
access using a temporary file, and atomically adds the destination to the
protected configuration. Existing entries are preserved. No File Manager
authorization or content assignment is granted.

The picker excludes app-specific microSD folders. If shared access is
unavailable, the workspace directs the user to Termux's existing Android
file permission settings. No Android permission, arbitrary command interface
or Companion filesystem access was added.

A nontechnical user with an accessible existing shared folder can configure
a destination without terminal commands after this correction is deployed.
The user may need to create a dedicated folder in Android Files first.
The existing signed server does not contain this correction.

## Focused verification

- Server TypeScript check passed.
- Storage picker tests passed, including removable-volume resolution,
  traversal, symlink, protected directory and app-specific storage rejection.
- Destination registration tests passed, including preservation, duplicate
  selection, protected paths and unsafe configuration.
- Isolated HTTP checks passed for selection, confirmation, containment and
  CSRF. No production device was modified.
- Client typecheck has the same 32 diagnostics as the unchanged baseline.
  No new diagnostics were introduced.

## Release handling

Companion 1.0.11 and server 1.0.3 remain the existing signed candidates.
No new signed artifact was generated. The correction is server-side and
requires a new signed server release for deployment. Fresh-install
distribution through the Companion would also require updating its pinned
server installer and a newly signed Companion. No assets were published.

Automatic partial-start recovery remains regression tested and physically
unconfirmed. It was not deliberately reproduced. Hotspot testing remains
deferred. No clean installation or rollback was performed.
