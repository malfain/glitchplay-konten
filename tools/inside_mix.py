#!/usr/bin/env python3
"""Glitchplay Inside audio: no narration, only real recordings — SFX (BigSoundBank CC0) placed from the normalised
episode + Kevin MacLeod music (CC BY 4.0) by mood, then 2-pass loudnorm to -14 LUFS / -1.5 dBTP.
(Grew out of the bespoke choking mixes mix_anatomi.py / mix_music.py; same sounds, same loudness target.)

  tools/inside_mix.py <props.json> <out.wav> [--prev kevin-a,kevin-b]     props = {"ep": …} written by tools/inside.py
  tools/inside_mix.py --tersedak <out.wav> [--tanpa-musik]                the bespoke choking episode (AnatomiPixel3D,
                                                                          43 s; was scratchpad mix_anatomi.py / mix_music.py)

Catalogue: data/inside/suara-pustaka.json (files under ~/.glitchplay/assets, release inside-assets).
Music rule: the main track never repeats a track of the previous episode (`prev`); the end card always gets a
different warm/calm track.
"""
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
A = Path.home() / ".glitchplay" / "assets"
FF = shutil.which("ffmpeg") or str(Path.home() / ".glitchplay/bin/ffmpeg")
SR = 48000
CAT = json.loads((ROOT / "data" / "inside" / "suara-pustaka.json").read_text(encoding="utf-8"))["suara"]
BY_ID = {e["id"]: e for e in CAT}
BY_TAG = {}
for e in CAT:
    for t in e.get("tag", []):
        BY_TAG.setdefault(t, []).append(e["id"])
LIB = json.loads((ROOT / "tools" / "remotion" / "src" / "inside" / "library.json").read_text(encoding="utf-8"))
STATIONS = set(LIB["stations"])


def space_of(anchor):
    head = anchor.split(".")[0]
    return head if head in STATIONS else "body"


def heart_beats(hr, total):
    """same integration as heartBeats() in tools/remotion/src/inside/scene.ts"""
    def at(t):
        if not hr:
            return 72
        if t <= hr[0][0]:
            return hr[0][1]
        for i in range(1, len(hr)):
            if t <= hr[i][0]:
                a, b = hr[i - 1], hr[i]
                return a[1] + (b[1] - a[1]) * (t - a[0]) / max(1e-6, b[0] - a[0])
        return hr[-1][1]
    out, ph = [], 0.7
    for i in range(int(total * 600)):
        t = i / 600
        ph += at(t) / 60 / 600
        if ph >= 1:
            ph -= 1
            out.append(t)
    return out


_cache = {}


def load(sid):
    if sid not in _cache:
        f = A / BY_ID[sid]["file"]
        pcm = subprocess.run([FF, "-v", "error", "-i", str(f), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
        _cache[sid] = np.frombuffer(pcm, np.float32).reshape(-1, 2).copy()
    return _cache[sid]


class Mix:
    def __init__(self, total):
        self.n = int(total * SR) + SR
        self.buf = np.zeros((self.n, 2), np.float32)
        self.used = set()

    def put(self, sid, at, db=0.0, start=0.0, dur=None, rate=1.0, fin=0.005, fout=0.04, loop=False):
        x = load(sid)
        if rate != 1.0:  # tape-style pitch/speed change (only the part that is used)
            a0 = int(start * SR)
            src = x[a0:a0 + int((dur or len(x) / SR) * SR * rate) + 2]
            idx = np.arange(0, len(src) - 1, rate)
            x = np.stack([np.interp(idx, np.arange(len(src)), src[:, c]) for c in (0, 1)], 1).astype(np.float32)
            start = 0.0
        s0 = int(start * SR)
        need = int(dur * SR) if dur else len(x) - s0
        if loop and need > len(x) - s0:
            x = np.concatenate([x] * (need // max(1, len(x)) + 2))
        seg = x[s0:s0 + need].copy()
        if not len(seg):
            return
        k = len(seg)
        fi, fo = max(1, int(fin * SR)), max(1, int(fout * SR))
        env = np.ones(k, np.float32)
        env[:min(fi, k)] *= np.linspace(0, 1, min(fi, k))
        env[-min(fo, k):] *= np.linspace(1, 0, min(fo, k))
        a = int(at * SR)
        if a < 0:
            seg, env, a = seg[-a:], env[-a:], 0
        b = min(self.n, a + len(seg))
        if b <= a:
            return
        self.buf[a:b] += seg[:b - a] * env[:b - a, None] * (10 ** (db / 20))
        self.used.add(sid)


def pick_music(mood, salt, avoid):
    cands = [e["id"] for e in CAT if e["jenis"] == "musik" and mood in e.get("mood", [])] or [e["id"] for e in CAT if e["jenis"] == "musik"]
    free = [c for c in cands if c not in avoid] or cands
    return free[int(hashlib.md5(salt.encode()).hexdigest(), 16) % len(free)]


def mix(ep, out_wav, prev=(), mood="curious"):
    total = ep["total"]
    m = Mix(total)
    beats = ep["beats"]
    spaces = [space_of(b["cam"]["target"]) for b in beats]
    # ambience: hospital room in the body, muffled further down inside the stations
    for b, sp in zip(beats, spaces):
        m.put("bsb-0874", b["t0"], -23 if sp == "body" else -30, start=20 + b["t0"], dur=b["t1"] - b["t0"], fin=0.3, fout=0.3)
    # camera: whoosh on every cut between spaces, a softer one on a move inside the body
    for i in range(1, len(beats)):
        t0 = beats[i]["t0"]
        if spaces[i] != spaces[i - 1]:
            m.put("bsb-1796" if i % 2 else "bsb-1797", t0 - 0.28, -7)
        elif beats[i]["cam"]["target"] != beats[i - 1]["cam"]["target"]:
            m.put("bsb-1797", t0 - 0.1, -17, rate=1.15)
    # labels: a small click as each box opens
    for b in beats:
        for lb in b.get("labels", []):
            m.put("bsb-1735", lb["t0"] + 0.12, -22)
    # monitor beeps (only while the monitor is on screen); pitch follows SpO2 when shown
    hb = heart_beats(ep.get("hr", [[0, 72]]), total)
    mon = ep.get("mon") or {}
    spo2 = (mon.get("keys") or {}).get("spo2")

    def key_at(keys, t):
        if not keys:
            return None
        if t <= keys[0][0]:
            return keys[0][1]
        for i in range(1, len(keys)):
            if t <= keys[i][0]:
                a, b = keys[i - 1], keys[i]
                return a[1] + (b[1] - a[1]) * (t - a[0]) / max(1e-6, b[0] - a[0])
        return keys[-1][1]
    for a, b, _ in mon.get("show", []):
        for t in hb:
            if max(a, 4.2) <= t <= b:
                s = key_at(spo2, t)
                m.put("bsb-0457", t, -15, dur=0.24, rate=0.84 + 0.16 * (min(98, s) - 75) / 23 if s else 1.0)
    # effects
    for b in beats:
        for f in b.get("effects", []):
            fid, t0, t1, dur = f["id"], f["t0"], f["t1"], f["t1"] - f["t0"]
            if fid == "heartbeat":
                for t in hb:
                    if t0 <= t <= t1:
                        m.put("bsb-0243", t - 0.03, -6, dur=0.8)
            elif fid == "bolus":
                m.put("bsb-0352", t0 + dur * 0.15, -3, start=2.8, dur=0.8)
            elif fid == "hiccup":
                s = 0.5
                while s < dur:
                    m.put("bsb-0354", t0 + s - 0.02, -4, dur=0.45)
                    s += 1.7
            elif fid == "sneeze":
                m.put("bsb-2195", t0 + dur * 0.15, 0, start=0.05, dur=1.4)
                m.put("bsb-1796", t0 + dur * 0.53, -2, rate=1.2)
                m.put("bsb-0648", t0 + dur * 0.55, -10)
            elif fid in ("pain", "inflammation", "adrenaline", "venom"):
                m.put("bsb-1806", t0 + 0.1, -8, dur=1.6, rate=0.8)
            elif fid == "nerve_pulse":
                m.put("bsb-2553", t0 + 0.2, -19, dur=0.8, rate=1.3)
            elif fid == "crack":
                m.put("bsb-0648", t0 + dur * 0.32, -4)
                m.put("bsb-1735", t0 + dur * 0.32, -6, rate=0.8)
            elif fid == "cold":
                m.put("bsb-2125", t0 + 0.2, -14, rate=0.8)
        if b.get("breath") in ("deep", "fast"):
            m.put("bsb-2195", b["t0"] + 0.2, -6, start=0.05, dur=1.4)
        for p in b.get("props", []):
            pid, t0, t1, dur, act = p["id"], p["t0"], p["t1"], p["t1"] - p["t0"], p.get("act", "enter")
            if pid in ("bee", "mosquito"):
                land = act in ("sting", "bite")
                bz_end = t0 + (dur * 0.45 if land else dur)
                m.put("bsb-1000" if pid == "bee" else "bsb-0101", t0, -9 if pid == "bee" else -11, start=1.0, dur=max(0.4, bz_end - t0), rate=1.0 if pid == "bee" else 1.7, fin=0.4, fout=0.5, loop=True)
                if land:
                    m.put("bsb-1410", t0 + dur * 0.5, -10, start=0.3, dur=0.6)
            elif pid == "ice_drink":
                m.put("bsb-2123", t0 + 0.15, -6)
                if act == "sip":
                    m.put("bsb-0353", t0 + dur * 0.42, -2, start=0.2, dur=0.75)
                    m.put("bsb-2125", t0 + dur * 0.55, -9)
            elif pid in ("coffee", "food"):
                m.put("bsb-0410", t0 + 0.15, -10)
                if act == "sip":
                    m.put("bsb-0353", t0 + dur * 0.42, -2, start=0.2, dur=0.75)
            elif pid == "phone":
                m.put("bsb-1111", t0 + 0.3, -9)
            elif pid == "needle":
                m.put("bsb-1735", t0 + dur * 0.4, -8)
    end = ep["end"]["t0"]
    m.put("bsb-1689", end + 0.4, -10, dur=3.0)
    sfx = m.buf.copy()
    # music: main track by mood until the end card, then a different warm track
    m.buf[:] = 0
    main = pick_music(mood, ep["title"], set(prev))
    outro = pick_music("warm", ep["title"] + "+", set(prev) | {main})
    m.put(main, 0.0, -13, dur=end + 0.8, fin=1.2, fout=1.0)
    m.put(outro, end - 0.4, -12, dur=total - end + 0.4, fin=1.2, fout=2.0)
    music = m.buf.copy()
    # duck the music ~5 dB under the loud SFX (envelope of the SFX bus)
    lvl = np.abs(sfx).max(1)
    win = int(0.15 * SR)
    env = np.convolve(lvl, np.ones(win) / win, mode="same")
    duck = 1 - 0.45 * np.clip(env / 0.12, 0, 1)
    mixd = sfx + music * duck[:, None]
    mixd = mixd[:int(total * SR)]
    js = _loudnorm(mixd, out_wav)
    sfx_ids = sorted(s for s in m.used if BY_ID[s]["jenis"] != "musik")
    return {"musik": [main, outro], "sfx": sfx_ids, "kredit": [BY_ID[main]["kredit"], BY_ID[outro]["kredit"]], "lufs_in": js["input_i"]}


def _loudnorm(x, out_wav):
    """2-pass loudnorm to -14 LUFS integrated, true peak -2 dBTP (headroom for AAC)"""
    raw = Path(str(out_wav).replace(".wav", "-raw.f32"))
    raw.write_bytes(x.astype(np.float32).tobytes())
    src = ["-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", str(raw)]
    p = subprocess.run([FF, "-hide_banner", *src, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True)
    js = json.loads(re.findall(r"\{[^{}]*\}", p.stderr)[-1])
    af = (f"loudnorm=I=-14:TP=-2.0:LRA=11:measured_I={js['input_i']}:measured_TP={js['input_tp']}:measured_LRA={js['input_lra']}"
          f":measured_thresh={js['input_thresh']}:offset={js['target_offset']}:linear=true,aresample={SR}")
    subprocess.run([FF, "-v", "error", "-y", *src, "-af", af, "-c:a", "pcm_s16le", str(out_wav)], check=True)
    raw.unlink(missing_ok=True)
    return js


def tersedak(out_wav, musik=True):
    """bespoke choking mix (AnatomiPixel / AnatomiPixel3D): same events, gains and music edit as the original scripts"""
    total = 43.0
    bpm = [(0, 78), (10, 80), (13, 104), (17.5, 128), (31.4, 132), (33.5, 108), (37, 84), (43, 80)]
    beats = heart_beats([[t, v] for t, v in bpm], total)

    def spo2(t):
        c = lambda v: max(0, min(1, v))
        if t < 10.5: return 98
        if t < 14.5: return 98 + (85 - 98) * c((t - 10.5) / 4)
        if t < 18: return 85 + (75 - 85) * c((t - 14.5) / 3.5)
        if t < 32.8: return 75
        return 75 + (98 - 75) * c((t - 32.8) / 3.2)
    db = lambda v: 20 * np.log10(v)
    blows, thrusts = [19.6, 20.6, 21.6, 22.6, 23.6], [27.0, 28.1, 29.2, 30.3, 31.4]
    m = Mix(total)
    m.put("bsb-0874", 0, db(0.22), start=20, dur=total, fin=1.0, fout=1.5)
    for b in beats:
        m.put("bsb-0457", b, db(0.30 if b < 4.5 else 0.26 if b > 37.2 else 0.42), dur=0.24, rate=0.84 + 0.16 * (spo2(b) - 75) / 23)
        if 11.5 < b < 31.4:
            m.put("bsb-0243", b - 0.03, db(0.55), dur=0.8)
    m.put("bsb-0353", 1.95, 0, start=0.2, dur=0.75)
    m.put("bsb-0352", 6.3, db(0.9), start=2.8, dur=0.8)
    for w in (4.7, 11.9, 18.9, 25.3):
        m.put("bsb-1796", w - 0.25, db(0.32), dur=1.0)
    for b in blows:
        m.put("bsb-1410", b - 0.1, db(0.95), start=0.3, dur=0.7)
    for th in thrusts:
        m.put("bsb-1797", th - 0.27, db(0.6), dur=0.5)
        m.put("bsb-1410", th - 0.06, db(0.35), start=0.3, dur=0.7, rate=0.8)
    if musik:
        for h in blows + thrusts:
            m.put("bsb-1806", h - 0.02, db(0.55), dur=0.7, rate=0.85)
    m.put("bsb-0648", 31.25, db(0.9), dur=0.8)
    m.put("bsb-1796", 31.55, db(0.55), dur=1.0, rate=1.15)
    m.put("bsb-2195", 32.55, db(2.2), start=0.05, dur=1.35)
    m.put("bsb-1689", 37.1, db(0.25), dur=3.0)
    out = m.buf.copy()
    if musik:
        m.buf[:] = 0
        t = np.arange(m.n) / SR
        clip = lambda x: np.clip(x, 0, 1)
        m.put("kevin-volatile-reaction", 0.0, 0, dur=31.75); a = m.buf.copy(); m.buf[:] = 0
        m.put("kevin-long-note-four", 8.0, 0, dur=14.0); b = m.buf.copy(); m.buf[:] = 0
        m.put("kevin-inner-light", 32.05, 0, dur=11.0); c = m.buf.copy()
        ga = 0.34 * np.minimum(1, t / 1.2) * (1 - 0.3 * clip((t - 24) / 6)) * clip((31.7 - t) / 0.35)
        gb = 0.62 * clip((t - 8) / 2.5) * clip((22 - t) / 2.2)
        gc = 0.5 * clip((t - 32.05) / 1.3) * (1 + 0.25 * clip((t - 34.6) / 1.0)) * clip((42.8 - t) / 2.2)
        duck = lambda x0, x1, r=0.12: clip((t - (x0 - r)) / r) * clip(((x1 + r) - t) / r)
        env = np.ones_like(t)
        for x0, x1 in [(1.85, 2.7), (6.2, 7.0), (31.15, 32.3), (32.5, 34.0)]:
            env *= 1 - 0.58 * duck(x0, x1)
        dips = np.zeros_like(t)
        for bt in beats:
            i0, i1 = int((bt - 0.25) * SR), int((bt + 0.25) * SR)
            dips[max(0, i0):i1] = np.maximum(dips[max(0, i0):i1], np.exp(-(((t[max(0, i0):i1] - bt) / 0.07) ** 2)))
        env *= 1 - 0.29 * dips
        out += (a * ga[:, None] + b * gb[:, None] + c * gc[:, None]) * env[:, None]
    _loudnorm(out[:int(total * SR)], out_wav)
    return {"musik": ["kevin-volatile-reaction", "kevin-long-note-four", "kevin-inner-light"] if musik else []}


def credit_block(info):
    lines = ["Music:"]
    for mid in info["musik"]:
        e = BY_ID[mid]
        lines.append(f'"{e["judul"]}" Kevin MacLeod (incompetech.com)')
    lines.append("Licensed under Creative Commons: By Attribution 4.0 License")
    lines.append("http://creativecommons.org/licenses/by/4.0/")
    lines.append("Sound effects: BigSoundBank (CC0).")
    return "\n".join(lines)


if __name__ == "__main__":
    if "--tersedak" in sys.argv:
        print(tersedak(Path(sys.argv[sys.argv.index("--tersedak") + 1]), "--tanpa-musik" not in sys.argv))
        sys.exit(0)
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    props = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    prev = sys.argv[sys.argv.index("--prev") + 1].split(",") if "--prev" in sys.argv else []
    info = mix(props["ep"], Path(sys.argv[2]), prev, props.get("mood", "curious"))
    print(json.dumps(info, indent=1))
