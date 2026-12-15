# Milestone 5H.1 — Native Kolibri compatibility assessment

Assessment completed 2026-12-15 from application revision `a6a39b4`. The File Manager sorting correction remains intact. This work adds documentation, screenshots and an isolated example hook only. No production Kolibri service, branding or Easy Setup behavior was changed.

## Recommendation

Kolibri 0.19.5 is a viable **prototype** for native Termux on this Moto. Its wheel installed and its server started with Python 3.14.10 on ARM64. This is not an upstream-supported Termux distribution or a production acceptance result. The public channel import failed, so lesson rendering, exercise submission and progress persistence still need verification before adoption. Use the existing Kolibri interface and account model if a later milestone proceeds.

The preferred visual approach is the release's supported `ThemeHook` plugin for branding and color tokens, plus a narrowly scoped, version-pinned stylesheet for gaps. The prototype verified the hook on the phone. Full runtime synchronization with OFFGRID was not demonstrated. Avoid maintaining a fork unless a verified requirement cannot be met through supported hooks.

## Versions and alternatives

- Current inherited seed: `treehouses/kolibri:0.12.8`, Docker port 8300 → 8080 and a container volume at `/root/.kolibri`. It has no native Termux installation or lifecycle adapter. The old image is not the assessed package.
- Selected release: [PyPI Kolibri 0.19.5](https://pypi.org/project/kolibri/0.19.5/), released July 14, 2026. Its declared Python range is `>=3.6,<3.15`. The [release source](https://github.com/learningequality/kolibri/tree/v0.19.5) pins KDS 5.7.0 and Vue 2.7.16 in its [lockfile](https://github.com/learningequality/kolibri/blob/v0.19.5/pnpm-lock.yaml). The universal wheel bundles dependencies and prebuilt frontend assets; `Requires-Dist` was absent and `pip check` passed in the isolated environment.
- The [official Android app](https://kolibri.readthedocs.io/en/latest/install/android.html) supports Android 8+ and has different device modes. It is a separate app and does not provide a managed Termux process. Desktop installers and the upstream standalone Python packaging are not a supported Termux installation path. The official wheel was the only installation tested. No Docker, root, proot, Python replacement or system package upgrade was used.

## Physical results

Moto G Power (2026), Android 16 / SDK 36, `aarch64`, Termux Python 3.14.10, SQLite 3.54.1. A fresh venv and separate internal `KOLIBRI_HOME` were used. The first uninitialized start failed with `OperationalError: no such table: jobs`. Running `kolibri manage migrate --noinput` in the disposable home initialized it. Subsequent starts returned HTTP 200 and served the setup/sign-in interface. Both HTTP and ZIP-content ports were logged as bound to `127.0.0.1` (18765 and 18766). The CLI logged `Unknown distro type 'Android'` even on successful starts. This is a compatibility warning to investigate before supporting lifecycle automation.

| Check | Result |
| --- | --- |
| Installation | Official wheel 103,738,893 bytes; isolated venv approximately 366 MiB, initial data approximately 2.7 MiB before content. No system packages changed. |
| Warm startup | 3.69 s from process launch to HTTP 200 after initialization. One sample, not a benchmark. |
| Memory | Approximately 109,116 KiB summed process RSS at idle, one observed process. Separate active/lesson RSS was not measured. Browser memory is excluded. |
| Setup and accounts | Android Chrome completed the personal setup wizard with a disposable administrator. A disposable facility and learner were created through the Django management shell and the learner row remained after restart. This does not establish learner progress persistence. |
| Browser | Android Chrome rendered setup and the local interface. Mac Chrome rendered sign-in through a USB loopback forward. Direct LAN HTTP and a protected OFFGRID gateway were not tested because the test listener was deliberately loopback-only. |
| Offline | With airplane mode enabled and Wi-Fi off, Chrome reloaded the local interface and showed its offline empty-library state. No installed lesson was available to test offline. Original airplane mode 0, Wi-Fi 1 and mobile-data setting 1 were restored. |
| Content import | Official Studio channel lookup returned HTTP 403 from the device and Mac. A size-limited import of a public catalog channel returned HTTP 404. No large collection was downloaded. Lesson playback, interactive exercise completion and saved progress remain unverified. |
| SD | The mounted card was readable and writable to Termux. A disposable app-specific SD directory passed write/read. A second isolated home started with `KOLIBRI_CONTENT_DIR` on that card and returned HTTP 200; its application SQLite files remained under the internal home. The empty content directory and all test files were removed. Actual channel import to SD and removal/reinsertion were not tested. |

The card reported 495,178,350,592 bytes total and 56,585,355,264 bytes available at test time. Android scoped storage still applies. The tested location was the Termux app-specific directory under the mounted card, not arbitrary access to other apps' directories. No user content or assignments were moved.

## Theme compatibility

The [pinned theme hook](https://github.com/learningequality/kolibri/blob/v0.19.5/kolibri/core/theme_hook.py) permits one registered theme. The [default plugin](https://github.com/learningequality/kolibri/blob/v0.19.5/kolibri/plugins/default_theme/kolibri_plugin.py) supplies logos and sign-in configuration. The [release initialization](https://github.com/learningequality/kolibri/blob/v0.19.5/packages/kolibri/styles/internal/initializeTheme.js) reads plugin data, calls `setBrandColors` and `setTokenMapping`, sets theme configuration and generates global styles. KThemePlugin is a Vue plugin, separate from the Python hook.

The [current KDS documentation](https://design-system.learningequality.org/installation/) describes CSS variables in newer releases. Inspection of the published KDS 5.7.0 `lib/styles/theme.js`, `colorsDefault.js` and `generateGlobalStyles.js` found reactive JavaScript token objects and Aphrodite-generated styles. The global body background uses the grey palette. Do not assume the newer `--tokens-*`, `--brand-*` or `--palette-*` variables exist in this distribution.

| Component | Confirmed behavior and limits |
| --- | --- |
| Colors and controls | A disposable Python theme hook supplied primary/secondary scales and token mappings from the OFFGRID palette. Buttons, cards, navigation and text partly responded. The dark body background and raised action contrast required supplemental CSS in a DevTools experiment. Audit all states before shipping. |
| Navigation and branding | `appBar`, `sideNav`, `signIn`, and `logos` are present in the [0.19.5 theme schema](https://github.com/learningequality/kolibri/blob/v0.19.5/packages/kolibri/styles/internal/themeSpec.js). The actual OFFGRID icon appeared in Android Chrome. Preserve Kolibri labels, navigation and attribution. Favicon behavior across browsers was not verified. |
| Typography | Native theme schema does not expose a general font family. The preview CSS used Inter with system fallbacks. A bundled font and consistent coverage would need a tested stylesheet/build extension. |
| Light/dark | Both native startup palettes were tested. The dark hook alone left a light page background with pale text. The preview CSS corrected the background and raised button contrast. Theme selection used a process environment variable and restart, not a live browser toggle. |
| Runtime sync | KDS setters are callable in the initialized Vue application, but the Python hook initializes a theme at startup. OFFGRID's `ui.theme` does not automatically propagate. A pinned frontend integration would need an explicit, validated theme update and style regeneration path. Never restart a shared service on each browser theme change. |
| Content | Kolibri controls the shell and its own renderers. Videos, PDFs, EPUB-like documents, HTML5 packages and third-party interactive content can have independent styling or isolated origins. Do not inject styles into learning content. Actual lesson and exercise rendering could not be tested in this run. |

### Visual proof of concept

The [example hook](assessment/kolibri-theme-poc/kolibri_plugin.py) was installed only in the disposable venv using a local wheel. It disabled the default theme in that test home and enabled the example. The [light CSS](assessment/kolibri-theme-poc/light-preview.css) and [dark CSS](assessment/kolibri-theme-poc/dark-preview.css) were applied through Chrome DevTools to inspect a possible correction. They were never installed in production. The CSS is a preview, not a production-ready global override. The browser used local assets and system font fallback.

![Android Chrome light theme with test CSS](images/5h1/kolibri-light.png)

![Android Chrome dark theme with test CSS](images/5h1/kolibri-dark.png)

A separate loopback-only Mac Chrome preview rendered the actual OFFGRID `ServicePageHeader` and `ServiceWorkspace` components. It shows a launch action for a top-level Kolibri workspace. It does not embed the live Kolibri page.

![OFFGRID section preview in light mode](images/5h1/section-light.png)

![OFFGRID section preview in dark mode](images/5h1/section-dark.png)

The running Kolibri response sent `X-Frame-Options: DENY` and a CSP restricting scripts to self/blob. A normal iframe is therefore blocked even if proxied to the same origin. The preview deliberately uses a top-level launch. No security headers were relaxed. A gateway must preserve Kolibri authentication, CSRF handling, host validation, cookie scope, asset routing and the distinct ZIP-content origin. Cross-origin cookies and content sandbox behavior require further testing. Never make privileged OFFGRID APIs accessible to educational content.

## Proposed integration

1. Offer an optional, checksum-verified pinned wheel in Settings → Apps with a private venv and internal application home. Record version, installation state and actionable failures. Use an isolated managed process with explicit loopback binding and unique HTTP/ZIP ports. Validate health before marking it available.
2. Keep database, accounts, settings and job state internal. Configure the large content directory through `KOLIBRI_CONTENT_DIR` using the central storage resolver. Preserve assignments on disconnect and fail closed. The content directory includes channel databases as well as files; confirm backup and recovery boundaries. For existing content, upstream documents the `content movedirectory` command. Validate it against a backup and never silently move data.
3. Register the Education Platform card through the shared card registry and ordering system. Use the shared section header and workspace with a top-level launch initially. Provide lifecycle and health controls in Settings. A protected gateway needs a dedicated security review and native authentication/CSRF tests before LAN use. Do not remove frame protections to force an iframe.
4. Keep Kolibri's channel import, export, learner, coach, assessment and progress workflows. Surface available space and import progress without implementing a second learning platform. Distinguish optional network downloads from offline imports. Verify one real small channel and exercise before acceptance.
5. Package the theme hook separately, pinned to 0.19.5 and tested against the release schema. Derive colors and local assets from [OFFGRID tokens](../admin/public/branding/offgrid-tokens.css) and the [brand guide](OPERATION_OFFGRID_BRAND_GUIDE.md). Start with supported fields. Assess a supported plugin asset hook or a version-pinned build step for additional CSS, local fonts and live theme updates. Frontend compilation was unnecessary for the hook; no general-purpose CSS/JS injection or complete runtime sync was proven. Any frontend change needs a reproducible build and upgrade checks.

## Security, licensing and maintenance

Kolibri and KDS identify their licenses as MIT. Retain their license and copyright notices and audit the vendored dependency notices when redistributing the wheel. Educational content has its own per-channel and per-resource licenses and attribution requirements. Do not assume all catalog content may be redistributed. Preserve source attribution and respect content access restrictions.

Treat imported content as untrusted. Retain Kolibri's content isolation, CSP and host checks, restrict access to authorized storage paths, and constrain import sources and disk usage. Keep the ZIP-content origin separate from privileged OFFGRID APIs. Back up the internal database and content metadata consistently; exercise migrations on a copy before upgrades. Do not expose a raw loopback service to LAN clients.

Estimated follow-on effort is medium to high. Allow roughly 3–5 engineering days for packaging/lifecycle and storage, 2–4 for the protected launch and settings/card UI, 2–5 for theme and browser testing, and 2–4 for content import, learner, backup and security verification. Live theme synchronization or gateway compatibility may add time. Reassess after the channel endpoint and Android process-lifecycle constraints are resolved.

See the [read-only Easy Setup audit](EASY_SETUP_COMPATIBILITY_AUDIT.md). Production integration and physical SD disconnect/reboot testing remain deferred. The disposable venv, data, test accounts, SD directory, scripts, browser tabs and ADB forwards were removed. No production settings or files were changed.

## Follow-up embedding assessment

See [Milestone 5H.1A](MILESTONE_5H1A_KOLIBRI_EMBEDDING.md) for the physical same-origin proxy tests, security findings and screenshots.
