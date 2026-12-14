# Operation OFFGRID branding source assets

This directory is the repository-local source/derivative staging area for the user-approved Master Logo v1.0. Keep the approved originals unchanged and record provenance and hashes for every source and web asset.

Expected layout:

- `source/` — user-provided dark and light Master Logo v1.0 PNG files, copied byte-for-byte.
- `derived/` — derivation notes. The full local web images in `admin/public/branding/` are byte-for-byte copies; no redraw or alternate concept is present.

The sources were provided after the initial RB.1 audit. They are 2172 × 724 RGB PNGs with opaque topographic backgrounds. Full dark/light logo images are available locally. Transparent, compass-only and square app-icon crops are not generated because removing or cropping the supplied textured composition would change the approved artwork and cannot be faithfully validated from these flattened images alone. Do not replace them with the current Project N.O.M.A.D. badge or generate substitute logo art. `asset-manifest.json` records the exact source and public-copy hashes and pending icon variant. See `docs/OPERATION_OFFGRID_BRAND_GUIDE.md` for variants and use rules.
