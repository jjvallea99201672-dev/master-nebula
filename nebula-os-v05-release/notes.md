Nebula OS v0.5 is a pre-release. It supersedes v0.4, which was built and tested but never published, so everything from v0.4 is included here. Tested only in QEMU virtual machines with Secure Boot on; not yet on real hardware.

What's new in v0.5:
- **Nebula Guard v0.7**: Jay's local integrity, pattern and persistence checker (his v0.6 design, with seven fixes). Run `nebula-guard ~` in a terminal, or open the "Nebula Guard" page in Nebula Trust Center and press "Verify home folder".
  - Hashes the scripts and programs in a folder into a receipt chained from the genesis hash fd0adf90…, flags risky patterns, and with `--check-persistence` checks cron, autostart, systemd units, shell profiles and running processes, both system-wide and for your user. It only reads them.
  - The receipt and allowlist are signed with hybrid Ed25519 + ML-DSA-65 signatures, the same pair the Lattice Keeper ledger uses, so a tampered receipt or allowlist fails `--verify`.
  - A normal run no longer quietly accepts changes. You accept changes with `--update-receipt`.
  - It skips pipes and device files, so it can't hang, and it no longer flags its own code.
  - If the signing libraries are missing it says UNSIGNED and never PASS.
  - 100% local, with no network calls.
  - An optional daily check is off by default. Turn it on with `systemctl --user enable --now nebula-guard.timer`.
- **Security fix: test root shell closed on installed systems.** Versions 0.2 to 0.4 kept a QEMU test hook on installed systems. Anyone with physical access could add `nebula.test=1` at the boot menu and get a root shell on the serial port. The installer now removes and masks that hook, and it also refuses to start unless the system is running from the live medium. The live USB still has it for testing. Anyone with physical access to a live USB already has full control of it anyway.
- Version 0.5 across the boot menu, splash, About window, installer and Honest Limits page.

Included from v0.4:
- Firewall (ufw) on from the first boot: incoming connections dropped, outgoing allowed. Automatic Debian security updates on installed systems.
- Nebula Recovery: encrypted, signed backups of the ledger and its keys to a USB stick (ML-KEM-768 + X25519, AES-256-GCM, Ed25519 + ML-DSA-65). It does not back up personal files.
- WireGuard client (import a .conf from your VPN provider).
- Music kit: Audacity, EasyTAG and ffmpeg.
- An About window and fixed branding.
- Offline Another Intelligence helper: Ollama on the processor only, listening on 127.0.0.1 only. No model is included; it downloads one when you ask.
- A slimmer image, with about 186 MB of caches, non-English locales, man pages and docs removed.
- Nebula Trust Center 1.1 (now with the Guard page), the Lattice Keeper ledger v0.66.3, Nebula Keep persistence and the Calamares installer.

Known limits (honest):
- Restoring a Nebula Recovery backup rolls the ledger back to the backup point. Newer entries are kept in a snapshot. A refused restore isn't recorded in the ledger.
- Nebula Guard is a pattern checker, not an antivirus. Its signing key is in your home folder, so malware running as you could re-sign a receipt. Browser profile folders (.mozilla and the Trust Center's own Firefox profile) and .cache are skipped because they change every few seconds.
- Real hardware is untested; QEMU only.
- English only. French and other locales were removed in v0.4.
- Downloading a model for the Another Intelligence helper was not tested from the build machine.
- The installed-system fix for the test shell was checked on the live system by running the installer's own removal step; a full Calamares install of v0.5 was not done.
- Minor boot noise: console-setup fails once, a WireGuard tunnel tries to connect once when imported, and the firewall summary leaves out mDNS.

Download: nebula-os-0.5-amd64.iso (1,450,639,360 bytes). SHA-256: cd816685862891b75a022c979a1b98a2712f515de27e50537263aca4965da711. Check it against SHA256SUMS before writing it to a USB stick.

Known cosmetic leftovers: the desktop wallpaper still has "v0.4" painted on it, and the About window's checksum hint still names the 0.4 file name. Both are fixed in the next build.

JAY.01 · Copyright (c) 2026 Jay Vallea · Ideas by Jay Vallea, built with Another Intelligence.
