Nebula OS v0.8-pq is a pre-release. It builds on v0.7-pq and adds PDF ingest for Nebula Engram Studio, an encrypted USB backup/restore helper, and updated version labels across the system and boot screens. Everything from v0.7-pq is still included: Nebula Engram Studio, the post-quantum hybrid stack and the offline bundle of 13 Master Nebula apps. Tested only in QEMU virtual machines; not yet on real hardware.

**Unsigned staging build.** The ISO is SHA-256 verified (see below), but it does not yet have an offline release signature. It awaits Jay's offline release key ceremony and a signed release manifest.

What's new in v0.8-pq:

**PDF ingest for Nebula Engram Studio**
- Debian 12 `poppler-utils` (`pdftotext` 22.12.0) is now installed, so Nebula Engram Studio can ingest PDF documents as well as TXT, MD, DOCX, ODT, EPUB and CSV. `nebula-engram-setup` now reports "pdftotext present: PDF ingest available".

**Security and recovery**
- New `/usr/local/bin/nebula-usb-backup`: an encrypted USB backup and restore helper for the Lattice Keeper ledger and keys. It wraps `nebula-pq-backup` (hybrid X25519 + ML-KEM-768 key exchange, AES-256-GCM encryption, Ed25519 + ML-DSA-65 signatures), writes a `.sha256` sidecar next to each backup, and supports `--dry-run`. Keep a separate offline copy of the backup keys; a backup cannot be restored without them.
- `ufw` (default deny incoming, allow outgoing, enabled), `wireguard-tools` and `unattended-upgrades` (Debian security updates, no automatic reboot, not run on the live USB) were already present in v0.7-pq and were checked again in this build; they are unchanged.

**Version labels**
- The main version labels now say 0.8-pq: `os-release`, `/etc/motd`, the Calamares installer branding, the Ledger OS name, the About dialog, the Plymouth boot splash, the GRUB/ISOLINUX boot-menu splash graphics and menus, and the ISO volume ID `NEBULA_OS_0_8_PQ`. The genesis anchor is unchanged.
- Some older version strings remain in file header comments and in `/etc/issue` and `/etc/issue.net` (console and network login banners, which still say 0.3).

Verification:
- The v0.7-pq base ISO still matches its published SHA-256 (`5020f6bd…`), and v0.6.1-pq is unchanged.
- Both BIOS and UEFI boot menus were tested in QEMU and show "Nebula OS 0.8-pq".
- The internal `sha256sum.txt` of the ISO checks out.
- `pdftotext`, `ufw`, `wg`, `unattended-upgrades`, `nebula-engram` and `nebula-engram-setup` were checked inside the image, and `nebula-usb-backup` passed a full encrypted backup and restore round trip with signature verification.

Known limits (honest):
- Real inference with the Engram model weights has not been tested yet, and speed on real hardware, including the AVX2 fallback on Ryzen, is unmeasured.
- The Engram model weights are **not** in the ISO. They are about 44 GB (roughly 45 GB in total) and are downloaded once separately.
- PDF ingest is installed but has not yet been tested end to end with a real PDF. Until document ingest is proven further, ingest only your own documents.
- Tested only in QEMU. Real hardware is untested.
- No offline release signature yet (see above).
- The limits listed for v0.7-pq and v0.6.1-pq still apply.

Download: nebula-os-0.8-pq-amd64.iso (1,547,141,120 bytes, 1.44 GiB). SHA-256: f58f4aca93e156de0bc30ef7822d3a6249fc72b7bd555b3204336ee4b741a70a. Check it against SHA256SUMS or nebula-os-0.8-pq-amd64.iso.sha256 before writing it to a USB stick.

Earlier releases, including v0.7-pq, v0.6.1-pq and v0.5, stay available on their own release pages.

JAY.01 · Copyright (c) 2026 Jay Vallea · Ideas by Jay Vallea, built with Another Intelligence.
