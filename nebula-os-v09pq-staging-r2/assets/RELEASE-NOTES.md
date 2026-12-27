# Nebula OS v0.9-pq — Release Notes (Unsigned Staging Candidate, r2)

## Current Status Label (Honest Grading per SPEC §1 & §13)
**Status:** `unsigned/staging hybrid-PQ build, QEMU-tested only (Nebula-controlled endpoints; offline release key ceremony and Ryzen hardware boot pending Jay)`

This is staging revision **r2**. It addresses Muse's independent audit `AUDIT-2026-12-27` of the r1 staging pre-release: boundaries wording, TLS scope, evidence/probe gaps, and the GRUB splash that still said `0.8-pq`. It is **not signed**. Nothing in this revision completes Jay's offline key ceremony or the Ryzen hardware boot.

**Target Earned Label (only after Jay's offline key ceremony, Muse's independent audit, and Ryzen T-20 PASS):**
> Nebula OS v0.9-pq: a Debian-based live/installable amd64 system in which every cryptographic layer under Nebula's control — release signing, TLS key exchange, SSH key exchange, WireGuard session keys, and file/backup encryption — is hybrid post-quantum (classical + NIST-standardised PQ), verified by live probes that fail closed. Upstream classical boundaries remain and are named: firmware Secure Boot, Debian apt archive signing, and SSH host-key signatures.

That target label is **not earned** by this r2 build. Release signing is **UNSIGNED**, and WireGuard/Rosenpass is **NOT CONFIGURED**.

## r2 changes after AUDIT-2026-12-27
- **Wording (Finding 1, T-21):** `CLASSICAL-BOUNDARIES.md` no longer says, in the present tense, that every cryptographic layer under Nebula's control is hybrid and verified. These notes, `VERIFY.md`, and the Trust Center boundaries page use the staging label above.
- **TLS scope (Finding 2):** Debian's `/usr/bin/openssl` (`3.0.22`) remains the system binary. PQ OpenSSL `3.5.10` (`X25519MLKEM768`) lives in `/opt/nebula-openssl-3.5` for **Nebula-controlled endpoints and probes**, not system-wide TLS.
- **Evidence and probes (Finding 3):** `evidence/T-10/` and `evidence/T-11/` contain the NPQ1 drill transcripts. `evidence/T-14/` adds stale Rosenpass PSK, tampered manifest, and config drift drills through the Trust Center probe. Probe output prints `OVERALL: STAGING (UNSIGNED / NOT CONFIGURED)` instead of looking like PASS, and `--strict` exits non-zero on `UNSIGNED` or `NOT CONFIGURED`.
- **T-08 / T-09:** Rosenpass guard logic and loopback PSK rotation were verified in the sandbox. Live `wg0` kernel tunnel handshake and teardown are pending a hardware / two-host test.
- **GRUB splash:** `boot/grub/splash.png` now reads `NEBULA OS 0.9-pq`. The BIOS `isolinux/splash.png` was updated the same way.

## What Is Included in v0.9-pq
- **OpenSSL 3.5.10** (`/opt/nebula-openssl-3.5`): native FIPS 203/204/205 algorithms (`X25519MLKEM768`, `ML-KEM-768`, `ML-DSA-65`, `SLH-DSA-SHA2-256s`) with strict and compat TLS 1.3 profiles, for Nebula-controlled endpoints and probes. System `/usr/bin/openssl` stays Debian `3.0.22`.
- **OpenSSH 10.0p2** (`/opt/nebula-openssh-10`): hybrid-only key exchange (`mlkem768x25519-sha256`); classical KEX removed; per-install Ed25519 host-key generation on first boot.
- **WireGuard + Rosenpass 0.2.3** (`/usr/local/bin/rosenpass`, `nebula-wg-rosenpass-guard`): Classic McEliece + Kyber-512 PQ-PSK rotation with strict stop-traffic / compat `DEGRADED` stale-PSK enforcement. On this image the tunnel is **NOT CONFIGURED**; live `wg0` handshake and teardown are pending.
- **Hybrid File & USB Backup** (`nebula-pq-backup`, `nebula-usb-backup`, `nebula-npq1-ref-decrypt`): documented `NPQ1` format (`X25519 + ML-KEM-768 + AES-256-GCM + Ed25519 + ML-DSA-65`) with independent OpenSSL 3.5.10 reference decryptor.
- **Offline Release Signing & Verification** (`nebula-key-ceremony`, `nebula-release-verify`): zero private keys on the build machine or in the ISO; hybrid root (`SLH-DSA-SHA2-256s + Ed25519`) and operational (`ML-DSA-65 + Ed25519`) verification with revocation and anti-rollback enforcement. This staging build is **UNSIGNED**.
- **Trust Center v0.9-pq & `nebula-pq` CLI:** live fail-closed probes (`PASS`, `FAIL`, `UNSIGNED`, `NOT CONFIGURED`, `DEGRADED`), classical boundary page, package drift detection (`nebula-pq verify-system`), NIST ACVP KAT runner, and verifiable exported reports.
- **Preserved v0.8-pq features:** Nebula Engram Studio + `poppler-utils`, 13 offline Master Nebula apps, `ufw`, WireGuard, unattended-upgrades, plus standalone `/usr/lib/nebula-observer/` telemetry module.

## Still pending (named, not claimed as done)
- Jay's offline release key ceremony (T-02). This build is UNSIGNED.
- Ryzen hardware boot (T-20). QEMU-tested only.
- Live `wg0` kernel tunnel handshake and teardown (T-08/T-09 hardware / two-host test).
- Muse's independent re-audit of these r2 bytes.

## Out of Scope for v0.9-pq (Explicitly Named per SPEC §14)
- PQ WebPKI / X.509 certificate signatures
- PQ UEFI Secure Boot firmware
- PQ Debian apt archive signing
- PQ SSH host-key signatures
- System-wide TLS via Debian `/usr/bin/openssl` 3.0.22
- CMVP / FIPS module certification (algorithms implement FIPS 203/204/205 standards; no module here holds a CMVP certificate)
- Side-channel certification and formal verification
- Real-hardware Ryzen boot and Engram inference (untested until Jay completes T-20)
