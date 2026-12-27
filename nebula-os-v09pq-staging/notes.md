**Unsigned staging pre-release — for independent audit only.**

This is an **unsigned/staging hybrid-PQ build, QEMU-tested only**. It is published so Muse can independently audit the shipped bytes before Jay signs anything.

It is **not** a signed release. Jay's offline release key ceremony (`T-02` / real `T-04R`) and the Ryzen hardware boot test (`T-20`) are still pending.

Current honest label: `unsigned/staging hybrid-PQ build, QEMU-tested only (offline release key ceremony and Ryzen hardware boot test pending Jay)`

## Checksums (SHA-256)

| Asset | SHA-256 |
| --- | --- |
| `nebula-os-0.9-pq-amd64.iso` (1,556,480,000 bytes) | `d35d3868e2fd9b98ebdba79f53b5b9002ced920829658a348a8f317a640b65da` |
| `manifest.json` | `abc7da4c4bfb1b8d494234c344863a46d3ca5169a62ca8e0aea1aba852742e40` |
| `sbom-v0.9-pq.cdx.json` | `cf7aed14a67a52a014ded452e067c9e0c60d1819e972e01d614921548b78718a` |
| `evidence-v0.9-pq.tar.gz` | `38c07135121e039ddf810003b8f76f187a97d0409c6fb59dc5d34e30fbf422c2` |
| `SHA256SUMS` | `0984a08a7c7f21cd4e142ca64d6e1b974077a5d07a20769f7494b0fb126430fa` |
| `VERIFY.md` | `6c135df837cacc242f87012985f93457b5e300387604b092eb439b2488631da8` |
| `RELEASE-NOTES.md` | `6e8e7a270c2c7e5e2a727c71f3d3ac9960ea74d887b03f0d65a60b3ff2857a62` |
| `PINNED-VERSIONS.md` | `15757395ec3079b9198fbbc4daa54b819fbafceae3211c3711eb4b5ec202d9ad` |
| `CLASSICAL-BOUNDARIES.md` | `89cc41957ccefb384dc55b20b1c08cff887fa6ab6a0b61c9bb1381105b142559` |

## Acceptance status

Builder evidence covers `T-01` through `T-22`. 20 of 22 passed on the build machine / QEMU. Still pending Jay: `T-02` / real `T-04R` (air-gapped offline key ceremony) and `T-20` (Ryzen hardware boot and probe run).

## Known caveats

- The carried-over GRUB background image (`boot/grub/splash.png`) still shows `0.8-pq` graphic text. Menu entries and the OS itself read `0.9-pq`.
- In `T-15`, `filesystem.squashfs`, the SBOM, and all 31 Nebula files are bit-for-bit identical across two clean builds, while `xorriso`'s random GPT Disk GUID varies the outer ISO hash.

This pre-release does not change the live Master Nebula site. The ISO was rebuilt in GitHub Actions from the published v0.8-pq ISO plus an xdelta3 patch, and the rebuilt ISO SHA-256 is checked against the value above before upload.
