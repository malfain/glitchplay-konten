#!/usr/bin/env python3
"""Glitchplay Kids: original 3D cartoon stories → MP4, without any AI-picture quota.

Each line is voiced with Edge TTS (one voice per character, free, no quota), lines are laid out on a timeline
(scene changes get a little breathing room), mixed into one track, and Remotion renders the 3D scenes, captions and
fact cards on top.

Two kinds of input:
  tools/cerita_3d.py data/cerita/drink-the-ocean.json          one story file (the first video, composition OceanStory)
  tools/cerita_3d.py --date 2026-12-04                         every story in data/cerita/<date>.json without a video
                                                               (composition Cerita3D, the scene library); with
                                                               GP_RELEASE=1 the MP4 goes to the release cerita-<date>
  tools/cerita_3d.py --episode                                 every weekly long episode in data/episode/<date>.json
                                                               (16:9, Cerita3DWide) that passed the English check and
                                                               has no video yet → release episode-<date>
"""
import argparse
import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REMOTION = ROOT / "tools" / "remotion"
DATA = ROOT / "data" / "cerita"
REPO = "malfain/glitchplay-konten"
FFMPEG = shutil.which("ffmpeg") or str(Path.home() / ".glitchplay/bin/ffmpeg")
GAP = 0.35          # between two lines
SCENE_GAP = 0.7     # extra pause when the scene changes
LEAD = 1.2          # title on screen before the first line
TAIL = 3.0          # end card after the last line
VOICES = {"glitchy": ["en-US-AnaNeural", "+0%", "+0Hz"], "bubbles": ["en-GB-MaisieNeural", "+6%", "+25Hz"], "narrator": ["en-US-EmmaNeural", "-4%", "+0Hz"]}
ENDING = {"besar": "What should Glitchy try next?", "pil": "See you next time! 👋", "kecil": "Subscribe for more fun facts ⭐"}


def duration(path):
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", str(path)], capture_output=True, text=True)
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", r.stderr)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])


async def speak(text, voice, rate, pitch, out):
    import edge_tts
    await edge_tts.Communicate(text, voice, rate=rate, pitch=pitch).save(str(out))


def build(story, tmp, pub, key):
    """voices + timeline + mixed audio → Remotion props"""
    voices = {**VOICES, **story.get("suara", {})}
    lines, scenes, clips, t, prev = [], [], [], LEAD, None
    for i, ln in enumerate(story["baris"]):
        voice, rate, pitch = voices[ln["siapa"]]
        mp3 = tmp / f"l{i:02d}.mp3"
        for attempt in range(3):  # Edge TTS sometimes drops a connection
            try:
                asyncio.run(speak(ln["teks"], voice, rate, pitch, mp3))
                break
            except Exception:
                if attempt == 2:
                    raise
        dur = duration(mp3)
        sid = (ln["adegan"], ln.get("hewan"), ln.get("benda"))
        if prev is None:
            scenes.append({"id": ln["adegan"], "start": 0, "end": 0})
        elif sid != prev:
            t += SCENE_GAP
            scenes[-1]["end"] = t - 0.15
            scenes.append({"id": ln["adegan"], "start": t - 0.15, "end": 0})
        for k in ("hewan", "benda"):
            if ln.get(k):
                scenes[-1][k] = ln[k]
        line = {"scene": ln["adegan"], "who": ln["siapa"], "text": ln["teks"], "start": round(t, 2), "end": round(t + dur, 2)}
        if ln.get("ekspresi"):
            line["face"] = ln["ekspresi"]
        if ln.get("kartu"):
            line["card"] = {"big": ln["kartu"]["besar"], **({"small": ln["kartu"]["kecil"]} if ln["kartu"].get("kecil") else {})}
        lines.append(line)
        clips.append((mp3, t))
        print(f"  {t:6.2f}s  {ln['siapa']:8s} {ln['teks'][:60]}")
        t += dur + GAP
        prev = sid
    total = t - GAP + TAIL
    if story.get("komposisi", "Cerita3D") in ("Cerita3D", "Cerita3DWide"):  # its own end card scene
        scenes[-1]["end"] = t - GAP + 0.3
        scenes.append({"id": "akhir", "start": t - GAP + 0.3, "end": total})
    else:
        scenes[-1]["end"] = total
    audio = pub / f"cerita-{key}.mp3"
    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error"]
    for mp3, _ in clips:
        cmd += ["-i", str(mp3)]
    parts = "".join(f"[{k}:a]adelay={int(st * 1000)}|{int(st * 1000)}[a{k}];" for k, (_, st) in enumerate(clips))
    mixin = "".join(f"[a{k}]" for k in range(len(clips)))
    cmd += ["-filter_complex", f"{parts}{mixin}amix=inputs={len(clips)}:normalize=0,apad=whole_dur={total},loudnorm=I=-16:TP=-1.5[out]",
            "-map", "[out]", "-ar", "48000", "-b:a", "192k", str(audio)]
    subprocess.run(cmd, check=True)
    end = {**ENDING, **story.get("penutup", {})}
    props = {"audio": f"_render/{audio.name}", "total": round(total, 2), "title": story["judul"], "lines": lines, "scenes": scenes,
             "series": story.get("seri", "Glitchy's Big Questions"), "ending": {"big": end["besar"], "pill": end["pil"], "sub": end["kecil"]}}
    return props


def remotion(args):
    gl = ["--gl=angle"] if sys.platform == "darwin" else []  # the Mac's GPU; servers use the config's swangle
    subprocess.run([shutil.which("npx") or "npx", "remotion", *args, *gl, "--license-key=free-license", "--log=error"],
                   cwd=REMOTION, check=True, stdin=subprocess.DEVNULL)


def render_story(story, out, key, cek=None):
    tmp = Path(tempfile.mkdtemp(prefix="cerita-"))
    pub = REMOTION / "public" / "_render"
    pub.mkdir(parents=True, exist_ok=True)
    comp = story.get("komposisi", "Cerita3D")
    try:
        props = build(story, tmp, pub, key)
        pf = tmp / "props.json"
        pf.write_text(json.dumps(props, ensure_ascii=False))
        if cek:
            Path(cek).mkdir(parents=True, exist_ok=True)
            for sc in props["scenes"]:
                fr = int(((sc["start"] + sc["end"]) / 2) * 30)
                remotion(["still", comp, str(Path(cek) / f"{key}-{fr:05d}-{sc['id']}.jpg"), f"--props={pf}", f"--frame={fr}", "--image-format=jpeg"])
            return props
        out.parent.mkdir(parents=True, exist_ok=True)
        print(f"render {props['total']:.1f}s → {out}")
        remotion(["render", comp, str(out), f"--props={pf}", "--concurrency=4"])
        print(f"selesai: {out} ({out.stat().st_size // 1_000_000} MB)")
        return props
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def release(mp4, tag):
    gh = lambda *a: subprocess.run(["gh", *a, "-R", REPO], capture_output=True, text=True)
    if gh("release", "view", tag).returncode != 0:
        gh("release", "create", tag, "--title", f"Glitchplay Kids {tag[7:]}", "--notes", "Video Glitchplay Kids (otomatis).", "--latest=false")
    r = gh("release", "upload", tag, str(mp4), "--clobber")
    if r.returncode != 0:
        raise RuntimeError("gh release upload: " + r.stderr[-300:])
    return f"https://github.com/{REPO}/releases/download/{tag}/{mp4.name}"


def render_day(date, cek=None):
    f = DATA / f"{date}.json"
    if not f.exists():
        return 0
    day = json.loads(f.read_text(encoding="utf-8"))
    done = 0
    for n, it in enumerate(day.get("items", []), 1):
        if it.get("video") or not it.get("baris"):
            continue
        key = f"{date}-{n:02d}-{it.get('id', 'cerita')}"
        if (it.get("cek_bahasa") or {}).get("status") != "lolos":
            print(f"[cerita] {key}: belum lolos Editor Bahasa Inggris, dilewati", file=sys.stderr)
            continue
        status("gk_animator", "kerja", f"Render animasi 3D: {it.get('judul', key)}")
        out = ROOT / "video" / "cerita" / date / f"{n:02d}-{it.get('id', 'cerita')}.mp4"
        try:
            props = render_story(it, out, key, cek)
        except Exception as e:
            print(f"[cerita] {key} gagal: {e}", file=sys.stderr)
            continue
        if cek:
            continue
        poster = out.with_suffix(".jpg")
        subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", "2", "-i", str(out), "-frames:v", "1", "-vf", "scale=540:-1", str(poster)], check=True)
        it["poster"] = str(poster.relative_to(ROOT))
        it["video_durasi"] = props["total"]
        it["naskah_vo"] = [f"{WHO_NAME.get(l['who'], l['who'])}: {l['text']}" for l in props["lines"]]
        if os.environ.get("GP_RELEASE"):
            asset = out.with_name(f"kids-{date}-{out.name}")
            out.rename(asset)
            it["video"] = release(asset, f"cerita-{date}")
            asset.unlink(missing_ok=True)
        else:
            it["video"] = str(out.relative_to(ROOT))
        f.write_text(json.dumps(day, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")  # save after each video
        done += 1
    if done:
        status("gk_animator", "selesai", f"{done} animasi {date} jadi")
    idx = DATA / "index.json"
    days = json.loads(idx.read_text())["days"] if idx.exists() else []
    if date not in days:
        idx.write_text(json.dumps({"days": sorted(days + [date])}, indent=2) + "\n")
    print(f"[cerita] {date}: {done} video dirender")
    return 0


EPISODE = ROOT / "data" / "episode"


def render_episodes():
    """Weekly long Glitchplay Kids episodes (user, 7 Des 2026): one continuous story, 16:9, ±5 minutes."""
    done = 0
    for f in sorted(EPISODE.glob("2*.json")):
        ep = json.loads(f.read_text(encoding="utf-8"))
        if ep.get("video") or not ep.get("baris"):
            continue
        if (ep.get("cek_bahasa") or {}).get("status") != "lolos":
            print(f"[episode] {f.name}: belum lolos Editor Bahasa Inggris, dilewati", file=sys.stderr)
            continue
        ep.setdefault("komposisi", "Cerita3DWide")
        key = f"episode-{f.stem}"
        status("gk_animator", "kerja", f"Render episode panjang: {ep.get('judul', key)}")
        out = ROOT / "video" / "episode" / f"{f.stem}.mp4"
        try:
            props = render_story(ep, out, key)
        except Exception as e:
            print(f"[episode] {f.name} gagal: {e}", file=sys.stderr)
            continue
        poster = out.with_suffix(".jpg")
        subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", "8", "-i", str(out), "-frames:v", "1", "-vf", "scale=640:-1", str(poster)], check=True)
        ep["poster"] = str(poster.relative_to(ROOT))
        ep["video_durasi"] = props["total"]
        if os.environ.get("GP_RELEASE"):
            asset = out.with_name(f"glitchplay-kids-{f.stem}.mp4")
            out.rename(asset)
            ep["video"] = release(asset, f"episode-{f.stem}")
            asset.unlink(missing_ok=True)
        else:
            ep["video"] = str(out.relative_to(ROOT))
        f.write_text(json.dumps(ep, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        done += 1
    if done:
        status("gk_animator", "selesai", f"{done} episode panjang jadi")
    return 0


def status(agent, st, msg):
    subprocess.run([sys.executable, str(ROOT / "tools" / "status.py"), "agent", agent, st, msg], capture_output=True)


WHO_NAME = {"glitchy": "Glitchy", "bubbles": "Bubbles", "narrator": "Narrator"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("story", nargs="?")
    ap.add_argument("--date")
    ap.add_argument("--out")
    ap.add_argument("--episode", action="store_true", help="render the weekly long episodes in data/episode/")
    ap.add_argument("--cek", help="folder: only render one still per scene there (quick look before the full render)")
    a = ap.parse_args()
    if a.episode:
        return render_episodes()
    if a.date:
        return render_day(a.date, a.cek)
    story = json.loads(Path(a.story).read_text(encoding="utf-8"))
    story.setdefault("komposisi", "OceanStory")  # the first, hand-made story
    out = Path(a.out).resolve() if a.out else ROOT / "video" / "cerita" / f"{story['id']}.mp4"  # Remotion runs in tools/remotion
    render_story(story, out, story["id"], a.cek)
    return 0


if __name__ == "__main__":
    sys.exit(main())
