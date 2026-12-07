Nebula OS v0.2.2 adds the basic apps and Nebula Chess to v0.2.1. The clean infinity/Earth desktop wallpaper and everything else from v0.2.1 are unchanged.

What's new:
- VLC 3.0.24 media player, now the default app for audio and video files.
- LibreOffice 7.4.7: Writer, Calc and Impress (with the GTK3 integration).
- Atril 1.26 document viewer, now the default app for PDF files.
- galculator 2.1.4 calculator.
- zip. xarchiver, p7zip-full and unzip were already included in v0.2.1.
- Nebula Chess: Jay's 3D chess game from the Master Nebula site, bundled offline in /usr/share/nebula-chess (three.js is included locally, so no internet is needed). Open it from the "Nebula Chess" desktop icon or the Whisker menu (Games). It runs in Firefox from a small local server on 127.0.0.1.

In total, 140 packages were added and none were removed compared with v0.2.1.

Tested in QEMU only (UEFI with Secure Boot ON, 4 GB RAM, software CPU emulation). The system booted to the desktop, and VLC, LibreOffice Writer, Atril and galculator all opened.

3D chess note: the Nebula Chess page opened in the VM's Firefox and showed its controls, but the 3D board did not finish loading in that software-graphics VM (the VM's emulated CPU lacks AVX, and Firefox draws with software OpenGL). The same bundled files render the full 3D board in a browser on the build box. So the 3D board is not verified in the VM, and real-hardware results are pending. Jay's feedback from real hardware is welcome.

SHA-256: 3425b796b583167366981c3989247f306fc2a5066ce5416012ac02bbb2a11477
Size: 1591083008 bytes (1.5 GiB)

Check the download: sha256sum -c SHA256SUMS

JAY.01
