# Public releases

A tag, a deployed application and a downloadable fresh installer are separate
artifacts. Do not move an existing tag or publish a candidate based only on
an isolated test.

## Prepare

1. Confirm the accepted production application revision and its acceptance
   report. Inspect the existing tag object and target with `git show TAG` and
   `git rev-parse TAG^{}`. Record the app, compiled assets, tooling and tag
   separately when they differ.
2. Verify the source signed envelope and Android native dependency provenance.
   A managed upgrade requires a compatible existing installation. Build a
   separate fresh installer for a new installation.
3. Mount and independently verify the approved encrypted signing vault. The
   signing key stays in that vault. The builder verifies the vault identity,
   key permissions and public fingerprint before signing. Do not put keys in
   Git, CI secrets, shell history or temporary files.
4. With Node 24 on the development machine, run
   `python3 scripts/build-offgrid-public-installer.py --sign`. This builds the
   pinned v1.0.0 bundle in a new output directory and refuses to overwrite it.
   For a future version, explicitly update the pinned source identity, output
   name, public fingerprint if rotated through the approved process, and
   compatibility checks before building.
5. Run `python3 scripts/test-offgrid-public-installer.py` and
   `python3 scripts/verify-offgrid-public-installer.py BUNDLE`. Verify the
   full archive checksum against its sidecar. Inspect the member inventory,
   licenses and absence of private configuration or user data.

## Accept and stage

- Check free space on the Mac and Android device before and after testing.
  Obtain explicit approval below the repository's 10 GiB threshold. Use an
  isolated Termux runtime, separate ports, private HOME and synthetic state.
- Test the exact bundle, signature, prerequisite checks, fresh setup,
  existing-target refusal, rendered Command Center, offline startup and
  start/stop/restart/status. Record actual storage and duration. Never test by
  replacing production. Preserve recovery evidence.
- Prepare plain-language notes with the recommended asset, checksum,
  compatibility, storage, limitations, upgrade guidance and attribution.
- Create a **draft** release with `gh release create TAG --draft --verify-tag`
  and attach only verified public assets and checksums. Inspect the draft
  and confirm the tag target and asset sizes. Do not change repository
  visibility or existing tags.

## Publish only after approval

The owner must explicitly approve publication. Then publish the draft,
mark the verified stable release Latest and verify the release page and an
unauthenticated asset download and SHA-256. Confirm README and Getting Started
links. Experimental releases should be marked prerelease and never Latest.

GitHub Actions can run non-signing unit tests, shell syntax checks and archive
validation on synthetic fixtures. Android native artifacts still need
compatible build provenance and physical validation. Keep signing and public
publication manual. Do not upload private keys or enable automatic publishing
without separate approval.

## Large-upload fallback

If the local network repeatedly fails while uploading a large asset, the
manually dispatched `assemble-offgrid-public-draft.yml` workflow can reassemble
the already signed v1.0.0 bundle from the 144 numbered draft-only transport
parts. It verifies the pinned checksum, signature and inventory before
attaching the single bundle to the existing draft. It cannot publish a release.
Remove only those temporary transport assets after verifying the final
draft asset. The workflow contains no signing credentials.
