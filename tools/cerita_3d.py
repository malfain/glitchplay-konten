#!/usr/bin/env python3
"""Original 3D cartoon stories (data/cerita/<id>.json) → MP4, without any AI-picture quota.

Each line is voiced with Edge TTS (one voice per character, free, no quota), lines are laid out on a timeline
(scene changes get a little breathing room), mixed into one track, and the Remotion composition OceanStory renders
the 3D scenes, captions and fact cards on top.

Usage: tools/cerita_3d.py data/cerita/drink-the-ocean.json [--out video/cerita/<id>.mp4]
"""
import argparse
import asyncio
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REMOTION = ROOT / "tools" / "remotion"
FFMPEG = shutil.which("ffmpeg") or str(Path.home() / ".glitchplay/bin/ffmpeg")
GAP = 0.35          # between two lines
SCENE_GAP = 0.7     # extra pause when the scene changes
LEAD = 1.2          # title on screen before the first line
TAIL = 3.0          # end card after the last line


def duration(path):
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", str(path)], capture_output=True, text=True)
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", r.stderr)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])


async def speak(text, voice, rate, pitch, out):
    import edge_tts
    await edge_tts.Communicate(text, voice, rate=rate, pitch=pitch).save(str(out))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("story")
    ap.add_argument("--out")
    ap.add_argument("--cek", help="folder: only render one still per scene there (quick look before the full render)")
    a = ap.parse_args()
    story = json.loads(Path(a.story).read_text(encoding="utf-8"))
    sid = story["id"]
    tmp = Path(tempfile.mkdtemp(prefix="cerita-"))
    pub = REMOTION / "public" / "_render"
    pub.mkdir(parents=True, exist_ok=True)
    try:
        lines, scenes, t, prev = [], [], LEAD, None
        clips = []
        for i, ln in enumerate(story["baris"]):
            voice, rate, pitch = story["suara"][ln["siapa"]]
            mp3 = tmp / f"l{i:02d}.mp3"
            asyncio.run(speak(ln["teks"], voice, rate, pitch, mp3))
            dur = duration(mp3)
            if prev is not None and ln["adegan"] != prev:
                t += SCENE_GAP
                scenes[-1]["end"] = t - 0.15
                scenes.append({"id": ln["adegan"], "start": t - 0.15, "end": 0})
            elif prev is None:
                scenes.append({"id": ln["adegan"], "start": 0, "end": 0})
            lines.append({"scene": ln["adegan"], "who": ln["siapa"], "text": ln["teks"], "start": round(t, 2), "end": round(t + dur, 2)})
            clips.append((mp3, t))
            print(f"  {t:6.2f}s  {ln['siapa']:8s} {ln['teks'][:60]}")
            t += dur + GAP
            prev = ln["adegan"]
        total = t - GAP + TAIL
        scenes[-1]["end"] = total
        # one voice track: every clip delayed to its start, then mixed
        audio = pub / f"cerita-{sid}.mp3"
        cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error"]
        for mp3, _ in clips:
            cmd += ["-i", str(mp3)]
        parts = "".join(f"[{k}:a]adelay={int(st * 1000)}|{int(st * 1000)}[a{k}];" for k, (_, st) in enumerate(clips))
        mixin = "".join(f"[a{k}]" for k in range(len(clips)))
        cmd += ["-filter_complex", f"{parts}{mixin}amix=inputs={len(clips)}:normalize=0,apad=whole_dur={total},loudnorm=I=-16:TP=-1.5[out]",
                "-map", "[out]", "-ar", "48000", "-b:a", "192k", str(audio)]
        subprocess.run(cmd, check=True)
        props = {"audio": f"_render/{audio.name}", "total": round(total, 2), "title": story["judul"], "lines": lines, "scenes": scenes}
        pf = tmp / "props.json"
        pf.write_text(json.dumps(props, ensure_ascii=False))
        if a.cek:
            Path(a.cek).mkdir(parents=True, exist_ok=True)
            for sc in scenes:
                fr = int(((sc["start"] + sc["end"]) / 2) * 30)
                subprocess.run([shutil.which("npx") or "npx", "remotion", "still", "OceanStory", str(Path(a.cek) / f"{fr:05d}-{sc['id']}.jpg"),
                                f"--props={pf}", f"--frame={fr}", "--gl=angle", "--image-format=jpeg", "--license-key=free-license", "--log=error"],
                               cwd=REMOTION, check=True, stdin=subprocess.DEVNULL)
            print(json.dumps(scenes))
            return 0
        out = Path(a.out) if a.out else ROOT / "video" / "cerita" / f"{sid}.mp4"
        out.parent.mkdir(parents=True, exist_ok=True)
        print(f"render {total:.1f}s → {out}")
        subprocess.run([shutil.which("npx") or "npx", "remotion", "render", "OceanStory", str(out), f"--props={pf}",
                        "--gl=angle", "--concurrency=4", "--license-key=free-license", "--log=error"], cwd=REMOTION, check=True,
                       stdin=subprocess.DEVNULL)
        print(f"selesai: {out} ({out.stat().st_size // 1_000_000} MB)")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
