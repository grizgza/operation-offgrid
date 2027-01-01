# Future enhancements

These proposals are a backlog for later development. They leave the current milestone and its acceptance criteria in place.

## Architecture and estimates

- Prefer browser-based implementations served by the existing Command Center, with locally hosted scripts, fonts, workers, and WebAssembly. Use the existing database for metadata and stream large files from disk. Keep the native ARM64 Termux runtime rootless and Docker-free, with no additional persistent service processes for the proposed initial releases.
- Keep loopback as the default. Use the Command Center's authentication and LAN policy for protected routes. Give untrusted executable content a separate security boundary and keep it away from administrator cookies and storage. Test Android Chrome with radios disabled and, where applicable, over an authorized LAN connection. Features that need a secure browser context must document the difference between loopback and plain HTTP over Wi-Fi.
- Users supply ROMs, BIOS files, and other copyrighted content separately where required. Distribute only software and content with appropriate permissions. Record the exact release, applicable license, notices, and any source-distribution obligations for separately shipped code, cores, artwork, fonts, and data.
- **Low**, **medium**, and **high** describe estimated relative engineering effort for the proposed first release, including physical-device verification. Resource figures are rough planning ranges, not device measurements. Storage estimates generally exclude user content. Expect memory, battery, and responsiveness to vary by phone and workload.

## High priority

**Shared storage foundation delivered in Milestone 5B.3:** Use the centralized category registry for ROMs, music, videos, books, photos, documents, downloads and software. On the Moto, the removable exFAT card is available through Termux's app-specific external-storage alias; general card-root access is not granted. Kiwix, PMTiles and AI model archives remain in their current internal locations until their own storage migrations are designed and verified. See [Milestone 5B.3](MILESTONE_5B3_STORAGE.md).

### Offline retro gaming

**Status:** Milestone 5C.2 provides the local EmulatorJS v4.2.3 install and browser player, using Copyparty ROM storage. Android offline gameplay was verified for NES, SNES, Genesis and GBA; the Start Game overlay clipping issue was corrected without changing the pinned release or adding cores. Milestone 5B.3 supplies direct ROM access from Termux-granted removable storage without copying ROMs internally. Milestone 5C.3's unified offline library, filters, favorites, history, pagination and responsive views are deployed and passed targeted macOS and Android checks; SD-hosted NES gameplay was confirmed offline. An internal F-Zero ROM opened in the player but rendered a black canvas during 5C.3 checks. True WAN-isolated LAN play remains a required 5C.5 acceptance check. See [Milestone 5C.1 assessment](MILESTONE_5C1_EMULATORJS.md), [Milestone 5C.2 implementation](MILESTONE_5C2_EMULATORJS.md), [Milestone 5C.3 library](MILESTONE_5C3_RETRO_LIBRARY.md), and [Milestone 5B.3 storage](MILESTONE_5B3_STORAGE.md).

- **Implementation and effort** — The offline library, console categories, local covers, search, favorites, recent history and direct launch are complete on macOS in 5C.3. Future work can focus on richer user-supplied metadata, robust save management, controller improvements, and broader core coverage. [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS) · [Libretro core documentation](https://docs.libretro.com/)
- **Android, resources, and offline use** — WebAssembly runs in the Android ARM64 browser. Test audio latency, GPU support, memory ceilings, thermal throttling, and tab suspension. Keep single-threaded cores available where possible and test secure-context and cross-origin-isolation requirements before enabling threaded builds. Allow tens of MiB for an initial core set and budget roughly 100–300 MiB of browser memory for early testing. Play works fully offline once the core and user content are present.
- **Security and licensing** — Run the emulator in an isolated browser context and validate and cap ROM and BIOS inputs. EmulatorJS is GPLv3. Review every core's separate license, including any noncommercial terms or source-delivery obligations, before bundling it. Supply games and BIOS separately.

### Save management, richer metadata, and controls

- **Implementation and effort** — High. The first SQLite-backed library and local artwork path shipped in 5C.3. Extend it with EmulatorJS save hooks, the Gamepad API, pointer events for touch overlays, and optional user-supplied metadata. Keep battery saves separate from version-sensitive save states. Include save import and export for recovery across devices. [EmulatorJS options and save hooks](https://emulatorjs.org/docs/options/)
- **Android, resources, and offline use** — Test Bluetooth and USB controller mappings, controller disconnects, orientation, multitouch, and browser storage eviction. Measure latency under load. The catalog is small, but cover collections may use tens to hundreds of MiB and save states range from KiB to tens of MiB per slot depending on the core. User-provided covers and saves remain usable offline.
- **Security and licensing** — Scope save access per library or account and bind states to the ROM digest, core, and core version. Validate image dimensions and formats, enforce quotas, and resize thumbnails. Treat cover art and metadata feeds as separate rights and terms questions. Prefer user-supplied covers and explicitly licensed metadata. Apply emulator and core licenses to the components actually shipped.

### Browser-based HTML5 games

- **Implementation and effort** — Medium. Add a curated catalog of static game bundles made with Phaser or compatible Godot web exports. Provide a local launch page and bundle all required assets. [Phaser](https://github.com/phaserjs/phaser) · [Godot web export](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html)
- **Android, resources, and offline use** — Test Chrome touch and keyboard behavior, WebGL, audio activation, and orientation. Start with single-threaded titles and cap bundle size. A lightweight title may use a few to tens of MiB of disk, with browser memory and GPU load varying by game. Play and local saves should work without Internet or a CDN.
- **Security and licensing** — Serve curated releases on a separate origin or suitably sandboxed iframe. Prevent games and their service workers from accessing Command Center credentials or controlling its navigation. Phaser and Godot engine code are MIT-licensed. Review each title, soundtrack, font, and asset pack independently.

### Native file sharing and management

- **Implementation and effort** — High. Add a browser-based explorer and downloads through existing routes, with Uppy as an optional upload UI. Let administrators choose shared roots and grant read, upload, or management access separately. Begin with authenticated read-only shares and add explicit write grants and resumable uploads. [Uppy](https://github.com/transloadit/uppy)
- **Android, resources, and offline use** — Use Termux-private or explicitly granted shared directories. Test scoped storage, revoked permissions, low disk space, and large transfers from Android browsers. Disk follows the shared content and temporary uploads. Stream files with bounded memory. The phone and LAN clients can transfer files without Internet.
- **Security and licensing** — Confine resolved paths to configured roots, handle symlinks and races, enforce quotas and size limits, and require explicit confirmation for destructive actions. Serve arbitrary uploads as downloads. Keep credentials, database files, and application data outside shared roots by default. Uppy is MIT-licensed. File sharing grants no redistribution rights to the files themselves.

### Plex integration

**Milestone 5A delivered:** The Command Center includes a configurable Plex service-card template that opens an existing local Plex web interface. N.O.M.A.D. does not install Plex Media Server or require Plex cloud authentication. A later read-only Plex API integration remains a separate proposal.

- **Implementation and effort** — Low for a configurable local service card that opens a user-supplied Plex server URL. Medium to high for a later, read-only metadata or status adapter using the official Plex API. Jellyfin is an open-source alternative for an independently hosted media server and can use the same link mechanism. [Plex developer documentation](https://developer.plex.tv/) · [Jellyfin](https://github.com/jellyfin/jellyfin)
- **Android, resources, and offline use** — The phone needs only a browser for the card. Playback, transcoding, and most storage stay on the existing media server. Test Plex's local reachability and sign-in behavior with WAN disconnected. The card itself works offline and remains useful when the configured server and client can communicate locally.
- **Security and licensing** — Open the configured URL directly. Keep any later token server-side and out of links and logs, and restrict API requests to the configured endpoint. Plex is proprietary and subject to its terms. A link does not redistribute Plex. Separately review Jellyfin's GPL obligations if shipping its code, as well as media and artwork rights.

### Native offline music

- **Implementation and effort** — Medium. Use HTML audio with local range responses from the Command Center. Index tags and covers in the existing database using an optional parser such as music-metadata. Add playlists, search, and playback progress without putting an audio daemon on the phone. [music-metadata](https://github.com/Borewit/music-metadata)
- **Android, resources, and offline use** — Prefer browser-native codecs, and test MP3, AAC, FLAC, and Opus support on the target browser. Verify background playback, headset controls, and media-session behavior. Media dominates storage. Tags and covers need a small index and thumbnail cache, and scanning can briefly raise CPU usage. Playback works offline once files are imported.
- **Security and licensing** — Treat tags and covers as untrusted, bound parsing work and artwork sizes, and keep media behind applicable authentication. Review notices for the pinned parser and supporting libraries. The user supplies music and covers with appropriate rights.

### PDF and EPUB digital bookshelf

- **Implementation and effort** — Medium. Pair PDF.js with epub.js for DRM-free books. Serve each reader, worker, and supporting assets locally. Store title, progress, bookmarks, and covers in the existing library database. [PDF.js](https://github.com/mozilla/pdf.js) · [epub.js](https://github.com/futurepress/epub.js)
- **Android, resources, and offline use** — Test EPUB reflow and Android memory pressure when rendering scanned or image-heavy PDFs. Render only visible pages and bound thumbnail jobs. Individual books may range from small EPUBs to hundreds of MiB for scans. Reading and saved progress work offline once files are present.
- **Security and licensing** — Disable EPUB scripts and remote resources, isolate book HTML from administrator state, and bound archive expansion. Keep PDF.js patched and avoid enabling document scripts. PDF.js is Apache-2.0 and epub.js is BSD-2-Clause. Preserve notices and check separate rights for books, fonts, and covers.

## Additional future enhancements

### Audiobooks and podcasts

- **Implementation and effort** — Medium. Extend the music player with chapters, bookmarks, playback speed, and resume. Import local audio and OPML. Make feed refresh and episode downloads explicit through the existing download path. Reuse browser audio and a maintained feed parser such as fast-xml-parser. [fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser)
- **Android, resources, and offline use** — Test playback across backgrounding, audio interruptions, and large-file seeks. Downloads dominate disk use, often tens to hundreds of MiB per episode or book. Downloaded tracks, chapters, and notes remain available offline. New feed content requires connectivity.
- **Security and licensing** — Bound feed and artwork sizes, restrict fetched URLs and redirects, and keep playback history private. Retain parser notices and respect publisher terms and rights for downloaded episodes, books, and artwork.

### Offline website archive library

- **Implementation and effort** — High. Keep Kiwix for ZIMs and evaluate locally hosted ReplayWeb.page for importing and replaying WACZ or WARC. Start with archives captured elsewhere. [ReplayWeb.page](https://github.com/webrecorder/replayweb.page) · [ReplayWeb.page license](https://github.com/webrecorder/replayweb.page/blob/main/LICENSE)
- **Android, resources, and offline use** — Test the service worker on loopback and a secure LAN origin. Measure seek speed, decompression, and index storage on ARM64. Collections can range from tens of MiB to several GiB. Only captured resources replay offline, so expect gaps in captures of interactive sites.
- **Security and licensing** — Isolate replay, storage, and service-worker scope from the Command Center. Block live-site requests during replay and validate archive limits. Review ReplayWeb.page's AGPLv3 obligations and separate rights for archived material.

### Local network messaging

- **Implementation and effort** — Medium. Add browser messaging to existing routes using SQLite for configurable retention and Transmit for delivery. Start with text and named local participants. [AdonisJS Transmit](https://docs.adonisjs.com/guides/digging-deeper/transmit)
- **Android, resources, and offline use** — Test Android background suspension, reconnects, and missed messages. Text uses modest disk and CPU with capped history and bounded connections. Devices need the same reachable LAN, even when Internet is unavailable.
- **Security and licensing** — Authenticate senders independently of display names, limit spam and message size, render text safely, and honor deletion and retention. Use authenticated transport when message confidentiality matters. Retain dependency notices and define participant expectations for stored messages.

### Notes, calendars, and productivity

- **Implementation and effort** — Medium. Store notes and events locally. Use Marked with HTML sanitization, FullCalendar's standard packages, and iCalendar import and export. Defer remote sync and shared editing. [Marked](https://github.com/markedjs/marked) · [FullCalendar](https://github.com/fullcalendar/fullcalendar) · [ical.js](https://github.com/kewisch/ical.js)
- **Android, resources, and offline use** — Test mobile editing, time zones, recurring events, and browser suspension. Plain notes and events take little space. Attachments and indexes determine storage growth. Editing and local search work offline. Background reminders depend on browser and Android behavior.
- **Security and licensing** — Sanitize Markdown output, restrict attachments, and avoid executing imported calendar content or auto-fetching URLs. Review the chosen library versions and their notices. Standard FullCalendar is MIT-licensed, and premium plugins have separate terms.

### Emergency preparedness resource center

- **Implementation and effort** — Medium. Curate local checklists, reference articles, contacts, and regional maps using the existing document, Kiwix, and PMTiles viewers. Record sources, edition dates, and intended regions. [Kiwix](https://github.com/kiwix) · [PMTiles](https://github.com/protomaps/PMTiles)
- **Android, resources, and offline use** — Use lightweight, readable pages and test cold startup and search without either radio. Text takes little space. Regional maps and reference archives may use hundreds of MiB or more.
- **Security and licensing** — Keep personal contacts and plans private by default. Verify bundle provenance, dates, and geography, and label archived guidance clearly. Check each publisher's redistribution terms and retain attribution, including map data and derived-work notices.

### Local network and service monitoring

- **Implementation and effort** — Medium. Add opt-in HTTP or TCP health checks for explicitly configured endpoints through the existing process. Chart compact history with Chart.js. [Chart.js](https://github.com/chartjs/Chart.js)
- **Android, resources, and offline use** — Use unprivileged probes and account for Android sleep and Wi-Fi changes. Bound concurrency, sample infrequently, and prune history. A small local network should need little storage but frequent checks can affect battery. LAN checks work without Internet.
- **Security and licensing** — Limit probes to approved endpoints and ports, restrict redirects, and keep addresses and credentials private. Apply permission and rate limits to prevent misuse as a network scanner or proxy. Chart.js is MIT-licensed. Review vendor API terms for any device-specific data.

### Local IP camera integration

- **Implementation and effort** — Medium for links or browser-playable snapshots and streams from existing cameras. High for future authenticated ONVIF discovery or stream translation. Use browser-native playback first and hls.js where a camera already offers HLS. [hls.js](https://github.com/video-dev/hls.js) · [ONVIF specifications](https://www.onvif.org/profiles/specifications/)
- **Android, resources, and offline use** — Test Android hardware decoding, mixed-content restrictions, and CORS. Browsers generally need a browser-playable stream instead of raw RTSP. Start with one stream at a time and leave recording and transcoding to existing camera infrastructure. Live local viewing requires LAN reachability and can work without Internet.
- **Security and licensing** — Keep credentials out of URLs and logs and restrict any server-side requests to approved cameras. Protect access to feeds and account for recording consent and retention. hls.js is Apache-2.0. Verify camera vendor terms, applicable codec requirements, and rights to redistribute recordings.

### Custom service cards and external local links

**Milestone 5A delivered:** Users can manage custom local-service cards, including a name, description, HTTP(S) address and optional port, built-in or PNG icons, accent color, new-tab behavior, optional browser-side availability indication, and ordering. Card data and icon files persist locally. Additional link discovery, service-specific integrations, and shared configurable cards remain future work.

**Milestone 5B.2 delivered:** Copyparty v1.20.29 provides a native, local-only shared file browser behind the Command Center gateway. Physical Android upload, download, lifecycle and access-policy checks passed. See [Milestone 5B.2](MILESTONE_5B2_FILE_SHARING.md).

**Milestone 5B.3 — External SD Card and Multi-Storage Support (high priority, complete pending review):** The reusable storage registry covers internal, Android shared and Termux-granted removable storage. The Moto assessment found a 461.2 GiB exFAT card with about 55.6 GiB available. Settings, Copyparty category volumes, and direct EmulatorJS ROM streaming are implemented and passed targeted Android checks. Keep private application data internal and do not copy ROMs between configured volumes implicitly. Physical reboot/eject/reinsert checks remain unverified. See [Milestone 5B.3](MILESTONE_5B3_STORAGE.md).

- **Implementation and effort** — Low. Reuse the existing React service cards and SQLite metadata to store labels, local icons, and approved service URLs. Defer optional status checks to the monitoring feature. [React](https://github.com/facebook/react)
- **Android, resources, and offline use** — Test browser navigation, local DNS, and IP-based links on Android Chrome. Metadata and icon storage are negligible for a small catalog. The dashboard works offline. Destination availability depends on the configured LAN host.
- **Security and licensing** — Restrict schemes to HTTP and HTTPS, escape labels, use safe icon formats, and require administrator permissions for changes. Open destinations directly without embedding them or forwarding credentials. Retain React's MIT notice and use authorized service names, artwork, and logos.

## Post-release maintenance — intermittent Stop verification

Investigate the Companion's occasional unverified Stop message. Capture sanitized
before/after revision, control verification, lock state, health, command exit
and receipt classification on recurrence. Preserve identity checks. The owner
accepts this as a known limitation pending evidence. Refresh status is the
supported workaround.

## APK.6C post-release verification backlog

- Capture sanitized identity and receipt fields if the intermittent Stop message recurs. Refresh status remains the supported workaround.
- Exercise the native fresh-installer picker on a separate compatible Android device when available. Preserve the existing-installation safeguard.
- Keep hotspot testing, deliberate partial-start reproduction and full production restore qualification deferred until separately authorized.
