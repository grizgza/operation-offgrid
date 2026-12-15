# Easy Setup compatibility audit

Read-only source audit for [5H.1](MILESTONE_5H1_KOLIBRI_COMPATIBILITY.md), 2026-12-15. The inherited wizard remains unchanged. No installation, download, selection or reset was executed through Easy Setup. Opening the existing page itself refreshes manifests and writes the visited setting, so it was not used for a physical test.

## Existing flow

The [wizard](../admin/inertia/pages/easy-setup/index.tsx) is a four-step Apps → Maps → Content → Review flow. The [controller](../admin/app/controllers/easy_setup_controller.ts) reads service records and remote AI configuration for the page. Routes are in [routes.ts](../admin/start/routes.ts). The completion page uses the service installation activity hook. The current UI includes OFFGRID wording in its main heading, while legacy service names, routes and technical assumptions remain.

| Step / action | Classification | Finding |
| --- | --- | --- |
| Page load and status | Requires modification | Reads all service records, filters installed/installing state and queries maps, curated categories, recommended Ollama models and Wikipedia state. On mount it refreshes remote manifests and writes `ui.hasVisitedEasySetup`. Seeded records and old installation flags do not prove native availability. |
| 1 · Information Library | Requires modification | Kiwix is supported by the native service manager when its executable is available. The wizard assumes service installation followed by content selection. Confirm native install prerequisites and actual storage/health before offering it. |
| 1 · Education Platform | Unsupported | Kolibri points at the inherited Docker image. Native service manager returns the unsupported message for Kolibri. No native Kolibri integration is installed by this wizard. |
| 1 · AI Assistant / Ollama | Obsolete | Remote Ollama configuration and model download calls target the inherited Ollama workflow. The native manager controls llama.cpp and explicitly declines generic install/update. Replace with the native model manager and its storage/availability checks. Remote configuration needs separate validation and consent. |
| 1 · Notes / FlatNotes | Obsolete | FlatNotes is superseded by native OFFGRID Notes. The generic native service manager does not install FlatNotes. Offer the existing Notes workspace instead. |
| 1 · Data Tools / CyberChef | Requires modification | The capability references the legacy service ID. CyberChef has a separate native integration, while the generic native manager does not install it. Link to its native settings and report the real state. |
| 2 · Curated Maps | Requires modification | Calls map collection download endpoints for selected slugs. Native maps and the unified storage resolver require destination, capacity and availability validation. Existing installed indicators need physical verification. |
| 3 · AI models | Obsolete | Suggested models are fetched through Ollama APIs and submitted to the Ollama download endpoint. Native model management uses the approved llama.cpp workflow. Do not offer unsupported background downloads. |
| 3 · ZIM categories / tiers | Requires modification | Calls the ZIM category-tier endpoint and resolves tier resources for the size estimate. Validate the native download worker, assigned storage and Kiwix refresh behavior. |
| 3 · Wikipedia | Requires modification | The select endpoint can delete the currently selected Wikipedia file when “none” is selected and can replace an earlier selection after download. Require explicit confirmation for removal or replacement and preserve unrelated archives. |
| 4 · Review and completion | Requires modification | Estimates use the primary disk and selected resource sizes. Completion submits service installs in parallel, then starts downloads. A resolved response can contain `success: false` and the wizard does not inspect each result before reporting completion. Show per-task outcomes and do not start dependent downloads until prerequisites succeed. |
| Progress / recovery | Requires physical verification | The completion view observes service installation activity, and downloads run as jobs. It does not establish complete per-volume progress, resumability or native service readiness. Verify each supported job and restart path before enabling a new wizard. |
| Legacy container lifecycle | Unsupported | The seed defines Docker image, port, restart and bind settings. `system_controller` dispatches to the service manager; [the native manager](../admin/app/services/service_manager.ts) supports selected native services and rejects unknown ones. Docker image pulls and container controls remain relevant only to the Docker backend. |

The [service seed](../admin/database/seeders/service_seeder.ts) and [service names](../admin/constants/service_names.ts) still include legacy identifiers. The wizard does not cover the full current OFFGRID set, including native File Manager, document reading, Retro Gaming, Offline Translator, native Notes and the current AI and storage workflows. File Sharing, Qdrant and other seeded dependencies are not presented as independent wizard capabilities. The current OFFGRID heading does not remove these legacy assumptions.

## Safety and future workflow

The wizard requires internet at completion even for selections that could be configured offline. It refreshes remote manifests on entry. Its primary-disk estimate cannot represent independent content categories or unavailable removable volumes. It can start downloads and change remote AI configuration; Wikipedia selection may remove an existing file. No general reset or wipe action was found in the wizard itself. Do not use it to test a native migration.

A future OFFGRID workflow should read actual native capability status, let the user skip steps, and show each category's authorized storage location and available capacity. Offer only supported operations, with explicit opt-in to downloads and confirmation for destructive changes. Show individual job progress, errors, cancellation and retry, and recheck prerequisites after a restart. Preserve existing content, credentials and assignments. Include the current shared service registry and link to the native management screens. The user can finish with offline imports or no downloads.

The [native Kolibri assessment](MILESTONE_5H1_KOLIBRI_COMPATIBILITY.md) covers the separate proposed education lifecycle. Easy Setup changes require their own approval and physical verification.
