# MAINT.3B.R1 — EmulatorJS dependency and physical acceptance

**Physical Retro Games: PASS with the limitations below. Public release: NO-GO pending owner disposition of optional dependency provisioning.** No signed artifacts were changed or published.

## Dependency finding

The EmulatorJS setup service invokes `bsdtar` to inventory and extract the pinned official 7z archive. The executable is a separate Termux package, `bsdtar`; installing `libarchive` alone supplies the library, not the executable. The original setup error in `native_emulatorjs.ts` incorrectly identifies libarchive as the package to install.

The fresh-install prerequisite checks in `install/install_offgrid_termux.sh` and Companion `components.sh` / `ComponentPolicy.kt` do not require or provision bsdtar. The offline installer recognizes bsdtar in its package allowlist, but this does not automatically select it. The EmulatorJS setup page offers runtime download/import and retry, without a package provisioning action. Managed server updates preserve the existing Termux environment and do not provision this optional dependency. Both fresh and updated installations can therefore encounter the same failure when enabling EmulatorJS. The package is not required for normal server startup.

## Physical package changes

The configured trusted Termux main repository offered libarchive and bsdtar 3.8.12. Simulations with recommendations disabled showed only the following additions and no upgrades or removals:

- libarchive 3.8.12 and its required libxml2 2.15.4-1.
- bsdtar 3.8.12, after the initial library-only installation confirmed the executable was absent.

Installation used the no-upgrade and no-remove safeguards. No general package upgrade was performed. The installed `bsdtar --version` reported bsdtar and libarchive 3.8.12. The package manager reported approximately 2,765 KiB and 1,593 KiB additional disk use for the two plans, respectively. Package downloads were approximately 843 kB and 359 kB.

## Physical acceptance

The supported EmulatorJS setup page installed the official 4.2.3 runtime after dependency installation. The archive was checked against the service's pinned SHA-256 before extraction. The existing microSD ROM library remained available, with 551 indexed games. One other configured ROM location was inaccessible and was reported as such.

- Light, Dark and System appearance followed the shared theme control. Immediate switching was observed on the Moto; the system color preference was emulated in Chrome for this check, without changing the device-wide setting.
- The standard footer appeared on the library page. Mobile scrolling, grid/list switching, search, sorting, artwork and placeholders were observed.
- A representative game launched and exited through the normal interface. The gameplay view contained a canvas and no footer. Returning to the library restored the footer.
- Desktop LAN rendering showed the responsive library and footer at 1280 pixels.
- The original browser and server appearance preferences were restored after testing.

A single mobile run recorded first contentful paint at 340 ms and DOMContentLoaded at 306 ms. Forty sampled scroll frames took approximately 1,376 ms, with a 63 ms worst frame. Three desktop LAN runs recorded first contentful paint at 452, 376 and 336 ms. These are representative observations, not a controlled benchmark. Prior isolated browser measurements of 628/559 ms used a different environment, and prior API measurements of 184–251 ms do not measure rendering. No material regression was observed during this limited check.

Representative screenshots are retained locally in the ignored `dist/maint3b/evidence/` directory. They may contain game names and device paths and are not published.

## Release implications

The frozen Server 1.0.9 and Companion 1.0.16 artifacts remain unchanged. Existing signed artifact hashes were rechecked against the [publication inventory](MAINT_3B_RELEASE_PLAN.md). Core server operation is unaffected by the optional dependency. Ordinary users cannot currently complete first-time EmulatorJS setup entirely through the OFFGRID UI on a device lacking bsdtar.

The smallest immediate documentation correction is to name `bsdtar` accurately and explain the supported Termux package installation and offline requirements. A guided, terminal-free solution would require an approved change to the Companion's fixed package-provisioning workflow, with explicit consent, package-plan validation, no unrelated upgrades/removals, and a post-install executable check. A server-side preflight before downloading the runtime should also report the missing executable and actionable instructions. Do not grant arbitrary command execution or silently install packages. Offline runtime import still requires the extractor to be installed beforehand.

A Companion change would require a new signed APK. A server UI or error-handling correction would require a new signed server release and source-specific managed update qualification. Neither was implemented or signed in this milestone. If the owner accepts the documented manual prerequisite, the existing frozen candidates can remain unchanged; otherwise defer public release until the guided workflow is qualified.

## Storage and cleanup

Mac available space was 10,929,092 KiB before and 10,023,860 KiB after. No build or archive was performed. The change was not fully attributable to this task. Moto shared storage was 68,758,136 KiB before and 68,423,404 KiB after; the runtime installation and package changes account for task-related growth, though filesystem activity prevents exact attribution. Removable storage remained at 55,426,688 KiB available. Four task-created package diagnostic exports were removed after recording sanitized results. The installed runtime, existing content and recovery resources were retained.
