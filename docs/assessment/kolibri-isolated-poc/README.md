# Disposable Kolibri isolation assessment

These scripts are an assessment harness for Kolibri 0.19.5. The gateway is deliberately **not** a production authentication gateway. It permits LAN access only for the explicitly confirmed passwordless LAN configuration and refuses LAN access when authentication is enabled. Do not expose it to the internet or use real learner credentials.

## Prepare on the Mac

1. Run `python3 docs/assessment/kolibri-theme-poc/build_wheel.py /tmp` to build the existing theme prototype wheel.
2. Run `python3 docs/assessment/kolibri-isolated-poc/prepare_sample.py /tmp/offgrid-5h1b-sample` to fetch the bounded, licensed sample. The destination must not exist. The script creates a ZIP and an attribution manifest. Inspect the manifest before use.
3. Run `node docs/assessment/kolibri-isolated-poc/build.mjs /tmp/offgrid-5h1b-preview` using the repository's existing admin dependencies. Transfer the preview, harness files, wheel and sample to a new disposable location on the device.

## Prepare on the device

Use a fresh Termux home subdirectory named `offgrid-5h1b.XXXXXX` and a fresh directory with the same naming pattern under Termux's authorized removable-storage directory. Mark both with an empty file named `.offgrid-5h1b-disposable`. Keep production data outside these directories. Create a venv in the test home and install `kolibri==0.19.5` there. Do not upgrade system packages.

Set `KOLIBRI_HOME` to the test home's `data` directory, `KOLIBRI_CONTENT_DIR` to the SD test directory's `content`, and `KOLIBRI_LISTEN_ADDRESS=127.0.0.2`. Set `KOLIBRI_URL_PATH_PREFIX=/kolibri/`, `KOLIBRI_ZIP_CONTENT_URL_PATH_PREFIX=/zip-lab/`, `KOLIBRI_DISABLE_PING=true` and `PYTHONPATH` to the test home. Create `isolated_settings.py` in the test home containing `from kolibri.deployment.default.settings.base import *`.

Install the theme wheel into the venv with pip `--no-deps`, then use the venv's `kolibri plugin disable kolibri.plugins.default_theme` and `kolibri plugin enable offgrid_theme`. Extract the sample ZIP to the test home. Import the channel using `kolibri manage importchannel disk 95a52b386f2c485cb97dd60901674a98 SAMPLE/KOLIBRI_DATA`. Import the four node IDs listed in `prepare_sample.py` using `kolibri manage importcontent --node_ids ID1,ID2,ID3,ID4 disk CHANNEL SAMPLE/KOLIBRI_DATA`. The sample's database and storage directories are under `KOLIBRI_DATA/content`.

Place the gateway, bridge and CSS in `TEST_HOME/poc` and the built preview in `TEST_HOME/preview`. Run `bash termux-start.sh TEST_HOME SD_TEST_DIR OFFGRID_ACCESS_CONFIG`. The access file is read only for LAN policy. Check both process logs and listener addresses before opening the preview on port 18770. The gateway uses 18771 for Kolibri and 18772 for ZIP content. If Wi-Fi changes, restart the gateway after restoring the network.

Use `bash termux-stop.sh TEST_HOME` to request shutdown. Confirm the recorded processes have exited and remove only the two marked disposable directories and transferred assessment files. Remove any temporary ADB forwards. Restore the device's original network settings.

## Browser checks

`browser-check.mjs` connects to an already enabled local Chrome DevTools endpoint for the assessment tab. It supports `tree`, `reload`, `cookies`, `eval parent|app|zip EXPRESSION` and `shot PATH`. Cookie output contains metadata only. Do not point it at a personal browser session. Reload disables the browser cache for the reload and restores the setting afterwards. No browser automation or test account is part of production.
