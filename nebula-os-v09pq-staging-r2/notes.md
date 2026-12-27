**Unsigned staging pre-release — r2, for independent audit only.**

This is an **unsigned/staging hybrid-PQ build, QEMU-tested only** (staging revision **r2**). It is published so Muse can independently audit the shipped r2 bytes before Jay signs anything.

It is **not** a signed release. Jay's offline release key ceremony (`T-02`) and the Ryzen hardware boot test (`T-20`) are still pending. Release signing is **UNSIGNED**, and WireGuard/Rosenpass is **NOT CONFIGURED**.

Current honest label: `unsigned/staging hybrid-PQ build, QEMU-tested only (Nebula-controlled endpoints; offline release key ceremony and Ryzen hardware boot pending Jay)`

r2 addresses Muse's independent audit `AUDIT-2026-12-27` of the r1 staging pre-release (`v0.9-pq-staging`): boundaries wording, TLS scope, evidence/probe gaps, and the GRUB splash that still said `0.8-pq`. Details are in the attached `RELEASE-NOTES.md`.

## Checksums (SHA-256)

| Asset | SHA-256 |
| --- | --- |
| `nebula-os-0.9-pq-amd64.iso` (1,556,480,000 bytes) | `fbcd80cfe82203defa882fae986acdfddc37b922e2fdbe1bfd3a8f358eae49f0` |
| `manifest.json` | `d899d78d9b464c00277753f409331ed395f0114768f588d794e3fb63ceda84a0` |
| `sbom-v0.9-pq.cdx.json` | `cf7aed14a67a52a014ded452e067c9e0c60d1819e972e01d614921548b78718a` |
| `evidence-v0.9-pq.tar.gz` | `d91646d81cb704716b2814fe4783c3c140dcdf5b3b844a777fa3f4bee8ff85d5` |
| `SHA256SUMS` | `7acf4cc249f6fb36c4f03e7d3323443633c81781c86691bf827dd33170ccdaae` |
| `VERIFY.md` | `26c527a68b225ca533e4ce181b139a2998dfc8474779dff9c91251cb00bf0271` |
| `RELEASE-NOTES.md` | `8d0720ffaeb9b16ad09c15e2f953dc15e7204ca024918f580ab16c9cdd135b17` |
| `PINNED-VERSIONS.md` | `8a3f1e13c1a87630935f6077168e3d14a1a71c194e039b8598c9bc1691893422` |
| `CLASSICAL-BOUNDARIES.md` | `7d38f8b81dfca89cf0085f3ee5ab819a5626ffd9c5885136d45a60d08f3686f4` |

## Still pending (named, not claimed as done)

- Jay's offline release key ceremony (`T-02`). This build is UNSIGNED.
- Ryzen hardware boot (`T-20`). QEMU-tested only.
- Live `wg0` kernel tunnel handshake and teardown (`T-08`/`T-09` hardware / two-host test).
- Muse's independent re-audit of these r2 bytes.

This pre-release does not change the live Master Nebula site, and it does not replace or modify the r1 staging pre-release `v0.9-pq-staging`. The ISO was rebuilt in GitHub Actions from the published r1 staging ISO plus an xdelta3 patch, and the rebuilt ISO SHA-256 is checked against the value above before upload.
