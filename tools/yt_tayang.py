#!/usr/bin/env python3
"""Titles already live on both YouTube channels → data/youtube_tayang.json.

The Kurir/Editor routine can't reach YouTube from its sandbox, so the render job (GitHub Actions or the Mac) writes
this list and the Editor reads it for the "tidak dobel" check. On failure the old list is kept as is.
"""
import json
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "youtube_tayang.json"
CHANNELS = {"sirah": "glitchplay-clips", "kids": "glitchplayclips"}


def titles(handle):
    r = subprocess.run([sys.executable, "-m", "yt_dlp", "--flat-playlist", "--print", "title",
                        f"https://www.youtube.com/@{handle}/shorts"], capture_output=True, text=True, timeout=180)
    out = [t.strip() for t in r.stdout.splitlines() if t.strip()]
    if r.returncode != 0 or not out:
        raise RuntimeError((r.stderr or "kosong").strip().splitlines()[-1][:200])
    return out


def main():
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    new = dict(old)
    for key, handle in CHANNELS.items():
        try:
            new[key] = titles(handle)
        except Exception as e:
            print(f"[yt_tayang] @{handle}: gagal ({e}), daftar lama dipakai", file=sys.stderr)
    if new != old:
        new["diperbarui"] = datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="minutes")
        OUT.write_text(json.dumps(new, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"yt_tayang: sirah {len(new.get('sirah', []))}, kids {len(new.get('kids', []))} judul")
    return 0


if __name__ == "__main__":
    sys.exit(main())
