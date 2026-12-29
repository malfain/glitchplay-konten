#!/usr/bin/env python3
"""Glitchplay Inside sound assets for the GitHub runners: the release "inside-assets".

  tools/inside_assets.py pack     Mac: every file of data/inside/suara-pustaka.json → one tarball uploaded to the
                                  release inside-assets (replaces the previous one; run once, and after adding sounds)
  tools/inside_assets.py fetch    runner: download + unpack into ~/.glitchplay/assets (same relative paths)
  tools/inside_assets.py daftar   list the files

Licences and credit lines live in the catalogue (BigSoundBank CC0, Kevin MacLeod CC BY 4.0).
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
TAG = "inside-assets"
PACK = "inside-assets.tar.gz"


def gh(*a):
    return subprocess.run(["gh", *a, "-R", REPO], capture_output=True, text=True)


def files():
    cat = json.loads((ROOT / "data" / "inside" / "suara-pustaka.json").read_text(encoding="utf-8"))["suara"]
    fs = sorted({e["file"] for e in cat})
    missing = [f for f in fs if not (A / f).exists()]
    if missing:
        raise SystemExit(f"[inside-assets] file tidak ada: {missing[:5]}")
    return fs


def pack():
    fs = files()
    tmp = Path(tempfile.mkdtemp()) / PACK
    with tarfile.open(tmp, "w:gz", compresslevel=3) as tf:
        for f in fs:
            tf.add(A / f, arcname=f)
    print(f"[inside-assets] {len(fs)} file, {tmp.stat().st_size // 1_000_000} MB")
    if gh("release", "view", TAG).returncode != 0:
        gh("release", "create", TAG, "--title", "Glitchplay Inside: musik + efek suara", "--latest=false", "--notes",
           "Rekaman asli untuk mix Glitchplay Inside di GitHub: BigSoundBank (CC0), musik Kevin MacLeod / incompetech.com (CC BY 4.0). "
           "Kredit lengkap: data/inside/suara-pustaka.json. Dibuat oleh tools/inside_assets.py pack.")
    r = gh("release", "upload", TAG, str(tmp), "--clobber")
    print("[inside-assets] upload", "ok" if r.returncode == 0 else r.stderr[-300:])
    tmp.unlink(missing_ok=True)
    return 0 if r.returncode == 0 else 1


def fetch():
    d = Path(tempfile.mkdtemp())
    subprocess.run(["gh", "release", "download", TAG, "-R", REPO, "-p", PACK, "-D", str(d)], check=True)
    A.mkdir(parents=True, exist_ok=True)
    with tarfile.open(d / PACK) as tf:
        tf.extractall(A, filter="data")
    (d / PACK).unlink()
    print(f"[inside-assets] siap di {A}")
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
