"""Glitchplay Dracin GENERIC episodes (dracin-03 onward): the episode JSON alone → shots, hook, sound mix, credits.

Used by tools/dracin.py for every episode that has no bespoke module (dracin-01 / dracin-02 keep their hand-made
shot plans). The JSON refers to the library in tools/dracin_lib.py by id (schema: ROUTINE_DRACIN.md):
  - each spoken line shows its speaker (MCU, then a CU on long lines) in the scene's set unless "shot" says otherwise;
    listener reactions ("reaksi") only come AFTER the line, in the gap;
  - Sistem lines show the panel ("panel": [...], red with "warn": true), alone first on long lines, then over Raka;
  - "aksi" lines play their "shot" list (inserts, wides, effects) for the given seconds;
  - the hook flash-forward is built from "hook" (a line inside the episode, its cached audio re-used), then a white
    flash and the caption card; the title card sits on top from frame 0; BERSAMBUNG card over the blurred last shot;
  - sound = the Penata Suara catalogue (data/drama/suara-pustaka.json): ambience per set, SFX from inserts / effects /
    action words, music per scene mood, never the previous episode's tracks; credits written from what was used.
"""
import hashlib
import json
import re
import subprocess

import numpy as np

import dracin as R
import dracin_lib as L
from dracin import D, SR, FPS, blend, env_mask, loop_to, room, seg, speed

ROOT = R.ROOT
DRAMA = ROOT / "data" / "drama"
A = D.SFX.parent  # ~/.glitchplay/assets
SUARA = DRAMA / "suara.json"
PUSTAKA = DRAMA / "suara-pustaka.json"
RED, YEL, BLUE = "r", "y", "b"


# ---------------------------------------------------------------- voice config from the JSON + the fixed-voice registry
def gemini_cfg(story, key, part):
    reg = json.loads(SUARA.read_text(encoding="utf-8"))
    who = story["suara"][part]
    tok = story.get("tokoh", {})
    cfg = {
        "model": reg["model"],
        "speakers": {w: {"speaker": reg["tokoh"][w]["speaker"], "voice": reg["tokoh"][w]["voice"]} for w in who},
        "styles": {w: reg["gaya_dasar"] + (tok.get(w, {}).get("gaya_suara") or reg["tokoh"][w]["gaya"]) for w in who},
        "notes": {b["teks"]: b["arah"] for sc in story["adegan"] for b in sc.get("baris", []) if b.get("arah") and b["siapa"] in who},
    }
    D.GEMINI_CFG[f"{key}-{part}"] = cfg
    return cfg


def keywords(story):
    kk = story.get("kata_kunci") or {}
    kw, ph = {}, []
    for name, c in (("merah", RED), ("kuning", YEL), ("biru", BLUE)):
        for w in kk.get(name, []):
            w = w.lower().strip()
            if " " in w:
                ph.append((w, c))
            else:
                kw[w] = c
    return kw, ph


# ---------------------------------------------------------------- shot specs
def tok_list(x, ekspresi=None):
    out = []
    for t in L.as_list(x):
        d = {"id": t} if isinstance(t, str) else dict(t)
        if ekspresi and "ekspresi" not in d:
            d["ekspresi"] = ekspresi
        out.append({k: v for k, v in d.items() if k in ("id", "ekspresi", "pose", "basah")})
    return out


def g_of(sc_set, s, default_tokoh=(), speaker=None):
    """an explicit "shot" dict from the JSON → the TSX spec; speaker = the line's speaker token (its ekspresi/pose are
    inherited by the speaker inside the shot unless the shot sets its own)"""
    st = s.get("set") or sc_set
    insert = s.get("insert")
    framing = s.get("framing") or ("insert" if insert else "panel" if s.get("panel") else "mcu" if s.get("tokoh") or speaker else "wide")
    g = {"set": st, "framing": framing, "efek": list(L.as_list(s.get("efek"))),
         "tokoh": tok_list(s.get("tokoh", [speaker] if speaker else list(default_tokoh)), s.get("ekspresi"))}
    if speaker:
        for t in g["tokoh"]:
            if t["id"] == speaker["id"]:
                for k in ("ekspresi", "pose"):
                    if k in speaker and k not in t:
                        t[k] = speaker[k]
    if s.get("pose") and g["tokoh"]:
        g["tokoh"][0].setdefault("pose", s["pose"])
    for k in ("insert", "teks", "robek", "panel", "warn"):
        if s.get(k) is not None:
            g[k] = s[k]
    return g


def speaker_tok(story, who, line):
    e = line.get("ekspresi") or (story.get("tokoh", {}).get(who, {}) or {}).get("ekspresi") or ("dingin" if who == "raka" else "netral")
    t = {"id": who, "ekspresi": e}
    if line.get("pose"):
        t["pose"] = line["pose"]
    return t


def plan(story, vo):
    """one entry per script line: [(shot id, seconds or None = rest of the beat, extras incl. g + after)]"""
    out, F = [], R.F
    for sc in story["adegan"]:
        st, mood = sc["set"], sc.get("mood", "tegang")
        hadir = sc.get("tokoh", [])
        for b in sc.get("baris", []):
            who = b["siapa"]
            explicit = L.shot_specs(b)
            spec = []
            if explicit:
                spk = speaker_tok(story, who, b) if who not in ("aksi", "sistem") else None
                for j, s in enumerate(explicit):  # only the last shot of a spoken line may take "the rest of the line"
                    d = s.get("durasi") or (None if (j == len(explicit) - 1 and who != "aksi") else 2.0)
                    spec.append(("gen", d, F(g=g_of(st, s, hadir[:1], spk), desc=s.get("desc", ""))))
            elif who == "aksi":
                spec = [("gen", 2.2, F(g={"set": st, "framing": "wide", "efek": [], "tokoh": tok_list(hadir)}, desc="wide (default)"))]
            elif who == "sistem":
                d = len(vo[b["teks"]][0]) / SR if b["teks"] in vo else 2.5
                pg = {"set": st, "framing": "panel", "efek": [], "tokoh": [], "panel": b.get("panel") or ["SISTEM"], "warn": bool(b.get("warn"))}
                raka = {"id": "raka", "ekspresi": "kaget" if mood == "sistem" else "dingin"}
                if st == "mobil_malam":
                    spec = [("gen", None, F(g={**pg, "framing": "wide", "tokoh": [raka]}, desc="mobil + panel"))]
                elif d > 3.0:
                    spec = [("gen", 2.6, F(g=pg, desc="panel")), ("gen", None, F(g={**pg, "tokoh": [raka]}, desc="Raka + panel"))]
                else:
                    spec = [("gen", None, F(g={**pg, "tokoh": [raka]}, desc="Raka + panel"))]
            else:
                d = len(vo[b["teks"]][0]) / SR if b["teks"] in vo else 2.0
                tk = speaker_tok(story, who, b)
                push = ["push"] if mood in ("hina", "tegang", "menang", "cliffhanger") else []
                if d > 3.4:
                    spec = [("gen", round(max(1.6, d * 0.5), 2), F(g={"set": st, "framing": "mcu", "efek": push, "tokoh": [tk]}, desc=f"MCU {who}")),
                            ("gen", None, F(g={"set": st, "framing": "cu", "efek": [], "tokoh": [tk]}, desc=f"CU {who}"))]
                else:
                    spec = [("gen", None, F(g={"set": st, "framing": "mcu", "efek": push, "tokoh": [tk]}, desc=f"MCU {who}"))]
            for r in L.as_list(b.get("reaksi")):
                r = {"tokoh": r} if isinstance(r, str) else r
                g = g_of(st, {**r, "framing": r.get("framing", "mcu")})
                spec.append(("gen", r.get("durasi", 0.9), F(g=g, after=True, desc="reaksi")))
            out.append(spec)
    return out


def hook_fn(story, plan_rows):
    """flash-forward from story["hook"]: the hook line (its audio from 'mulai_kata'), 1–2 inserts, white flash, caption"""
    hk = story["hook"]
    kw, ph = keywords(story)

    def hook(shots, lines, subs, clips, vo, rows):
        src = next(b for b in rows if b["teks"] == hk["baris"])
        who = src["siapa"]
        pcm, ws = vo[src["teks"]]
        i0 = 0
        if hk.get("mulai_kata"):
            want = re.sub(r"[^a-z]", "", hk["mulai_kata"].lower())
            i0 = next((i for i, w in enumerate(ws) if re.sub(r"[^a-z]", "", w["w"].lower()) == want), 0)
        a0 = max(0.0, ws[i0]["s"] - 0.03)
        cut = pcm[int(a0 * SR):].copy()
        f = int(0.01 * SR)
        cut[:f] *= np.linspace(0, 1, f)
        hws = [{"w": w["w"], "s": round(w["s"] - a0, 3), "e": round(w["e"] - a0, 3)} for w in ws[i0:]]
        hd = len(cut) / SR
        sc = next(s for s in story["adegan"] if src in s.get("baris", []))
        if who == "sistem":
            g0 = {"set": sc["set"], "framing": "panel", "efek": ["push"], "tokoh": [{"id": "raka", "ekspresi": "dingin"}],
                  "panel": src.get("panel") or ["SISTEM"], "warn": bool(src.get("warn"))}
        else:  # "turun": face lowered under the title card
            g0 = {"set": sc["set"], "framing": "mcu", "turun": True, "efek": ["push"] + list(L.as_list(hk.get("efek"))), "tokoh": [speaker_tok(story, who, src)]}
        ins = [s for s in L.as_list(hk.get("shot")) if isinstance(s, dict)]
        if not ins:  # the episode's first two inserts
            for scn in story["adegan"]:
                for b in scn.get("baris", []):
                    for s in L.shot_specs(b):
                        if s.get("insert") and s["insert"] != "kartu_teks" and len(ins) < 2:
                            ins.append({**s, "set": s.get("set") or scn["set"]})
        if not ins:
            ins = [{"insert": "tangan_kepal", "set": sc["set"], "efek": ["tint_merah"]}]
        seq = [(g0, max(1.6, hd + 0.3), "hook: " + who)]
        for s in ins[:2]:
            seq.append((g_of(s.get("set") or sc["set"], s), s.get("durasi", 1.0), "hook insert"))
        last = dict(seq[-1][0])
        seq.append(({**last, "efek": list(last["efek"]) + ["putih"], "nocard": True}, 0.35, "hook flash"))
        cap = hk.get("caption") or ["BEBERAPA MENIT", "SEBELUMNYA..."]
        seq.append(({"set": sc["set"], "framing": "insert", "insert": "kartu_teks", "teks": cap, "efek": [], "tokoh": [], "nocard": True}, 0.9, "hook caption"))
        t, at = 0.0, {}
        for k, (g, d, desc) in enumerate(seq):
            at[f"hk{k}"] = t
            shots.append({"id": "gen", "start": round(t, 3), "end": round(t + d, 3), "row": -1, "g": g, "desc": desc})
            t += d
        vs = 0.12
        clips.append((cut, vs, who))
        lines.append({"who": who, "start": round(vs, 3), "end": round(vs + hd, 3), "words": hws, "text": " ".join(w["w"] for w in hws)})
        cw = R.colour_words(" ".join(w["w"] for w in hws), who, kw, ph)
        stop = at["hk1"]
        for idx, s, e in R.phrases(hws, hd):
            subs.append({"who": who, "start": round(vs + s, 3), "end": round(min(stop, vs + min(e, hd) + (0.1 if e >= hd else 0)), 3), "words": [cw[j] for j in idx]})
        at["flash"] = at[f"hk{len(seq) - 2}"]
        return t, at
    return hook


def episode(story, key=None):
    """the EP dict tools/dracin.build() takes"""
    key = key or f"dracin-{int(story['episode']):02d}"
    for part in ("A", "B"):
        gemini_cfg(story, key, part)
    return {"key": key, "story": DRAMA / f"{key}.json", "generic": True, "plan_fn": lambda vo: plan(story, vo), "hook": hook_fn(story, None),
            "extras": lambda shots, lines: {"dings": []}, "kw": keywords(story), "close_ids": (), "ending_id": "gen",
            "names": {w: (t.get("nama") or w.upper()) for w, t in story.get("tokoh", {}).items()},
            "mix": lambda tl, out: mix(tl, out, story)}


def finish(tl, story):
    """after tools/dracin.build(): the ending shot = the last shot blurred; the title card lasts until the hook flash"""
    end = tl["shots"][-1]
    last = next(s for s in reversed(tl["shots"][:-1]) if s.get("g") and s["g"].get("framing") != "insert") if any(
        s.get("g") and s["g"].get("framing") != "insert" for s in tl["shots"][:-1]) else tl["shots"][-2]
    end["g"] = {**last["g"], "blurEnd": True, "efek": [e for e in last["g"]["efek"] if e not in ("ding", "ding_merah", "flash", "putih", "silau")]}
    tl["hook"]["end"] = round(min(3.7, tl["hk"]["flash"]), 3)
    return tl


# ---------------------------------------------------------------- sound: the Penata Suara catalogue
_CAT = {}


def catalogue():
    if "c" not in _CAT:
        _CAT["c"] = json.loads(PUSTAKA.read_text(encoding="utf-8"))["suara"]
    return _CAT["c"]


def pick(tag, n, jenis=None, k=0):
    """variant k (rotated by episode number) of the entries carrying the tag"""
    xs = [e for e in catalogue() if tag in e["tag"] and (jenis is None or e["jenis"] == jenis) and (A / e["file"]).exists()]
    return xs[(n + k) % len(xs)] if xs else None


def previous_music(story):
    prev = DRAMA / f"dracin-{int(story['episode']) - 1:02d}.json"
    try:
        return set(json.loads(prev.read_text(encoding="utf-8")).get("musik_dipakai") or [])
    except (OSError, ValueError):
        return set()


def choose_music(moods, n, avoid, used, hook=False):
    xs = [e for e in catalogue() if e["jenis"] == "musik" and (A / e["file"]).exists()]
    for m in moods:
        cand = [e for e in xs if (("hook" in e["tag"] or "hook" in e["mood"]) if hook else m in e["mood"])]
        fresh = [e for e in cand if e["id"] not in avoid and e["id"] not in used] or [e for e in cand if e["id"] not in avoid] or cand
        if fresh:
            return fresh[n % len(fresh)]
    return xs[n % len(xs)]


_HIT = {}


def strongest_hit(path):
    """offset (s) of the biggest loudness jump in the first 2.5 min: where a hook should start"""
    if path not in _HIT:
        x = seg(path, 0.0, 150.0, fade_in=0, fade_out=0)
        hop = SR // 10
        e = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2)) for i in range(0, len(x) - hop, hop)])
        jump = np.diff(np.convolve(e, np.ones(3) / 3, mode="same"))
        _HIT[path] = max(0.0, float(np.argmax(jump[20:]) + 20) / 10 - 0.3) if len(jump) > 40 else 0.0
    return _HIT[path]


def dur_of(path):
    return D.duration(path)


def mix(tl, out_wav, story):
    n_ep = int(story["episode"])
    n = int((tl["total"] + 0.5) * SR)
    voice = np.zeros(n, np.float32)
    for x, st, who in tl["clips"]:
        D.place(voice, D.rms_norm(x, -19), st)
    hop = SR // FPS
    nf = int(tl["total"] * FPS) + 2
    env = np.array([np.sqrt(np.mean(voice[i * hop:(i + 1) * hop] ** 2)) if i * hop < n else 0 for i in range(nf)])
    env = np.clip(env / (np.percentile(env[env > 0], 90) + 1e-9), 0, 1)
    amp = [round(float(v), 3) for v in env]
    used = []
    shots, rows = tl["shots"], tl["rows"]
    # row → scene
    scene_of, k = {}, 0
    for si, sc in enumerate(story["adegan"]):
        for _ in sc.get("baris", []):
            scene_of[k] = si
            k += 1
    hook_row = next(i for i, b in enumerate(rows) if b["teks"] == story["hook"]["baris"])
    sc_of_shot = lambda s: scene_of.get(s["row"], scene_of[hook_row] if s["row"] < 0 else len(story["adegan"]) - 1)
    # ---- ambience per scene (the set's tags), only under that scene's shots
    amb = np.zeros(n, np.float32)
    for si, sc in enumerate(story["adegan"]):
        spans = [(s["start"], s["end"]) for s in shots if sc_of_shot(s) == si and s["row"] >= 0 or (s["row"] >= len(rows) and si == len(story["adegan"]) - 1)]
        if not spans:
            continue
        tags, lvl = L.SETS[sc["set"]][1], L.SETS[sc["set"]][2]
        bed = np.zeros(n, np.float32)
        got = 0
        for j, tag in enumerate(tags[:2]):
            e = pick(tag, n_ep, "ambience", j)
            if not e:
                continue
            p = A / e["file"]
            d = dur_of(p)
            x = seg(p, min(2.0, d * 0.1), min(90.0, d - min(2.0, d * 0.1)), fade_in=0.3, fade_out=0.3)
            bed += loop_to(x, n, min(2.0, len(x) / SR / 3))
            used.append(e)
            got += 1
        if got:
            amb += D.rms_norm(D.lp(bed, 0.3), lvl) * env_mask(n, spans, 0.05)
    # ---- effects
    fx = np.zeros(n, np.float32)
    P = lambda clip, at, db: D.place(fx, D.rms_norm(clip, db), max(0.0, at))

    def sfx(tag, at, db, k=0, size="hall", wet=0.2, dur=2.5):
        e = pick(tag, n_ep, None, k)
        if not e:
            return
        x = seg(A / e["file"], 0.0, dur, fade_out=min(0.6, dur / 3))
        if size in ("hall", "out"):
            x = room(x, size, wet)
        P(x, at, db)
        used.append(e)

    ding_parts = [e for e in catalogue() if "ding-sistem" in e["tag"] and (A / e["file"]).exists()][:2]
    used.extend(ding_parts)
    ding = blend(*[(0.75 if i == 0 else 0.35, seg(A / e["file"], 0.0, 3.0, fade_out=1.5)) for i, e in enumerate(ding_parts)]) if ding_parts else None
    boom_e = pick("hantaman", 0)
    boom = D.lp(speed(seg(A / boom_e["file"]), 0.75), 0.08) if boom_e else None
    if boom_e:
        used.append(boom_e)
    seen_rows = set()
    for i, s in enumerate(shots):
        g = s.get("g") or {}
        size = L.SETS.get(g.get("set"), ("", [], 0, False, "room"))[4]
        ef = set(g.get("efek", []))
        t0 = s["start"]
        if g.get("insert") and g.get("framing") == "insert" and not g.get("nocard"):
            for j, tag in enumerate(L.INSERTS.get(g["insert"], ("", []))[1][:2]):
                sfx(tag, t0 + 0.08 + j * 0.25, -27 - 2 * j, k=i, size=size)
        if ("ding" in ef or "ding_merah" in ef) and ding is not None:
            P(room(ding, size if size in ("hall", "out") else "hall", 0.35), t0 + 0.05, -21)
            sfx("whoosh", t0 - 0.4, -30, k=i)
            if "ding_merah" in ef and boom is not None:
                P(room(boom, "hall", 0.35), t0 + 0.05, -25)
        if "flash" in ef or "putih" in ef:
            sfx("whoosh", t0 - 0.1, -27, k=i)
        if ef & {"goyang", "silau", "siluet"} and boom is not None:
            P(room(boom, "hall", 0.4), t0 + (max(0.0, s["end"] - s["start"] - 0.8) if "silau" in ef else 0.05), -23)
        r = s["row"]
        if 0 <= r < len(rows) and r not in seen_rows and rows[r]["siapa"] == "aksi":
            seen_rows.add(r)
            for j, tag in enumerate(L.kata_tags(rows[r]["teks"])[:3]):
                sfx(tag, t0 + 0.3 + 0.45 * j, -28 - j, k=r + j, size=size, wet=0.25)
    hk = tl["hk"]
    if boom is not None:
        P(room(boom, "hall", 0.35), 0.02, -21)
        P(room(boom, "hall", 0.4), hk[max(k for k in hk if k.startswith("hk"))] if any(k.startswith("hk") for k in hk) else 0, -27)
        P(room(boom, "hall", 0.4), tl["ending"]["start"] - 0.1, -24)
    # heartbeat under humiliation / tension / cliffhanger scenes
    beat_e = pick("detak-jantung", 0)
    if beat_e:
        used.append(beat_e)
        beat = D.lp(seg(A / beat_e["file"]), 0.1)
        hb = np.zeros(n, np.float32)
        for si, sc in enumerate(story["adegan"]):
            if sc.get("mood") in L.HEARTBEAT_MOODS:
                sp = [(s["start"], s["end"]) for s in shots if s["row"] >= 0 and sc_of_shot(s) == si]
                if sp:
                    kk = sp[0][0]
                    while kk < sp[-1][1]:
                        D.place(hb, beat, kk)
                        kk += 60 / 72
        fx += D.rms_norm(hb, -40) * (1 - 0.6 * env_mask(n, [(l["start"], l["end"]) for l in tl["lines"]], 0.1)) if np.any(hb) else 0
    # ---- music: hook hit, then one cue per run of scenes with the same mood (never the previous episode's tracks)
    y = np.zeros(n, np.float32)
    avoid = previous_music(story)
    mus = []

    def put(e, at, start, dur, db, fin=1.0, fout=1.5):
        x = seg(A / e["file"], start, dur, fade_in=fin, fade_out=fout)
        D.place(y, D.rms_norm(x, db), at)
        if e["id"] not in [m["id"] for m in mus]:
            mus.append(e)
    he = tl["hook_end"]
    hook_e = choose_music(["hook"], n_ep, avoid, [], hook=True)
    hit = hook_e.get("hit", strongest_hit(A / hook_e["file"]))
    put(hook_e, 0.0, hit, hk["flash"] + 0.3, -24, fin=0.02, fout=0.25)
    runs = []
    for si, sc in enumerate(story["adegan"]):
        sp = [s["start"] for s in shots if s["row"] >= 0 and sc_of_shot(s) == si]
        if not sp:
            continue
        m = sc.get("mood", "tegang")
        if runs and runs[-1][0] == m:
            continue
        runs.append((m, min(sp)))
    starts = [max(he - 0.9, r[1]) if i == 0 else r[1] for i, r in enumerate(runs)]
    for i, (m, _) in enumerate(runs):
        a = starts[i] - (0.4 if i else 0)
        b = (starts[i + 1] + 1.0) if i + 1 < len(runs) else tl["total"] + 0.3
        e = choose_music(L.MOOD_MUSIK.get(m, ["tegang"]), n_ep + i, avoid, [x["id"] for x in mus])
        off = e.get("mulai", 0.0)
        if m in ("menang", "sistem"):
            off = e.get("hit", strongest_hit(A / e["file"])) - 1.5 if m == "menang" else off
        put(e, a, max(0.0, off), b - a, -27 if m in ("menang", "sistem") else -28, fin=1.2 if i else 0.4, fout=1.5 if i + 1 < len(runs) else 2.0)
    duck = 1 - (1 - 10 ** (-9 / 20)) * env_mask(n, [(l["start"] - 0.08, l["end"] + 0.1) for l in tl["lines"]], 0.1)
    mixd = voice + amb + fx + y * duck
    raw = out_wav.with_suffix(".raw.wav")
    D._write_wav(raw, np.stack([mixd, mixd], 1))
    m = subprocess.run([D.FFMPEG, "-hide_banner", "-i", str(raw), "-af", "loudnorm=I=-14:TP=-2:LRA=11:print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    js = json.loads(m[m.rfind("{"): m.rfind("}") + 1])
    af = (f"loudnorm=I=-14:TP=-2:LRA=11:measured_I={js['input_i']}:measured_TP={js['input_tp']}:measured_LRA={js['input_lra']}:"
          f"measured_thresh={js['input_thresh']}:offset={js['target_offset']}:linear=true,alimiter=limit=0.74:attack=1:release=40:level=false")
    subprocess.run([D.FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw), "-af", af, "-ar", str(SR), "-c:a", "pcm_s16le", str(out_wav)], check=True)
    raw.unlink()
    uniq = list({e["id"]: e for e in used + mus}.values())
    tl["musik_dipakai"] = [e["id"] for e in mus]
    tl["suara_dipakai"] = uniq
    return amp


# ---------------------------------------------------------------- credits (from the catalogue entries actually used)
def credit_block(entries):
    mus = [e for e in entries if e["jenis"] == "musik"]
    kev = [e["judul"] for e in mus if "Kevin MacLeod" in e["kredit"]]
    out = []
    if kev:
        out += ["Musik:", ", ".join(f'"{t}"' for t in kev) + " Kevin MacLeod (incompetech.com)",
                "Licensed under Creative Commons: By Attribution 4.0 License", "http://creativecommons.org/licenses/by/4.0/"]
    out += [e["kredit"] for e in mus if "Kevin MacLeod" not in e["kredit"]]
    sfx = [e for e in entries if e["jenis"] != "musik"]
    src = []
    if any(e["id"].startswith("bsb-") for e in sfx):
        src.append("BigSoundBank (CC0)")
    if any(e["id"].startswith("oga-") for e in sfx):
        src.append("OpenGameArt, rubberduck (CC0)")
    src += [e["kredit"] for e in sfx if not e["id"].startswith(("bsb-", "oga-"))]
    if src:
        out += ["", "Efek suara: " + "; ".join(src) + "."]
    return "\n".join(out)


def write_credits(story, key, entries, voices):
    lines = [f"{story.get('seri', 'Sistem Triliuner')} Eps {story['episode']} — {story['judul']} — kredit aset", "=" * 70, "",
             "Tokoh, cerita, dialog, desain karakter (puppet vektor), latar: orisinal (tools/remotion/src/DramaDracin.tsx, pustaka generik).", "",
             "Suara tokoh: Google Gemini TTS, TEPAT 2 request multi-speaker:"]
    lines += [f"- {p}: " + ", ".join(f"{v['speaker']} = \"{v['voice']}\"" for v in cfg["speakers"].values()) + f" ({cfg['model']})" for p, cfg in voices.items()]
    lines += ["", "Musik + efek suara (katalog Penata Suara data/drama/suara-pustaka.json; semua rekaman asli):"]
    for e in sorted(entries, key=lambda e: (e["jenis"] != "musik", e["id"])):
        lines.append(f"- [{e['jenis']}] {e['kredit']} — {e['sumber']}")
    lines += ["", "Kalimat kredit untuk deskripsi video:", credit_block(entries), "", "Font: Baloo 2 (SIL Open Font License) via @remotion/google-fonts."]
    (DRAMA / f"{key}-credits.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")


def fill_description(desc, entries):
    block = credit_block(entries)
    if "[KREDIT]" in desc:
        return desc.replace("[KREDIT]", block)
    if "Kevin MacLeod" in desc:
        return desc
    parts = desc.rsplit("\n\n#", 1)
    return parts[0] + "\n\n" + block + ("\n\n#" + parts[1] if len(parts) > 1 else "")


def digest(story):
    return hashlib.sha1(json.dumps(story["adegan"], ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:10]
