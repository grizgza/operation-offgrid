# Milestone 5H.4H.3 — Production Educational Content Compatibility Matrix

**Date:** 2026-12-16  
**OFFGRID:** `805e59f`  
**Kolibri:** `0.20.0-beta1`  
**Status:** Partial; content-type comparison not completed.

## Current availability

Mac Chrome opened the production Education Platform at
`http://192.168.50.54:8080/education`. The page reported Education Platform
**Operational**, and the embedded Kolibri Home and GDL channel displayed.
This verifies the app and Kolibri UI through the normal LAN gateway. A
separate HTTP health check was not completed in this turn: the previously
permitted temporary ADB forward failed to connect and was removed in 5H.4H.2.

## Production content matrix

| Content type | Production resource | Channel / renderer | Download | Android Chrome | Mac Chrome LAN | Offline | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline illustrated/interactive book | `My Juffrou` | Global Digital Library - Book Catalog; H5P sandbox / `AdaptiveHttpReader` previously reported | Existing import reported about 2 MB; actual file inventory/checksums not verified | Not tested this turn | Blank reader reproduced in prior live session; blank again on current Mac session | Not tested | **Fail: reader blank**; exact first failure unknown |
| Standard video | None selected on production | Prior candidate: Free English with Hello Channel, `Lesson 1` | Not downloaded in production | Not tested | Not tested | Not tested | **Not tested**; prior failed streaming message concerned a remote item before local import and does not classify downloaded playback |
| PDF document | None selected | — | Not downloaded | Not tested | Not tested | Not tested | Not tested |
| HTML5 simulation | None selected | Prior candidate: PhET Interactive Simulations | Not downloaded in production | Not tested | Not tested | Not tested | **Not tested** |
| Interactive exercise | None selected on production | Prior isolated sample: `Warm and Cold Fronts - Practice` | Downloaded only in the earlier isolated beta assessment, not in this production trial | Isolated Android test passed offline; production not tested | Isolated Mac answer submission passed; production not tested | Isolated assessment passed, not production | **Production not tested** |

The currently installed learner channel list showed GDL only. Kolibri also
showed 175 remote library channels and indicated that an Internet connection
is needed to browse/download them. No new channel or resource download was
started in this assessment. Thus the requested one-resource-per-type matrix
cannot yet distinguish shared gateway failure from renderer- or
resource-specific behavior. Successful isolated video/exercise evidence in
5H.4G is not substituted for production results.

## Failure pattern and conclusion

The only production rendering failure reconfirmed is `My Juffrou`, which
uses the nested ZIP/H5P path. The GDL channel listing itself renders, so the
failure is not universal to all Kolibri UI/API traffic. Since no other
production content types were imported, the failure cannot yet be called
resource-specific, renderer-specific, browser-specific, or universal across
downloaded content. Android, local-versus-LAN, and offline comparisons remain
open.

The beta 5H.4G test establishes that its selected offline video and exercise
work in the isolated three-origin preview; it does not establish production
gateway compatibility for the same renderer/path or for PDF, PhET, or H5P.
No evidence justifies another gateway policy change.

## Storage and download integrity

The previously imported 2 MB size for `My Juffrou` is a reported request size,
not a file-by-file verification that all referenced files exist on the
assigned microSD. No production database rows or educational files were
read, extracted, altered, or deleted in this milestone. File list, actual
sizes, checksums, package references, and the state of the assigned removable
storage remain unverified.

## Remaining blockers and recommended next step

1. Obtain a sanitized Chrome DevTools Network + Console capture for `My
   Juffrou` (Preserve log and Disable cache); identify the first failed
   request before changing policies.
2. Use the existing 5H.4D candidates to select one small video, PDF, and
   exercise, plus one small PhET activity. Confirm each candidate's download
   size before requesting it; import only one item for each type.
3. Verify download completion and local microSD files, then separately test
   Mac LAN and Android Chrome rendering. Disable device radios and browser
   cache only after each item has rendered online.
4. Do not equate unsupported remote streaming with failed local playback.
   Preserve all imported samples for later diagnosis.
5. Use a verified read-only Termux path for current health, storage inventory,
   and hashes. The prior USB forward to host port 18080 failed, and no task
   forwards remain.

No service restart, deployment, rollback, gateway/config/auth change, network
radio change, production database edit, or content deletion occurred.
`PUBLIC_DOMAIN_EBOOKS_REPORT.md` was left untouched. Beta1 remains active, and
no rollback is authorized by this report.
