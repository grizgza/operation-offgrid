# OFFGRID Application-State Backup Format

**Format:** `OFFGRID-APPLICATION-STATE`, version 1 (`.ogb`)

## Container

The bundle is a single authenticated encrypted file. It has no plaintext sidecar manifest.

| Segment | Contents | Protection |
|---|---|---|
| Magic | Eight bytes: `OFFGRIDB` | Identifies this container family only. |
| Header length | Unsigned 32-bit big-endian JSON length | Bounds header parsing. |
| Outer header | Format version, cipher/KDF identifiers, KDF iteration count, random salt and random nonce | Used as AES-GCM additional authenticated data; contains no application paths, revision, identities, settings or service inventory. |
| Ciphertext | Uncompressed POSIX tar payload | AES-256-GCM authenticated encryption. |
| Authentication tag | 16-byte GCM tag | Any wrong passphrase, header modification or ciphertext damage fails verification. |

The encrypted tar contains `payload-manifest.json`, `state/database.sqlite`, and selected configuration/application-managed files. The manifest records the unique backup ID and creation time; application revision/version; OS, architecture, Node version and native module ABI; SQLite `user_version`, schema table inventory and migration-ledger count/digest; included and excluded categories; encrypted storage assignments and external content references; whether the auth configuration file was included or explicitly absent/passwordless; each member's internal path, original source path, mode, size, category and SHA-256; optional-service adapter/version/status details; completeness classification; and restore prerequisites. The manifest contains sensitive filesystem paths and configuration metadata, so it is never written outside the encrypted payload.

Tar members must be regular files with normalized relative paths. Links, devices, absolute paths, `..` traversal and unsupported member types are rejected. A completion name is published only after encryption and a full decrypt/authentication, payload checksum, SQLite integrity and migration-ledger verification pass. Output is first written as a private same-directory `.partial` file, then renamed to `.ogb`; a crash may leave a hidden `.partial`, which inventory does not call a valid backup. No secure-erasure guarantee is made for flash storage.

## Encryption and recovery credential

- KDF: PBKDF2-HMAC-SHA256, 600,000 iterations, 16-byte cryptographically random salt, 32-byte derived key.
- AEAD: AES-256-GCM, 12-byte cryptographically random nonce, 16-byte authentication tag.
- Header JSON bytes are passed verbatim as GCM AAD. The full tar, including its manifest and file checksums, is encrypted and authenticated.
- Node's built-in `node:crypto` is used; there is no additional cryptography dependency or online service.
- Creation requires a passphrase of at least 12 bytes entered twice through hidden interactive terminal input. The passphrase is not accepted as an argument and is not persisted. Use a high-entropy recovery passphrase kept independently in an owner-controlled password manager or offline recovery record. Do not store it with the archive.
- APP_KEY is encrypted as state, never used as the encryption key. Loss of the recovery passphrase makes the archive unrecoverable; the archive alone does not contain a recovery key.
- The verifier returns only a sanitized summary. It never prints APP_KEY, passwords, cookies, raw database rows or decrypted configuration.

PBKDF2/AES-GCM are standardized primitives, not a new cryptographic construction. Format version 1 is intentionally fixed to these parameters; an unknown version or unsupported KDF/cipher is rejected. A future format must use a new version and retain an explicit compatibility policy.

## Integrity and completeness

GCM authenticates the complete tar payload and its encrypted manifest. The verifier independently checks every declared member's size and SHA-256, archive membership, SQLite `integrity_check`, schema inventory and migration-ledger digest. It recomputes the final archive SHA-256 for the summary; this digest is not embedded in the same file because that would be self-referential. Operators should retain the printed digest with the independently stored recovery record if an external copy-to-copy comparison is needed.

Classifications:

- **Complete verified:** required core state verifies and every installed service has a real, implemented adapter result; services proven absent are recorded `not-installed`.
- **Core-only verified:** core state verifies and optional services are explicitly absent; this does not include large content libraries or guarantee recovery from Termux loss.
- **Partial:** a service is installed but only metadata is represented, its installation/running state is unknown, its adapter is unsupported, it failed, or it requires a separately verified pause/snapshot procedure.
- **Invalid:** decryption/authentication, member/checksum, database, ledger or manifest verification fails.
- **Unsupported:** the outer format/schema cannot be read by this implementation.

This implementation has no service-specific full-state exporters yet. Consequently, a live installation will be `partial`; it cannot be promoted to complete by a caller-supplied status file. `core-only` is possible for a fixture where every optional service is explicitly absent. No production backup has been created.

## Exclusions

The default state bundle excludes Music, ROM collections, books/PDFs, ZIM, PMTiles, GGUF and translation models, downloaded Kolibri channel resources, service binaries, and Plex server/media data. Their configured assignments/paths can be recorded inside the encrypted manifest for later reconnection. A state-only archive does not constitute complete Termux-loss or offline-content recovery. Content found only in Termux needs a separately approved and capacity-planned content backup.
