# Nebula OS v0.9-pq — Offline Release Verification Guide (SPEC §3.3; TESTS T-04R)

**Build label (r2):** `unsigned/staging hybrid-PQ build, QEMU-tested only (Nebula-controlled endpoints; offline release key ceremony and Ryzen hardware boot pending Jay)`

This staging build is **UNSIGNED**. The signature steps below describe how a later signed release is checked. They cannot succeed on these r2 bytes, because no release signatures or real release public keys are present. A missing signature is **UNSIGNED**, not PASS.

Debian's `/usr/bin/openssl` (`3.0.22`) remains the system binary. PQ OpenSSL `3.5.10` (`X25519MLKEM768`) lives in `/opt/nebula-openssl-3.5` for **Nebula-controlled endpoints and probes**, not system-wide TLS.

All signature commands below are intended to work completely **offline** using only public keys and pinned OpenSSL 3.5.10, after Jay's offline ceremony.

## 1. Verify Root & Operational Public Key Fingerprints
Confirm the SHA-256 fingerprints of `nebula-root-slhdsa256s.pub.pem` and `nebula-root-ed25519.pub.pem` match across the ISO (`/usr/share/nebula/keys/`), release page, and repository. Those real public keys are not in this unsigned staging build.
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

On this unsigned staging build, do not treat a hash match in `SHA256SUMS` as a signature PASS.

## 3. Manual OpenSSL 3.5.10 Verification Commands (Copy-Paste)
Use the `/opt` PQ OpenSSL, not Debian `/usr/bin/openssl` 3.0.22:
```bash
OSSL=/opt/nebula-openssl-3.5/bin/openssl   # or any OpenSSL >= 3.5.0
$OSSL pkeyutl -verify -pubin -inkey keys/nebula-root-slhdsa256s.pub.pem -rawin -in keys/root-statement.json -sigfile keys/root-statement.json.sig.slhdsa
$OSSL pkeyutl -verify -pubin -inkey keys/nebula-root-ed25519.pub.pem    -rawin -in keys/root-statement.json -sigfile keys/root-statement.json.sig.ed25519
$OSSL pkeyutl -verify -pubin -inkey keys/nebula-op-ed25519.pub.pem      -rawin -in manifest.json            -sigfile manifest.json.sig.ed25519
$OSSL pkeyutl -verify -pubin -inkey keys/nebula-op-mldsa65.pub.pem      -rawin -in manifest.json            -sigfile manifest.json.sig.mldsa65
sha256sum -c SHA256SUMS
```

## 4. Trust Center probe exit codes (staging vs strict)

`nebula-pq probe` runs the live probes. Overall status is `FAIL` if any layer fails, else `DEGRADED` if any layer is degraded, else `UNSIGNED` if release signing is unsigned, else `NOT CONFIGURED` if a layer is not configured, else `PASS`.

When the overall status is `UNSIGNED` or `NOT CONFIGURED`, the text report prints exactly:

```text
OVERALL: STAGING (UNSIGNED / NOT CONFIGURED)
```

It does **not** print `OVERALL: PASS` in that state. JSON output (`nebula-pq probe --json`, and Trust Center `GET /api/v1/pq/probes`) includes `overall_status` plus `overall_label`. When overall is `UNSIGNED` or `NOT CONFIGURED`, `overall_label` is `STAGING (UNSIGNED / NOT CONFIGURED)`.

| Mode | Command | Exit 0 | Exit non-zero |
|---|---|---|---|
| Staging (default) | `nebula-pq probe` | overall is `PASS`, `UNSIGNED`, or `NOT CONFIGURED` | overall is `FAIL` or `DEGRADED` |
| Strict | `nebula-pq probe --strict` | overall is `PASS` only | overall is `FAIL`, `DEGRADED`, `UNSIGNED`, or `NOT CONFIGURED` |

On this r2 image the baseline overall status is `UNSIGNED` (release signing) with WireGuard/Rosenpass `NOT CONFIGURED`. Default `nebula-pq probe` therefore exits **0** and prints `OVERALL: STAGING (UNSIGNED / NOT CONFIGURED)`. That exit 0 is **not** a PASS. `nebula-pq probe --strict` exits **1** on the same baseline.

## 5. WireGuard / Rosenpass scope (T-08, T-09)
Rosenpass guard logic and loopback PSK rotation were verified in the sandbox. A live `wg0` kernel tunnel handshake and teardown are pending a hardware / two-host test. The shipped probe reports `wireguard_rosenpass: NOT CONFIGURED`.
