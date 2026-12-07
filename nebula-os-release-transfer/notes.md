Nebula OS v0.2.1 changes the default desktop wallpaper to Jay's clean infinity/Earth splash (no painted panels). The original splash, with the painted panels, is kept in the image only as an extra choice in /usr/share/backgrounds/nebula-os. It is not the default.

Existing v0.2 installs can apply the new wallpaper with nebula-set-wallpaper. Copy the 1920x1080 PNG over /usr/share/backgrounds/nebula-os/nebula-os-v0.2-earth-1920x1080.png, install the script, then run nebula-set-wallpaper. Use sudo nebula-set-wallpaper --system to also update the LightDM greeter.

Otherwise this build is identical to v0.2.

Tested in QEMU only. Real-hardware results are pending.

SHA-256: 84e47aff190126793a8a495de1543e9877da3c05e4fdeb53165e68bb2189670c
Size: 1478950912 bytes (1.4 GiB)

Check the download: sha256sum -c SHA256SUMS

JAY.01
