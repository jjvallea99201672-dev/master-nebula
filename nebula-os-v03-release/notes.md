Nebula OS v0.3 adds Nebula Trust Center v1.0 to v0.2.2 and fixes two problems found in v0.2.2, one of them a security issue with file ownership. Everything else from v0.2.2 (VLC, LibreOffice, Atril, galculator, Nebula Chess, Nebula Keep and the Calamares installer) is kept.

What's new in v0.3:
- Nebula Trust Center v1.0: a local, read-only verification dashboard. Open it from the "Nebula Trust Center" desktop icon. It runs a small local server on 127.0.0.1:18770 only and opens in its own Firefox window.
- It checks the Lattice Keeper ledger (entries, signatures and Merkle checkpoints) using Lattice Keeper's own verification code, and reports boot integrity (UEFI, Secure Boot, kernel) as "reported, not attested".
- Signed verification reports: "Save signed report" writes a report signed with hybrid Ed25519 + ML-DSA-65 signatures to ~/Nebula-Reports/.
- nebula-verify-report: a stand-alone checker, included in each saved report, for checking a report on another machine.
- Honest status words: it says FORENSIC_FAIL (red) when a check fails, and a failure is recorded in its audit log and can't be cleared from the app. The genesis reference is shown as "Claimed / unverified" until it is compared with an independent reference; the claimed value is never replaced. A running service alone never gives a green status.
- Recovery, migration, key vault and system-wide crypto scanning from the v1 spec are not implemented in v1.0 and are shown as "Not implemented in v1.0".

Fixes:
- Trust Center Secure Boot detection: the Trust Center read the wrong firmware variable, so the Secure Boot state was never read. Fixed; it now reports Secure Boot as enabled correctly.
- SECURITY (file ownership): in v0.2.2, 143 system files (including files in sudoers.d and the ledger program) were owned by uid 1000. On an installed system this would let the first user gain root or alter the ledger. In v0.3 all of these files are owned by root. Users of v0.2.2 should move to v0.3.

Known limitations:
- The wallpaper art and the Plymouth boot splash still say v0.2.
- The Nebula Chess 3D board is untested on real hardware (the test VM has only software graphics, and the board stayed on its loading screen there).

Tested in QEMU with OVMF Secure Boot (4 GB RAM, software CPU emulation). The system booted, and the Trust Center showed "Partially verified" against the real ledger (7 entries, 4 checkpoints). A signed report verified inside the VM and on a second machine, and a tampered copy was rejected. VLC and Nebula Chess launched. Real-hardware results are pending.

SHA-256: 2dc652a17d742560a9fe7f8664d1f88283bda884ea37275f2360e163aabdf5cf
Size: 1590722560 bytes (1.5 GiB)

Check the download: sha256sum -c SHA256SUMS

JAY.01
