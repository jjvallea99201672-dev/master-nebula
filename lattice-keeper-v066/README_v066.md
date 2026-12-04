# Lattice Keeper v0.66.3 - what changed, in plain language

Point release `9154f570` of v0.66.2 (`72df8d67`). Existing v0.66, v0.66.1 and v0.66.2 entries still verify. New ML-DSA-65 public-key files are created exclusively and fsynced (merged from an independent remediation build). See `CHANGELOG.md` and `AUDIT_RESPONSE.md`.

Copyright Jay Vallea, all rights reserved. Operator: JVallea99. Signed: JAY.01.
Written by Another Intelligence at Jay's direction.

## What "post-quantum" means here
Today's everyday signatures (Ed25519, like v0.65 used) can be forged by a big enough quantum
computer running Shor's method. Nobody has one yet, but a log signed today should still be
trustworthy years from now. NIST has published signature standards built to survive this:
**ML-DSA** (FIPS 204, formerly "Dilithium"). v0.66 uses **ML-DSA-65**, the middle strength,
the same one your toroidal package uses.

## What v0.66 does
- Every log entry gets **two** signatures on the **same** message: Ed25519 *and* ML-DSA-65.
- Both must pass. If one fails, the error says which one. Safe if either method is ever broken.
- The signed message includes the name of the method pair. If someone deletes the ML-DSA
  signature to make the log look old-style, that is caught and reported as a **downgrade**.
- A **Merkle tree** summarises the whole log in one hash. A **checkpoint** signs that hash
  with both methods. Anyone can then prove one entry is in the log with about 6-7 small
  hashes instead of the whole log, and cutting off the end of the log is noticed.
- **Old v0.65 logs still verify**, but only if you ask for legacy mode, and they are always
  stamped **"classical only, not post-quantum"**. They are never counted as hybrid. You can keep
  adding v0.66 entries to an old log; it is then labelled "legacy prefix + hybrid".

## What is still classical (be honest about it)
- **Ed25519** is still half of every signature. It is only the ML-DSA half that protects you
  against a quantum computer. That's the point of "hybrid".
- **Old v0.65 entries** are Ed25519-only forever. A checkpoint can lock them in from the day it
  is made, but it can't prove they weren't forged before that day.
- **SHA-256** is kept. A quantum computer only halves a hash's strength (256-bit becomes about
  128-bit), which is still out of reach, so there's no need to replace it. SHA3-256 is available
  as an option; it's different, not stronger.
- The v0.65 **Node bridge** is not ported (it can't check ML-DSA yet).
- ML-DSA and the library are newer than Ed25519; hybrid is the careful way to adopt them.

## Costs
- ML-DSA-65 signature: **3309 bytes** (Ed25519: 64). Public key 1952 bytes (32), secret key 4032 bytes.
- A hybrid entry is about 7 KB as JSON (a v0.65 entry was about 0.6 KB), so a 100-entry log is about 730 KB.
- Speed is fine with liboqs: signing 100 entries took about 0.15 s, verifying them about 0.02 s
  on the machine where this was first built. The pure-Python (dilithium-py) backend is much slower, and the time varies by machine: about 4–9 seconds to sign 100 entries and about 0.7–1.4 seconds to verify (roughly 40–90 ms to sign and 7–14 ms to verify per entry). Prefer liboqs when it is available.

## What "SHIPPABLE" means (and what it does not)
`audit()` may report `implementation_status` of `SHIPPABLE` when the in-process
checks pass and the loaded chain is non-empty and fully hybrid. That label
describes the implementation plus the loaded chain state only. It does **not**
certify deployment, external witnessing, rollback resistance, or operational
security. `release_approved` is always `None`. Production approval is a
separate review.

## Files
On this page: `lattice_keeper_v066.py`, `test_v066.py`, `README_v066.md`, `CHANGELOG.md`,
`AUDIT_RESPONSE.md` and `requirements.txt`. **No private keys, test fixtures or zip archive are included.**

## Running it
Needs Python 3 and the packages in `requirements.txt` (`cryptography` and pinned
`dilithium-py==1.5.1`). `liboqs-python` plus the liboqs shared library is optional and
preferred when present. Download the files into one folder, then run `python3 test_v066.py`.
The liboqs interop section and the live v0.65 path are skipped (not failed) when those
are not present; skipped names are printed. Recorded results for v0.66.3: **105/105 passed,
0 skipped** with liboqs plus dilithium-py and the live v0.65 module; **101/101 passed,
4 skipped** in a clean venv with only `cryptography` and `dilithium-py` (the four skipped
checks are the liboqs interop tests). Demo that signs 3 songs:
`python3 lattice_keeper_v066.py --demo`

`--demo` prints the key paths it will use, then **refuses** if a key file already exists
there (for example `./keeper.key` in the current folder), or if `LK_KEY_FILE` /
`LK_PQ_KEY_FILE` is set and the target directory is not empty. Use a fresh empty
directory, or pass `--force` only if you really intend to sign with that key.
Never run `--demo` in a folder that holds a real or adopted key.

If no genuine ML-DSA library is found, the keeper stops with an error. It never quietly
signs with Ed25519 alone.

## Checkpoints pin the length
A log with no checkpoint can be truncated silently: anyone holding a copy can drop
the tail, repair `current_hash`, and the shorter log still verifies. A hybrid-signed
checkpoint pins the length (and the Merkle root). Make a checkpoint when you care
about that. The keeper warns if it loads a chain that has entries but no checkpoint.

## The state header is not a signature
The top-level fields `patch_id`, `version` and `public_key_fingerprints` in the
JSON file are metadata. They are not authenticated. A verifier must use the
entries themselves and the trusted public keys (`TrustedKeys`), never those
header fields alone.

