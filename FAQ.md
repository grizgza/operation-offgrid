# Operation OFFGRID FAQ

Operation OFFGRID is an independent native Android and Termux adaptation derived from [Project N.O.M.A.D.](https://github.com/Crosstalk-Solutions/project-nomad). Internal names such as `NOMAD_HOME`, `NOMAD_STORAGE_PATH`, `~/.nomad_env`, package IDs and database identifiers remain intentionally compatible with existing installations.

## Does it work offline?

Installed local services work offline when their required application assets, models, language packs and content are available locally. Downloads and updates require network access. Optional external services remain external.

## How do I open it?

After installing and starting the native core with the documented Termux commands, open `http://127.0.0.1:8080` on the phone. LAN access is opt-in under Settings → Access.

## Can content use removable storage?

Yes, where Android exposes the selected volume to Termux and grants the needed permissions. Settings → Storage assigns content categories independently. Changing a location does not move files, and a disconnected volume is not silently replaced with internal storage.

## Is local AI private?

Local inference uses the installed local runtime and model. A configured remote AI provider receives the requests sent to it. Check the selected provider and network settings before use.

## Where are installation and security details?

See [Core Installation](CORE_INSTALLATION.md), [Security](SECURITY.md), [Project Status](PROJECT_STATUS.md), and the in-app documentation.
