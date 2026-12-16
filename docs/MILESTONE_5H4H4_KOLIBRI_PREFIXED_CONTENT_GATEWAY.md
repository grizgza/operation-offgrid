# 5H.4H.4 — Kolibri prefixed content gateway

## Diagnosis on the Moto G Power

OFFGRID 514b3ca first admitted checksum-addressed GET and HEAD requests under `/kolibri/content/storage/` on the isolated education gateway. Before that change the path filter rejected them with 403 before browser provenance checks. That release passed nine policy tests, production build, HTTP 200 health and OFFGRID SQLite integrity. Mac Chrome still showed a blank My Juffrou reader. The H5P initialization exception reported an XHR 404. The JavaScript filename in the stack identified the caller. The earlier report that this script itself returned 404 was incorrect.

The live beta1 process used `KOLIBRI_URL_PATH_PREFIX=/kolibri/`, empty `KOLIBRI_ZIP_CONTENT_ORIGIN`, `KOLIBRI_ZIP_CONTENT_PORT=39252`, and `KOLIBRI_ZIP_CONTENT_URL_PATH_PREFIX=/zip-lab/`. The latter is the ZIP prefix setting used by the launcher. The browser embeds the application on 39251 under OFFGRID on 8080. The nested sandbox and H5P frame use 39252. The observed package URL resolves on that frame origin with the application prefix intact.

The installed script under `kolibri/plugins/h5p_viewer/static/` was present. The exact handler URL below returned 200 JavaScript through the LAN gateway and on the native ZIP server at 127.0.0.2 using the same port and path (462,683 bytes upstream).

```
http://192.168.50.54:39252/zip-lab/content/static/kolibri.plugins.h5p_viewer.sandbox_handler/kolibri.plugins.h5p_viewer.sandbox_handler-0.20.0b1.js
```

Package identities come from the installed h5p.json manifests. The first diagnostic URL belongs to a different lesson from the illustrated book. Both packages failed identically in direct cookie-free GET comparisons.

| Resource | Browser path on 39252 | Bytes |
| --- | --- | ---: |
| Digital Discovery 2 (CoursePresentation) | /kolibri/content/storage/9/0/9030c90bccb46fa2107494ce6513b19a.h5p | 51,901,757 |
| My Juffrou (InteractiveBookSimple) | /kolibri/content/storage/3/1/3120c2645fc6aeae556b795fd4067f34.h5p | 2,245,516 |

On 514b3ca the gateway returned 404 HTML for each. It chose the correct application backend (127.0.0.2 port 39253), then stripped /kolibri. Native GETs without the prefix returned 404 with 179 bytes of HTML. Keeping it returned 200 application/octet-stream, ZIP signatures and MD5 values matching both filenames. The ZIP backend itself returned 404 for the prefixed Digital Discovery package. The [5H.4G preview](MILESTONE_5H4G_KOLIBRI_BETA_INTEGRATION_READINESS.md) used separate ports 18770–18772 and a different gateway. Its video and exercise results did not verify this H5P mapping.

## Correction

748c995 strips the prefix solely for checksum validation. It forwards the original validated path and query and checks redirects against the same gateway's permitted storage form. Ordinary ZIP routes continue to use the ZIP backend. Host, LAN, OFFGRID authorization, origin and referrer checks, sandbox policy, range handling and GET/HEAD constraints remain in place. ZIP requests carry no upstream cookies. The regression case checks prefix and query retention, root-relative app compatibility, rejection of unprefixed ZIP requests and encoded traversal. Nine focused tests, typecheck, production build and diff checks passed locally.

## Accidental extraction inventory

Before the 514b3ca switch, a source archive without a wrapper directory was extracted directly under Termux home. [Per-member inventory](5H4H4-staging-inventory.csv) records the exact paths relative to /data/data/com.termux/files/home, timestamps, sizes, allocations, link counts and both SHA-256 values. Archive SHA-256 was 5fbc23aeaad5b8717006b037db410d446d63e4b3205323b09c0bcc2ee3a29efd. All 1,098 regular files and 219 directories across 51 top-level names matched the archive timestamps. All file hashes matched the independently checked local archive. Directory hashes are blank. The empty staging directory ~/nomad-src-5h4h4-514b3ca was separately observed during the original failure.

The bytes match the extraction with high confidence. No prior inventory or birth times establish exclusive ownership or rule out overwritten names. No active references were found for the checked web, worker, Redis and Kolibri process working directories, executables, arguments, open files or mappings before the new switch. This cannot exclude dormant references. Regular files totaled 50,297,015 logical bytes and up to 53,047,296 allocated bytes on singly linked files. No space was reclaimed. All affected paths remain untouched pending explicit review. The new deployment extracts only inside a newly created release directory.

## Thumbnail findings on 514b3ca

The application gateway on 39251 received root-relative PNG requests with a Studio baseurl query. The /4/5/457c808d652e79dc1b510838530943ac.png and /6/2/626e50c9d2c92af436364c226bbdf5e1.png paths produced 404. The /3/c/3cc8f86468c3bb94ef5a7347d572f74c.png request produced 403 because the existing shard expression accepted digits only. All three files were absent from the active content store. Prefixed requests still returned 404. The reason for missing upstream thumbnails is unconfirmed.

A local control file at /content/storage/1/c/1c3514cb2dbcb9b2a88a4a3ff4f2452f.png also returned 403 on the application gateway. The prefixed form returned 200 image/png, 236,107 bytes. This demonstrates a separate hexadecimal shard compatibility issue independent of the H5P handler.

## Deployment and session state

The first Android build of 748c995 aborted with exit 134 while building assets. The private log confirmed that Node reached the JavaScript heap limit. The switch had not run. Health remained HTTP 200 on 514b3ca and loopback package GETs still returned 404. No rollback was performed.

The user confirmed Kolibri sign-out and sign-in in Chrome and no signed-in OFFGRID account. OFFGRID runs in confirmed passwordless LAN mode. Its supported logout POST clears and regenerates the file-backed session. A login screen or a later sign-in cannot prove revocation of a particular earlier token. No exposed cookie was replayed. Specific session revocation remains unverified. The request comparisons used no cookies. No account or access settings were changed.

## Follow-up within the same milestone

The deployed handler constructs its nested H5P frame and resolves the supplied filepath relative to the window. Its ZIP reader issues an array-buffer GET and can request byte ranges. The error string in the stack is generated when that XHR receives an unsuccessful response. This explains why loading the handler itself succeeded while package initialization failed. The user subsequently confirmed a browser 404 on the exact My Juffrou package path shown above.

Revision f6d878a includes 748c995 and routes root-relative application storage reads to the configured /kolibri/ prefix. It accepts letter-containing hexadecimal shard pairs only on that application route when they match the first two checksum characters. Numeric compatibility remains unchanged. There is no corresponding expansion on the isolated ZIP origin. The three missing PNGs cannot be recovered by a routing change alone. No files were imported or replaced to address them.

All ten focused tests, TypeScript, local production build and git diff checks passed. The authorized Android retry used a fresh directory and a 3 GB Node old-space limit scoped to the build command. The production launcher does not inherit that option. The deployment has no automatic rollback.

## Production results

The retry completed on the Moto with active release `f6d878a` verified by the managed web process working directory and release marker. Health returned 200 and the read-only OFFGRID SQLite integrity check passed. The same Kolibri 0.20.0-beta1 environment remained active with listen address 127.0.0.2. The previous release, 0.19.5 runtime, snapshot and production data remain in place.

| Check | Result after switch |
| --- | --- |
| Mac LAN GET of the two prefixed H5P paths above | Both 200 application/octet-stream, exact expected lengths |
| Moto localhost GET through port 39252 | Both 200 application/octet-stream with matching file checksums |
| My Juffrou HEAD and bytes 0–15 over LAN | 200 and 206 respectively, 16 bytes in the range response |
| Cookie-free request without Referer or Fetch Metadata | 403 |
| Installed /1/c/ PNG from the application gateway | 200 image/png, 236,107 bytes |
| Mac Chrome LAN reader | User confirmed My Juffrou works and pages turn after the switch |
| Android Chrome and radios-off cold browser | Unverified. Localhost HTTP checks alone do not establish browser rendering |
| Digital Discovery 2 | Package retrieval verified. Interactive use pending |

Browser automation was restricted. Manual evidence covers the Mac reader and page navigation. No independent illustration-by-illustration check, complete browser network trace, or cache-disabled offline result was obtained. OFFGRID access preferences and device radios were unchanged. Session-specific invalidation, remaining content formats, authenticated LAN, CSRF, LAN controls and managed lifecycle acceptance remain open. Production adoption remains incomplete. No rollback without explicit user approval.
