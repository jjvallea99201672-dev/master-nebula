# Nebula OS v0.9-pq — Classical Upstream Boundaries (SPEC §8, §14; TESTS T-13)

**Build label (r2):** `unsigned/staging hybrid-PQ build, QEMU-tested only (Nebula-controlled endpoints; offline release key ceremony and Ryzen hardware boot pending Jay)`

This r2 staging build does **not** claim that every cryptographic layer under Nebula's control is hybrid post-quantum and verified today. Release signing is **UNSIGNED** (Jay's offline key ceremony has not happened), and WireGuard/Rosenpass is **NOT CONFIGURED** on the shipped image (no live `wg0` tunnel). The design goal is hybrid protection for the layers Nebula controls; the table of what is actually verified in this build is below.

## What this staging build has verified, and what it has not

| Layer under Nebula's control | State in this r2 staging build | Scope |
|---|---|---|
| **TLS 1.3 key exchange** | Hybrid `X25519MLKEM768` negotiated, and a classical-only `X25519` client refused, by the live probe. | **Nebula-controlled endpoints and probes only.** The PQ stack is OpenSSL `3.5.10` under `/opt/nebula-openssl-3.5`. Debian's system binary `/usr/bin/openssl` remains `3.0.22` and is **not** post-quantum. This is not system-wide TLS. |
| **SSH key exchange** | Hybrid `mlkem768x25519-sha256` negotiated, and a classical-only `curve25519-sha256` client refused, by the live probe against Nebula's OpenSSH `10.0p2` in `/opt/nebula-openssh-10`. | Nebula's OpenSSH service. Host-key signatures stay classical Ed25519 (see boundaries below). |
| **File/backup encryption (NPQ1)** | Hybrid `X25519 + ML-KEM-768` round-trip, tamper, wrong-key, and missing-half drills recorded in the evidence bundle. | `nebula-pq-backup` / `nebula-usb-backup`. |
| **Release signing** | **UNSIGNED.** No release manifest signatures are present. Ephemeral test keys exercised the verifier; Jay's real offline ceremony is pending. | Not verified as a signed release. |
| **WireGuard session keys (Rosenpass PQ-PSK)** | **NOT CONFIGURED.** Rosenpass guard logic and loopback PSK rotation were checked in the sandbox. A live `wg0` kernel tunnel handshake and teardown are pending a hardware / two-host test. | Not a live tunnel. |

`nebula-pq probe` reports this honestly: when the overall result is `UNSIGNED` or `NOT CONFIGURED`, it prints `OVERALL: STAGING (UNSIGNED / NOT CONFIGURED)` and never `PASS`. Default (staging) exit code is `0` in that state, which is **not** a PASS. `nebula-pq probe --strict` exits non-zero when any layer is `UNSIGNED` or `NOT CONFIGURED`. See `VERIFY.md`.

## TLS scope

Debian's `/usr/bin/openssl` (`3.0.22`) remains the system OpenSSL binary. PQ OpenSSL `3.5.10` (`X25519MLKEM768`) is installed in `/opt/nebula-openssl-3.5` and is used by **Nebula-controlled endpoints and probes**. `/usr/local/bin/openssl` is a symlink to that `/opt` binary, so a shell whose `PATH` puts `/usr/local/bin` first may run 3.5.10; `/usr/bin/openssl` itself is unchanged Debian 3.0.22. Applications that call the system OpenSSL are not switched to hybrid TLS by this build.

## Upstream layers that remain classical

The following upstream layers remain **classical** in v0.9-pq and are NOT claimed to be post-quantum:

| Layer | Classical Algorithm | Why Classical (Upstream Boundary) | Nebula v0.9-pq Mitigation |
|---|---|---|---|
| **Firmware Secure Boot** | RSA-2048 / SHA-256 (UEFI / shim) | Shipping x86_64 UEFI firmware and shim chains do not support FIPS 204/205 signatures. | No PQ mitigation in v0.9 (upstream firmware boundary). Never claimed as PQ boot. |
| **Debian apt archive signing** | OpenPGP (RSA / Ed25519) | Debian 12 (Bookworm) upstream repositories use classical OpenPGP archive keys. | Nebula-controlled files are hashed into `nebula-system-manifest.json` and checked by `nebula-pq verify-system`. Release-manifest hybrid signatures (ML-DSA-65 + Ed25519) are the design, but this staging build is **UNSIGNED**. |
| **SSH host-key signatures** | Ed25519 | OpenSSH 10.0p2 provides FIPS 203 hybrid KEX (`mlkem768x25519-sha256`) but no FIPS PQ host-key signature algorithm in stable releases. | Nebula's OpenSSH KEX is hybrid-only (classical KEX removed). Host keys are generated per-install on first boot. Host-key PQ auth is upstream-blocked. |
| **TLS certificate signatures (WebPKI)** | RSA / ECDSA (X.509) | No public WebPKI CA issues ML-DSA certificates. | On Nebula-controlled endpoints, TLS 1.3 key exchange uses `X25519MLKEM768` in the strict profile (classical-only refused). Certificate signatures remain classical WebPKI. |
| **Linux kernel & module signing** | RSA / SHA-256 (PKCS#7) | Debian Bookworm kernel 6.1 module signing is classical. | No PQ mitigation in v0.9 (upstream kernel/distro boundary). Kernel and initrd hashes are pinned in the release manifest. |

**LUKS2 full-disk encryption note:** LUKS2 uses AES-256-XTS with Argon2id KDF. Symmetric 256-bit encryption is already quantum-resistant against Grover's algorithm; passphrase entropy is the practical limit. Nebula does not market LUKS2 as "PQ LUKS".
