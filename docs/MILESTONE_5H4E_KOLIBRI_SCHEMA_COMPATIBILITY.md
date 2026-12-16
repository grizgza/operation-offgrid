# Milestone 5H.4E — Kolibri upstream content schema compatibility

## Finding

Production remains on Kolibri 0.19.5 and OFFGRID application revision
`a92ceb4`. The 5H.4D importer failure is confirmed: the installed Kolibri
registry declares content schema 5 as its current version and only registers
schemas through 5. When the worker reads the tested Studio database version 6,
the schema bridge raises `AttributeError: Unknown content schema 6 requested`
before importing node metadata or transferring content files. This is a
schema-version rejection, not a failed URL, token, content-file checksum, or
gateway route.

Studio's June/July 2026 changes add `File.included_presets` (#6004) and
`LocalFile.file_size_bigint` (#5987) to the exported schema 6. Studio's issue
text says the columns are additive and `MIN_SCHEMA_VERSION` remains `1`,
implying old consumers can ignore the new fields. The actual 0.19.5 runtime
contradicts that compatibility claim at the outer schema-version check: its
registry does not include version 6, so it never reaches the additive-field
handling. These changes are recorded as completed upstream (Studio #6004 fixed
by #6040; #5987 fixed by #6041). The Kolibri counterparts are #14893 and
#14881. See [Studio #6004](https://github.com/learningequality/studio/issues/6004),
[Studio #5987](https://github.com/learningequality/studio/issues/5987), and the
[Kolibri 0.19.5 schema registry](https://github.com/learningequality/kolibri/blob/v0.19.5/kolibri/core/content/constants/schema_versions.py).

## Compatibility alternatives

| Path | Assessment |
| --- | --- |
| Standard Studio channel import | Reproduced in 5H.4D. The request was accepted, but metadata import stopped at schema 6. No resource bytes were transferred. |
| Community Library import | Kolibri 0.19.4 added community channel import and update, including drafts. The transfer still depends on Kolibri's content DB importer; no separate schema-6 compatibility path was found. |
| Channel ID or token import | Identifies the channel/version and can control which version is requested. It does not alter or negotiate the content DB schema. The production 201 request followed by a schema-6 importer error confirms a token or permission workaround is not the cause. |
| Selective resource download | Requests a resource after channel metadata is imported. It cannot bypass the channel metadata schema rejection. A 201 response indicates only that the request was queued. |
| Offline channel import | Uses the content database bundled with the channel export and the same schema validation. It is not a conversion path and should not be used to falsify schema metadata. |
| Older published channel revision | Potentially useful only if Studio still supplies an actual schema-5 database for that revision. No supported schema-5 export selector or such artifact was verified. Do not assume selecting an older content version changes the export schema. |

The Studio `MIN_SCHEMA_VERSION = 1` declaration is not runtime schema
negotiation. In the tested workflow, no request for a schema-5 export was
observed, and Kolibri received schema 6. A compatible export generated with a
version 0.19.5 recognizes could work, but none was available to test. No
database fields were removed, rewritten, or fabricated.

## Stable and prerelease releases

The official Kolibri releases page lists `v0.20.0-beta0` (December 4, 2026)
as a pre-release; no stable 0.20 release was listed at assessment time. The
beta0-pinned official [schema registry](https://raw.githubusercontent.com/learningequality/kolibri/v0.20.0-beta0/kolibri/core/content/constants/schema_versions.py)
lists `VERSION_6` and `VERSION_7`, sets `CONTENT_SCHEMA_VERSION` to 7, and
sets `MIN_CONTENT_SCHEMA_VERSION` to 5. Therefore beta0's source declares
schema 6 within its supported import range. This is meaningful source-level
evidence that the upstream fix is present, but it is not proof of a successful
channel import or playable content.

No prerelease package was installed. In particular, these remain unverified:

- Kolibri 0.20.0-beta0 dependency installation and runtime under Termux Python
  3.14, including ARM64-specific dependency availability.
- Installation footprint, peak memory, startup, and import time on the Moto.
- A successful import of a real public Studio resource and files on the
  assigned microSD storage.
- Actual video, illustrated-document, or interactive-exercise playback,
  including cache-disabled offline playback.
- Compatibility of the existing theme hook, URL prefix, same-origin gateway,
  ZIP-content origin, and three-origin isolation with beta0.

The existing 0.19.5 installed wheel is approximately 103.7 MB on PyPI; that is
not a measurement of beta0's Termux footprint. No memory or runtime figures
are claimed. The upstream release notes mark beta0 as a QA pre-release, not a
stable production upgrade. See the [official Kolibri releases](https://github.com/learningequality/kolibri/releases).

## Remote streaming is separate

The 5H.4D UI reproduced “Could not connect to this device” for a resource in
Free English with Hello Channel and for a Stanford video; Video.js also
reported no supported source. Those resources had not completed local import.
Schema rejection explains why the attempted download could not populate local
content, but does not prove the cause of every remote playback error. The
remote-device streaming path was not shown to use the same schema-import code,
and the exact request responsible for those UI errors was not isolated. The
5H.4C checksum-file route remains unchanged; no broad proxy or security change
is indicated.

## Recommended next step

Keep production 0.19.5 unchanged. Prefer an official stable Kolibri release
whose pinned importer supports schema 6 (or a documented Studio export that
the deployed importer accepts). Once available, test it in an isolated
Termux/ARM64 profile with a separate `KOLIBRI_HOME`, loopback-only ports, and a
disposable small public channel. Verify migration, theme assets, gateway and
ZIP isolation, SD assignment, actual rendering, and cold-cache offline use
before proposing a production update. Do not patch schema validation or
pretend beta source inspection is end-to-end acceptance.

No upstream report was submitted. A concise report draft is appropriate if
the discrepancy remains in a current stable release: Studio advertises a
minimum compatible schema of 1 while publishing schema 6, but Kolibri 0.19.5
rejects schema 6 before additive-field handling. The draft should include the
sanitized traceback and the pinned schema registry lines; submit only after
checking with the user.

## Scope and closeout

This assessment changed no application code and did not upgrade or restart
production Kolibri. Existing users, learner progress, content, queues, storage
assignments, and network settings were not modified. No temporary instances,
files, listeners, or ADB forwards were created for this source-level review.
The existing 5H.4D disposition remains: its disposable request was removed,
the pre-existing queue entry was preserved, and the deployed application
remains `a92ceb4`.

The actual-resource and prerelease runtime acceptance checks above remain open.
Because there is no stable compatible Kolibri release yet, stop here rather
than introduce a prerelease into production.
