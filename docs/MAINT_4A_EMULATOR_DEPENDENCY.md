# MAINT.4A — EmulatorJS dependency provisioning

**CONDITIONAL PASS.** Server-only implementation and isolated checks passed. Signing and physical acceptance remain separate owner gates. No signed artifacts were rebuilt or modified, and no Moto changes were made.

## Implementation

The Retro Gaming settings page checks the actual Termux `bsdtar` executable using a locally generated 7z probe. A functional extractor skips provisioning. Otherwise the page offers a separate, explicitly confirmed installation of the fixed `bsdtar` package. The normal EmulatorJS install and offline import remain gated until verification succeeds. The user can then continue with the existing pinned archive workflow.

The server follows the existing native Termux helper pattern. The helper accepts no package names or commands from the request. It checks package state, simulates the APT plan, limits new packages to the declared dependency closure, rejects removals and upgrades, downloads without recommendations, repeats the simulation and compares the plan before installing from the downloaded packages. A missing index may be refreshed using configured repositories with insecure and unauthenticated acquisition disabled. A file lock prevents duplicate extractor operations. The executable is checked again after installation. Progress phases and actionable failures are exposed in the existing settings page. No Android permissions or Companion changes are required.

A failed download can be retried. An interrupted package configuration blocks further installation until the existing Companion component repair workflow resolves the package state. A damaged installed extractor is not silently reinstalled. If the plan needs an upgrade or removal, setup stops for owner intervention. Offline archive import still requires an already functional extractor or previously available trusted packages.

## Focused qualification

- 15 isolated dependency tests passed. Cases covered an already functional extractor, absent extractor and transitive dependencies, successful targeted installation, unavailable repository, offline download, index refresh, unrelated packages, upgrades, removals, changed plans, interrupted installation and retry, and cancelled consent checks.
- A real local libarchive executable decoded the embedded 7z probe. A simulated provisioned extractor inventoried and extracted a local 7z fixture. The package-manager scenarios use isolated fake tools, not a live Termux installation.
- Three existing focused EmulatorJS tests passed, including pinned archive staging, activation and preservation of the previous runtime on rejection.
- Server TypeScript no-emit check passed. The existing service had the same five non-format ESLint findings before and after the change. Existing formatting violations remain; unrelated formatting was left untouched.

## Security and release strategy

The helper runs only on native Android ARM64 with a Termux prefix. The request requires explicit confirmation and uses the existing application authentication and CSRF protections. No arbitrary command, package parameter, general upgrade, or new permission is exposed. Package authenticity relies on the configured Termux APT trust store. Installation is intentionally conservative when the package plan changes.

Propose Server **1.0.10**, with Companion **1.0.16** unchanged. The existing metadata-driven policy supports installer protocol 1, stable channel, Android ARM64, Node 24 / ABI 137, a minimum Companion no newer than 1.0.16, and the independently pinned production server signing key. The new server version is not itself proof of compatibility. Generate and verify signed fresh and source-specific managed artifacts only after owner approval.

Assess direct managed updates from enrolled 1.0.7, 1.0.8 and 1.0.9 as three separate source revisions. Each requires its own authenticated source identity, signed envelope and isolated qualification, followed by the appropriate physical acceptance. These paths are proposed and have not yet been qualified for 1.0.10. Preserve all signed 1.0.8 and 1.0.9 artifacts and permanent signing identities.

## Storage and limitations

Mac free space was 10,018,288 KiB before and approximately 10,015,272 KiB after checks, about 9.55 GiB. No substantial build, signing or download was performed. Defer substantial builds until the 10 GiB threshold and projected reserve are satisfied or the owner explicitly approves an exception. Moto shared storage was 68,437,736 KiB before and 68,437,632 KiB after; removable storage remained 55,426,688 KiB. Only read-only storage measurements were made on the Moto. A temporary dependency symlink used for local checks was removed. No package was installed on the device.

Physical provisioning on a signed 1.0.10 build, actual Termux repository behavior, and the three managed update paths remain unverified. Stop for owner approval before signing and physical deployment. No publication is authorized.
