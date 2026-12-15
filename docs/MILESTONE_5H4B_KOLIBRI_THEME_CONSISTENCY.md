# Milestone 5H.4B — Kolibri theme consistency

## Scope and cause

The correction targets the supplemental OFFGRID styling for Kolibri 0.19.5. Kolibri's KDS theme hook supplies brand colors and semantic tokens at startup. The existing validated gateway bridge switches the OFFGRID theme in the browser without restarting Kolibri. KDS also emits inline surface and text colors, and legacy components have their own scoped styles. Those values do not all change when the bridge changes the theme.

In the rendered fixture, channel cards had an inline cream background, while the supplemental rules supplied dark-mode text. The channel header had its own inline cream surface. The immersive toolbar's navigation link retained a black active background. Thumbnail wrappers and the legacy dialog also retained startup colors. AuthBase rendered its logo without a suitable size constraint, and the legacy textbox label painted its own light background.

## Correction

The supplemental stylesheet pairs page, card, elevated, text, muted, border and action colors for the affected application components. Channel and folder placeholders use a theme-aware backing while real thumbnail images remain intact. AuthBase's logo is centered at 64 × 64 CSS pixels with containment. Its prominent product heading is updated to Education Platform by the existing bridge, while the facility heading and Kolibri attribution remain unchanged. The bridge still validates both the parent origin and window source.

The rules cover shared KDS cards, legacy auth fields and dialogs, navigation and the channel header. They do not recolor educational video, PDF, or Perseus exercise content. The pinned wheel, three-origin gateway, cookie and frame protections, storage, accounts and service lifecycle are unchanged.

## Verification

The visual fixture used a separate database, disposable administrator and a small licensed Kolibri QA content sample on the Moto. Mac Chrome accessed it over LAN HTTP. No production learner account or content was changed. The fixture and its listeners were removed afterward.

| View | Light | Dark | Scope and limitations |
| --- | --- | --- | --- |
| Sign-in and password entry | Mac and Moto | Mac and Moto | Sign-in rendered; password step exercised in both browsers. Logo measured 64 × 64. |
| Account creation, initial setup, facility selection | Shared AuthBase source reviewed | Shared AuthBase source reviewed | Initial setup exercised to create the fixture account before correction. Full post-change workflows were not repeated. |
| Learner Home, Library, Bookmarks | Route sampled | Route sampled | Actual rendered fixture routes; Library and Explore inspected visually. |
| Explore Libraries, channel details, folder navigation | Mac and Moto | Mac and Moto | Explore checked in both browsers; channel header and nested navigation checked on Mac. Remote catalog metadata is available in the pinned fixture. |
| Video, PDF/document, exercise lessons | Route sampled | Route sampled | Sample lesson routes loaded. Native player/document/exercise palettes remain controlled by their renderers. Full playback and answer submission were outside this visual check. |
| Device channels, facilities, permissions, info and settings | Route sampled | Route sampled | Rendered navigation and headings checked. Import/download dialogs were not exercised. |
| Facility classes, users, settings and data | Route sampled | Route sampled | Empty fixture facility; populated administration workflows remain unverified. |
| Coach home, courses, lessons, quizzes, learners and groups | Route sampled | Route sampled | No populated classroom in the fixture. Detailed progress and assessment workflows remain unverified. |
| Profile, dialogs and loading/empty states | Route sampled | Route sampled | Welcome dialog and empty states inspected. Other confirmation and error dialogs remain unverified. |

Chrome viewport checks at 360, 390, 844 landscape, 768 and 1280 pixels measured the sign-in frame without horizontal document overflow and a 64 × 64 logo. The physical Moto was checked in portrait. These checks do not establish every responsive state of every Kolibri route. Theme changes were applied through the validated message path and through the OFFGRID toggle without reloading the iframe.

The focused Node tests cover theme message validation, heading scope, logo and surface rules, and WCAG AA contrast for the defined text, muted and action token pairs. Typecheck and the production build passed. Content-specific colors, embedded HTML5 activities and third-party rendering surfaces remain controlled by their respective content renderers. The route sampling is not a full WCAG conformance audit.

### Screenshots

- Sign-in before [light](images/5h4b/before-login-light.png) / [dark](images/5h4b/before-login-dark.png), after [light](images/5h4b/after-login-light.png) / [dark](images/5h4b/after-login-dark.png)
- Explore before [light](images/5h4b/before-explore-light.png) / [dark](images/5h4b/before-explore-dark.png), after [light](images/5h4b/after-explore-light.png) / [dark](images/5h4b/after-explore-dark.png)
- Channel header [before dark](images/5h4b/before-channel-dark.png) / [after dark](images/5h4b/after-channel-dark.png)
- Physical Moto Chrome [sign-in](images/5h4b/android-login-dark.png), Explore [light](images/5h4b/android-explore-light.png) / [dark](images/5h4b/android-explore-dark.png)

## Physical deployment

Deployed application revision `8eb0427` to the Moto using the checksum-verified Termux build and rollback procedure. The deployment reported `DEPLOY_PASS=8eb0427`, HTTP 200 health and SQLite `integrity_check=ok`. LAN health also returned 200, and Android Chrome displayed the deployed sign-in screen over LAN. The previous release was retained as the rollback source.

One existing browser profile on `127.0.0.1` showed a gateway rejection. Cookie-name/path inspection found both root-path and scoped `kolibri` cookies. The gateway rejects duplicate session cookies. The LAN sign-in screen worked. No browser cookies were removed and the gateway policy was left unchanged. Production learner sign-in was not attempted with the user's credentials.
