# Android installation and operations

Start with [Getting Started](../GETTING_STARTED.md) for the guided installation.
The [Server 1.0.10 release](https://github.com/grizgza/operation-offgrid/releases/tag/v1.0.10)
contains the signed installer, managed updates, Companion APK and checksums.

## Requirements and trust

The prebuilt runtime targets Android ARM64 with official Termux, Node 24 and
native module ABI 137. Follow the live storage and prerequisite checks. Allow
at least 3 GiB for setup plus optional content. Termux storage permission is
separate from Companion folder authorization.

Companion 1.0.16 checks the signed installer inventory and compatibility
against its independently pinned server signing key. A checksum alone does
not establish publisher identity. For offline setup, select the signed archive
from local storage and obtain required trusted Termux packages in advance.

## Existing installations

Use the Companion's managed update workflow. Server 1.0.10 provides separate
signed packages for enrolled 1.0.7, 1.0.8 and 1.0.9 at their qualified
revisions. The server verifies the source identity and update before activation.
Older or unrecognized installations require separate compatibility review.
Never point a fresh installer at a live installation. Keep encrypted backups
and preserve external content separately.

## Storage and optional services

In Settings → Storage, authorize accessible folders and initialize missing
categories with consent. Assignments do not move existing files. In Settings
→ Retro Gaming, review and approve the targeted extractor package plan if
needed. Setup verifies the extractor before continuing. Offline provisioning
requires trusted packages already available.

Open the Command Center using the Companion. Configure LAN access only on a
trusted network. See [User Guide](../USER_GUIDE.md), [Troubleshooting](../TROUBLESHOOTING.md)
and the [recovery guide](OFFGRID_DISASTER_RECOVERY_GUIDE.md). Recovery
inspection does not restore over the active installation.
