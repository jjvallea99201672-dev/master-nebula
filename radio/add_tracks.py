#!/usr/bin/env python3
"""Add songs to JJVallea99 Radio.

Takes a folder of audio files (WAV, FLAC, MP3, M4A, OGG), transcodes each to
160 kbps MP3 in tracks/, works out a title (embedded tag first, otherwise the
filename), guesses station tags from keywords, and appends new entries to
stations.json. Originals are never modified.

Examples:
  python3 add_tracks.py ~/Music/suno_wavs
  python3 add_tracks.py ~/Music/new --dry-run
  python3 add_tracks.py ~/Music/kids --stations kids
  python3 add_tracks.py ~/Music/new --bitrate 128k

Needs ffmpeg and ffprobe on PATH. Standard library only.
"""
import argparse, json, os, re, shutil, subprocess, sys, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
AUDIO_EXT = {".wav", ".flac", ".mp3", ".m4a", ".ogg", ".aac", ".opus", ".aiff", ".aif"}

# keyword -> station. Matched against title + filename, case-insensitive.
KEYWORDS = {
    "physics": ["physics", "light cone", "lightcone", "universe", "quantum", "relativity", "gravity",
                "black hole", "star", "stars", "cosmos", "cosmic", "nebula star", "spacetime", "space time",
                "entropy", "atom", "chemistry", "life", "photon", "orbit", "galaxy", "pleiades", "orion",
                "cassiopeia", "cygnus", "time", "dimension"],
    "lattice": ["lattice", "keeper", "carrier", "node", "master nebula", "nebula", "anchor", "bellnet",
                "hash", "432", "forge", "soul forge", "symbiosis", "enochian", "zodacare", "silver blue",
                "silver-blue", "pleiadian", "starseed"],
    "chill": ["chill", "ambient", "calm", "slow", "dream", "sleep", "night", "moon", "quiet", "silence",
              "still here", "gentle", "soft", "lofi", "lo-fi", "rain", "acoustic", "piano", "meditation"],
    "kids": ["kid", "kids", "brittney", "britt", "dragon", "sleigh", "christmas", "santa", "herald", "carol", "jingle", "noel", "fun", "play",
             "adventure", "quest", "puppy", "dog", "magic", "rainbow", "snow", "roll it up", "festival"],
}
SKIP_WORDS = ["stem", "vocals", "no_vocals", "instrumental_bed", "outro", "16k", "tts", "narration", "voice"]


def slugify(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    return s or "track"


def clean_filename_title(fn):
    t = os.path.splitext(os.path.basename(fn))[0]
    t = re.sub(r"[_]+", " ", t)
    t = re.sub(r"^\s*\d{1,3}\s*[-.)]\s*", "", t)          # leading track numbers
    t = re.sub(r"\s*\((?:master(?:ed)?|final|v\d+|\d+kbps)\)\s*", " ", t, flags=re.I)
    t = re.sub(r"[_\s-]*(MASTER(?:ED)?|FINAL)$", "", t, flags=re.I)
    t = re.sub(r"\s{2,}", " ", t).strip(" -")
    return t


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:format_tags=title,artist",
                          "-of", "json", path], capture_output=True, text=True)
    try:
        j = json.loads(out.stdout or "{}")
    except json.JSONDecodeError:
        return None, {}
    fmt = j.get("format", {})
    dur = float(fmt.get("duration", 0) or 0)
    tags = {k.lower(): v for k, v in (fmt.get("tags") or {}).items()}
    return dur, tags


def guess_stations(text):
    t = " " + text.lower().replace("_", " ").replace("-", " ") + " "
    found = []
    for st, words in KEYWORDS.items():
        for w in words:
            w2 = w.replace("-", " ")
            if re.search(r"(?<![a-z])" + re.escape(w2) + r"(?![a-z])", t):
                found.append(st)
                break
    return found


def main():
    ap = argparse.ArgumentParser(description="Add songs to JJVallea99 Radio")
    ap.add_argument("folder", help="folder of audio files")
    ap.add_argument("--manifest", default=os.path.join(HERE, "stations.json"))
    ap.add_argument("--tracks-dir", default=os.path.join(HERE, "tracks"))
    ap.add_argument("--bitrate", default="160k", help="MP3 bitrate, e.g. 128k or 160k")
    ap.add_argument("--stations", default="", help="comma list to force station tags, e.g. kids,chill")
    ap.add_argument("--min-seconds", type=float, default=45, help="skip clips shorter than this")
    ap.add_argument("--include-derived", action="store_true", help="also take stems/outs/voice files")
    ap.add_argument("--dry-run", action="store_true", help="show what would happen, change nothing")
    a = ap.parse_args()

    for tool in ("ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            sys.exit(tool + " not found on PATH")
    man = json.load(open(a.manifest, encoding="utf-8"))
    existing_ids = {t["id"] for t in man["tracks"]}
    existing_titles = {t["title"].strip().lower() for t in man["tracks"]}
    forced = [s.strip() for s in a.stations.split(",") if s.strip()]
    valid = {s["id"] for s in man["stations"]} - {"all"}

    files = []
    for root, _, names in os.walk(a.folder):
        for n in sorted(names):
            if os.path.splitext(n)[1].lower() in AUDIO_EXT:
                files.append(os.path.join(root, n))
    files.sort()
    if not files:
        sys.exit("No audio files found in " + a.folder)

    added, skipped = [], []
    for f in files:
        low = os.path.basename(f).lower()
        if not a.include_derived and any(w in low for w in SKIP_WORDS):
            skipped.append((f, "looks like a stem/derived file")); continue
        dur, tags = probe(f)
        if not dur:
            skipped.append((f, "unreadable")); continue
        if dur < a.min_seconds:
            skipped.append((f, f"too short ({dur:.0f}s)")); continue
        title = (tags.get("title") or "").strip().strip('"') or clean_filename_title(f)
        title = re.sub(r"^NEBULA_MASTER_-?", "", title).strip() or clean_filename_title(f)
        tid = slugify(title)
        if tid in existing_ids or title.lower() in existing_titles:
            skipped.append((f, "already in stations.json: " + title)); continue
        stations = forced or guess_stations(title + " " + os.path.basename(f))
        bad = [s for s in stations if s not in valid]
        if bad:
            sys.exit("Unknown station(s): " + ", ".join(bad) + ". Valid: " + ", ".join(sorted(valid)))
        out_name = tid.replace("-", "_") + ".mp3"
        out = os.path.join(a.tracks_dir, out_name)
        entry = {
            "id": tid, "title": title, "artist": "JJVallea99",
            "file": "tracks/" + out_name, "stations": stations,
            "duration": round(dur, 2), "blurb": ""
        }
        print(("WOULD ADD " if a.dry_run else "ADD ") + f"{title!r}  [{', '.join(stations) or 'All only'}]  {dur:.0f}s  <- {os.path.basename(f)}")
        if not a.dry_run:
            os.makedirs(a.tracks_dir, exist_ok=True)
            subprocess.run(["ffmpeg", "-nostdin", "-y", "-v", "error", "-i", f, "-vn", "-map_metadata", "-1",
                            "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", a.bitrate,
                            "-metadata", "title=" + title, "-metadata", "artist=JJVallea99", out], check=True)
            man["tracks"].append(entry)
        existing_ids.add(tid); existing_titles.add(title.lower())
        added.append(entry)

    if not a.dry_run and added:
        tmp = a.manifest + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(man, fh, ensure_ascii=False, indent=2); fh.write("\n")
        shutil.copy2(a.manifest, a.manifest + ".bak")
        os.replace(tmp, a.manifest)
    for f, why in skipped:
        print("SKIP " + os.path.basename(f) + ": " + why)
    print(f"{len(added)} added, {len(skipped)} skipped" + (" (dry run)" if a.dry_run else ""))
    if added and not a.dry_run:
        print("Tip: fill in each new track's \"blurb\" in stations.json, and check the station tags.")


if __name__ == "__main__":
    main()
