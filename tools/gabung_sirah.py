#!/usr/bin/env python3
"""Kisah Nabi season compilation: every episode of a season in one long 16:9 YouTube video (not a Short).

Driven by data/sirah/gabung-s<N>.json (the manifest). Runs in the render job; does nothing until every episode of
the season has an approved source:
  1. manifest "sumber" (episodes whose files were saved separately, e.g. Eps 1–3 in the sirah-sumber-s1 release);
  2. a re-render in data/sirah/ulang-*.json (light-only versions under the rule of 1 Des 2026), newest file first;
  3. the episode's own day file data/sirah/<date>.json.
Each episode is cut so the film flows as one story (user, 7 Des 2026: the first compilation kept every episode's
"Ini kisah Nabi… episode N", "Di episode sebelumnya…" and "Subscribe Glitchplay…" lines): Whisper finds those spoken
lines and only the story in between is kept (episode 1 keeps its opening hook as the film's opening).
Each vertical Short is placed in the middle of a 1920x1080 frame over a blurred, darkened copy of itself, loudness
is evened out, and the parts are joined. The chapter list (YouTube "bab", one per episode) is written to the
manifest together with the video URL, so the Editor YouTube can check and schedule it in Postdun.

Usage: tools/gabung_sirah.py [--season 1] [--force]
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SIRAH = ROOT / "data" / "sirah"
REPO = "malfain/glitchplay-konten"
FFMPEG = shutil.which("ffmpeg") or str(Path.home() / ".glitchplay/bin/ffmpeg")


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"{cmd[0]} gagal: {r.stderr[-600:]}")
    return r


def duration(path):
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", str(path)], capture_output=True, text=True)
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", r.stderr)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3]) if m else 0.0


def stamp(sec):
    sec = int(sec)
    h, m, s = sec // 3600, sec // 60 % 60, sec % 60
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def sources(man):
    """(episode -> video URL, episodes still waiting for their re-render). An episode that has a re-render file never
    falls back to its old day-file video (that one was made under the old rule)."""
    src = {int(k): v for k, v in (man.get("sumber") or {}).items()}
    waiting = set()
    for f in sorted(SIRAH.glob("ulang-*.json"), reverse=True):  # newest re-render wins
        for it in json.loads(f.read_text(encoding="utf-8")).get("items", []):
            ep, v = it.get("episode"), it.get("video") or ""
            if not ep or ep in src:
                continue
            if v.startswith("http"):
                src[ep] = v
                waiting.discard(ep)
            else:
                waiting.add(ep)
    for f in sorted(SIRAH.glob("2*.json")):
        for it in json.loads(f.read_text(encoding="utf-8")).get("items", []):
            ep, v = it.get("episode"), it.get("video") or ""
            if ep and v.startswith("http") and ep not in src and ep not in waiting:
                src[ep] = v
    return src, waiting


_WHISPER = None


def words_of(video, tmp):
    """Word timings of the narration (faster-whisper on the Mac/runner, no TTS quota)."""
    global _WHISPER
    import wave
    import numpy as np
    from faster_whisper import WhisperModel
    wav = tmp / "w.wav"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(video), "-ac", "1", "-ar", "16000", str(wav)])
    w = wave.open(str(wav))
    audio = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    w.close()
    if _WHISPER is None:
        _WHISPER = WhisperModel("small", compute_type="int8")
    segs, _ = _WHISPER.transcribe(audio, language="id", word_timestamps=True)
    return [(x.word.strip(), x.start, x.end) for sg in segs for x in (sg.words or [])]


def story_span(video, ep, tmp):
    """(start, end) of the part worth keeping: after the "episode N" / "di episode sebelumnya" intro, before the
    "subscribe" outro (and the logo card after it)."""
    total = duration(video)
    try:
        ws = words_of(video, tmp)
    except Exception as e:  # never block the compilation: fall back to the whole episode
        print(f"[gabung] Eps {ep}: transkrip gagal ({e}), episode utuh", file=sys.stderr)
        return 0.0, total
    norm = [re.sub(r"[^a-z]", "", w.lower()) for w, _, _ in ws]
    start = 0.0
    if ep > 1:
        for i, (w, a, b) in enumerate(ws):
            if a > min(40.0, total * 0.4):
                break
            nxt = norm[i + 1] if i + 1 < len(norm) else ""
            # only the intro formulas: "episode <number>" and "di episode sebelumnya" (the word "sebelumnya" alone
            # also appears inside stories, e.g. "para Nabi sebelumnya", and once cut away the Isra' part of Eps 21)
            if norm[i] == "episode" and (nxt == "sebelumnya" or re.match(r"^(\d+|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|dua|tiga)", nxt)):
                j = i  # the cut goes after the end of that sentence
                while j < len(ws) - 1 and not re.search(r"[.!?]$", ws[j][0]):
                    j += 1
                start = ws[j][2] + 0.12
    end = (ws[-1][2] + 0.4) if ws else total
    for i, (w, a, b) in enumerate(ws):
        if a > total * 0.5 and re.match(r"(subscri|subskri|langgan)", norm[i]):
            k = i
            while k > 0 and norm[k - 1] in ("jangan", "lupa", "yuk", "ayo", "dan"):
                k -= 1
            end = ws[k][1] - 0.15
            break
    if end - start < total * 0.4:  # something went wrong: keep the episode whole
        return 0.0, total
    return max(0.0, start), min(total, end)


def segment(url, out, tmp, ep=1):
    raw = tmp / (out.stem + "-src.mp4")
    req = urllib.request.Request(url, headers={"User-Agent": "glitchplay-gabung"})
    with urllib.request.urlopen(req, timeout=300) as r, open(raw, "wb") as f:
        shutil.copyfileobj(r, f)
    a, b = story_span(raw, ep, tmp)
    d = b - a
    print(f"[gabung] Eps {ep}: dipakai {a:.1f}s–{b:.1f}s dari {duration(raw):.1f}s")
    fade = f"fade=t=in:st=0:d=0.25,fade=t=out:st={d - 0.35:.2f}:d=0.35"
    # vertical Short in the middle, a blurred darker copy of the same frame behind it; even loudness for one long watch
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{a:.2f}", "-to", f"{b:.2f}", "-i", str(raw), "-filter_complex",
         "[0:v]split[a][b];[a]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,boxblur=28:4,"
         f"eq=brightness=-0.18:saturation=0.85[bg];[b]scale=-2:1080[fg];[bg][fg]overlay=(W-w)/2:0,fps=30,{fade},format=yuv420p[v];"
         f"[0:a]afade=t=in:st=0:d=0.15,afade=t=out:st={d - 0.35:.2f}:d=0.35,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[au]",
         "-map", "[v]", "-map", "[au]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-maxrate", "3M",
         "-bufsize", "6M", "-g", "60", "-c:a", "aac", "-b:a", "160k", "-ac", "2", str(out)])
    raw.unlink(missing_ok=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int, default=1)
    ap.add_argument("--force", action="store_true", help="render again even if the manifest already has a video")
    a = ap.parse_args()
    mf = SIRAH / f"gabung-s{a.season}.json"
    if not mf.exists():
        return 0
    man = json.loads(mf.read_text(encoding="utf-8"))
    if man.get("video") and not a.force:
        return 0
    first, last = man["episode_awal"], man["episode_akhir"]
    src, waiting = sources(man)
    pending = sorted(e for e in waiting if first <= e <= last)
    missing = [e for e in range(first, last + 1) if e not in src and e not in waiting]
    if missing or pending:
        print(f"[gabung] season {a.season} belum lengkap: kurang Eps {missing or ''} {('menunggu render ulang ' + str(pending)) if pending else ''}")
        return 0
    titles = json.loads((SIRAH / "seri.json").read_text(encoding="utf-8")).get("episode", [])
    tmp = Path(tempfile.mkdtemp(prefix="gabung-"))
    parts, bab, t = [], [], 0.0
    try:
        for ep in range(first, last + 1):
            seg = tmp / f"eps{ep:02d}.mp4"
            print(f"[gabung] Eps {ep}: {src[ep]}")
            segment(src[ep], seg, tmp, ep)
            judul = titles[ep - 1] if ep - 1 < len(titles) else f"Episode {ep}"
            bab.append({"t": stamp(t), "episode": ep, "judul": judul})
            t += duration(seg)
            parts.append(seg)
        lst = tmp / "list.txt"
        lst.write_text("".join(f"file '{p}'\n" for p in parts))
        out = tmp / f"kisah-nabi-season-{a.season}-lengkap.mp4"
        run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst),
             "-c", "copy", "-movflags", "+faststart", str(out)])
        total = duration(out)
        tag = f"sirah-gabung-s{a.season}"
        if os.environ.get("GP_RELEASE"):
            if subprocess.run(["gh", "release", "view", tag, "-R", REPO], capture_output=True).returncode != 0:
                run(["gh", "release", "create", tag, "-R", REPO, "--title", f"Kisah Nabi Season {a.season} lengkap",
                     "--notes", "Video gabungan (otomatis).", "--latest=false"])
            run(["gh", "release", "upload", tag, str(out), "-R", REPO, "--clobber"])
            man["video"] = f"https://github.com/{REPO}/releases/download/{tag}/{out.name}"
        else:  # local test run: keep the file next to the repo
            dst = ROOT / "video" / out.name
            shutil.copy(out, dst)
            man["video"] = str(dst.relative_to(ROOT))
        man["durasi"] = round(total, 1)
        man["bab"] = bab
        man["status"] = "jadi"
        mf.write_text(json.dumps(man, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"[gabung] selesai: {stamp(total)}, {len(parts)} episode → {man['video']}")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
