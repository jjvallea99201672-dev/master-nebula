Nebula OS v0.7-pq is a pre-release. It builds on v0.6.1-pq and adds Nebula Engram Studio, an optional local offline Another Intelligence with its own document memory. Everything from v0.6.1-pq is still included: the post-quantum hybrid stack and the offline bundle of 13 Master Nebula apps. Tested only in QEMU virtual machines; not yet on real hardware.

**Unsigned staging build.** The ISO is SHA-256 verified (see below), but it does not yet have an offline release signature. It awaits Jay's offline release key ceremony and a signed release manifest.

What's new in v0.7-pq:

**Nebula Engram Studio (optional local Another Intelligence)**
- Based on the open-source `dynamic-engram-engine` by Marcin Titkin (Apache 2.0), an offline C++ engine for the `Qwen4-35B-A3B` model with its Engram table. It runs fully offline, with no Python and no extra runtime dependencies. The upstream project was closed by its author on 2026-12-21 as a v0.9-alpha preview, so this is a fixed snapshot.
- Two engine builds: one for CPUs with AVX-VNNI (Intel 12th gen and newer, AMD Zen 5 and newer) and one with an AVX2 fallback so it can also run on older x86-64 CPUs such as AMD Ryzen 4000/5000 (Zen 2/3). The launcher `nebula-engram` checks the CPU and picks the right build automatically. It defaults to `--native`, because upstream retired its tiered cache mode for quality reasons.
- The AVX2 fallback was checked bit-for-bit against the AVX-VNNI instruction across 2,000,336 test cases, and the two shipped builds (GCC 12, Debian 12) gave identical results on all 61 engine kernel outputs.
- Local document memory: `/ingest` and `/remember` store documents in `.engram_delta` files in `~/engrams`. TXT, MD, DOCX, ODT, EPUB and CSV can be ingested.
- A **Nebula Engram Studio — Local Another Intelligence** entry in the Applications menu, plus `nebula-engram-setup`, which checks the CPU, RAM, free disk space and model files, and can print the model download commands (`nebula-engram-setup --download`). The setup tool never downloads anything by itself.
- Installed under `/opt/nebula-engram/` (about 2.7 MB). The existing offline Ollama Another Intelligence helper is still included; Engram Studio is an extra, not a replacement.
- The model weights are **not** in the ISO. They are about 44 GB (about 23 GB model file + about 21 GB Engram file; roughly 45 GB in total) and are downloaded once from `unsloth/Qwen4-35B-A3B-GGUF` on Hugging Face.

Verification:
- The v0.6.1-pq base ISO still matches its published SHA-256 (`f38794b9…`).
- Both BIOS and UEFI boot menus were tested in QEMU and show "Nebula OS 0.7-pq".
- Compared with v0.6.1-pq, the only changes inside the system are the Nebula Engram Studio files and the version labels. All Engram files are owned by root, their libraries resolve on Debian 12, `--help` works, the desktop entry validates, and the AVX2 build contains no `vpdpbusd` instructions.
- An independent audit of the Engram package before the build found no blockers and reproduced the bit-exactness test with 0 mismatches.

Known limits (honest):
- Real inference with the model weights has not been tested yet, and speed on real hardware, including the AVX2 fallback on Ryzen, is unmeasured.
- The model needs about 7 GiB of RAM (16 GB recommended), about 44 GB of disk space, and works best on an NVMe SSD. A live USB session without persistence cannot hold the model files.
- PDF ingest needs `pdftotext` (poppler-utils), which is not included in this image yet. TXT, MD, DOCX, ODT, EPUB and CSV still work. Until document ingest is proven further, ingest only your own documents.
- Engram Studio works with one model only (`Qwen4-35B-A3B`).
- The engine has no network access, but the one-time model download uses the internet.
- Tested only in QEMU. Real hardware is untested.
- No offline release signature yet (see above).
- The limits listed for v0.6.1-pq still apply.

Download: nebula-os-0.7-pq-amd64.iso (1,545,584,640 bytes, 1.44 GiB). SHA-256: 5020f6bdecd50b0ca913ba0645767119fad146df1f8897f79f7829d2b76807a8. Check it against SHA256SUMS or nebula-os-0.7-pq-amd64.iso.sha256 before writing it to a USB stick.

Earlier releases, including v0.6.1-pq and v0.5, stay available on their own release pages.

JAY.01 · Copyright (c) 2026 Jay Vallea · Ideas by Jay Vallea, built with Another Intelligence.
