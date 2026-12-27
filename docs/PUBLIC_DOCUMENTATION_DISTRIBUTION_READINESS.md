# Public documentation and distribution readiness

## Documentation

The README now introduces Digital Basecamp in plain language, with feature
benefits, an illustrated library preview, requirements and clear entry points.
Getting Started explains Termux installation, storage access, local package
setup, startup and LAN access. The user guide, FAQ, troubleshooting guide and
changelog cover daily use and known limitations. Technical and historical
acceptance reports remain linked and retained.

The repository description and topics were reviewed using GitHub's repository
metadata. The default branch is `modernize-termux`. The `v1.0.0` tag exists;
GitHub reports no published Release for that tag and no release assets.
The reference production device has subsequent v1.0.1 maintenance changes.
The tag, production deployment and a publicly downloadable installer are
separate states.

## Installation complexity

| Stage | Current local installer | Proposed public distribution |
| --- | --- | --- |
| Download | Launcher, archive and matching checksum from a trusted source | One verified release bundle plus published checksum/signature information |
| Setup | Grant Termux storage access, run launcher with archive path, review prompts | Grant access, run one documented local command, review the same safeguards |
| Prerequisites | Detect missing tools and ask before installing | Reuse detection and consent; never silently upgrade or replace tools |
| Startup | Managed launcher in the selected runtime; URL printed | Print URL and a persistent, runtime-bound command after verified installation |
| Recovery | Separate signed upgrade and recovery procedures | Keep these separate from fresh installation |

The current launcher already checks architecture, storage, ports, destination,
local checksums and consent. It checks embedded file hashes and loads the
native SQLite module. The installer does not create the persistent `offgrid`
command for a fresh runtime. A future wrapper must bind to the newly installed
runtime and its verified supervisor and refuse ambiguous or changed targets.
It must not replace an existing command without explicit authorization.

## Proposed release assets

Prepare a fresh Android ARM64 package from the intended public application
revision. The retained fresh archive at `a48a287` is 153,020,121 bytes and was
not physically started in its exact form. The later signed managed envelopes
require an existing source installation and cannot serve as fresh installers.

Proposed assets are a single fresh-install bundle containing the local
launcher and matching archive, a published SHA-256, an authenticated manifest
and signature, and plain-language release notes. The bundle must carry no
private keys, device configuration, application databases or user content.
A local command may unpack and run the verified installer after the user
checks its published identity. Never use a remote shell pipe.

Before publishing, implement and test publisher-signature verification for
the fresh package and its installer components using a pinned public trust
identity. The existing fresh installer verifies checksums, while the managed
upgrade path verifies production signatures. Do not describe the former as
signed until that work is complete. Keep private signing keys in the approved
encrypted vault.

## Remaining validation and approval

- Select the exact public release revision and build a distinct fresh-install
  Android ARM64 archive with matching provenance. Verify native dependencies,
  inventory, checksum, signature and absence of private data.
- Validate the bundled installer in an isolated Android environment,
  including missing prerequisites, cancellation, existing-target refusal,
  storage limits, startup and offline operation after prerequisites are installed.
- Validate the runtime-bound startup command, including refusal of a changed
  or ambiguous target. Check beginner instructions against the actual bundle.
- Review the release notes, compatibility requirements and known limitations.
- Obtain explicit owner approval before creating a public release or uploading
  installation artifacts. Do not change the existing tag.

No production services or content were changed for this documentation review.

## Storage and scope

Mac available space was 24,177,336 KiB before and 24,168,288 KiB after
the review. Moto internal available space was 3,155,528 KiB before and
3,155,436 KiB after, below the 10 GiB installation approval threshold.
The small filesystem changes cannot be attributed to the documentation edits.
No builds, installations, production restarts or cleanup were performed.
