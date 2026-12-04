# Lattice Keeper changelog

Copyright Jay Vallea, all rights reserved. Operator: JVallea99. Signed: JAY.01.

## v0.66.3 - Exclusive public-key file creation (patch `9154f570`)
Parent: v0.66.2 / `72df8d67`. Existing v0.66 (`e6a3b91c`), v0.66.1 (`b7d8d650`) and v0.66.2 (`72df8d67`) hybrid entries still verify. Published on the Master Nebula site at lattice-keeper-v066/ (the same URL as v0.66, v0.66.1 and v0.66.2).

Merged from an independent remediation build (a second v0.66.2 attempt based on our v0.66.1, which kept patch id `b7d8d650`):
- New ML-DSA-65 public-key files are created with `O_CREAT|O_EXCL` and `fsync`, so a concurrent writer cannot silently replace a `.pub`. If that write fails after a newly created secret, the orphan secret is removed. Secret keys already used exclusive-create + fsync.

A new patch id is used, rather than reusing `b7d8d650` or `72df8d67`, so new entries are identifiable and earlier entries stay verifiable. See `AUDIT_RESPONSE.md`.

## v0.66.2 - Focused audit follow-up (patch `72df8d67`)
Parent: v0.66.1 / `b7d8d650`. Existing v0.66 (`e6a3b91c`) and v0.66.1 (`b7d8d650`) hybrid entries still verify (`KNOWN_PATCH_IDS` keeps both). Published on the Master Nebula site at lattice-keeper-v066/ (the same URL as v0.66 and v0.66.1).

Fixed
- Genesis is immutable. `SoulForgeBroadcastKeeper` and `genesis_head()` reject any anchor other than the canonical `fd0adf90` with `GenesisAnchorError`. Custom genesis was not used by tests or `--demo`, so the safer design (one canonical genesis, checked by the constructor and the verifiers) is used rather than threading a caller-supplied anchor into verification. (Second review, remaining finding 1.)
- `load_or_create_mldsa()` now proves a loaded public and secret key belong together: it checks the FIPS 204 `rho` prefix and `tr = SHAKE256(pk, 64)` encoded in the secret key, then signs a domain-separated test message (`LK66|keypair-selftest|...`) and verifies it with the public key. A mismatch raises `KeypairMismatchError` and the keeper will not start. (Second review, remaining finding 2.)
- `load_or_create_ed25519()` derives the public key from the secret key, compares it with any stored `.pub` file or trusted fingerprint, and runs the same self-test.

Documented
- `audit()` `SHIPPABLE` describes the in-process implementation plus the loaded chain state only. It does not certify deployment, external witnessing, rollback resistance, or operational security. `release_approved` stays `None`.

Reproducibility
- `requirements.txt` now requires `cryptography` and pins `dilithium-py==1.5.1`. liboqs is optional.
- `test_v066.py` skips (does not fail) the liboqs interop section and the live v0.65 path when those are absent, and prints the skipped names.
- Suite results: 99/99 passed, 0 skipped (`/workspace/code/.lkvenv/bin/python`, liboqs 0.16.0 + dilithium-py 1.5.1 + live v0.65); 95/95 passed, 4 skipped (fresh venv with only cryptography + dilithium-py; the four skipped checks are liboqs interop).

See the v0.66.2 section of `AUDIT_RESPONSE.md`.

## v0.66.1 - Audit point release (patch `b7d8d650`)
Parent: v0.66 / `e6a3b91c`. Existing v0.66 hybrid entries still verify (`e6a3b91c` stays in `KNOWN_PATCH_IDS`). Published on the Master Nebula site at lattice-keeper-v066/ (the same URL as v0.66).

Fixed
- `--demo` refuses to run if a key file already exists at the resolved path, or if `LK_KEY_FILE` / `LK_PQ_KEY_FILE` is set and the target directory is not empty, unless `--force` is passed. The key paths are printed before any signing. (Audit finding 1, MEDIUM.)
- `hybrid_message` requires 64 lowercase hex characters for fp, prev_hash and both key fingerprints (`_HEX_RE` uses `+`, not `*`). (Finding 2.)
- `checkpoint_message` validates `merkle_root` / `head_hash` as 64-hex, `hash_alg` via `_hasher`, and tree size / counts / timestamp as non-negative ints. A `|` inside the root is rejected. (Finding 3.)
- `verify_log` returns `MALFORMED` when `chain` or `checkpoints` is not a list (including `None`). `verify_inclusion` returns `(False, "malformed proof")` on `KeyError` / `TypeError` / `ValueError`. (Finding 4.)
- `audit()` `implementation_status` is `EMPTY`, `LEGACY_ONLY`, `MIXED`, or `SHIPPABLE`. `SHIPPABLE` only when the chain is non-empty and fully hybrid and the in-process checks pass. `release_approved` stays `None`. (Finding 5.)

Documented
- A log with no checkpoint can be truncated silently. The keeper warns on load when there are entries but no checkpoint. (Finding 7.)
- The state header (`patch_id`, `version`, `public_key_fingerprints`) is not authenticated. Verifiers must use the entries and `TrustedKeys`. (Finding 9.)
- `PATCH_UNKNOWN` / `GENESIS_MISMATCH` sit after signature checks; they are signer-side guards. (Finding 8, comment.)
- The genesis anchor lives in `GENESIS_IDS`, not `KNOWN_PATCH_IDS`. (Finding 11.)
- dilithium-py timings are given as a range, because they vary by machine. (Finding 14.)

Accepted, no code change
- The legacy `|`-injection fingerprint collision is a carried v0.65 weakness; hybrid entries use a JSON list and do not collide. Legacy stays classical-only. (Finding 6.)
- The genesis head is always SHA-256, even on a SHA3-256 chain, for v0.65 compatibility. (Finding 10.)
- The ML-DSA `.pub` file is not mode 0600; it is public key material. Secret keys stay 0600. (Finding 12.)

See `AUDIT_RESPONSE.md` for the finding-by-finding map and test names.

## v0.66 - Hybrid post-quantum (Ed25519 + ML-DSA-65)
Patch ID `e6a3b91c` - Parent v0.65 / `b3d8f407` - Genesis `fd0adf90`

Added
- Every log entry **and** every Merkle checkpoint carries two signatures over the same
  message: Ed25519 and ML-DSA-65 (NIST FIPS 204). Both must verify. A failure says which
  algorithm failed (or was missing).
- Signed message `sigv3-hybrid`: `LK66|sigv3-hybrid|Ed25519+ML-DSA-65|<hash>|<fp>|<genesis>|<prev>|<patch_id>|<ed key fingerprint>|<ML-DSA key fingerprint>`.
  Naming the algorithm pair in the signed text is what makes stripping a signature detectable.
- Chain hash now commits to both signatures, so removing either one breaks every later link.
- Downgrade checks: missing ML-DSA signature, entry relabelled legacy, legacy entry after a
  hybrid entry, changed algorithm id, changed hash label, log truncated below a signed checkpoint.
- Legacy mode: v0.65 (`sigv2`, Ed25519-only) logs verify only with `allow_legacy=True` and are
  always reported as "classical only, not post-quantum". A log mixing legacy + hybrid is
  reported as `MIXED_LEGACY_PREFIX_PLUS_HYBRID` and never as fully post-quantum. Legacy entries
  may only form a prefix of a log.
- Merkle tree (RFC 6962 / 9162 style, leaf/node domain separation), inclusion proofs, and
  hybrid-signed checkpoints (root, size, head, legacy/hybrid counts).
- Hash option: SHA-256 default, SHA3-256 selectable (`hash_alg="sha3_256"`), written into
  the signed message. Reasoning is in the code comment and README.
- ML-DSA-65 backends: liboqs (fast, preferred) or dilithium-py (pure Python, the same library
  the toroidal package uses). If neither is installed the keeper refuses to run; it never
  falls back to Ed25519-only.
- Tests: `test_v066.py` (63 checks) and `test_output.txt`.

Fixed / carried over
- Hybrid `fp_element` hashes a JSON list instead of `a|b|c` text, so a `|` in an artist or
  title can't make two different entries look the same (v0.65's formula is kept for legacy
  verification only).
- Key files are created exclusively with mode 0600; loose permissions are refused (same idea
  as the unreleased classical audit follow-up in `/workspace/code/lattice_keeper/v066`).
- A stored chain that fails verification is refused at start-up rather than extended.
- Public keys are never trusted from the log file; the verifier is given them.

Not carried over
- The generated Node.js bridge from v0.65 (it can only check Ed25519). It would need an
  ML-DSA verifier in JavaScript before it can serve v0.66 logs.
- v0.65 had no Guardian policy filter or Merkle tree in `lattice_keeper_v065.py`; the Merkle
  tree is new here, and no Guardian code was invented.

Naming note: `/workspace/code/lattice_keeper/v066/` already holds an earlier, separate,
classical-only "v0.66" (patch `a17d6e5c`, audit follow-ups to the Node bridge). This hybrid
release uses patch `e6a3b91c` and does not replace that file.

## v0.65 (kept for history) - patch `b3d8f407`
Production hardening audit: `patch_id` inside the signed payload (`sigv2`); `/api/chain`
verifies every proof before serving and fails closed; CORS allowlist and bearer token; explicit
lineage map; strict `Fp.from_hex`; `implementation_status` separated from `release_approved`
(reported as None). Signed with Ed25519 only, hashed with SHA-256. Full v0.64 -> v0.65 notes are
at the top of `lattice-keeper-v065/lattice_keeper_v065.py` on the site.
