# Nebula OS v0.9-pq — Classical Upstream Boundaries (SPEC §8, §14; TESTS T-13)

Nebula OS v0.9-pq makes every cryptographic layer under Nebula's control hybrid post-quantum (classical + NIST-standardised FIPS 203/204/205 PQ, or upstream Rosenpass Classic McEliece + Kyber-512 for WireGuard PSK rotation) and verifies each layer with live fail-closed probes.

The following upstream layers remain **classical** in v0.9-pq and are NOT claimed to be post-quantum:

| Layer | Classical Algorithm | Why Classical (Upstream Boundary) | Nebula v0.9-pq Mitigation |
|---|---|---|---|
| **Firmware Secure Boot** | RSA-2048 / SHA-256 (UEFI / shim) | Shipping x86_64 UEFI firmware and shim chains do not support FIPS 204/205 signatures. | No PQ mitigation in v0.9 (upstream firmware boundary). Never claimed as PQ boot. |
| **Debian apt archive signing** | OpenPGP (RSA / Ed25519) | Debian 12 (Bookworm) upstream repositories use classical OpenPGP archive keys. | Nebula-controlled files are hashed into `nebula-system-manifest.json` and checked by `nebula-pq verify-system`; release manifests use hybrid ML-DSA-65 + Ed25519. |
| **SSH host-key signatures** | Ed25519 | OpenSSH 10.0p2 provides FIPS 203 hybrid KEX (`mlkem768x25519-sha256`) but no FIPS PQ host-key signature algorithm in stable releases. | KEX is strictly hybrid-only (classical KEX removed). Host keys are generated per-install on first boot. Host-key PQ auth is upstream-blocked. |
| **TLS certificate signatures (WebPKI)** | RSA / ECDSA (X.509) | No public WebPKI CA issues ML-DSA certificates. | TLS 1.3 key exchange enforces `X25519MLKEM768` in strict profile (classical-only refused). Certificate signatures remain classical WebPKI. |
| **Linux kernel & module signing** | RSA / SHA-256 (PKCS#7) | Debian Bookworm kernel 6.1 module signing is classical. | No PQ mitigation in v0.9 (upstream kernel/distro boundary). Kernel and initrd hashes are pinned in the release manifest. |

**LUKS2 full-disk encryption note:** LUKS2 uses AES-256-XTS with Argon2id KDF. Symmetric 256-bit encryption is already quantum-resistant against Grover's algorithm; passphrase entropy is the practical limit. Nebula does not market LUKS2 as "PQ LUKS".
