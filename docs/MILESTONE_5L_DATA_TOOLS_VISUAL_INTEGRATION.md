# Milestone 5L — Data Tools Visual Integration

## Result

The existing CyberChef 11.7.0 workspace now follows the OFFGRID light and dark themes. Operations, Recipe, Input and Output retain their native controls and processing behavior. This completes the consolidated 5L visual milestone, including the work previously proposed for 5L.1–5L.3.

## Implementation

The CyberChef entry response adds two local stylesheets and a small local theme script. The shared semantic tokens live in `admin/public/branding/offgrid-tokens.css` and are also bundled into the first-party application CSS. The scoped CyberChef stylesheet maps upstream theme variables to those tokens and adjusts controls, focus states, dialogs, editors and scrollbars. On narrow screens the existing panes stack and the page scrolls vertically. The entry response adds a viewport declaration when one is absent.

The script reads the existing `nomad:theme` preference and listens for storage changes and page visibility. It changes the document theme in place without reloading the workspace. The installed distribution, processing engine, release checksum, installation management and CSP remain unchanged. No dependency, service, external asset or user-input endpoint was added. Native CyberChef operation colors, custom syntax highlighting and some upstream control styling remain where preserving meaning or upstream behavior is preferable.

The original production CSS import was removed by the bundler. The corrected relative import was verified to include light and dark semantic tokens in the built application stylesheet.

## Screenshots

Desktop Chrome, deployed CyberChef workspace, with an empty disposable session.

![OFFGRID dark CyberChef](images/milestone-5l/dark.png)

![OFFGRID light CyberChef](images/milestone-5l/light.png)

## Verification

- TypeScript and production build passed on macOS. The focused Japa theme-response test passed, including preservation of upstream scripts and avoiding duplicate viewport declarations.
- Desktop Chrome verified Base64 encode/decode, JSON Beautify, SHA-256 with the 256-bit size selected, and recipe removal. Changing the OFFGRID theme in a second tab preserved input, recipe and result. Observed HTTP requests stayed on the local N.O.M.A.D. origin.
- A 390px emulated viewport exposed the upstream scaled desktop layout. After the correction, the workspace measured 390px wide with stacked panes and a visible, non-overlapping navigation banner.
- The Moto deployment used checksummed releases, existing Android dependencies and rollback backups. The final deployed application revision is `b1de67b184a3362393a1e8cc3ce91964af4909b5`. Health and SQLite integrity passed.
- On the physical Moto, Chrome loaded a fresh localhost page with its cache disabled and service workers bypassed. Wi-Fi was disabled, mobile data disable was requested through Android's supported shell control, and Android reported no active default network. Base64, JSON formatting, SHA-256 and recipe removal passed with only localhost HTTP requests. The legacy global mobile-data setting remained 1 during the test, so the absence of an active network was the connectivity confirmation. Wi-Fi and mobile data were restored, airplane mode remained off, and an active network returned.

## Revisions and limits

Initial theme implementation `5b0a2e2`, narrow-screen corrections `c5c071c` and `e8c7714`, production token bundling correction `b1de67b`. The physical offline check preceded the final first-party CSS bundling correction, which does not change CyberChef assets or processing. The final deployment passed health and SQLite checks. No comprehensive mobile redesign or upstream bundle patch is maintained. Recheck the upstream theme variables and narrow-screen selectors if the pinned CyberChef release changes.
