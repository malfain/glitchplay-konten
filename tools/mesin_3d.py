#!/usr/bin/env python3
""""Cara kerja" explainers: a cut-away 3D machine (Remotion composition Mesin3D) narrated by Gemini TTS.

    tools/mesin_3d.py data/mesin/motor-4tak.json [--out video.mp4] [--cek folder]

The script file lists sentences with a beat (how the machine moves while it is spoken), a camera focus and the parts
to label; the voice is generated in one call, every sentence and word is timed on the final audio (the same tools as
the Kisah Nabi videos), and the machine moves exactly while each sentence is spoken.
"""
import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import render_video as rv  # noqa: E402

REMOTION = ROOT / "tools" / "remotion"


def build(story, tmp, pub):
    rv.CH.clear()
    rv.CH.update(rv.CHANNELS["sirah"])
    rv.CH.update({"voice": story.get("suara", "Charon"),
                  "style": story.get("gaya_suara", "Narator video edukasi teknik yang antusias dan jelas, bahasa Indonesia "
                                     "santai seperti kreator YouTube, tempo sedang agak cepat, penekanan pada istilah penting")})
    sents = [k["teks"] for k in story["kalimat"]]
    mp3 = tmp / "script.mp3"
    if not rv.gemini_tts(" ".join(sents), tmp / "gemini.wav"):
        raise RuntimeError("Gemini TTS gagal (kuota habis?)")
    rv.run([rv.FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(tmp / "gemini.wav"), "-b:a", "192k", str(mp3)])
    spans = rv.align_by_pauses(mp3, sents)
    remap = rv.tighten(mp3, tmp / "tight.mp3")
    rv.polish(tmp / "tight.mp3", mp3)
    spans = [(remap(a), remap(b)) for a, b in spans]
    exact = rv.align_by_whisper(mp3, sents)
    if exact:
        spans = exact
    tail = 2.4  # end card
    total = rv.duration(mp3) + tail
    beats, appear = [], {}
    for i, (k, (a, b)) in enumerate(zip(story["kalimat"], spans)):
        start = 0.0 if i == 0 else a - 0.08
        end = spans[i + 1][0] - 0.08 if i + 1 < len(spans) else total
        beat = {"start": round(start, 3), "end": round(end, 3), "kind": k.get("gerak", "putar"),
                "focus": k.get("fokus", "umum"), "labels": k.get("label", [])}
        if "langkah" in k:  # which step chip to light (-1 = none); otherwise derived from the stroke
            beat["step"] = k["langkah"]
        beats.append(beat)
        for part in k.get("muncul", []):  # "kamu yang bikin": the part pops in when its sentence starts
            appear.setdefault(part, round(start + 0.2, 3))
        print(f"  {start:6.2f}s  {k.get('gerak', 'putar'):9s} {k['teks'][:60]}")
    audio = pub / f"mesin-{story['id']}.mp3"
    shutil.copy(mp3, audio)
    return {"audio": f"_render/{audio.name}", "total": round(total, 2), "title": story["judul"], "series": story.get("seri", "CARA KERJA"),
            "words": rv.word_timings(sents, spans), "beats": beats, **({"appear": appear} if appear else {})}


def remotion(args):
    gl = ["--gl=angle"] if sys.platform == "darwin" else []
    subprocess.run([shutil.which("npx") or "npx", "remotion", *args, *gl, "--license-key=free-license", "--log=error"],
                   cwd=REMOTION, check=True, stdin=subprocess.DEVNULL, timeout=45 * 60)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("story")
    ap.add_argument("--out")
    ap.add_argument("--cek", help="folder: one still per sentence instead of the video")
    a = ap.parse_args()
    story = json.loads(Path(a.story).read_text(encoding="utf-8"))
    tmp = Path(tempfile.mkdtemp(prefix="mesin-"))
    pub = REMOTION / "public" / "_render"
    pub.mkdir(parents=True, exist_ok=True)
    try:
        props = build(story, tmp, pub)
        pf = tmp / "props.json"
        pf.write_text(json.dumps(props, ensure_ascii=False))
        if a.cek:
            Path(a.cek).mkdir(parents=True, exist_ok=True)
            for i, b in enumerate(props["beats"]):
                fr = int((b["start"] + b["end"]) / 2 * 30)
                remotion(["still", "Mesin3D", str(Path(a.cek) / f"{i:02d}-{b['kind']}.jpg"), f"--props={pf}", f"--frame={fr}", "--image-format=jpeg", "--scale=0.4"])
            return 0
        out = Path(a.out) if a.out else ROOT / "video" / "mesin" / f"{story['id']}.mp4"
        out.parent.mkdir(parents=True, exist_ok=True)
        print(f"render {props['total']:.1f}s → {out}")
        remotion(["render", "Mesin3D", str(out), f"--props={pf}", "--concurrency=4", "--codec=h264", "--crf=20"])
        print(f"selesai: {out} ({out.stat().st_size // 1_000_000} MB)")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
