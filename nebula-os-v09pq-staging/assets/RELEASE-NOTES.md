# Nebula OS v0.9-pq — Release Notes (Unsigned Staging Candidate)

## Current Status Label (Honest Grading per SPEC §1 & §13)
**Status:** `unsigned/staging hybrid-PQ build, QEMU-tested only (offline release key ceremony and Ryzen hardware boot test pending Jay)`

**Target Earned Label (only after Jay's offline key ceremony, Muse's independent audit, and Ryzen T-20 PASS):**
> Nebula OS v0.9-pq: a Debian-based live/installable amd64 system in which every cryptographic layer under Nebula's control — release signing, TLS key exchange, SSH key exchange, WireGuard session keys, and file/backup encryption — is hybrid post-quantum (classical + NIST-standardised PQ), verified by live probes that fail closed. Upstream classical boundaries remain and are named: firmware Secure Boot, Debian apt archive signing, and SSH host-key signatures.

## What Is Included in v0.9-pq
- **OpenSSL 3.5.10** (`/opt/nebula-openssl-3.5`): native FIPS 203/204/205 algorithms (`X25519MLKEM768`, `ML-KEM-768`, `ML-DSA-65`, `SLH-DSA-SHA2-256s`) with strict and compat TLS 1.3 profiles.
- **OpenSSH 10.0p2** (`/opt/nebula-openssh-10`): hybrid-only key exchange (`mlkem768x25519-sha256`); classical KEX removed; per-install Ed25519 host-key generation on first boot.
- **WireGuard + Rosenpass 0.2.3** (`/usr/local/bin/rosenpass`, `nebula-wg-rosenpass-guard`): Classic McEliece + Kyber-512 PQ-PSK rotation with strict stop-traffic / compat `DEGRADED` stale-PSK enforcement.
- **Hybrid File & USB Backup** (`nebula-pq-backup`, `nebula-usb-backup`, `nebula-npq1-ref-decrypt`): documented `NPQ1` format (`X25519 + ML-KEM-768 + AES-256-GCM + Ed25519 + ML-DSA-65`) with independent OpenSSL 3.5.10 reference decryptor.
- **Offline Release Signing & Verification** (`nebula-key-ceremony`, `nebula-release-verify`): zero private keys on the build machine or in the ISO; hybrid root (`SLH-DSA-SHA2-256s + Ed25519`) and operational (`ML-DSA-65 + Ed25519`) verification with revocation and anti-rollback enforcement.
- **Trust Center v0.9-pq & `nebula-pq` CLI:** live fail-closed probes (`PASS`, `FAIL`, `UNSIGNED`, `NOT CONFIGURED`, `DEGRADED`), classical boundary page, package drift detection (`nebula-pq verify-system`), NIST ACVP KAT runner, and verifiable exported reports.
- **Preserved v0.8-pq features:** Nebula Engram Studio + `poppler-utils`, 13 offline Master Nebula apps, `ufw`, WireGuard, unattended-upgrades, plus standalone `/usr/lib/nebula-observer/` telemetry module.

## Out of Scope for v0.9-pq (Explicitly Named per SPEC §14)
- PQ WebPKI / X.509 certificate signatures
- PQ UEFI Secure Boot firmware
- PQ Debian apt archive signing
- PQ SSH host-key signatures
- CMVP / FIPS module certification (algorithms implement FIPS 203/204/205 standards; no module here holds a CMVP certificate)
- Side-channel certification and formal verification
- Real-hardware Ryzen boot and Engram inference (untested until Jay completes T-20)
