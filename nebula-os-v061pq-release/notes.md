Nebula OS v0.6.1-pq is a pre-release. It builds on v0.5 and adds the post-quantum hybrid stack from the v0.6-pq staging build (v0.6-pq was built and tested but never published as its own release, so everything from it is included here), plus an offline bundle of 13 Master Nebula apps. Tested only in QEMU virtual machines; not yet on real hardware.

**Unsigned staging build.** The ISO is SHA-256 verified (see below), but it does not yet have an offline release signature. It awaits Jay's offline release key ceremony and a signed release manifest.

What's new in v0.6.1-pq:

**Offline Master Nebula Apps bundle (13 apps)**
- Installed under `/usr/share/nebula-apps/`, with a **Master Nebula Apps** launcher on the desktop, entries in the XFCE Applications menu for each app, and a local launcher (`nebula-app-launch`) that serves the apps from 127.0.0.1 only, so they run with no internet connection.
- The local servers listen on 127.0.0.1 only (ports 18420 and 18421).
- Mastering & Audio: Nebula Master v6.6, MasterBoost AI, Mastering Suite v6.1, Sacred Geometry Synth, Hz Player, Beat Reactor.
- Games: Superposition Chess v6 (with Biscuit & Pickle), Wave Pond, Battle Chess (Cosmic piece models bundled), Duo Breach (compiled and bundled locally so it runs offline).
- Labs & Tools: Soul Forge v2, BellNet v4, Grid Memory (runs its own local server on 127.0.0.1:18421).
- Libraries the apps need (such as Three.js, React and icon fonts) are included locally instead of loaded from the internet.
- The existing offline Nebula Chess 3D is still included.

**Post-quantum hybrid stack (carried from v0.6-pq)**
- Lattice Keeper hybrid Ed25519 + ML-DSA-65 ledger, anchored at genesis `fd0adf9005622e103f02115a50314d91f83dc705f1d685b16d45f52ad6b940b2`.
- Pinned post-quantum libraries: `cryptography 51.0.1`, `dilithium-py 1.5.1`, `kyber-py 1.2.0`.
- Lantern Watch v1.2.2 with `--require-hybrid` scan/verify.
- Night Watch v0.2-pq as a systemd user timer (`night-watch.timer`) that requires hybrid signatures.
- Nebula Guard v0.7.1, which restores checks from Jay's full Guard v0.6.
- Portable PQ Backup envelope (X25519 + ML-KEM-768, AES-256-GCM, optional hybrid Ed25519 + ML-DSA-65 signing).
- `nebula-pq-audit`, an on-OS post-quantum readiness checker.
- OpenSSH hybrid key exchange preference (`sntrup761x25519-sha512@openssh.com`) with classical fallback.
- Release manifest signing tool (`nebula-release-sign`) for the later offline key ceremony.
- The stale v0.4 strings in the About window are fixed.

Verification (QEMU):
- `verify_pq_deps.py` PASS as root and as user nebula (cryptography 51.0.1, dilithium-py 1.5.1, kyber-py 1.2.0; ML-DSA-65 sign/verify and ML-KEM-768 encaps/decaps OK).
- Boot-time hybrid ledger: HYBRID_VALID, chain valid (Ed25519 + ML-DSA-65).
- `night-watch.timer` enabled for the user.
- `nebula-pq-audit` ran and reported 3 PASS, 5 WARN and 5 INFO. The warnings are expected: no pinned keys or release signature until the key ceremonies, SSH keeps a classical fallback, and it exits non-zero because of the warnings.
- All 13 apps answered over local HTTP, and the Master Nebula Apps hub, Nebula Master v6.6, Superposition Chess v6, Beat Reactor, Duo Breach and Grid Memory were opened live in Firefox ESR.

Known limits (honest):
- Tested only in QEMU. Real hardware is untested.
- No offline release signature yet (see above).
- In QEMU with the `-cpu max` model, Firefox crashed on some 3D WebGL apps (a Mesa/LLVM software-graphics error). With `-cpu qemu64` those apps opened. 3D performance on real hardware is untested.
- Pure-Python post-quantum libraries are not hardened against timing side channels.
- Upstream Debian 12 parts stay classical: OpenSSL/TLS, APT and GnuPG package signing, and the UEFI Secure Boot chain.
- The desktop wallpaper still has "v0.4" painted on it (cosmetic only).

Download: nebula-os-0.6.1-pq-amd64.iso (1,545,584,640 bytes, 1.44 GiB). SHA-256: f38794b9a2d984c02eeccea3942e7826b7bb21eefd283008ce0b72b501bbd5b6. Check it against SHA256SUMS or nebula-os-0.6.1-pq-amd64.iso.sha256 before writing it to a USB stick.

Earlier releases, including v0.5, stay available on their own release pages.

JAY.01 · Copyright (c) 2026 Jay Vallea · Ideas by Jay Vallea, built with Another Intelligence.
