# Lattice Keeper v0.66 - what changed, in plain language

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
  on this box. The pure-Python backend is far slower (about 7 ms to verify and 40 ms to sign per entry, so 100 entries sign in about 4 s) but works.

## Files
On this page: `lattice_keeper_v066.py`, `test_v066.py`, `README_v066.md`, `CHANGELOG.md`
and `requirements.txt`. **No private keys, test fixtures or zip archive are included.**

## Running it
Needs Python 3, `cryptography`, and one ML-DSA-65 library (`liboqs-python` with its liboqs
shared library, or `pip install dilithium-py`). Download the files into one folder, then run
`python3 test_v066.py`. The recorded result was 63/63 checks passed. Demo that signs 3 songs
(keys and chain are created in the *current* folder; keep them private):
`python3 lattice_keeper_v066.py --demo`

If no genuine ML-DSA library is found, the keeper stops with an error. It never quietly
signs with Ed25519 alone.
