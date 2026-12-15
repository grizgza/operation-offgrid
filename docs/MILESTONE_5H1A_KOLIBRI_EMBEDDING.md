# Milestone 5H.1A — Kolibri embedding assessment

## Outcome

Kolibri 0.19.5 can render under `/kolibri/` inside the OFFGRID section template on the Moto and Mac Chrome. The unchanged release sends `X-Frame-Options: DENY`, which blocks even same-origin framing. A disposable, instance-specific Django setting of `X_FRAME_OPTIONS = "SAMEORIGIN"` allowed framing while retaining cross-origin frame protection. The release's documented path prefix works for the flows tested, although upstream describes it as lightly tested.

**Recommendation:** Do not expose privileged OFFGRID APIs and Kolibri's application JavaScript on one origin without an explicit security review. The test frame could read its parent's DOM and localStorage and fetch the parent successfully. A path prefix does not isolate origins. The production OFFGRID session cookie is scoped to `/`, so a same-origin gateway would also receive it. HttpOnly prevents reading its value in JavaScript, but does not prevent authenticated same-origin requests. CSRF protection remains necessary and cannot defend against same-origin script execution.

Prefer investigating an isolated Kolibri origin embedded in the existing section, with narrowly approved frame ancestors, separate cookie scope and explicit host/CSRF rules. This alternative was not verified in this assessment. Until it passes security and browser testing, retain a top-level isolated workspace as the safe fallback. No production integration was made.

## Test setup and headers

The Moto ran a disposable Python 3.14.10 venv, pinned Kolibri 0.19.5, a separate internal home and the existing OFFGRID theme prototype. Kolibri listened only on `127.0.0.1:18765` and its ZIP server on `127.0.0.1:18766`. A temporary, restricted proxy exposed the preview and `/kolibri/` on port 18767 to the phone and the Mac, with a distinct content origin on port 18768. It forwarded response security headers unchanged. It restricted hosts and client addresses, required a matching Origin for writes, and streamed responses. This was a test harness, not a production gateway.

The pinned [options source](https://github.com/learningequality/kolibri/blob/v0.19.5/kolibri/utils/options.py) defines `URL_PATH_PREFIX`, `ZIP_CONTENT_ORIGIN`, `ZIP_CONTENT_PORT`, and `ZIP_CONTENT_URL_PATH_PREFIX`. The corresponding environment variables used were `KOLIBRI_URL_PATH_PREFIX=/kolibri/`, `KOLIBRI_ZIP_CONTENT_ORIGIN` with the separate HTTP origin, and `KOLIBRI_ZIP_CONTENT_URL_PATH_PREFIX=/zip-lab/`. The CLI set the two loopback ports. A numeric origin value caused a 500 in this test, so the explicit origin was used.

The original response contained XFO `DENY` and a CSP restricting scripts to self/blob, with no observed `frame-ancestors` directive. The preview allowed `frame-src 'self'`; Chrome still blocked the frame. The OFFGRID parent's own XFO controls who may frame OFFGRID, not which child it may load. The test used a temporary Django settings module importing the pinned Kolibri base settings and setting XFO to `SAMEORIGIN`. This is an instance-specific override, not a documented Kolibri environment option. No global OFFGRID or upstream security headers were changed.

## Observed behavior

| Area | Result |
| --- | --- |
| Prefix and assets | `/kolibri/` redirected to prefixed setup/sign-in routes. Local JS, CSS, images and API navigation loaded in the frame on Mac Chrome over LAN HTTP and Android Chrome over loopback. No broad compatibility claim for all routes. |
| Accounts | Created a disposable full-device facility and administrator through the frame. Admin sign-in, sign-out, sign-in again, facility user creation and learner sign-in worked. Learner saw the Learn workspace. No lesson progress was available to test. |
| Security checks | Invalid proxy Host, foreign Origin POST and same-origin POST without CSRF each returned 403. One transient session POST returned 400 during testing; subsequent sign-ins succeeded. These checks cover the test harness and Kolibri, not the production OFFGRID gateway. |
| Cookies | Browser metadata showed `kolibri` (HttpOnly) and `kolibri_csrftoken` scoped to `/kolibri/`, and `visitor_id` scoped to `/`. Cookie values were not collected. Cookies do not isolate by port. A production proxy must filter OFFGRID cookies and authorization headers and account for root-scoped cookies and name collisions. |
| Range and content | A range request for a real local Kolibri JS asset returned 206 with the requested 32 bytes. The separate ZIP endpoint was reachable and rejected an unknown path with 404. No channel was installed, so video streaming, real ZIP execution, content download and lesson progress remain unverified. |
| Workspace | The disposable preview used the existing ServicePageHeader and ServiceWorkspace. Fullscreen entered and exited with the same iframe element and route retained. The Settings shortcut points to the existing Settings → Apps page. Android Chrome rendered the responsive section; Mac Chrome rendered the desktop workspace. |
| Theme | The existing prototype supplied OFFGRID logo and colors in light and dark startup modes. Toggling the preview theme preserved the iframe route but did not change the child palette. Dark startup left the Kolibri page background light, as shown below. The existing supplemental CSS remains a diagnostic experiment. Live synchronization and contrast require a version-pinned implementation and testing. |
| Offline | With airplane mode on and Wi-Fi off, Android Chrome reloaded the local preview and sign-in page with browser cache disabled for the test session. Network settings were restored. This verifies local shell/assets, not offline lessons. The explicit LAN ZIP origin used in the LAN test would be unreachable with Wi-Fi disabled; an on-device deployment needs a usable separate local origin. |

## Screenshots

Mac Chrome, embedded light startup palette and light OFFGRID shell.

![Light embedded workspace](images/5h1a/embedded-light.png)

Mac Chrome, embedded dark startup palette. The light background behind the dark cards illustrates the remaining theme gap.

![Dark embedded workspace](images/5h1a/embedded-dark.png)

Android Chrome, responsive setup in the light preview.

![Android setup](images/5h1a/android-setup.png)

## Educational content isolation

Upstream strongly recommends a separate origin for ZIP content. `ZIP_CONTENT_ORIGIN` can specify a full origin or a replacement port, and the ZIP path prefix controls the alternate endpoint. A separate port creates a browser origin but does not isolate cookies by itself. The test proxy served the ZIP path only on its alternate port and stripped cookies and Set-Cookie there. The invalid-path test does not prove interactive content isolation. Do not route educational HTML5 packages through the OFFGRID origin. Videos, PDFs and interactive packages may retain their own styling.

For an isolated embedded design, use a dedicated hostname where feasible, narrowly scoped cookies, explicit frame-ancestor allowlists and a narrowly scoped parent frame-src policy. Kolibri's default DENY prevents framing, and SAMEORIGIN alone prevents cross-origin framing. A supported, targeted CSP frame-ancestors configuration or reviewed instance-specific response policy would need testing alongside XFO in both browsers. Never globally disable frame protections. Keep ZIP content on a further isolated origin and validate its sandbox, redirects, download headers and range behavior using real lessons.

## Next steps and limitations

Obtain a small licensed offline channel through a supported import path, then verify learner lessons, exercise submission, saved progress, video seeking, HTML5 ZIP sandboxing and content downloads. The earlier public import attempt failed with HTTP 403/404. Test logout and session isolation against a production-like OFFGRID gateway, including cross-user and CSRF cases, and test both browser themes without remounting the lesson. Validate prefix behavior and plugin/theme changes on every pinned upgrade. No production service, user content, account or storage assignment was changed.

An isolated-origin embedded implementation is a medium-to-high effort follow-up, in addition to the packaging and lifecycle work in the [5H.1 assessment](MILESTONE_5H1_KOLIBRI_COMPATIBILITY.md). Budget several days for gateway and cookie isolation, browser/security testing and theme synchronization after the content tests succeed.
