#!/usr/bin/env python3
"""
schumann_ledger.py v3.2 - validated + fixed compare + SNR peaks
- PSD + spectrogram + CSV ledger
- --compare second.wav overlays two nights
Fixes vs v3 pasted:
 1. Compare markers now use actual PSD value at found freq, not smoothed dB reconverted (was offset)
 2. Warns if sample rates differ (frequency grids then differ)
 3. Guards divide-by-zero on silent file, guards empty PSD
 4. Spectrogram note: only first file, by design
Fixes vs v3.1:
 5. Peak label now requires SNR vs a local noise floor (median of a surrounding
    band, excluding a notch around the candidate). Configurable --min-snr-db
    (default 3.0). Weak bumps at 39/45 Hz on a 5-tone synthetic are no longer
    PEAK; they are marked shoulder or none. SNR is printed in the ledger and
    appended as a final CSV column (snr_db) so older ledgers still read.
 6. Real empty-PSD guard: clear error if --fmin/--fmax yield no bins, if the
    file is shorter than 3 s, or if the 10 s Welch window is longer than the
    file. peak2 is guarded on an empty compare file, same as peak on file 1.
 7. Compare-delta table is paired by expected mode, not by zip order, so a
    missing mode in one file cannot shift the rest of the rows.
Author: Jay Vallea (JAY.01)
Usage:
    python3 schumann_ledger.py 2026-11-30_0200.wav --plot 2026-11-30_compare.png --compare 2026-11-30_0400.wav
    python3 schumann_ledger.py 2026-11-30_0200.wav --plot compare.png --compare 2026-11-30_0400.wav --csv ledger.csv --spectrogram 2026-11-30_0200_spec.png
"""
import argparse, csv, os, sys
from datetime import datetime
import numpy as np
from scipy.io import wavfile
from scipy.signal import welch, spectrogram, find_peaks
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

__version__ = "3.2"
__author__ = "Jay Vallea (JAY.01)"

SCHUMANN = [7.83, 14.3, 20.8, 27.3, 33.8, 39.0, 45.0]
MIN_DURATION_S = 3.0
WINDOW_S = 10.0
SEARCH_HALF_HZ = 1.5
FLOOR_HALF_HZ = 8.0
NOTCH_HZ = 1.5
DEFAULT_MIN_SNR_DB = 3.0


def die(msg, code=2):
    print(f"error: {msg}", file=sys.stderr)
    sys.exit(code)


def load_wav(path):
    try:
        sr, data = wavfile.read(path)
    except Exception as exc:
        die(f"could not read {path}: {exc}")
    print(f"[{path}] sr={sr} Hz samples={len(data) if getattr(data, '__len__', None) else 0} dur={(len(data)/sr if sr and getattr(data, '__len__', None) else 0):.1f}s dtype={getattr(data, 'dtype', '?')}")
    if sr <= 0:
        die(f"{path} has a non-positive sample rate ({sr}).")
    if data.ndim > 1:
        data = data.mean(axis=1)
    if np.issubdtype(data.dtype, np.integer):
        x = data.astype(np.float64) / np.iinfo(data.dtype).max
    else:
        x = data.astype(np.float64)
    if len(x) == 0:
        die(f"{path} has no samples.")
    x = x - np.mean(x)
    dur = len(x) / sr
    if dur < MIN_DURATION_S:
        die(f"{path} is only {dur:.2f} s long; need at least a few seconds ({MIN_DURATION_S:.0f} s).")
    return sr, x


def compute_psd(x, sr, fmin=1, fmax=50):
    if fmin >= fmax:
        die(f"--fmin ({fmin}) must be less than --fmax ({fmax}).")
    nperseg = int(sr * WINDOW_S)
    if nperseg < 8:
        die(f"Welch window is too short ({nperseg} samples at sr={sr}).")
    if nperseg > len(x):
        die(
            f"Welch window is {nperseg} samples ({WINDOW_S:.0f} s) but the file is only "
            f"{len(x)} samples ({len(x)/sr:.2f} s). Record at least {WINDOW_S:.0f} seconds."
        )
    f, pxx = welch(
        x, fs=sr, window="hann", nperseg=nperseg, noverlap=nperseg // 2,
        nfft=nperseg * 2, detrend="linear", scaling="density",
    )
    mask = (f >= fmin) & (f <= fmax)
    if not np.any(mask):
        die(
            f"no PSD bins between {fmin} and {fmax} Hz "
            f"(Nyquist is {sr/2:.1f} Hz). Check --fmin/--fmax."
        )
    return f[mask], pxx[mask]


def _local_snr(f, log_pxx, power_db, found_idx, expected):
    """SNR in dB: peak power minus median of a surrounding band (notch around the candidate)."""
    found = f[found_idx]
    band = (
        (f >= expected - FLOOR_HALF_HZ)
        & (f <= expected + FLOOR_HALF_HZ)
        & ((f < found - NOTCH_HZ) | (f > found + NOTCH_HZ))
    )
    if np.count_nonzero(band) < 8:
        band = (f < found - NOTCH_HZ) | (f > found + NOTCH_HZ)
    if not np.any(band):
        return float("nan")
    floor = float(np.median(log_pxx[band]))
    return float(power_db - floor)


def find_schumann_peaks(f, pxx, min_snr_db=DEFAULT_MIN_SNR_DB):
    if len(f) == 0 or len(pxx) == 0:
        die("empty PSD; cannot pick peaks. Check --fmin/--fmax and the recording length.")
    log_pxx = 10 * np.log10(pxx + 1e-20)
    smooth = np.convolve(log_pxx, np.ones(5) / 5.0, mode="same")
    df = f[1] - f[0] if len(f) > 1 else 0.1
    distance = max(1, int(2.0 / df))
    peaks, _ = find_peaks(smooth, distance=distance, prominence=1.0)
    peak_set = set(int(i) for i in peaks)
    results = []
    for expected in SCHUMANN:
        window = np.where((f >= expected - SEARCH_HALF_HZ) & (f <= expected + SEARCH_HALF_HZ))[0]
        if len(window) == 0:
            continue
        idx = int(window[np.argmax(smooth[window])])
        power_db = float(smooth[idx])
        snr = _local_snr(f, log_pxx, power_db, idx, expected)
        if np.isfinite(snr) and snr >= min_snr_db:
            flag = "PEAK"
            is_peak = True
        elif idx in peak_set:
            flag = "shoulder"
            is_peak = False
        else:
            flag = "none"
            is_peak = False
        results.append({
            "expected": expected,
            "found": float(f[idx]),
            "power_db": power_db,
            "is_peak": is_peak,
            "flag": flag,
            "snr_db": snr,
            "delta": float(f[idx] - expected),
            "psd_at_found": float(pxx[idx]),
        })
    return results, smooth


def print_ledger(label, results):
    print(f"\n--- {label} ---")
    for r in results:
        snr = r["snr_db"]
        snr_s = f"{snr:5.1f}" if np.isfinite(snr) else "  n/a"
        print(
            f"Mode {r['expected']:5.2f} -> {r['found']:5.2f} Hz "
            f"(delta {r['delta']:+.2f}) {r['power_db']:.1f} dB  SNR {snr_s} dB [{r['flag']}]"
        )


def print_compare_delta(res1, res2):
    """Pair rows by expected mode, not by list position."""
    print("\n--- Compare: delta shift (file2 - file1) ---")
    by1 = {r["expected"]: r for r in res1}
    by2 = {r["expected"]: r for r in res2}
    seen = []
    for e in SCHUMANN:
        if e in by1 or e in by2:
            seen.append(e)
    for e in list(by1) + list(by2):
        if e not in seen:
            seen.append(e)
    for e in seen:
        a, b = by1.get(e), by2.get(e)
        if a and b:
            print(
                f"Mode {a['expected']:5.2f}: {a['found']:.2f} Hz -> {b['found']:.2f} Hz "
                f"shift {b['found']-a['found']:+.2f} Hz power {a['power_db']:.1f} -> {b['power_db']:.1f} dB"
            )
        elif a and not b:
            print(
                f"Mode {e:5.2f}: {a['found']:.2f} Hz in file1 only (missing in file2) "
                f"[{a['flag']}]"
            )
        else:
            print(
                f"Mode {e:5.2f}: {b['found']:.2f} Hz in file2 only (missing in file1) "
                f"[{b['flag']}]"
            )


def write_csv(csv_path, wav_path, sr, rms, peak, results):
    file_exists = os.path.exists(csv_path)
    base = os.path.basename(wav_path)
    timestamp = base.replace(".wav", "").replace(".WAV", "")
    try:
        iso = datetime.strptime(timestamp, "%Y-%m-%d_%H%M").isoformat()
    except ValueError:
        iso = datetime.fromtimestamp(os.path.getmtime(wav_path)).isoformat()
    with open(csv_path, "a", newline="") as fh:
        w = csv.writer(fh)
        if not file_exists:
            w.writerow([
                "timestamp", "file", "sample_rate", "rms", "peak", "crest",
                "mode_expected_hz", "mode_found_hz", "delta_hz", "power_db",
                "is_peak", "notes", "snr_db",
            ])
        crest = peak / (rms + 1e-12)
        for r in results:
            snr = r["snr_db"]
            snr_s = f"{snr:.1f}" if np.isfinite(snr) else ""
            w.writerow([
                iso, wav_path, sr, f"{rms:.6f}", f"{peak:.6f}", f"{crest:.2f}",
                f"{r['expected']:.2f}", f"{r['found']:.2f}", f"{r['delta']:+.2f}",
                f"{r['power_db']:.1f}", int(r["is_peak"]), "", snr_s,
            ])
    print(f"Appended ledger: {csv_path}")


def plot_single(f, pxx, results, wav_path, out_path):
    plt.figure(figsize=(12, 6))
    positive = np.any(pxx > 0)
    if positive:
        plt.semilogy(f, pxx, color="#1a1a1a", lw=0.9, label="Welch PSD")
        ytxt = np.max(pxx) * 0.9
    else:
        plt.plot(f, pxx, color="#1a1a1a", lw=0.9, label="Welch PSD (flat)")
        ytxt = 1.0
    for e in SCHUMANN:
        plt.axvline(e, color="#8a2be2", ls="--", lw=0.8, alpha=0.6)
        plt.text(e, ytxt, f"{e}", rotation=90, va="top", ha="right", fontsize=8, color="#8a2be2")
    for r in results:
        if r["is_peak"]:
            plt.plot(r["found"], r["psd_at_found"], "o", color="#ff00aa", markersize=6)
    plt.xlim(f[0], f[-1]); plt.xlabel("Frequency (Hz)"); plt.ylabel("PSD (V^2 / Hz, relative)")
    plt.title(f"Schumann PSD - {wav_path}")
    plt.grid(True, which="both", ls=":", alpha=0.5); plt.legend(); plt.tight_layout()
    plt.savefig(out_path, dpi=200); plt.close()
    print(f"Saved plot: {out_path}")


def plot_compare(f1, pxx1, res1, label1, f2, pxx2, res2, label2, out_path):
    plt.figure(figsize=(12, 6))
    positive = np.any(pxx1 > 0) or np.any(pxx2 > 0)
    if positive:
        plt.semilogy(f1, pxx1, color="#1a1a1a", lw=1.1, label=label1)
        plt.semilogy(f2, pxx2, color="#0077ff", lw=1.1, alpha=0.85, label=label2)
        ymax = np.max([np.max(pxx1), np.max(pxx2)]) * 0.9
    else:
        plt.plot(f1, pxx1, color="#1a1a1a", lw=1.1, label=label1 + " (flat)")
        plt.plot(f2, pxx2, color="#0077ff", lw=1.1, alpha=0.85, label=label2 + " (flat)")
        ymax = 1.0
    for e in SCHUMANN:
        plt.axvline(e, color="#8a2be2", ls="--", lw=0.8, alpha=0.5)
        plt.text(e, ymax, f"{e}", rotation=90, va="top", ha="right", fontsize=8, color="#8a2be2")
    for r in res1:
        if r["is_peak"]:
            plt.plot(r["found"], r["psd_at_found"], "o", color="#1a1a1a", markersize=5)
    for r in res2:
        if r["is_peak"]:
            plt.plot(r["found"], r["psd_at_found"], "s", color="#0077ff", markersize=5)
    plt.xlim(f1[0], f1[-1]); plt.xlabel("Frequency (Hz)"); plt.ylabel("PSD (V^2 / Hz, relative)")
    plt.title(f"Schumann Compare\n{label1} (black circles) vs {label2} (blue squares)")
    plt.grid(True, which="both", ls=":", alpha=0.5); plt.legend(); plt.tight_layout()
    plt.savefig(out_path, dpi=200); plt.close()
    print(f"Saved compare plot: {out_path}")
    print_compare_delta(res1, res2)


def plot_spectrogram(x, sr, wav_path, out_path, fmin=1, fmax=50):
    nperseg = int(sr * WINDOW_S)
    if nperseg > len(x):
        die(
            f"spectrogram window is {nperseg} samples ({WINDOW_S:.0f} s) but the file is only "
            f"{len(x)} samples ({len(x)/sr:.2f} s)."
        )
    f, t, Sxx = spectrogram(
        x, fs=sr, window="hann", nperseg=nperseg, noverlap=nperseg // 2,
        nfft=nperseg * 2, detrend="linear", scaling="density", mode="psd",
    )
    mask = (f >= fmin) & (f <= fmax)
    if not np.any(mask):
        die(f"no spectrogram bins between {fmin} and {fmax} Hz.")
    f = f[mask]; Sxx = Sxx[mask, :]
    Sdb = 10 * np.log10(Sxx + 1e-20)
    vmin, vmax = np.percentile(Sdb, 5), np.percentile(Sdb, 95)
    plt.figure(figsize=(12, 6))
    plt.pcolormesh(t / 60.0, f, Sdb, shading="auto", cmap="magma", vmin=vmin, vmax=vmax)
    plt.colorbar(label="Power (dB)")
    for e in SCHUMANN:
        if fmin <= e <= fmax:
            plt.axhline(e, color="cyan", ls="--", lw=0.8, alpha=0.7)
    plt.ylim(fmin, fmax); plt.xlabel("Time (minutes)"); plt.ylabel("Frequency (Hz)")
    plt.title(f"Schumann Spectrogram - {wav_path}")
    plt.tight_layout(); plt.savefig(out_path, dpi=200); plt.close()
    print(f"Saved spectrogram: {out_path}")


def main():
    ap = argparse.ArgumentParser(
        description="Schumann resonance ledger: Welch PSD, spectrogram, CSV, optional night-to-night compare."
    )
    ap.add_argument("wav")
    ap.add_argument("--plot", required=True)
    ap.add_argument("--compare", default=None, help="Second WAV to overlay")
    ap.add_argument("--spectrogram", default=None)
    ap.add_argument("--csv", default=None)
    ap.add_argument("--fmin", type=float, default=1.0)
    ap.add_argument("--fmax", type=float, default=50.0)
    ap.add_argument(
        "--min-snr-db", type=float, default=DEFAULT_MIN_SNR_DB,
        help=(
            "Minimum SNR in dB vs the local noise floor (median of a surrounding "
            f"band) to label a mode PEAK (default {DEFAULT_MIN_SNR_DB})."
        ),
    )
    args = ap.parse_args()
    sr, x = load_wav(args.wav)
    rms = float(np.sqrt(np.mean(x ** 2)))
    peak = float(np.max(np.abs(x))) if len(x) else 0.0
    print(f"RMS: {rms:.5f} Peak: {peak:.5f} Crest: {peak/(rms+1e-12):.1f}")
    if rms == 0:
        print("WARNING: silent file, PSD will be flat. Check coil / gain.", file=sys.stderr)
    f, pxx = compute_psd(x, sr, args.fmin, args.fmax)
    results, _ = find_schumann_peaks(f, pxx, min_snr_db=args.min_snr_db)
    print_ledger(args.wav, results)
    if args.compare:
        sr2, x2 = load_wav(args.compare)
        if sr2 != sr:
            print(
                f"WARNING: sample rates differ {sr} vs {sr2} - frequency grids differ, "
                "compare visually only, delta table still valid per-file.",
                file=sys.stderr,
            )
        rms2 = float(np.sqrt(np.mean(x2 ** 2))) if len(x2) else 0.0
        peak2 = float(np.max(np.abs(x2))) if len(x2) else 0.0
        print(f"Compare RMS: {rms2:.5f} Peak: {peak2:.5f}")
        if rms2 == 0:
            print("WARNING: compare file is silent, PSD will be flat. Check coil / gain.", file=sys.stderr)
        f2, pxx2 = compute_psd(x2, sr2, args.fmin, args.fmax)
        results2, _ = find_schumann_peaks(f2, pxx2, min_snr_db=args.min_snr_db)
        print_ledger(args.compare, results2)
        plot_compare(f, pxx, results, args.wav, f2, pxx2, results2, args.compare, args.plot)
        if args.csv:
            write_csv(args.csv, args.wav, sr, rms, peak, results)
            write_csv(args.csv, args.compare, sr2, rms2, peak2, results2)
    else:
        plot_single(f, pxx, results, args.wav, args.plot)
        if args.csv:
            write_csv(args.csv, args.wav, sr, rms, peak, results)
    if args.spectrogram:
        plot_spectrogram(x, sr, args.wav, args.spectrogram, args.fmin, args.fmax)


if __name__ == "__main__":
    main()
