#!/usr/bin/env python3
"""Glitchplay Inside (YouTube @glitchplayinside): English, narration-free 3D anatomy Shorts "WHEN YOU … what happens
inside your body". Data episodes data/inside/<YYYY-MM-DD>-<slot>.json (schema in ROUTINE_INSIDE.md) are rendered by
the generic Remotion composition Inside3D (tools/remotion/src/Inside3D.tsx + the library in src/inside/), style A
(cinematic 3D), 1080x1920, 30 fps; audio = SFX + Kevin MacLeod music only (tools/inside_mix.py), no Gemini.

  tools/inside.py --ep data/inside/2026-12-31-1.json --cek /tmp/cek      ~10 stills across the episode (no audio, no upload)
  tools/inside.py --ep data/inside/2026-12-31-1.json --out ~/x.mp4      full local render (mix + video), data file untouched
  tools/inside.py --auto                                                 job: today's (WIB) checked episodes without a video
  tools/inside.py --gagal "alasan"                                       job failed: mark today's pending episodes for the Kurir

--auto per episode: mix → render (concurrency min(6, cores), --gl=angle on the Mac; Linux runners use the config's
swangle software WebGL) → poster → release inside-<date> (only with GP_RELEASE=1) → fields video, thumb, durasi,
status "siap", musik_dipakai, dirender, youtube.description credits → tools/inside_index.py. The workflow then runs
tools/publish.sh.
"""
import argparse
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import inside_mix  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
D = ROOT / "data" / "inside"
REMOTION = ROOT / "tools" / "remotion"
CACHE = Path.home() / ".cache" / "glitchplay-inside"
REPO = os.environ.get("GITHUB_REPOSITORY", "malfain/glitchplay-konten")
FPS = 30
END_DUR = 5.0
HANDLE = "@glitchplayinside"
DISCLAIMER = "For education only. Not medical advice."


def today_wib():
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=7)).date().isoformat()


def episode_files(date=None):
    fs = sorted(D.glob("20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]-[0-9].json"))
    return [f for f in fs if not date or f.name.startswith(date)]


# ---------------------------------------------------------------- data episode → Inside3D props
def normalize(ep):
    """writer schema (relative beat durations) → absolute times for Inside3D + the mixer"""
    beats, t, hr_keys, cur = [], 0.0, [], {}
    mon_show, mon_keys, shown, mon_t0 = [], {}, None, None
    hr_prev = 72.0
    for i, b in enumerate(ep["beats"]):
        dur = float(b["dur"])
        t0, t1 = t, t + dur
        nb = {"t0": round(t0, 3), "t1": round(t1, 3), "cam": dict(b.get("cam") or {"target": "wide"}), "focus": b.get("focus", []),
              "face": b.get("face", "calm"), "breath": b.get("breath", "normal"), "effects": [], "props": [], "labels": []}
        for e in b.get("effects", []):
            s = t0 + float(e.get("t", 0)); d = float(e.get("dur", t1 - s))
            nb["effects"].append({"id": e["id"], "at": e.get("at", ""), "k": float(e.get("k", 1)), "t0": round(s, 3), "t1": round(min(t1 + float(e.get("extra", 0)), s + d), 3),
                                  "p": {k: v for k, v in e.items() if k not in ("id", "at", "k", "t", "dur", "extra")}})
        for p in b.get("props", []):
            s = t0 + float(p.get("t", 0)); d = float(p.get("dur", t1 - s))
            nb["props"].append({"id": p["id"], "at": p.get("at", ""), "act": p.get("act", "enter"), "t0": round(s, 3), "t1": round(min(t1, s + d), 3)})
        for j, lb in enumerate(b.get("labels", [])):
            s = t0 + float(lb.get("t", 0.45 + 0.5 * j)); e1 = t0 + float(lb["t_end"]) if "t_end" in lb else t1 - 0.15
            item = {"lines": lb["text"], "anchor": lb["anchor"], "t0": round(s, 3), "t1": round(e1, 3), "slot": lb.get("slot") or ("top" if j % 2 == 0 else "bottom")}
            if lb.get("count"):
                item["count"] = [round(t0 + float(c), 3) for c in lb["count"]]
            nb["labels"].append(item)
        # monitor: values reached during the beat; null hides it; absent keeps the previous state
        if "monitor" in b:
            m = b["monitor"]
            if m is None:
                if shown is not None:
                    mon_show.append([mon_t0, t0, shown]); shown = None
            else:
                ramp = min(1.5, dur * 0.6)
                for k, v in m.items():
                    keys = mon_keys.setdefault(k, [])
                    keys.append([round(t0, 3), keys[-1][1] if keys else v])
                    keys.append([round(t0 + ramp, 3), v])
                    if k == "hr":
                        hr_keys.append([round(t0, 3), hr_prev]); hr_keys.append([round(t0 + ramp, 3), float(v)]); hr_prev = float(v)
                ks = sorted(set((shown or []) + list(m.keys())), key=["hr", "spo2", "temp", "glucose", "bp"].index)
                if shown is None:
                    mon_t0 = t0
                elif ks != shown:
                    mon_show.append([mon_t0, t0, shown]); mon_t0 = t0
                shown = ks
        beats.append(nb)
        t = t1
    end_t0 = round(t, 3)
    total = round(t + END_DUR, 3)
    beats[-1]["t1"] = total
    if shown is not None:
        mon_show.append([mon_t0, end_t0, shown])
    if not hr_keys:
        hr_keys = [[0, 72.0]]
    end = ep.get("end") or {}
    return {"total": total, "title": ep["title"].upper(), "beats": beats, "hr": hr_keys,
            "mon": {"show": mon_show, "keys": mon_keys} if mon_show else None,
            "end": {"t0": end_t0, "title": end.get("title", "").upper(), "lines": end.get("lines", []), "note": DISCLAIMER}}


def props_for(ep, audio=None):
    return {"audio": audio, "ep": normalize(ep)}


def remotion(args):
    gl = ["--gl=angle"] if sys.platform == "darwin" else []  # Linux runners: swangle from remotion.config.ts
    subprocess.run([shutil.which("npx") or "npx", "remotion", *args, *gl, "--license-key=free-license", "--log=error", "--timeout=300000"],
                   cwd=REMOTION, check=True, stdin=subprocess.DEVNULL)


def concurrency():
    return str(min(6, os.cpu_count() or 4))


def status(st, msg, agent="in_animator"):
    subprocess.run([sys.executable, str(ROOT / "tools" / "status.py"), "agent", agent, st, msg], capture_output=True)


def prev_music(f):
    """music of the episode right before this one (date-slot order): never repeated"""
    fs = episode_files()
    i = [x.name for x in fs].index(f.name) if f in fs else len(fs)
    for g in reversed(fs[:i]):
        m = json.loads(g.read_text(encoding="utf-8")).get("musik_dipakai")
        if m:
            return m
    return []


def stills(ep, folder, secs=None):
    folder = Path(folder).expanduser().resolve()
    folder.mkdir(parents=True, exist_ok=True)
    props = props_for(ep)
    pf = folder / "props.json"
    pf.write_text(json.dumps(props, ensure_ascii=False))
    n = props["ep"]
    if not secs:
        secs = [1.6] + [round((b["t0"] + min(b["t1"], n["end"]["t0"])) / 2, 2) for b in n["beats"]] + [round(n["total"] - 1.0, 2)]
    subprocess.run(["node", "scripts/inside-stills.mjs", str(pf), str(folder), *map(str, secs)], cwd=REMOTION, check=True, stdin=subprocess.DEVNULL)
    return folder


def render_episode(f, out, conc=None):
    """mix + render one data file to `out`; returns (normalised ep, mixer info)"""
    ep = json.loads(Path(f).read_text(encoding="utf-8"))
    n = normalize(ep)
    pub = REMOTION / "public" / "_render"
    pub.mkdir(parents=True, exist_ok=True)
    key = Path(f).stem
    wav = pub / f"inside-{key}.wav"
    info = inside_mix.mix(n, wav, prev_music(Path(f)), (ep.get("music") or {}).get("mood", "curious"))
    pf = pub / f"inside-{key}.props.json"
    pf.write_text(json.dumps({"audio": f"_render/{wav.name}", "ep": n}, ensure_ascii=False))
    t0 = time.time()
    remotion(["render", "Inside3D", str(out), f"--props={pf}", f"--concurrency={conc or concurrency()}", "--codec=h264", "--audio-codec=aac", "--audio-bitrate=192k", "--crf=18"])
    info["render_detik"] = round(time.time() - t0)
    return ep, n, info, pf


def gh(*a):
    return subprocess.run(["gh", *a, "-R", REPO], capture_output=True, text=True)


def release_put(tag, path):
    if not os.environ.get("GP_RELEASE"):
        return False
    if gh("release", "view", tag).returncode != 0:
        gh("release", "create", tag, "--title", f"Glitchplay Inside {tag[7:]}", "--notes", "Glitchplay Inside: 3D anatomy Shorts (otomatis, tools/inside.py).", "--latest=false")
    r = gh("release", "upload", tag, str(path), "--clobber")
    if r.returncode != 0:
        print(f"[inside] upload {path.name} gagal: {r.stderr[-200:]}", file=sys.stderr)
    return r.returncode == 0


def fill_description(desc, info):
    block = inside_mix.credit_block(info)
    if "[KREDIT]" in desc:
        return desc.replace("[KREDIT]", block)
    return desc.rstrip() + "\n\n" + block


def save(f, upd):
    j = json.loads(f.read_text(encoding="utf-8"))
    j.update(upd)
    f.write_text(json.dumps(j, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return j


def auto():
    date = today_wib()
    todo = [f for f in episode_files(date) if (lambda j: (j.get("cek") or {}).get("status") == "lolos" and not j.get("video"))(json.loads(f.read_text(encoding="utf-8")))]
    if not todo:
        print(f"[inside] {date}: tidak ada episode lolos cek tanpa video")
        return 0
    CACHE.mkdir(parents=True, exist_ok=True)
    for f in todo:
        key = f.stem
        title = json.loads(f.read_text(encoding="utf-8"))["title"]
        status("kerja", f"Render Inside {key}: {title}")
        try:
            out = CACHE / f"glitchplay-inside-{key}.mp4"
            ep, n, info, pf = render_episode(f, out)
            poster = ROOT / "video" / "inside" / f"{key}.jpg"
            poster.parent.mkdir(parents=True, exist_ok=True)
            remotion(["still", "Inside3D", str(poster), f"--props={pf}", f"--frame={int(1.6 * FPS)}", "--image-format=jpeg", "--jpeg-quality=88"])
            tag = f"inside-{date}"
            if os.environ.get("GP_RELEASE"):
                if not release_put(tag, out):
                    raise SystemExit("[inside] upload video ke release gagal")
                release_put(tag, poster)
                url = f"https://github.com/{REPO}/releases/download/{tag}/{out.name}"
            else:
                url = str(out)
            yt = dict(ep.get("youtube") or {})
            if yt.get("description"):
                yt["description"] = fill_description(yt["description"], info)
            save(f, {"video": url, "thumb": str(poster.relative_to(ROOT)), "durasi": n["total"], "status": "siap", "musik_dipakai": info["musik"],
                     "suara_dipakai": info["sfx"], "youtube": yt, "dirender": time.strftime("%Y-%m-%dT%H:%M:%S"), "render_detik": info["render_detik"]})
            if os.environ.get("GP_RELEASE"):
                out.unlink(missing_ok=True)
            status("selesai", f"Inside {key} siap dijadwalkan: {title}")
        except (Exception, SystemExit) as e:
            save(f, {"status": "render gagal", "alasan": str(e)[-200:]})
            status("error", f"Render Inside {key} gagal: {str(e)[-150:]}. Perlu dicek tim.")
            subprocess.run([sys.executable, str(ROOT / "tools" / "inside_index.py")])
            raise
    subprocess.run([sys.executable, str(ROOT / "tools" / "inside_index.py")], check=True)
    return 0


def gagal(reason):
    """workflow failure hook: today's checked episodes still without video → status for the Kurir and the app"""
    n = 0
    for f in episode_files(today_wib()):
        j = json.loads(f.read_text(encoding="utf-8"))
        if (j.get("cek") or {}).get("status") == "lolos" and not j.get("video") and j.get("status") != "render gagal":
            save(f, {"status": "render gagal", "alasan": reason[:200]})
            n += 1
    status("error", f"Render Glitchplay Inside gagal ({n} episode): {reason[:120]}")
    subprocess.run([sys.executable, str(ROOT / "tools" / "inside_index.py")])
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ep")
    ap.add_argument("--out")
    ap.add_argument("--cek", help="folder: stills instead of the video")
    ap.add_argument("--detik", help="comma-separated seconds for --cek")
    ap.add_argument("--props", action="store_true", help="print the normalised props")
    ap.add_argument("--auto", action="store_true")
    ap.add_argument("--gagal")
    ap.add_argument("--concurrency", default=concurrency())
    a = ap.parse_args()
    if a.auto:
        return auto()
    if a.gagal is not None:
        return gagal(a.gagal)
    if not a.ep:
        sys.exit(__doc__)
    f = Path(a.ep).resolve()
    ep = json.loads(f.read_text(encoding="utf-8"))
    if a.props:
        print(json.dumps(props_for(ep), ensure_ascii=False, indent=1))
        return 0
    if a.cek:
        print(stills(ep, a.cek, [float(x) for x in a.detik.split(",")] if a.detik else None))
        return 0
    out = Path(a.out or Path.home() / "Documents" / "My-Ranch" / f"inside-{f.stem}.mp4").expanduser().resolve()
    _, n, info, _ = render_episode(f, out, a.concurrency)
    print(f"selesai: {out}  ({n['total']} s, render {info['render_detik']} s, musik {info['musik']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
