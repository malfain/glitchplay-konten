#!/usr/bin/env python3
"""Public YouTube numbers of both channels, read by the render job (GitHub Actions or the Mac):

- data/youtube_tayang.json: titles already live, for the Kurir/Editor "tidak dobel" check (its sandbox can't reach
  YouTube);
- data/analisa/youtube.json: subscribers + views per Short, for Divisi Analisa;
- data/analisa/riwayat/<date WIB>.json: the day's last snapshot, so the analysts can see growth day to day.

Only public data (what anyone sees on the channel page), no login. On failure the old files are kept as they are.
"""
import json
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "youtube_tayang.json"
ANA = ROOT / "data" / "analisa"
CHANNELS = {"sirah": "glitchplay-clips", "kids": "glitchplayclips", "gkids": "glitchplaykids"}
WIB = timezone(timedelta(hours=7))


def channel(handle):
    r = subprocess.run([sys.executable, "-m", "yt_dlp", "--flat-playlist", "-J",
                        f"https://www.youtube.com/@{handle}/shorts"], capture_output=True, text=True, timeout=240)
    if r.returncode != 0 or not r.stdout.strip():
        raise RuntimeError((r.stderr or "kosong").strip().splitlines()[-1][:200])
    d = json.loads(r.stdout)
    videos = [{"id": e.get("id"), "judul": (e.get("title") or "").strip(), "views": e.get("view_count")}
              for e in d.get("entries") or [] if e.get("title")]
    if not videos:
        raise RuntimeError("tidak ada video")
    return {"handle": "@" + handle, "nama": d.get("channel"), "subscriber": d.get("channel_follower_count"), "videos": videos}


def main():
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    titles = dict(old)
    stats = {}
    for key, handle in CHANNELS.items():
        try:
            ch = channel(handle)
            titles[key] = [v["judul"] for v in ch["videos"]]
            stats[key] = ch
        except Exception as e:
            print(f"[yt_tayang] @{handle}: gagal ({e}), data lama dipakai", file=sys.stderr)
    now = datetime.now(WIB)
    if titles != old:
        titles["diperbarui"] = now.isoformat(timespec="minutes")
        OUT.write_text(json.dumps(titles, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"yt_tayang: sirah {len(titles.get('sirah', []))}, kids {len(titles.get('kids', []))} judul")
    if stats:
        (ANA / "riwayat").mkdir(parents=True, exist_ok=True)
        snap = {"diperbarui": now.isoformat(timespec="minutes"), "channels": stats}
        cur = ANA / "youtube.json"
        if cur.exists():  # keep a channel that failed this time
            prev = json.loads(cur.read_text(encoding="utf-8")).get("channels", {})
            snap["channels"] = {**prev, **stats}
        body = json.dumps(snap, ensure_ascii=False, indent=2) + "\n"
        cur.write_text(body, encoding="utf-8")
        (ANA / "riwayat" / f"{now:%Y-%m-%d}.json").write_text(body, encoding="utf-8")
        print("analisa youtube: " + ", ".join(f"{k} {v['subscriber']} subs" for k, v in stats.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
