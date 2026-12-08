# Native offline CyberChef

Open **Settings → Apps → Manage CyberChef**. Install the official CyberChef
11.7.0 release from GitHub, or import its ZIP from local storage. The second
option works without a network connection. The browser opens CyberChef from
the Command Center. The existing HTTP process serves the distribution and
its assets, including fonts, workers, and operation modules.

The Command Center shows the installed version. When a newer compatible
release is provided by the Command Center, use **Update** or import the
matching ZIP. The installer verifies both sources against the pinned SHA-256
published for the official release. It limits the upload and expanded size,
rejects unsafe ZIP paths and file types, and checks the distribution before
activating it. Failed installs leave the previous installation active.
After an update, reopen CyberChef from the Command Center to load the new
version.

**Remove** removes the installed distribution under `NOMAD_STORAGE_PATH/cyberchef`.
Recipes saved to files or browser storage are outside that directory. Save
important recipes using CyberChef's recipe export. Kiwix, maps, and the
application database use their existing storage paths.

The editor and its assets follow Command Center authentication and LAN
settings. Browser asset and operation requests are restricted to the origin
serving CyberChef, with local blob and data resources supported. Operations
that require external network services are unavailable in this integration.

The Linux and Android runtime uses the same static distribution. On a Moto G
Power (2026), Android 16, ARM64, the official release download and verified ZIP
import both completed; the app operated in Android Chrome with Wi-Fi and mobile
data disabled. Base64, URL, hexadecimal, SHA-256, JSON formatting, Gzip/Gunzip,
and a multi-operation recipe were exercised offline. An invalid archive was
rejected while version 11.7.0 remained installed. The installation was still
detected after a browser-initiated service restart. The Mac opened the manager
over the phone's LAN address. See the [Android verification report](ANDROID_VERIFICATION_REPORT.md#milestone-3c-cyberchef-android-verification).

CyberChef is Crown Copyright and licensed under Apache 2.0. The installation
includes the upstream license and the third-party notices distributed in the
release ZIP. [CyberChef 11.7.0 release](https://github.com/gchq/CyberChef/releases/tag/v11.7.0) · [Upstream license](https://github.com/gchq/CyberChef/blob/2380912b8dc8bff57db7bee5826f03ce1ea9cbba/LICENSE)

ZIP SHA-256 `8860c4eea8b35e6a1d2ab1ad34a207494787fdce4141f7b60b8b3837fb3a7acd`.
