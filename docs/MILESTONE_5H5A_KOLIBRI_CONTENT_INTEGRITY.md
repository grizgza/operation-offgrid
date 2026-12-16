# 5H.5A — Kolibri content integrity and delivery

Moto G Power, December 16, 2026. OFFGRID f6d878a, Kolibri 0.20.0-beta1, production runtime ~/nomad-m2b. Assessment only. The user downloaded one Watch resource through Kolibri. No release, gateway, account, storage assignment or rollback changes.

## Findings

A remote streaming path error explains the reproducible 404s. The local deployment prefix /kolibri/ is valid at the Moto backend. Studio serves the same objects under /content/storage/ without that prefix. The local backend passes the prefixed path into its remote URL builder. The user also reproduced a separate launch failure from Downloads for Chif 5. Playback from Library succeeds after downloading. Use Library for downloaded content pending a Downloads navigation trace.

The earlier interpretation of 131,072 bytes as a stalled transfer was incorrect. The observed .chunks entries were directories. No missing or corrupt locally available asset was found.

## Production evidence

The following are asset probes unless a browser result is explicitly listed. Each remote sample came from an observed cache directory. A checksum alone does not establish its title, channel, category in the UI or chronological order among browser requests. The failed streamed MP4 and the downloaded Chif 5 MP4 have different checksums.

| Area | Evidence | Result and limits |
| --- | --- | --- |
| Read | GDL My Juffrou, African Storybook Ólogbó mę la khé | Local H5P and EPUB ranges returned 206 on native and gateway. Earlier user confirmation of Mac Chrome My Juffrou navigation. Remote PDF e8183e… failed at native streaming. EPUB UI pending. |
| Listen | Cached request for MP3 7e2b4a… | Canonical Studio range passed. Prefixed Studio, native streaming and gateway failed. Browser title and playback unverified. |
| Watch | Remote MP4 6481e1… and downloaded Chif 5 from An n aprann ak Lakou Kajou | Remote MP4 failed at native streaming. User confirmed Chif 5 plays from Library and fails from Downloads. |
| Practice | Perseus e10ac9… | Same remote failure. No exercise interaction verified. |
| Create | User-reported failure | No confirmed Create item or first failed request. Digital Discovery 2 and 3asafeer local assets returned 206, but their category and interaction were not established. |

The original nine available files totaled 65,880,163 bytes. Four available lessons had a local required file. Of 11,311 file records, 11,302 were marked unavailable and absent, representing 25,645,546,053 declared bytes of catalog entries. Those entries do not imply failed downloads. There were 6,664 unavailable H5P nodes. The cache names were outside the local file inventory. All six initial content requests were COMPLETED. Job storage showed one completed remote import, one completed automatic import and three failed automatic imports. Each failure referenced the old 0.19.5 environment and unknown schema 6. These are historical failures. Logs included Studio read timeouts and bad file descriptor errors in socket handling. No matching filesystem denial, lock or rename exception was established.

| Local required asset | Actual bytes | Expected size metadata |
| --- | ---: | --- |
| My Juffrou H5P | 2,245,516 | 2,245,516 |
| Digital Discovery 2 H5P | 51,901,757 | null |
| 3asafeer counting ZIP | 9,879,204 | null |
| African Storybook EPUB | 1,277,414 | null |
| Chif 5 MP4 after download | 4,343,637 | null |

The original nine included five images. The only other populated expected size was 8,179 bytes for My Juffrou's JPG, matching disk. After download, 14 available files totaled 70,772,675 bytes. All 14 MD5 digests matched their filenames, with zero missing files. Twelve null sizes were excluded from size comparisons. The annotation code uses existence of an available nonsupplementary file, so the availability flag alone cannot guarantee every attachment. No false positive was observed.

## Cache and transfer audit

The first snapshot on microSD found 78 directories, all reporting 131,072 bytes in stat. Each contained only a 32,768-byte .cache/cache.db. Zero payload chunks were present. Counts by extension were 41 PNG, 27 JPG, two JPEG, three MP4, two MP3, two PDF and one Perseus. Directory modification minutes on December 16 UTC were 20:36 (2), 20:37 (1), 20:50 (1), 20:51 (4), 20:53 (6), 20:56 (9), 20:57 (21), 20:58 (8), 20:59 (19), 21:00 (7). Later counts rose to 79 and then 98 directories of the same stat size as browsing continued. Payload contents were counted separately at the initial snapshot only.

Installed utils/file_transfer.py uses 128 KiB payload chunks by default, coincidentally equal to the directory size. RemoteFile creates its directory and cache before obtaining size. It requests missing ranges, uses per-chunk DiskCache locks with ten-second expiry, and disables finalization for streaming. FileDownload can use a direct temporary file, resume by offset or reuse existing chunks. It checks an explicitly supplied checksum before finalizing with os.replace. Defaults include a 60-second timeout and a 30-second retry wait for eligible transient failures. A persistent 404 requires a valid source URL. Ordinary user downloads and remote streams have different completion semantics.

## Native and upstream comparison

The beta deployment/default/wsgi.py mounts the content directory below URL_PATH_PREFIX. In utils/kolibri_whitenoise.py the dynamic handler reads PATH_INFO, checks the supplied baseurl against known peers, prefers local files and joins the incoming path with the remote base. StreamingStaticFile catches exceptions from RemoteFile size discovery and returns 404. With the configured prefix this produces a Studio URL under /kolibri/content/storage/. The installed 0.19.5 handler uses the same join and exception handling. Beta1 changes direct transfer resume and validation logic, while required-file availability still depends on local metadata. This points to a deployment-prefix incompatibility shared across versions. No production traffic was intercepted.

For each filename below, construct /content/storage/{first character}/{second character}/{filename}. Requests used bytes 0–15. The installed requests client received 206 at https://studio.learningequality.org plus that path and 404 with /kolibri prepended. Native 127.0.0.2 port 39253 with /kolibri and OFFGRID localhost port 39251 with the root path both returned 404 for those missing assets with the Studio baseurl. A separate urllib probe returned 403 at Studio for both forms, so the client matters. The installed RemoteFile reproduced the prefix-dependent error independently.

| Filename | Studio bytes |
| --- | ---: |
| 0b40fb11bfe3156ae08c95bd9500fdc1.png | 5,625 |
| 457c808d652e79dc1b510838530943ac.png | 75,717 |
| 626e50c9d2c92af436364c226bbdf5e1.png | 66,624 |
| 3cc8f86468c3bb94ef5a7347d572f74c.png | 70,562 |
| 993ce0c1396351e42304404e469b4ccb.jpg | 7,397 |
| 6481e12581096046fd0fad10ee184e97.mp4 | 1,065,148 |
| 7e2b4a5435fa8387c0e7954f0de64a55.mp3 | 12,695,443 |
| e8183ea72e54669d4c0730fe87b36b5a.pdf | 676,320 |
| e10ac931230ffd49d1144b06fa6b4377.perseus | 2,325 |

## Storage comparison and recovery

Temporary directories under Termux tmp and beside the SD storage directory had 61,145,956,352 and 56,455,200,768 free bytes respectively. The installed beta1 RemoteFile failed with HTTP 404 on the prefixed 0b40fb… PNG on both. Canonical streaming and a separate FileDownload with checksum both produced the complete verified PNG on both filesystems. The same canonical checks passed for the 1,065,148-byte MP4 on SD. This exercises cache creation, locking and finalization under ordinary use. Concurrent contention, interrupted resume and removal under load were not tested. Temporary comparisons ended with their disposable directories removed. Existing cache directories were untouched.

The user used Download for Chif 5 and opened it from Library. Completed requests increased to seven. The MP4 5779547800f5ab9db704ce18896312e3.mp4 passed checksum, native and gateway 206 and user-confirmed playback. Its own JPG ff88e9c850435681e16706711c21cd6b.jpg verified at 15,400 bytes. The reported 993ce0… JPG is a separate remote request. A synthetic ZIP-origin Referer on the app port produced 403 as designed. This does not identify the actual rejected Downloads navigation. No replay of credentials, manual cache promotion, deletion or database repair was used.

## Recommendations

Use the supported Download action for individual resources and open them from Library. Retry transient jobs through Kolibri. Re-import only where a missing local file is established. Repeated streaming retries cannot correct the URL. Milestone 5H.5B reproduced and corrected the shared remote URL builder in an isolated beta1 runtime; the version-pinned change is not deployed. It derives the canonical remote storage URL from the validated checksum path and trusted base while preserving the local mount prefix and origin checks. Trace the Chif 5 Downloads navigation separately before changing any gateway rule. See [5H.5B](MILESTONE_5H5B_KOLIBRI_REMOTE_URL_COMPATIBILITY.md).

The [beta1 release notes](https://github.com/learningequality/kolibri/releases/tag/v0.20.0-beta1) identify a SQLite upgrade size issue. That is insufficient to explain these remote failures or assign a cause to null sizes. The [upstream release history](https://github.com/learningequality/kolibri/releases) also covers draft-channel import failures. No exact matching upstream issue was verified. The production assessment remains incomplete for unobserved browser flows.

## Additional browser evidence

The user screenshot shows 微波炉融化巧克力 (Melting Chocolate in a Microwave) in the embedded Watch player. OFFGRID displays Operational while Kolibri reports a library connection failure and the player cannot load media. A download control is visible. The screenshot does not identify the HTTP request, codec, or download state. This title is distinct from Chif 5. The supplied JPG 404 does not establish the cause of either playback failure. Browser automation restrictions limited verification to the supplied observations and direct asset checks.

The user reported same-page loading and three 404s. The sample at 21:12:41 UTC was a GET on port 39251 for /content/storage/9/9/993ce0c1396351e42304404e469b4ccb.jpg with Studio as baseurl. This image matches the 7,397-byte Studio control above. The two further samples at 21:13:58 and 21:14:21 UTC were identical GETs for the same JPG and also returned 404. These three observations identify one distinct failed image URL. They do not show whether the player requested media. A media or manifest request and its status are needed to link the player message to a specific failed transfer.
