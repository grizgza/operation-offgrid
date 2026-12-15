# Milestone 5H.1B — Isolated Kolibri embedding

## Outcome

The disposable prototype ran Kolibri 0.19.5 natively in Termux on the Moto G Power. Android Chrome used loopback and Mac Chrome used LAN HTTP. Both could navigate the embedded workspace. Real video, PDF, exercise and HTML5 content worked, including local playback with device networking disabled. No production integration was made.

**Recommendation:** Proceed with an implementation design and security review of the three-origin approach. The prototype demonstrates feasibility. Its passwordless-LAN gateway is unsuitable for production authentication, and port separation alone cannot isolate cookies. Resolve those issues before shipping an embedded service.

## Architecture and listeners

The test used these ports on the same device. Addresses are selected at runtime and are never stored as a fixed LAN IP.

| Listener | Binding | Purpose |
| --- | --- | --- |
| 18770 | Loopback and, only with existing explicitly confirmed passwordless LAN settings, the active LAN interface | Disposable OFFGRID workspace preview |
| 18771 | Same restricted gateway policy | Kolibri application origin, under `/kolibri/` |
| 18772 | Same restricted gateway policy | Interactive ZIP content origin, under `/zip-lab/` |
| 18765 | `127.0.0.2` only | Kolibri application backend |
| 18772 backend | `127.0.0.2` only | Kolibri ZIP backend, separate from the gateway's interface addresses |

The gateway validates the requested host and port and the client address. It rechecks the existing LAN configuration and refuses LAN requests if that configuration no longer explicitly allows passwordless access. It does not implement OFFGRID login. A production gateway must authorize each request and WebSocket where applicable against OFFGRID's actual access policy, including learner and administrator operations, downloads and logout. Avoid exposing either backend directly to LAN clients.

The preview uses the existing ServicePageHeader and ServiceWorkspace components, with an education icon, Settings shortcut, fullscreen control and embedded frame. On Mac, fullscreen entry and exit retained the same iframe element and lesson. Android rendered the responsive workspace and a real lesson. Fullscreen support depends on the browser and its embedding policy.

## Framing and security

The unmodified Kolibri HTML response in 5H.1A used X-Frame-Options DENY. SAMEORIGIN cannot authorize the separate application origin. The test gateway removes X-Frame-Options from HTML responses only and adds a restrictive CSP frame-ancestors directive containing the exact preview origin. ZIP HTML allows the exact preview and Kolibri origins as ancestors. Existing upstream CSP headers remain in place. The preview has a restricted frame-src policy. This is an instance-specific proxy response policy, not a change to OFFGRID's global protections. The iframe sandbox permits scripts, same-origin behavior, forms, downloads, modals and popups for the trusted Kolibri application. Kolibri's own sandbox isolates interactive content.

The following checks used disposable accounts and a dummy privileged endpoint, with no real OFFGRID credentials sent to the test applications.

| Check | Observed result |
| --- | --- |
| Parent DOM, localStorage, sessionStorage | Kolibri frame access raised SecurityError. |
| Privileged response | A credentialed cross-origin fetch to the dummy parent endpoint failed with TypeError. Parent CSP/CORS prevented access. This is not a test of every production API. |
| Authentication | Admin setup, sign-in, sign-out and learner creation worked on Mac. Learner sign-in worked on both browsers. |
| Cookies | Browser metadata showed `kolibri` HttpOnly, SameSite=Lax, Path=/kolibri/ and `kolibri_csrftoken` SameSite=Lax, Path=/kolibri/. The dummy parent session was HttpOnly, SameSite=Lax, Path=/. Values were not collected. |
| Cookie forwarding | The gateway forwards only the two named Kolibri cookies, scopes their response paths to /kolibri/, drops other Set-Cookie headers and strips all cookies and authorization from ZIP requests. |
| CSRF and hosts | Invalid Host and foreign Origin writes returned 403. An authenticated DELETE without CSRF returned 403. The gateway requires the exact matching Origin on writes. |
| ZIP isolation | Real HTML5 content loaded on the third origin. Access to the parent and top documents raised SecurityError; the ZIP request carried no forwarded cookies. |

Cookies are scoped by host and path, not port. A browser can send root-path cookies to another port on the same host, and scripts on that host may be able to read non-HttpOnly cookies. Filtering at the gateway protects the backend from receiving unrelated cookies but cannot make a shared hostname a cookie security boundary. The dummy HttpOnly cookie was not readable through document.cookie. A hostile service on the same hostname remains a trust concern. Prefer distinct hostnames with host-only cookies and appropriate TLS where feasible. For LAN HTTP, evaluate the actual DNS, cookie, CSRF and credential threat model before enabling authenticated integration. Test password-protected LAN access, user separation, logout invalidation and administrator authorization against the real OFFGRID gateway before release. The prototype intentionally fails closed for authenticated LAN access.

## Content and storage

The official Studio channel ID `95a52b386f2c485cb97dd60901674a98` imported successfully using Kolibri's disk import commands. Its displayed title was Kolibri QA Channel. Only four selected resources were imported. The preparation script checks the published metadata's CC BY license and named owner, file size and upstream MD5 before building the sample. The manifest records attribution. The imported media reside in the disposable SD directory through KOLIBRI_CONTENT_DIR, with application databases and accounts in the disposable internal home.

- **Atomic Interactions - Chapter 2**, PhET, played in Chrome. The actual MP4 returned HTTP 206 for a byte-range request.
- **Flour and Water - Reading**, Learning Equality, rendered as a PDF.
- **Warm and Cold Fronts - Practice**, Learning Equality, accepted answers. Three correct answers completed the exercise and earned 500 points. Completion remained after a Kolibri restart.
- **Document with links**, Learning Equality, loaded in the separate ZIP sandbox.

The earlier 403/404 results from 5H.1 could not be reproduced using the supported Studio database and content paths. The successful request used the first and second individual characters of the file hash as directory names. A two-character directory form returned 404. The earlier 403's cause remains unconfirmed. No access restrictions were bypassed.

The content was served from the SD test directory without an additional internal media copy after import. The transfer staging area held a separate bounded sample during the assessment and was removed. Production should use centralized storage assignments, check availability and space, and keep account and progress databases internal. Confirm supported Android app-specific SD access and avoid silently redirecting writes when a card is unavailable.

## Offline and theme results

With airplane mode enabled, Wi-Fi off and Chrome cache disabled for reload, Android loaded the local workspace. Foreground Chrome played the video with time advancing from 7.6 to 10.8 seconds. The PDF, exercise and ZIP lesson also loaded while disconnected. Network settings were restored to airplane mode off, Wi-Fi on and mobile data enabled. Browser caching was disabled for the reload, not every subsequent request. This was a representative offline test, not an exhaustive audit of all channels.

The theme bridge accepts only the two-field `offgrid:theme` message with a light or dark value from the exact parent origin and parent window. The parent checks the child origin, window and ready message. No credentials are included. Initial theme is sent on load and on the ready handshake. Switching themes changed the child palette without reloading the lesson on Mac and Android. The CSS prototype uses OFFGRID palette values and the existing pinned theme plugin. It covers selected Kolibri surfaces and preserves the white Perseus exercise canvas. It does not call KDS's live token setters or establish complete theme coverage. Video, PDF and ZIP content retain their own styling. Review contrast, menus, admin pages and additional content renderers before production.

### Screenshots

Mac Chrome over LAN, exercise in [light](images/5h1b/mac-light.png) and [dark](images/5h1b/mac-dark.png).

Android Chrome on loopback, video in [light](images/5h1b/android-video-light.png) and [dark](images/5h1b/android-video-dark.png).

## Resource use

The installed venv occupied 374,629 KiB. The isolated internal data directory occupied 3,962 KiB, and the SD content directory occupied 7,936 KiB, including generated content and support files. At the measurement point the main Kolibri process reported approximately 126,160 KiB RSS and 126,336 KiB high-water RSS. The gateway reported 24,144 KiB RSS and 24,540 KiB high-water RSS. These are per-process readings, not total device memory or peak browser memory. Playback started within the interactive test window; no controlled startup-time or throughput benchmark was performed.

## Production design and limitations

Use the existing section shell and service-card registry. Keep the Kolibri app and educational ZIP origins separate from OFFGRID and from each other. Prefer dedicated hostnames with independent cookies where deployment allows. Use narrowly scoped frame-src and frame-ancestors rules, preserve upstream CSP and never serve untrusted ZIP HTML on a privileged application origin. Keep the backend loopback-only. Provide an explicit offline error when storage or the service is unavailable. Use the existing storage registry for content and keep Kolibri's database and credentials internal.

Use a reviewed streaming proxy that preserves range responses, validates hosts and origins, filters cookies and redirects, and integrates OFFGRID authentication without breaking Kolibri's own session and CSRF checks. Handle content downloads, administrator operations and logout explicitly. The prototype buffers HTML and request bodies and is not a hardened production proxy. Password-protected LAN, cross-user authorization, cookie collision handling and browser-specific cookie policies need additional verification. Test content isolation and CSP on each Kolibri upgrade. The prefix option is documented as lightly tested upstream.

The [pinned options](https://github.com/learningequality/kolibri/blob/v0.19.5/kolibri/utils/options.py) describe URL_PATH_PREFIX and ZIP_CONTENT_ORIGIN, ZIP_CONTENT_PORT and ZIP_CONTENT_URL_PATH_PREFIX. The [Kolibri release](https://github.com/learningequality/kolibri/tree/v0.19.5) and [license](https://github.com/learningequality/kolibri/blob/v0.19.5/LICENSE) apply to the application. Retain MIT notices and audit dependency notices when redistributing. Each educational resource has its own license and attribution requirements. Preserve those notices and check rights before distributing channels.

Reusable scripts and setup instructions are in [the assessment harness](assessment/kolibri-isolated-poc/README.md). The test home, SD content, accounts, gateway and backend processes, transferred files and ADB forward were removed. Original OFFGRID code, services, content and storage assignments were left unchanged. No Easy Setup integration was started.
