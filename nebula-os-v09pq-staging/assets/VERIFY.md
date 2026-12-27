# Nebula OS v0.9-pq — Offline Release Verification Guide (SPEC §3.3; TESTS T-04R)

All commands below work completely **offline** using only public keys and pinned OpenSSL 3.5.10.

## 1. Verify Root & Operational Public Key Fingerprints
Confirm the SHA-256 fingerprints of `nebula-root-slhdsa256s.pub.pem` and `nebula-root-ed25519.pub.pem` match across the ISO (`/usr/share/nebula/keys/`), release page, and repository:
```bash
sha256sum nebula-root-slhdsa256s.pub.pem nebula-root-ed25519.pub.pem nebula-op-mldsa65.pub.pem nebula-op-ed25519.pub.pem
```

## 2. Verify Hybrid Release Signatures & ISO Hash (Automated Fail-Closed Verifier)
```bash
nebula-release-verify \
  --manifest manifest.json \
  --pub-dir ./keys \
  --iso nebula-os-0.9-pq-amd64.iso
```
Verification exits **0 (PASS)** only if:
- `root-statement.json` verifies under **both** `SLH-DSA-SHA2-256s` and `Ed25519` root keys
- `revocations.json` verifies under **both** root keys and neither the operational key nor release is revoked
- Operational key is within its validity window (<= 12 months)
- `manifest.json` verifies under **both** `ML-DSA-65` and `Ed25519` operational keys
- `anti_rollback_counter` satisfies `>= min_anti_rollback_counter`
- `nebula-os-0.9-pq-amd64.iso` SHA-256 matches `manifest.json`

## 3. Manual OpenSSL 3.5.10 Verification Commands (Copy-Paste)
```bash
OSSL=/opt/nebula-openssl-3.5/bin/openssl   # or any OpenSSL >= 3.5.0
$OSSL pkeyutl -verify -pubin -inkey keys/nebula-root-slhdsa256s.pub.pem -rawin -in keys/root-statement.json -sigfile keys/root-statement.json.sig.slhdsa
$OSSL pkeyutl -verify -pubin -inkey keys/nebula-root-ed25519.pub.pem    -rawin -in keys/root-statement.json -sigfile keys/root-statement.json.sig.ed25519
$OSSL pkeyutl -verify -pubin -inkey keys/nebula-op-ed25519.pub.pem      -rawin -in manifest.json            -sigfile manifest.json.sig.ed25519
$OSSL pkeyutl -verify -pubin -inkey keys/nebula-op-mldsa65.pub.pem      -rawin -in manifest.json            -sigfile manifest.json.sig.mldsa65
sha256sum -c SHA256SUMS
```
