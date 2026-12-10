EmulatorJS player support assets for Project N.O.M.A.D.

The upstream EmulatorJS v4.2.3 runtime is downloaded or imported by the native app manager. This folder contains only N.O.M.A.D.'s local player page assets.

Archive installation uses `bsdtar` from libarchive to extract the official 7z distribution without loading it into application memory. macOS provides bsdtar. On Termux, install the small `libarchive` package if it is not already present; the app reports this requirement when unavailable.

EmulatorJS is distributed under GPL-3.0. Its upstream license is retained with the installed runtime. Individual bundled cores have their own licenses in the upstream release metadata. ROMs and BIOS images are not included and must be supplied separately by users where required.
