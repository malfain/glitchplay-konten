#!/usr/bin/env python3
"""Glitchplay Mistis: rebuild data/horor/index.json (the app's "Glitchplay Mistis" tab) from the story files.

  python3 tools/horor_index.py

No dependencies (the Kurir routine runs it after writing `postdun` / `tiktok.status` into a story file). One entry per
story that is checked (`cek.status` "lolos"), rendered (`video`/`thumb`) or scheduled (`postdun`); newest first.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "horor"
KEYS = ("tayang", "youtube", "tiktok", "video", "video_tiktok", "thumb", "postdun")


def entry(f):
    s = json.loads(f.read_text(encoding="utf-8"))
    if not isinstance(s.get("thumb"), str):   # before the render "thumb" is the thumbnail spec, not the PNG path
        s.pop("thumb", None)
    if not (s.get("video") or s.get("thumb") or s.get("postdun") or (s.get("cek") or {}).get("status") == "lolos"):
        return None
    jenis = s.get("jenis") or ("short" if s.get("format") == "short" else "panjang")
    e = {"id": f.stem, "file": str(f.relative_to(ROOT)), "jenis": jenis, "tanggal": s.get("tanggal") or f.stem.replace("episode-", "").replace("short-", ""),
         "judul": s.get("judul", f.stem)}
    if s.get("video_durasi"):
        e["durasi"] = s["video_durasi"]
    e.update({k: s[k] for k in KEYS if s.get(k)})
    return e


def rebuild():
    vids = [e for f in sorted(DATA.glob("*.json")) if f.name != "index.json" for e in [entry(f)] if e]
    vids.sort(key=lambda v: (v.get("tanggal", ""), v["jenis"] == "panjang", v["id"]), reverse=True)
    (DATA / "index.json").write_text(json.dumps({"videos": vids}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return vids


if __name__ == "__main__":
    print(f"[mistis] index: {len(rebuild())} video")
