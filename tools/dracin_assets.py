#!/usr/bin/env python3
"""Glitchplay Dracin sound assets for the GitHub runners: the release "dracin-assets".

  tools/dracin_assets.py pack     Mac: every file of the Penata Suara catalogue (data/drama/suara-pustaka.json) + the
                                  recordings the bespoke Eps 1–2 mixes use (~/.glitchplay/assets/sfx/dracin/*) → one
                                  tarball uploaded to the release (replaces the previous one)
  tools/dracin_assets.py fetch    runner: download + unpack into ~/.glitchplay/assets (same relative paths)

Licences and credit lines live in the catalogue and in data/drama/dracin-NN-credits.txt (kept in the repo).
"""
import json
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
A = Path.home() / ".glitchplay" / "assets"
REPO = "malfain/glitchplay-konten"
TAG = "dracin-assets"
PACK = "dracin-assets.tar.gz"


def gh(*a):
    return subprocess.run(["gh", *a, "-R", REPO], capture_output=True, text=True)


def files():
    cat = json.loads((ROOT / "data" / "drama" / "suara-pustaka.json").read_text(encoding="utf-8"))["suara"]
    fs = {e["file"] for e in cat}
    fs |= {str(p.relative_to(A)) for p in (A / "sfx" / "dracin").glob("*") if p.is_file()}
    missing = sorted(f for f in fs if not (A / f).exists())
    if missing:
        raise SystemExit(f"[dracin-assets] file tidak ada: {missing[:5]}")
    return sorted(fs)


def pack():
    fs = files()
    tmp = Path(tempfile.mkdtemp()) / PACK
    with tarfile.open(tmp, "w:gz", compresslevel=3) as tf:
        for f in fs:
            tf.add(A / f, arcname=f)
    print(f"[dracin-assets] {len(fs)} file, {tmp.stat().st_size // 1_000_000} MB")
    if gh("release", "view", TAG).returncode != 0:
        gh("release", "create", TAG, "--title", "Glitchplay Dracin: musik + efek suara", "--latest=false", "--notes",
           "Rekaman asli untuk mix Glitchplay Dracin di GitHub: BigSoundBank (CC0), OpenGameArt rubberduck (CC0), Wikimedia Commons "
           "(CC BY 3.0, lonemonk), musik Kevin MacLeod / incompetech.com (CC BY 4.0). Kredit lengkap: data/drama/suara-pustaka.json. "
           "Dibuat oleh tools/dracin_assets.py pack.")
    r = gh("release", "upload", TAG, str(tmp), "--clobber")
    print("[dracin-assets] upload", "ok" if r.returncode == 0 else r.stderr[-300:])
    tmp.unlink(missing_ok=True)
    return 0 if r.returncode == 0 else 1


def fetch():
    d = Path(tempfile.mkdtemp())
    subprocess.run(["gh", "release", "download", TAG, "-R", REPO, "-p", PACK, "-D", str(d)], check=True)
    A.mkdir(parents=True, exist_ok=True)
    with tarfile.open(d / PACK) as tf:
        tf.extractall(A, filter="data")
    (d / PACK).unlink()
    print(f"[dracin-assets] siap di {A}")
    return 0


if __name__ == "__main__":
    cmd = (sys.argv[1:] or ["?"])[0]
    if cmd == "pack":
        sys.exit(pack())
    if cmd == "fetch":
        sys.exit(fetch())
    if cmd == "daftar":
        print("\n".join(files()))
        sys.exit(0)
    sys.exit(__doc__)
