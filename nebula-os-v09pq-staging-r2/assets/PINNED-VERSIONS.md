# Nebula OS v0.9-pq — Pinned Upstream Versions & Hashes (SPEC §11)

| Component | Pinned Version | Upstream Source / SHA-256 | Notes |
|---|---|---|---|
| **Debian Base** | Debian 12 (Bookworm) amd64 | Repack of Nebula OS v0.8-pq (`f58f4aca93e156de0bc30ef7822d3a6249fc72b7bd555b3204336ee4b741a70a`) | Snapshot base kernel `6.1.0-57-amd64` |
| **OpenSSL (PQ stack for Nebula-controlled endpoints and probes; system `/usr/bin/openssl` remains Debian 3.0.22)** | `3.5.10` (1 Dec 2026) | `openssl-3.5.10.tar.gz` SHA-256 `809c73022dfbda5dc7c6c6908cb838d59cbbace61c02f4e6b5cbf0b3c456ca03` | Installed at `/opt/nebula-openssl-3.5`; native FIPS 203/204/205 in `default` provider (not CMVP-validated) |
| **OpenSSH (Hybrid KEX)** | `10.0p2` | `openssh-10.0p2.tar.gz` SHA-256 `021a2e709a0edf4250b1256bd5a9e500411a90dddabea830ed59cef90eb9d85c` | Installed at `/opt/nebula-openssh-10`; linked to OpenSSL 3.5.10; `mlkem768x25519-sha256` only |
| **Rosenpass (WG PQ-PSK)** | `0.2.3` | `rosenpass-x86_64-linux-0.2.3.tar` SHA-256 `53158a8c339e3be1a9520b91c33a9e83eab05ea49af346cdb7e6eec522f2318b` | Static-pie binary at `/usr/local/bin/rosenpass`; Classic McEliece + Kyber-512 (not FIPS ML-KEM) |
| **WireGuard Tools** | `1.0.20210914-1+b1` | Debian 12 `wireguard-tools` | Classical Noise/X25519 tunnel with Rosenpass PQ-PSK rotation |
| **Backup & Ledger Crypto Venv** | `cryptography==51.0.1`, `kyber-py==1.2.0`, `dilithium-py==1.5.1` | Pinned wheel hashes in `/usr/lib/nebula-pq/requirements-pq.txt` | Pure-Python PQ libs are not timing side-channel hardened |
| **Trust Center & Probe CLI** | `nebula-pq v0.9-pq` / `nebula-trust-center 1.2` | Local Nebula OS sources hashed in `nebula-system-manifest.json` | Live fail-closed probes; zero config-only PASS |
