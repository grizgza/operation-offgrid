# MAINT.3A — Retro Games theme and footer

**PASS for focused development qualification.** Signing, deployment and publication remain subject to owner review. Companion 1.0.16 and the signed Server 1.0.8 artifacts remain unchanged.

## Changes

The standalone Retro Gaming library now uses the same semantic color tokens and appearance controller as Command Center. The shared appearance selector supports Light, Dark and System. System follows the browser/OS color preference live. The preference persists in local storage across navigation and restart, and the resolved light/dark value remains available to existing integrations. Existing light/dark choices retain their meaning.

The library renders the shared OFFGRID footer, including appearance and Debug Info. The footer is unmounted before the in-place player replaces the library. Fullscreen gameplay and emulator controls retain their existing behavior. The library notes and attribution remain separate. The mobile heading wraps when space is limited.

No ROM discovery, database, emulator engine, artwork, filtering, favorites, pagination, or storage logic changed.

## Qualification

- TypeScript check and isolated Vite production build passed.
- Appearance tests passed 4/4, covering legacy settings, system changes, persistence, cross-tab reconciliation, and player isolation.
- Native EmulatorJS tests passed 3/3. Library tests passed 22/22, including indexed listing, large-inventory pagination, storage reconciliation, and favorites.
- Local Chrome synthetic fixture passed live system switching, explicit selection, navigation persistence, mobile layout and live dark selection. The fixture includes fictional games, example covers and console placeholders. No Moto UI or physical performance was tested.
- The existing indexed library service is unchanged. The standalone footer adds shared React assets to the library load; no representative device-level performance benchmark was performed. The focused indexed-listing regression passed.

Matched full-page screenshots from the local fixture are in [the evidence folder](evidence/maint3a/). Desktop and mobile Light/Dark views are included before and after. They are not device screenshots.

## Proposed Server 1.0.9

Prepare a signed fresh installer with stable release metadata, installer protocol 1, Android ARM64, Node 24 / ABI 137, minimum Companion 1.0.16 or an explicitly qualified older minimum, and the existing permanent signing identity. Companion 1.0.16 supports authenticated metadata-driven discovery. No APK change is proposed.

The public 1.0.7 source revision is `c7f8091fd4dcc556404da9f7bee85feb295b8fb8`. The accepted 1.0.8 source is `144e8519aad7cb29ed9d5d4ced2d8fa4ee5c0ba2`. Prepare and independently qualify two signed managed updates, each binding its own exact source revision and the same final 1.0.9 target revision. Publish both correctly named source-to-target assets with the stable release only after separate approval. A source-specific package cannot be assumed to support the other revision. Legacy installations must satisfy managed enrollment requirements first. The fresh installer is for new installations only.

Future qualification must verify source identity, signature, database and configuration preservation, rollback checkpoints, and discovery of each asset. Existing 1.0.8 artifacts and signing identities remain frozen. No new artifacts were signed or generated for distribution.

## Storage and limits

Mac available space was 11,837,804 KiB at entry and 11,787,556 KiB after temporary build cleanup, a net decrease of 50,248 KiB including retained screenshots and normal filesystem activity. The temporary frontend build, browser profiles and dependency link were removed. Moto data/shared storage was 70,182,244 KiB at entry and 70,182,080 KiB at closeout. Only read-only storage measurements were taken on the Moto. The isolated frontend build used a task-specific temporary directory. No device changes or release publication occurred. Physical theme acceptance and signed update qualification remain pending.
