#!/usr/bin/env python3
"""
Deterministic BellNet gen-hash art.

The 39-byte hash fully determines the picture: structural parameters come
from fixed byte slots, and a PCG64 RNG is seeded from the entire hash for
stars, satellite rings and sub-pixel jitter. The same hash always yields
the same PNG.

# Bytes 0-1 count, 2-3 growth q, 4-7 spiral angles, 8 arms, 14-17 hue/glow.
# Bytes 10-13 place and scale the form; 18-24 set density, navy, first radius,
# and how closely neighbouring discs kiss. The full 39-byte hash seeds the RNG.

Byte map (index 0 is the first byte of the hash):
  0-1   discs per arm (8..23)
  2-3   geometric growth ratio q of disc radii (1.07..1.24)
  4-5   spiral angle step (10..52 degrees)
  6-7   start angle
  8     number of spiral arms (1..6)
  9     arm split (cools later arms slightly; feeds cyan into their rims and glow)
  10-11 centre offset
  12-13 global scale
  14-15 overall gold/cyan mix (rims and glow)
  16-17 glow strength
  18    satellite density
  19-20 navy background tint
  21-22 first disc radius
  23-24 packing (how closely consecutive discs kiss)
  25-38 plus the full hash: SeedSequence for the RNG
"""

from __future__ import annotations

import argparse
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

DEFAULT_HASH = (
    "0ee643049941717e30807f80302b5bcf4e959544ccf9918d1d797f3d25674c894bba6e53666f94"
)

# House gold from the 13-disc plot (body + highlight) and cyan for rims/glow.
GOLD = np.array([212.0, 175.0, 55.0], dtype=np.float64)
GOLD_HI = np.array([255.0, 215.0, 90.0], dtype=np.float64)
CYAN = np.array([86.0, 216.0, 226.0], dtype=np.float64)
FONT = "/workspace/horizonless/video5/fonts/InterHL-Regular.ttf"


def parse_hash(s: str) -> bytes:
    h = "".join(s.split()).lower()
    if h.startswith("0x"):
        h = h[2:]
    # Bytes 0-24 drive features; all bytes seed the RNG. Accept 25+ bytes
    # (e.g. 64-hex SHA-256 such as the Lattice Keeper anchor, or 78-hex BellNet gen hash).
    if len(h) % 2 or len(h) < 50:
        raise ValueError(f"expected at least 50 hex characters (25 bytes), got {len(h)}")
    return bytes.fromhex(h)


def u16(b: bytes, i: int) -> int:
    return (b[i] << 8) | b[i + 1]


def unit16(b: bytes, i: int) -> float:
    return u16(b, i) / 65535.0


def lerp(a, b, t):
    return a + (b - a) * t


def params_from_hash(b: bytes) -> dict:
    if len(b) < 25:
        raise ValueError(f"expected at least 25 bytes, got {len(b)}")
    n_discs = 8 + (u16(b, 0) % 16)                       # 8..23
    q = 1.07 + unit16(b, 2) * 0.17                       # 1.07..1.24
    dtheta = np.deg2rad(10.0 + unit16(b, 4) * 42.0)      # 10..52 deg
    theta0 = unit16(b, 6) * (2 * np.pi)
    n_arms = 1 + (b[8] * 6 // 256)                       # 1..6
    arm_split = b[9] / 255.0                             # gold/cyan split
    ox = (b[10] / 255.0 - 0.5) * 0.06
    oy = (b[11] / 255.0 - 0.5) * 0.06
    scale = 0.80 + unit16(b, 12) * 0.16                  # 0.80..0.96
    mix = unit16(b, 14)
    glow = 0.55 + unit16(b, 16) * 0.70
    sat_density = b[18] / 255.0
    navy = np.array([
        6.0 + b[19] * 6 / 255.0,
        8.0 + ((b[19] ^ b[20]) * 6 / 255.0),
        16.0 + b[20] * 12 / 255.0,
    ], dtype=np.float64)
    r0 = 0.014 + unit16(b, 21) * 0.016                   # first disc, fraction of size
    kiss = 0.84 + unit16(b, 23) * 0.20                   # 0.84..1.04 (1 = just touching)
    return dict(
        n_discs=n_discs, q=q, dtheta=float(dtheta), theta0=float(theta0),
        n_arms=n_arms, arm_split=arm_split, ox=float(ox), oy=float(oy),
        scale=scale, mix=mix, glow=glow, sat_density=sat_density,
        navy=navy, r0=r0, kiss=kiss,
    )


def soft_disc(canvas, cx, cy, r, color, feather=1.6, fill=1.0):
    h, w = canvas.shape[:2]
    pad = int(np.ceil(r + feather + 2))
    x0, y0 = max(0, int(np.floor(cx - pad))), max(0, int(np.floor(cy - pad)))
    x1, y1 = min(w, int(np.ceil(cx + pad))), min(h, int(np.ceil(cy + pad)))
    if x1 <= x0 or y1 <= y0 or r <= 0:
        return
    yy, xx = np.ogrid[y0:y1, x0:x1]
    d = np.hypot(xx - cx, yy - cy)
    alpha = np.clip((r + feather * 0.5 - d) / max(feather, 1e-6), 0.0, 1.0) * fill
    if alpha.max() <= 0:
        return
    a = alpha[..., None]
    canvas[y0:y1, x0:x1] = canvas[y0:y1, x0:x1] * (1.0 - a) + color * a


def soft_ring(canvas, cx, cy, r, width, color, feather=1.4, fill=1.0):
    h, w = canvas.shape[:2]
    pad = int(np.ceil(r + width + feather + 2))
    x0, y0 = max(0, int(np.floor(cx - pad))), max(0, int(np.floor(cy - pad)))
    x1, y1 = min(w, int(np.ceil(cx + pad))), min(h, int(np.ceil(cy + pad)))
    if x1 <= x0 or y1 <= y0 or r <= 0:
        return
    yy, xx = np.ogrid[y0:y1, x0:x1]
    d = np.hypot(xx - cx, yy - cy)
    alpha = np.clip((width * 0.5 + feather * 0.5 - np.abs(d - r)) / max(feather, 1e-6), 0.0, 1.0) * fill
    if alpha.max() <= 0:
        return
    a = alpha[..., None]
    canvas[y0:y1, x0:x1] = canvas[y0:y1, x0:x1] * (1.0 - a) + color * a


def add_glow(canvas, color_img, radius, strength):
    if radius < 0.5 or strength <= 0:
        return
    k = int(max(3, radius * 2)) | 1
    blurred = cv2.GaussianBlur(color_img, (k, k), radius)
    canvas += blurred * strength


def next_path_radius(pr, dtheta, target_dist):
    """Next spiral radius so the chord length equals target_dist."""
    c = np.cos(dtheta)
    # pr2^2 - 2 pr pr2 c + pr^2 - D^2 = 0
    a = 1.0
    b = -2.0 * pr * c
    c0 = pr * pr - target_dist * target_dist
    disc = b * b - 4 * a * c0
    if disc < 0:
        # angle is wide enough that even pr2=pr may be shorter than D;
        # fall back to law of cosines with a slightly larger radius
        return pr + target_dist
    r1 = (-b + np.sqrt(disc)) / 2.0
    r2 = (-b - np.sqrt(disc)) / 2.0
    cands = [r for r in (r1, r2) if r > pr * 0.5]
    return max(cands) if cands else pr + target_dist


def disc_layout(p, size):
    """Build kissing spiral arms, then scale and centre them in the frame."""
    n = p["n_discs"]
    rd = np.array([p["r0"] * size * (p["q"] ** i) for i in range(n)], dtype=np.float64)
    # path radii along one arm
    pr = np.zeros(n, dtype=np.float64)
    pr[0] = rd[0] * 1.25  # a little breathing room at the nucleus
    for i in range(n - 1):
        D = p["kiss"] * (rd[i] + rd[i + 1])
        pr[i + 1] = next_path_radius(pr[i], p["dtheta"], D)

    pts = []  # (x, y, r, arm, i) in a temporary coordinate system about the origin
    for arm in range(p["n_arms"]):
        arm_ang = p["theta0"] + arm * (2 * np.pi / p["n_arms"])
        for i in range(n):
            th = arm_ang + i * p["dtheta"]
            x = pr[i] * np.cos(th)
            y = pr[i] * np.sin(th)
            pts.append((float(x), float(y), float(rd[i]), arm, i))

    # bounding radius including disc bodies
    span = max(np.hypot(x, y) + r for x, y, r, _, _ in pts)
    margin = 0.13 * size  # room for caption and a quiet border
    # vertical centre sits a touch high, so the caption doesn't crowd the form
    fit = ((size * 0.5 - margin) / max(span, 1e-6)) * p["scale"]
    cx = size * (0.5 + p["ox"])
    cy = size * (0.5 + p["oy"]) - size * 0.015
    laid = [(cx + x * fit, cy + y * fit, r * fit, arm, i) for x, y, r, arm, i in pts]
    return laid, cx, cy, fit, span * fit


def render(hash_bytes: bytes, size: int = 2048) -> Image.Image:
    p = params_from_hash(hash_bytes)
    rng = np.random.default_rng(np.random.SeedSequence(list(hash_bytes)))

    canvas = np.zeros((size, size, 3), dtype=np.float64)
    canvas[:] = p["navy"]
    glow_buf = np.zeros_like(canvas)

    mix = p["mix"]
    split = p["arm_split"]
    # Main discs stay gold (the 13-disc motif). mix and arm_split only
    # cool the second arm slightly and feed cyan into rims and glow —
    # a straight RGB mix of gold and cyan would pass through olive.
    rim_col = lerp(GOLD_HI, CYAN, 0.55 + mix * 0.35)
    glow_gold = lerp(GOLD_HI, CYAN, 0.25 + mix * 0.20)
    glow_cyan = lerp(CYAN, GOLD_HI, 0.08)
    sat_col = lerp(CYAN, GOLD_HI, 0.18)

    centres, cx, cy, fit, form_r = disc_layout(p, size)

    # --- starfield ---
    n_stars = 160 + int(p["sat_density"] * 180)
    for _ in range(n_stars):
        sx, sy = rng.uniform(0, size), rng.uniform(0, size)
        rr = rng.uniform(0.35, 1.5)
        tint = lerp(GOLD, CYAN, rng.uniform(0.15, 0.85))
        bright = rng.uniform(0.07, 0.30)
        if rng.random() < 0.07:
            bright *= 1.7
            rr *= 1.25
        soft_disc(canvas, sx, sy, rr, tint, feather=1.2, fill=bright)

    # --- faint concentric survey rings ---
    n_rings = 4
    for k in range(1, n_rings + 1):
        rr = form_r * (0.22 + 0.78 * k / n_rings)
        w = 1.15 + 0.25 * k
        soft_ring(
            canvas, cx, cy, rr, w,
            lerp(GOLD, CYAN, 0.45),
            feather=1.8,
            fill=0.13 + 0.03 * ((k + 1) % 2),
        )

    # --- satellite outline circles, seeded, kept out of the main discs ---
    n_sats = int(10 + p["sat_density"] * 26)
    for _ in range(n_sats):
        ang = rng.uniform(0, 2 * np.pi)
        rad = form_r * np.sqrt(rng.uniform(0.06, 1.08))
        sx, sy = cx + rad * np.cos(ang), cy + rad * np.sin(ang)
        sr = float(np.clip(rng.uniform(0.005, 0.020) * size, 5.0, 0.030 * size))
        if any(np.hypot(sx - mx, sy - my) < (mr + sr) * 0.92 for mx, my, mr, _, _ in centres):
            continue
        fill = rng.uniform(0.20, 0.42)
        soft_ring(canvas, sx, sy, sr, max(1.2, sr * 0.10), sat_col, feather=1.6, fill=fill)
        soft_ring(glow_buf, sx, sy, sr, max(1.4, sr * 0.16), sat_col * 0.65, feather=2.4, fill=fill * 0.65)

    # --- main discs ---
    jitter = 0.30
    drawn = []
    for x, y, rd, arm, i in centres:
        drawn.append((x + rng.normal(0, jitter), y + rng.normal(0, jitter), rd, arm, i))

    for jx, jy, rd, arm, i in drawn:
        t = (arm / max(p["n_arms"] - 1, 1)) if p["n_arms"] > 1 else 0.0
        gcol = lerp(glow_gold, glow_cyan, t * split)
        soft_disc(glow_buf, jx, jy, rd * 1.04, gcol, feather=max(3.5, rd * 0.40), fill=0.58)

    add_glow(canvas, glow_buf, radius=max(7.0, 0.013 * size * p["glow"]), strength=0.70 * p["glow"])
    add_glow(canvas, glow_buf, radius=max(16.0, 0.030 * size * p["glow"]), strength=0.30 * p["glow"])

    for jx, jy, rd, arm, i in drawn:
        t = (arm / max(p["n_arms"] - 1, 1)) if p["n_arms"] > 1 else 0.0
        # cooler, slightly duskier gold on later arms — still gold, not olive
        cool = np.array([200.0, 178.0, 88.0])
        body = lerp(GOLD, cool, t * split * 0.55)
        soft_disc(canvas, jx, jy, rd, body, feather=max(1.4, rd * 0.06), fill=1.0)
        hx, hy = jx - rd * 0.20, jy - rd * 0.20
        hi = lerp(body, GOLD_HI, 0.45)
        soft_disc(canvas, hx, hy, rd * 0.50, hi, feather=max(2.2, rd * 0.24), fill=0.20)
        rcol = lerp(rim_col, CYAN, 0.15 + t * split * 0.55)
        soft_ring(canvas, jx, jy, rd * 0.965, max(1.4, rd * 0.050), rcol, feather=1.5, fill=0.92)

    # dim central nucleus and a tight ring
    nucleus_r = max(3.0, p["r0"] * size * fit * 0.45)
    soft_disc(canvas, cx, cy, nucleus_r, lerp(GOLD, CYAN, 0.20), feather=2.0, fill=0.65)
    soft_ring(canvas, cx, cy, nucleus_r * 1.85, 1.5, rim_col, feather=1.6, fill=0.40)

    # --- caption ---
    hx = hash_bytes.hex()
    caption = f"{hx[:8]}…{hx[-8:]}   ·   BellNet gen hash"
    img = np.clip(canvas, 0, 255).astype(np.uint8)
    pil = Image.fromarray(img, mode="RGB")
    draw = ImageDraw.Draw(pil)
    fontsize = max(16, int(size * 0.0142))
    try:
        font = ImageFont.truetype(FONT, fontsize)
    except OSError:
        font = ImageFont.load_default()
    bbox = draw.textbbox((0, 0), caption, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x = (size - tw) / 2
    y = size - th - size * 0.028
    draw.text((x, y), caption, font=font, fill=(150, 160, 172))
    return pil


def write_outputs(hash_hex: str, out_dir: Path) -> tuple[Path, Path]:
    b = parse_hash(hash_hex)
    out_dir.mkdir(parents=True, exist_ok=True)
    img = render(b, 2048)
    p2048 = out_dir / "gen_hash_2048.png"
    p1080 = out_dir / "gen_hash_1080.png"
    img.save(p2048, "PNG", optimize=True)
    img.resize((1080, 1080), Image.Resampling.LANCZOS).save(p1080, "PNG", optimize=True)
    return p2048, p1080


def main():
    ap = argparse.ArgumentParser(description="Render a deterministic image from a BellNet gen hash.")
    ap.add_argument("hash", nargs="?", default=DEFAULT_HASH, help="78 hex characters")
    ap.add_argument("-o", "--out", default=".", help="output directory")
    args = ap.parse_args()
    p2048, p1080 = write_outputs(args.hash, Path(args.out))
    print("wrote", p2048, p2048.stat().st_size)
    print("wrote", p1080, p1080.stat().st_size)
    p = params_from_hash(parse_hash(args.hash))
    print("params:", {k: (v.tolist() if isinstance(v, np.ndarray) else
                          (round(v, 5) if isinstance(v, float) else v))
                      for k, v in p.items()})


if __name__ == "__main__":
    main()
