# Operation OFFGRID FAQ

## Does it work without internet?

Installed local services can work offline after their code, models, language packs and content have been installed. Setup, updates, maps, ZIM archives, models and language packs may require internet access to obtain.

## Can I open it from another device?

Yes, when LAN access is enabled in Settings → Access and both devices can reach the phone on the same network. Authentication is configurable separately. Passwordless LAN mode should only be used on a trusted network.

## Can I store large files on a microSD card?

Settings → Storage can use removable storage when Android and Termux expose it with sufficient access. Android permission and mount availability may limit write access. Assignments are retained when a volume disconnects; files are not silently redirected or copied to internal storage.

## What stays in private Termux storage?

The application database, credentials and runtime configuration stay in the app's internal Termux home. User content categories can be assigned to accessible internal or external locations.

## Is all AI local?

The native local AI option uses a downloaded model with the installed llama.cpp runtime. If an external AI provider is configured, requests go to that provider. Review provider settings before sending private data.

## What is this repository's relationship to Project N.O.M.A.D.?

Operation OFFGRID is an independent native Android/Termux adaptation derived from [Project N.O.M.A.D.](https://github.com/Crosstalk-Solutions/project-nomad). It is not an official upstream release and does not imply affiliation or endorsement. Technical identifiers such as `NOMAD_HOME` remain for compatibility.

## Where are technical details and status?

See [Core Installation](../CORE_INSTALLATION.md), [Security](../SECURITY.md), [Modernization Plan](../MODERNIZATION_PLAN.md) and [Project Status](../PROJECT_STATUS.md).
