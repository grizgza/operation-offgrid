# Contributing to Operation OFFGRID

Operation OFFGRID is an independently maintained native Android/Termux adaptation derived from [Project N.O.M.A.D.](https://github.com/Crosstalk-Solutions/project-nomad). Contributions should improve supported use while preserving original attribution, technical compatibility and the licenses of included software.

## Before changing code

- Check [Project Status](PROJECT_STATUS.md) and [Modernization Plan](MODERNIZATION_PLAN.md) for scope and verification state.
- For larger changes, open an issue in the [Operation OFFGRID repository](https://github.com/iSignalOnline/nomad-termux/issues) first. Include a clear use case and redact personal information from logs.
- Preserve compatible Termux paths and identifiers (`NOMAD_HOME`, `NOMAD_ENV_FILE`, database paths, service IDs, APIs and storage category IDs) unless a separately reviewed migration is included.
- Do not commit secrets, private models, ROMs, archives, user documents, credentials or device-specific settings.

## Development

Use the Node version declared in `admin/package.json`. Install from the existing lockfile and work in `admin/` for the application:

```sh
npm ci
npm --prefix admin run typecheck
npm --prefix admin run build
npm --prefix admin test
```

Run the focused test suite for the code you change. Do not claim physical Android verification unless the procedure was performed on a device. Keep optional integration assets local and preserve authentication, CSRF, host validation, LAN and filesystem protections.

## Attribution and licenses

The root [LICENSE](LICENSE) is Apache License 2.0 and preserves original Crosstalk Solutions LLC copyright. Keep applicable copyright, license and attribution notices when copying or modifying upstream code. Bundled components and content may have separate terms; retain their notices and check those terms before redistributing.

The upstream [Code of Conduct](https://github.com/Crosstalk-Solutions/project-nomad/blob/main/CODE_OF_CONDUCT.md) is a useful community reference. Operation OFFGRID accepts contributions through its own repository and is not an official upstream project.

Use a clear commit subject, such as `feat(storage): show volume access state` or `docs: update offline setup guide`. Pull requests should summarize behavior changes, focused verification and any remaining limitations.
