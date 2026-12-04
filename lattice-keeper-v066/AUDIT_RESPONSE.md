# Lattice Keeper — responses to the independent audits

v0.66.2 and v0.66.3 notes are in the sections at the end of this file. The v0.66.1 response below is kept as written.

# Lattice Keeper v0.66.1 — response to the independent audit

Copyright Jay Vallea, all rights reserved. Operator: JVallea99. Signed: JAY.01.
Written by Another Intelligence at Jay Vallea's direction.

Published on the Master Nebula site at the same URL as v0.66: lattice-keeper-v066/.

- Audited file: v0.66 hybrid, patch `e6a3b91c`. Verdict: **ADOPT WITH FIXES**.
- This response: v0.66.1, patch `b7d8d650`, parent `e6a3b91c`.
- `e6a3b91c` stays in `KNOWN_PATCH_IDS`, so existing v0.66 hybrid entries still verify.
- Tests: `/workspace/code/.lkvenv/bin/python test_v066.py` (liboqs 0.16.0 + dilithium-py 1.5.1). Result: **87/87 passed**. See `test_output.txt`.

The original v0.66 changelog entry is kept below this point release in `CHANGELOG.md`. It is not rewritten.

## Finding map

### 1. MEDIUM — `--demo` could sign with an existing `./keeper.key` — **FIXED**
`--demo` now prints the resolved Ed25519 and ML-DSA-65 key paths, then refuses (exit 2) if a key file already exists at those paths, or if `LK_KEY_FILE` / `LK_PQ_KEY_FILE` is set and the target directory is not empty, unless `--force` is passed. A fresh empty directory is allowed.

Tests:
- `finding 1: --demo refuses in a directory that already has keeper.key`
- `finding 1: --demo prints the key paths before refusing`
- `finding 1: existing key file is unchanged (no demo signatures written under it)`
- `finding 1: --demo refuses when LK_KEY_FILE is set and the directory is not empty`
- `finding 1: --force overrides the env-var / existing-key refusal`
- `finding 1: --demo is allowed in a fresh empty directory`

### 2. LOW — `hybrid_message` accepted empty hex fields — **FIXED**
`_HEX_RE` now uses `+`. `fp`, `prev_hash` and both fingerprints must be exactly 64 lowercase hex characters.

Tests:
- `finding 2: hybrid_message rejects empty, short, or non-hex fp/prev/fingerprints`
  (covers the auditor's empty-string probes A5/A6/J7)

### 3. LOW — `checkpoint_message` did not validate its fields — **FIXED**
`merkle_root` and `head_hash` must be 64-hex; `hash_alg` is checked with `_hasher`; `tree_size`, `legacy_entries`, `hybrid_entries` and `timestamp` must be non-negative ints (not bools, not strings). A `|` inside the root is rejected.

Tests:
- `finding 3: checkpoint_message rejects a '|' inside merkle_root` (auditor probe J5)
- `finding 3: checkpoint_message rejects an empty merkle_root`
- `finding 3: checkpoint_message rejects a non-int tree_size`
- `finding 3: checkpoint_message rejects a bad hash_alg via _hasher`

### 4. LOW — malformed input raised instead of returning a result — **FIXED**
`verify_log` returns `MALFORMED` when `chain` or `checkpoints` is not a list, including `None`. `verify_inclusion` returns `(False, "malformed proof")` on `KeyError`, `TypeError` or `ValueError`.

Tests:
- `finding 4: verify_log(chain=None) returns MALFORMED, does not raise` (I12)
- `finding 4: verify_log(checkpoints=None) returns MALFORMED, does not raise` (I11)
- `finding 4: verify_inclusion({}) returns (False, 'malformed proof')` (I14)

### 5. LOW — `audit()` said `SHIPPABLE` for an empty or legacy-only chain — **FIXED**
`implementation_status` is now `EMPTY`, `LEGACY_ONLY`, `MIXED`, or `SHIPPABLE`. `SHIPPABLE` only when the in-process checks pass and the chain is non-empty and fully hybrid. `release_approved` stays `None`.

Tests:
- `finding 5: audit() of an empty chain is EMPTY, not SHIPPABLE` (J3/J4)
- `finding 5: audit() of a non-empty hybrid chain is SHIPPABLE`
- `finding 5: audit() of a legacy-only chain is LEGACY_ONLY, not SHIPPABLE`
- `finding 5: audit() of a mixed chain is MIXED, not SHIPPABLE`

### 6. Legacy `|`-injection in the v0.65 fingerprint formula — **ACCEPTED**
This is a carried v0.65 weakness. The hybrid formula uses a JSON list and does not collide. Legacy entries stay labelled "classical only, not post-quantum". Dropping legacy verification would be the only full fix; that would break v0.65 log reading, which v0.66 promised to keep. Noted in `CHANGELOG.md`. No code change.

### 7. Truncation without a checkpoint is undetectable — **DOCUMENTED**
A shorter log is a valid log; only a signed checkpoint pins the length. The README now states this plainly. `verify_log` adds a warning note when there are entries but no checkpoint, and the keeper logs a warning on load in that case.

Tests:
- `finding 7: verify_log notes that a log with no checkpoint can be truncated silently`
- `finding 7: a log truncated after deleting the checkpoint verifies as a shorter log`
- `finding 7: loading a chain with entries but no checkpoint logs a warning`

### 8. `PATCH_UNKNOWN` / `GENESIS_MISMATCH` sit after signature checks — **DOCUMENTED** (comment)
A comment in `verify_entry` now says these are signer-side guards, not typical tamper outcomes. An attacker without the keys still fails at the signature or the fingerprint first. The check order is unchanged.

### 9. State header is not authenticated — **DOCUMENTED**
`verify_log`'s docstring, a comment on `get_state`, and the README now say that `patch_id`, `version` and `public_key_fingerprints` in the file header are metadata. Verifiers must use the entries and `TrustedKeys`.

Tests:
- `finding 9: tampering with the unauthenticated state header does not change verify_log`

### 10. Genesis head is always SHA-256, even on a SHA3-256 chain — **ACCEPTED**
Documented as v0.65 compatible in the existing `genesis_head()` docstring. Harmless: `prev_hash` is a constant, and entry hashes still use the chain's algorithm. No change.

### 11. `fd0adf90` was in `KNOWN_PATCH_IDS` — **FIXED** (separate set)
The genesis anchor now lives in `GENESIS_IDS`. It is no longer a signable patch id. `verify_genesis_anchor` checks `anchor in GENESIS_IDS` and `patch_id in KNOWN_PATCH_IDS`.

Tests:
- `finding 11: genesis anchor is in GENESIS_IDS, not KNOWN_PATCH_IDS`
- `e6a3b91c remains in KNOWN_PATCH_IDS so v0.66 entries still verify`

### 12. ML-DSA `.pub` file is not mode 0600 — **ACCEPTED**
The `.pub` file is public key material. Secret keys are still created at mode 0600. No change. The "key files are 0600" claim is about secret keys.

### 13. liboqs interop and live v0.65 path were not verified by the auditor — **RECORDED HERE**
The auditor ran the v0.66 suite with dilithium-py only: 52/52 passed, 0 failed. The 11 checks not run were the liboqs interop section and the live v0.65 upgrade path, skipped because that machine had no liboqs and did not load the v0.65 module. The auditor did confirm a hand-built legacy-prefix upgrade.

This environment has both libraries and the live v0.65 module at `/workspace/websites/master-nebula/lattice-keeper-v065/lattice_keeper_v065.py`. Results in `test_output.txt`:

- Full v0.66.1 suite, liboqs-python 0.16.0.2 (liboqs 0.16.0) plus dilithium-py 1.5.1: **87/87 passed**.
- Section 9 (interop): a dilithium-py signature verifies under liboqs, a liboqs signature verifies under dilithium-py, a forged message is rejected by both, and a 10-entry log signed with dilithium-py verifies using liboqs.
- Section 5 (live v0.65): a log produced by the real v0.65 code verifies in legacy mode, is refused in strict mode, upgrades in place to 4 legacy + 3 hybrid entries (`MIXED_LEGACY_PREFIX_PLUS_HYBRID`, never fully post-quantum), and `audit()` reports `LEGACY_ONLY` or `MIXED` rather than `SHIPPABLE`.
- The earlier v0.66 run on this same box was 63/63, with the same libraries, before these audit fixes.

### 14. dilithium-py timing varies by machine — **DOCUMENTED**
The README no longer quotes a single "~4 s" figure. It now gives an honest range: about 4–9 seconds to sign 100 entries and about 0.7–1.4 seconds to verify, depending on the machine (this box: 3.8 s / 0.7 s in the v0.66.1 run; the auditor's VM: about 8.9 s / 1.4 s). liboqs remains the preferred backend (this run: 166 ms to sign 100 entries, 26 ms to verify). Prefer liboqs when it is available.

## What was not changed
- The live Master Nebula site was not updated. v0.66 (`e6a3b91c`) stays up until Jay asks for this point release to be published.
- No private keys are included. The fixtures are still a public key plus signatures only.
- "Another Intelligence" wording and the JAY.01 / Copyright Jay Vallea header are kept.

## v0.66.2 — response to the second review (t868)

- Reviewed file: v0.66.1, patch `b7d8d650`. Verdict: **ADOPT WITH REMAINING FIXES**.
- This response: v0.66.2, patch `72df8d67`, parent `b7d8d650`.
- `e6a3b91c` and `b7d8d650` stay in `KNOWN_PATCH_IDS`, so existing v0.66 and v0.66.1 hybrid entries still verify.
- Published on the Master Nebula site at the same URL as v0.66 and v0.66.1: lattice-keeper-v066/.
- No private keys are included.

### Remaining finding 1 — configurable genesis was inconsistent — **FIXED** (immutable genesis)

The constructor still accepted a custom `genesis_anchor`, but verification only accepted membership in `GENESIS_IDS` (the canonical `fd0adf90`). Custom genesis is not used in the tests or in `--demo`.

**Design choice:** make genesis immutable. `require_canonical_genesis()` is called from `SoulForgeBroadcastKeeper.__init__` and from `genesis_head()`. Any other value raises `GenesisAnchorError` with a message that names the canonical anchor. Verifiers continue to check `GENESIS_IDS`, which still contains only `fd0adf90`. The alternative (threading a trusted genesis into every verifier, never reading it from the log) was not taken, because nothing in this tree actually needs a second genesis, and a half-supported parameter is what the review objected to.

Tests:
- `constructor accepts the canonical genesis (default fd0adf90)`
- `constructor rejects a custom genesis_anchor with GenesisAnchorError`
- `genesis_head() also rejects a non-canonical anchor`
- `e6a3b91c and b7d8d650 stay accepted patch ids (v0.66 / v0.66.1 entries still verify)`
- `e6a3b91c and b7d8d650 remain in KNOWN_PATCH_IDS so earlier hybrid entries still verify`

### Remaining finding 2 — ML-DSA key-pair matching was unchecked — **FIXED**

`load_or_create_mldsa()` still checks that the files exist and have the right lengths. After a load (and after a fresh keygen) it now also:

1. Checks FIPS 204 correspondence: the secret key embeds `rho` (first 32 bytes, must equal the public key prefix) and `tr` (bytes 64–128), and `tr` must equal `SHAKE256(pk, 64)`.
2. Signs the domain-separated message `LK66|keypair-selftest|Ed25519+ML-DSA-65|v0.66.2` with the secret key and verifies that signature with the public key.

A mismatch raises `KeypairMismatchError`; the keeper will not start. The same correspondence check is applied to Ed25519: the public key is derived from the secret key, compared with any stored `.pub` file or trusted fingerprint, and the same self-test is run.

Tests:
- `matching ML-DSA-65 public/secret pair loads`
- `mismatched ML-DSA-65 public/secret pair from two keypairs is refused`
- `ML-DSA-65 secret key with corrupted tr is refused even if rho matches`
- `matching Ed25519 secret loads (public key derived from the secret)`
- `matching Ed25519 secret plus stored .pub loads`
- `Ed25519 secret paired with a different key's .pub is refused`

### SHIPPABLE vs production approval — **DOCUMENTED** (kept `release_approved` as `None`)

The second review asked that `SHIPPABLE` not be read as a completed production security audit. The `audit()` `release_note` and the README now say that `implementation_status` describes the in-process implementation plus the loaded chain state only. It does not certify deployment, external witnessing, rollback resistance, or operational security. `release_approved` stays `None`.

Tests:
- `SHIPPABLE note says it does not certify deployment, witnessing, rollback, or operational security`
- `release_approved stays None`

### Reproducibility of the suite — **FIXED**

The first independent attempt at v0.66.1 stopped at import because neither liboqs nor dilithium-py was installed. `requirements.txt` now requires `cryptography` and pins `dilithium-py==1.5.1`. liboqs-python is optional. The suite skips (does not fail) the liboqs interop section and the live v0.65 path when those are absent, and prints the skipped names.

Recorded runs (see `test_output.txt` and `test_output_clean_venv.txt`):

- Full suite, `/workspace/code/.lkvenv/bin/python`, liboqs-python 0.16.0.2 (liboqs 0.16.0) plus dilithium-py 1.5.1, live v0.65 module present: **99/99 passed, 0 skipped**.
- Fresh temporary venv with only `cryptography` and `dilithium-py==1.5.1` (this box also had the live v0.65 module, so those checks still ran): **95/95 passed, 4 skipped**. The four skipped checks are the liboqs interop tests.

## v0.66.3 — merge from an independent remediation build

- This response: v0.66.3, patch `9154f570`, parent `72df8d67`.
- `e6a3b91c`, `b7d8d650` and `72df8d67` stay in `KNOWN_PATCH_IDS`, so existing v0.66, v0.66.1 and v0.66.2 hybrid entries still verify.
- Published on the Master Nebula site at the same URL as v0.66, v0.66.1 and v0.66.2: lattice-keeper-v066/.
- Credit: **independent remediation build** (inbox t869), a second party's own v0.66.2 attempt built from our v0.66.1.

### What was merged

Their public-key file creation used `O_CREAT|O_EXCL` and `fsync` instead of `Path.write_bytes`. That is a genuine improvement we did not have: a `.pub` cannot be silently replaced if another process created it between the existence check and the write. v0.66.3 adds `_write_new_public()` with the same exclusive-create + fsync pattern (and unlinks a partial file on failure). If the public write fails after a newly created secret, the orphan secret is removed so a split pair is not left on disk.

Tests:
- `exclusive public-key write creates the file with the exact bytes`
- `public key file is not group/world-writable`
- `exclusive public-key write refuses if the file already exists`
- `existing public-key file is not overwritten`
- `load_or_create_mldsa will not replace a pre-existing .pub when the secret is missing`
- `load_or_create_mldsa still writes a matching exclusive .pub`

### What was not merged, and why a new patch id is better

They kept `PATCH_ID = "b7d8d650"` and set `PATCH_VERSION = "v0.66.2"`, describing the id as retained "pending an authorized release." Reusing a signed lineage identifier is worse than issuing a new one:

- `patch_id` is inside the signed message. New entries that still carry `b7d8d650` are indistinguishable from v0.66.1 entries, even though the implementation changed.
- Our v0.66.2 is already live with patch `72df8d67`. Their `KNOWN_PATCH_IDS` does not include that id, so a log signed by the live keeper verifies as `PATCH_UNKNOWN` under their verifier. Our keeper still verifies their `b7d8d650` entries, because we kept the old ids.
- Their own suite, once a backend was available, was **89/90**: the leftover v0.66.1 identity check still required `PATCH_VERSION == "v0.66.1"` while they had already advertised v0.66.2. Keeping the old id made that self-check inconsistent.

A new patch id (`9154f570`) lets earlier entries verify and makes new entries identifiable. Their caution about not inventing a lineage id before publication is understandable for an unpublished local copy, but a point release that changes the implementation should not reuse the previous signed id.

Their other work (immutable genesis, ML-DSA sign/verify challenge) was already covered in our v0.66.2, which also rejects custom genesis in `genesis_head()`, checks FIPS 204 `rho`/`tr`, and checks Ed25519 correspondence. Those were not replaced.

Recorded runs for v0.66.3:
- `/workspace/code/.lkvenv/bin/python`: **105/105 passed, 0 skipped**.
- Fresh venv with only `cryptography` and `dilithium-py==1.5.1`: **101/101 passed, 4 skipped** (liboqs interop).
