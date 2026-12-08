# Native Kiwix verification

Milestone 3A runs Kiwix on the verified ARM64 Termux core. Official Termux recipes publish kiwix-tools 3.8.2, libkiwix 14.2.1 and libzim 9.8.2 in the versions observed during development. The kiwix-tools package supplies both `kiwix-serve` and `kiwix-manage`. Check the installed package versions on the device, since the official mirror is rolling. [kiwix-tools recipe](https://github.com/termux/termux-packages/blob/master/packages/kiwix-tools/build.sh) · [libkiwix recipe](https://github.com/termux/termux-packages/blob/master/packages/libkiwix/build.sh) · [libzim recipe](https://github.com/termux/termux-packages/blob/master/packages/libzim/build.sh)

Open **Settings → Apps → Manage Kiwix**. Installation and updates invoke the official Termux package manager. Updates stop the reader before package replacement. A reader that was running is restarted after a successful update. Open the separate loopback reader from the phone at `http://127.0.0.1:8081`. `NOMAD_KIWIX_PORT` changes its port. The reader has no separate sign-in and binds to loopback. The Command Center keeps its existing access policy. Set the optional `NOMAD_KIWIX_LAN_PORT` to expose the reader through a separate read-only port after restarting the core. This requires confirmed passwordless LAN access in the Command Center. The listener denies requests when administrator authentication or loopback-only access is restored. The LAN link uses the phone’s IPv4 address. This separate origin keeps archive content away from the administrative session origin.

Imports and downloads use the profile's `data/zim` directory. Browser import accepts files up to 100 MiB. For larger existing ZIMs, copy the completed file in Termux and click **Refresh**. Progress, cancellation and interrupted downloads use the existing download queue. Downloads with a known length receive a disk-space precheck. ZIM headers are checked before publication. Direct download requests can include a published SHA-256 as `metadata.sha256` to verify the entire file before publication. Keep the profile directory across rebuilds and package updates. Metadata and the reader library are produced by the native CLI. Neither Sharp nor the Node libzim binding is required.

For a small fixture, import the repository's existing `install/wikipedia_en_100_mini_2026-01.zim`. After start, check the local catalog, open an article and its image, try search with Internet disconnected, stop and restart the process, and compare the archive checksum. Verify direct requests to the phone's Wi-Fi address are refused on the default configuration. Record versions, idle CPU and RSS in the physical report before beginning maps.

The library CLI comes from the official Termux packages. Distribution of those packages or their binaries is subject to their GPL terms. Preserve the fixture's Wikipedia and per-asset attribution when redistributing content.

## Physical Android results

Verified on the Moto G Power (2026), Android 16 ARM64, using the existing
Termux profile and source at `1c1c5c1`. The on-device production build,
database migration check, and core health check passed. The Command Center
installed the official packages, detected kiwix-tools 3.8.2, libkiwix 14.2.1,
and libzim 9.8.2, imported the 4,537,782-byte Wikipedia 100 mini archive,
and displayed its title. Its on-device SHA-256 matched the repository fixture:
`2811724b72fd34a0728c28b7456d3d6866579019fbbe7ffe28528f3450c252db`.

| Check | Observed result |
| --- | --- |
| Reader startup, health, stop, restart | The reader served the catalog when running, refused requests when stopped, and came back under a new PID. |
| Library persistence and Command Center | The imported archive remained available after reader and core restarts. Install, import, start, and stop used the Command Center endpoints. The reader also opened in Android Chrome. |
| Offline article, search, and local image | With Wi-Fi and mobile data disabled and Android reporting no active default network, the reader restarted and served the catalog, search results, a linked article, and a PNG catalog illustration over USB. The mini archive has no embedded article photos. The original radio settings were restored. |
| Default and opt-in LAN access | Direct Wi-Fi requests to the reader port were refused. The separate gateway served the catalog with confirmed passwordless LAN enabled and blocked requests immediately when localhost-only access was restored. |
| Resource usage | Android reported about 20–30 MiB reader RSS and 0.0% CPU in two idle samples after offline browsing. |

While restoring localhost-only operation after the first LAN test, the
download worker failed to exit on SIGTERM or SIGINT. The saved access policy
blocked the gateway immediately. The idle worker had no active download
queue, and the phone recovered after terminating the identity-checked worker
and restarting the core with the same profile. The installer now waits for
a newly launched worker to report that it has connected to its queue before
reporting startup success. Three immediate physical stop/start cycles passed
with this check. The original shutdown failure's cause remains unconfirmed.
