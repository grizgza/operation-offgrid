# Operation OFFGRID user guide

Open the local address shown by setup in your browser. The **Command Center**
is the starting point for your workspaces. If this is your first installation,
follow [Getting Started](GETTING_STARTED.md).

## Set up your basecamp

1. Open **Easy Setup** and choose the capabilities you want.
2. Review the suggested content, storage location and sizes. Confirm only the
   downloads you want. Profiles do not automatically install every service.
3. Open **Settings** to install or check optional services. Some workspaces
   require a separate engine before they can open.
4. In **Settings → Storage**, authorize folders and assign content categories.
   Changing an assignment does not move existing files. Reconnect a missing
   card before using its files.

## Appearance

Use the Appearance selector in the footer to choose Light, Dark or System.
System follows the browser appearance preference. Retro Games uses the same
setting outside gameplay.

## Explore the workspaces

- **AI Assistant** uses an installed local model for private local chat. Choose
  a compatible model in Settings. Remote providers receive the requests you
  send to them.
- **Offline Maps** displays saved map regions. **Information Library** opens
  installed reference collections.
- **Education** opens installed Kolibri channels. **Books & Documents** reads
  EPUB and PDF files. **Notes** stores your notes locally.
- **File Manager** browses authorized folders. **File Sharing** shares the
  folders you explicitly configure.
- **Offline Translator** needs the language packs for your chosen languages.
- **Retro Gaming** uses your supported ROMs and any associated cover art.
  Browse, filter, favorite and launch games from the library.
- **CyberChef & Data Tools** offers local data transformations. The Plex card
  can check whether a configured Plex server is reachable. Reachability does
  not guarantee playback.

## Access and privacy

Use **Settings → Access** to review local and LAN access. Keep the default
local-only setting unless you need another device to connect. Use
authentication on a trusted LAN and remember that plain HTTP is not encrypted.
Do not share passwords or session details in support messages.

## Companion controls and updates

Use the Companion to check server status and start, stop or restart OFFGRID. Open the connection screen for the LAN address and QR sharing. Check official releases for compatible updates. Only apply an update when the managed source identity is accepted.

## Back up application state

Open **Settings → Backup & Recovery**. Select **Configure Backup Destination**, choose an accessible shared folder, authorize it and verify write access. Save the destination, create an encrypted backup and verify it. Use **Authenticate & inspect** and compatibility planning to inspect recovery without restoring. Keep the passphrase somewhere safe
and store a separate encrypted copy. Backups cover application state;
external books, maps, models, media and other libraries need their own copies.
The browser can plan recovery but cannot restore production data. See the
[recovery guide](docs/OFFGRID_DISASTER_RECOVERY_GUIDE.md).

## Check a service

Open **Settings → Service Logs & Metrics** and refresh the status. Copy
diagnostics only after reviewing them for sensitive information. Android may
limit CPU and memory readings. Use the service's own Settings page to manage
its availability.

For setup and startup, see [Getting Started](GETTING_STARTED.md).
