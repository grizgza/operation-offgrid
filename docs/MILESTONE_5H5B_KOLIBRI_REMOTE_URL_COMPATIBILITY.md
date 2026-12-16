# Milestone 5H.5B — Kolibri Remote Content URL Compatibility

## Outcome

The shared remote streaming URL defect was reproduced and corrected in a disposable Kolibri 0.20.0-beta1 runtime. The correction is implemented as a version-pinned source patch that the native installer applies after installing Kolibri. It has **not** been deployed to production. Production remains OFFGRID `f6d878a` and Kolibri 0.20.0-beta1; deployment requires separate user approval.

The change is limited to dynamic remote content-storage URL construction. The native Kolibri method currently joins the configured Studio origin with the local request path. With `URL_PATH_PREFIX=/kolibri/`, a local request such as `/kolibri/content/storage/9/9/<checksum>.jpg` becomes a remote `/kolibri/content/storage/...` URL. Studio serves the canonical path without that deployment prefix. Its missing object returned HTTP 404 at the upstream service, which Kolibri's current code relayed as a local 404.

## Root cause and compatibility

Both installed Kolibri 0.19.5 and 0.20.0-beta1 use the same `DynamicWhiteNoise.get_streaming_static_file()` implementation in `kolibri/utils/kolibri_whitenoise.py`; the reviewed method fingerprint is `920b38087920a3ac5553f39a391062cbfab5f913fff82d5bfe3a87d1c684e083`. The method builds the remote URL using `urljoin(remote_baseurl, url.lstrip("/"))`. This is an upstream Kolibri behavior, not an OFFGRID gateway rewrite. Kolibri's WSGI configuration mounts its dynamic content routes under the configured deployment prefix, so that prefix reaches this method as part of `url`.

Kolibri already has `get_content_storage_remote_url()` for canonical checksum-addressed content paths; other Kolibri code uses it. `DynamicWhiteNoise` bypasses that helper. The reviewed correction strips only the exact configured local prefix and only for checksum-shaped `/content/storage/{shard}/{shard}/{checksum}[‑data].extension` paths whose shard matches the checksum. It then delegates URL creation to Kolibri's helper, retaining the trusted remote origin and any path prefix on that origin. Other paths preserve the existing URL-join behavior. The existing network-location allowlist gate remains in place before this mapping.

No supported configuration or plugin hook was found for changing this shared URL builder. A historical upstream issue, [Kolibri #5414](https://github.com/learningequality/kolibri/issues/5414), concerned local content URLs under `URL_PATH_PREFIX` and was closed against 0.12.4; it does not address remote streaming URL construction. The pinned 0.19.5 and beta1 methods remain identical, and the beta release notes did not identify this case. The correction therefore uses a small, reproducible, version-pinned patch and refuses any unreviewed package version or source fingerprint. Reassess the patch against the installed method before future Kolibri upgrades.

## Isolated reproduction and correction

The test used a marked, separate Termux home with its own beta1 virtual environment, database, configuration, content directory and ports 39451/39452. It reproduced the production `/kolibri/` deployment prefix and the separate `/zip-lab/` content origin. Production ports, runtime, database, content assignment and settings were not changed. Two existing verified files were copied into this disposable store as local controls; the originals remained untouched.

Before patching, requests to the isolated Kolibri backend for a thumbnail, MP3, MP4, PDF and interactive exercise asset returned 404. Requests to their canonical Studio URLs succeeded. The local copied MP4 and H5P resources returned HTTP 206 from the local storage path.

After patching the isolated runtime, canonical remote requests returned HTTP 206 with the appropriate image, audio, video, PDF and generic binary content types. Full payload retrieval succeeded for an MP3 (12,695,443 bytes), MP4 (1,065,148 bytes), PDF (676,320 bytes) and interactive exercise resource (2,325 bytes). The isolated beta1 download API also completed a small MP4 download and its checksum matched the expected content hash. Local MP4 and H5P requests continued to return HTTP 206. These results exercise the installed backend and actual payloads; they are not a claim of full browser playback or visual rendering.

The specific `993ce0c1396351e42304404e469b4ccb.jpg` thumbnail first responded to a range request, but a later direct canonical Studio request and range request both returned upstream 404. Two other tested thumbnails downloaded successfully through the corrected backend and matched their checksum-derived names. This confirms that at least one observed thumbnail absence is upstream object availability, not prefix rewriting. No thumbnail data was fabricated or substituted.

## Correction details and security boundaries

- `admin/resources/native/kolibri/offgrid_remote_content_urls.py` performs narrowly scoped canonicalization.
- `admin/resources/native/kolibri/patch_remote_content_urls.py` checks the installed package metadata, exact source fingerprint and supported version (`0.19.5` or `0.20.0b1`), preserves an original-module backup, writes atomically and is idempotent.
- `admin/app/services/native_kolibri_service.ts` invokes the patcher after the pinned package install in a newly provisioned native Kolibri environment. This avoids hand-editing the active production package. Existing installations are not silently mutated by this development change.
- Existing host/origin checks, network-location authorization, GET/HEAD behavior, local ZIP/H5P routes, credentials and isolated content origin are not loosened. The patch does not create a remote proxy or accept arbitrary URLs.

The focused regression suite passed 8/8. TypeScript typecheck and production build passed. The build emitted existing non-blocking asset URL/chunk-size and Node deprecation warnings. `git diff --check` passed.

## Chif 5 Downloads path

Chif 5 plays from Library after download, but the user reports that it fails from Downloads. The content database identifies Chif 5 as an available video, and the verified local MP4 and its checksum are intact. The separate Downloads failure was not reproduced in the isolated environment: it requires comparing the actual UI navigation route and renderer initialization for both paths. The remote URL correction does not change Downloads routing, and no fix is proposed for that separate issue without a reproducible failure.

## Acceptance limits and recommended next step

Isolated backend verification covered image, MP3, MP4, PDF and interactive exercise payloads, a local H5P package, range delivery, a complete download and checksum. Full illustrated-book reader behavior, Create content rendering, H5P sandbox interaction, Android Chrome and Mac Chrome browser rendering, and radio-disabled browser playback were not independently verified in this isolated run. The earlier successful My Juffrou browser result is user-reported evidence for the unpatched production build and does not verify this isolated patch.

The next step is a separately approved production deployment using the existing protected release procedure, followed by browser acceptance. For the already installed beta1 runtime, deployment must explicitly apply the same reviewed patch to a staged copy and restart only after validation; do not hand-edit production in place. Preserve the verified rollback snapshot and original Kolibri runtime. Do not deploy automatically as part of this milestone.

## References

- Installed Kolibri files inspected in both 0.19.5 and 0.20.0-beta1: `kolibri/utils/kolibri_whitenoise.py`, `kolibri/core/content/utils/paths.py`, `kolibri/core/content/utils/resource_import.py`, and `kolibri/deployment/default/wsgi.py`.
- Kolibri upstream issue: [#5414](https://github.com/learningequality/kolibri/issues/5414).
