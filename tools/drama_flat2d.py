#!/usr/bin/env python3
"""Drama 2D flat "suara hati" sample (composition DramaFlat2D) from the episode "Ding! Sistem Menantu Super".

Re-uses the CACHED Gemini recording of sistem-02 (split into lines by tools/drama_sistem.py) — this script never calls
Gemini or Edge. Builds a faster cut (one character per shot, cut on almost every line, tight gaps), full-sentence
subtitles chunked per phrase with coloured key words, a per-frame mouth envelope, music that never stops + comic SFX,
normalised to -14 LUFS / TP -1.5, then renders.

  tools/drama_flat2d.py --out ~/Documents/My-Ranch/drama-flat2d-contoh.mp4
  tools/drama_flat2d.py --cek /tmp/cek     # stills only
"""
import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import drama_sistem as D  # noqa: E402  (split_gemini, tighten_arr, music + sfx synths, loudnorm)

ROOT = D.ROOT
SR, FPS = D.SR, D.FPS
STORY = ROOT / "data" / "drama" / "sistem-02.json"
KEY = "sistem-02"
PRE, POST = 0.05, 0.14
F = lambda **k: k

RED, YEL, BLUE = "#FF4F7B", "#FFD34D", "#5BC8FF"           # on plain subtitles
RED_B, YEL_B, BLUE_B = "#E0245E", "#D86A00", "#1F6FD1"     # inside the light-blue bubble
KEYWORDS = {
    "batu": "r", "dicat": "r", "pajak": "r", "dipotong": "r", "kebencian": "r", "persen": "r",
    "sistem": "y", "super": "y", "kekuatan": "y", "seribu": "y", "sepuluh": "y", "tael": "y", "emas": "y", "kemajuan": "y",
    "efisiensi": "y", "hadiahku": "y", "serius": "y", "akhirnya": "y",
    "menyapu": "b", "sapu": "b", "kebersihan": "b", "istana": "b",
}


def plan():
    return [
        [("slam", 1.2, F(desc="MCU Nyonya Wijaya membanting kipas, BRAK! (kartu judul di atasnya)"))],
        [("bayu_panel", 0.55, F(text=["DING!"], desc="panel Sistem meledak muncul di depan Bayu, kilau"))],
        [("bayu_panel", 1.7, F(text=["SISTEM", "MENANTU SUPER"], desc="Bayu kaget, panel menyala")),
         ("bayu_shock", None, F(face="kaget", desc="zoom kaget, garis radial latar putih"))],
        [("bayu", None, F(face="senang", desc="MCU Bayu heboh, latar blur"))],
        [("panel_hall", 1.7, F(text=["KEMAMPUAN BARU:", "MENYAPU x2"], fx="pop", desc="panel Sistem")),
         ("bayu", None, F(face="sinis", desc="MCU Bayu datar"))],
        [("bayu", 0.5, F(face="sinis", fx="sweat", trombone=True, desc="Bayu datar, keringat"))],
        [("bayu", None, F(face="sinis", desc="MCU Bayu"))],
        [("panel_hall", None, F(text=["EFISIENSI!"], desc="panel"))],
        [("hendra_enter", 1.6, F(desc="wide tajam: Hendra masuk, pelayan bawa peti, mertua tersenyum"))],
        [("hendra", 2.3, F(face="grin", fx="scan", desc="MCU Hendra senyum berkilau, garis pindai")),
         ("chest_xray", None, F(desc="insert peti tembus pandang: batu dicat"))],
        [("bayu_shock", None, F(face="kaget", min=0.9, desc="zoom kaget Bayu"))],
        [("countdown", 2.2, F(desc="insert hitung mundur")), ("bayu", None, F(face="senang", desc="Bayu bersemangat"))],
        [("kick", 1.3, F(desc="Bayu menendang peti, KRAK!, batu beterbangan"))],
        [("mertua_shock", 0.6, F(desc="zoom kaget Nyonya Wijaya"))],
        [("hendra", 0.6, F(face="panik", desc="Hendra panik berkeringat")), ("flee", 0.9, F(desc="Hendra kabur, WUSH!"))],
        [("bayu", None, F(face="senang", desc="MCU Bayu menagih"))],
        [("panel_hall", 2.2, F(text=["1000 TAEL", "PAJAK 99%"], desc="panel")), ("bayu", None, F(face="sinis", fx="sweat", desc="Bayu keringat"))],
        [("bayu", None, F(face="sinis", desc="MCU Bayu"))],
        [("panel_hall", None, F(text=["10 TAEL", "+ SAPU BARU!"], hold=0.15, desc="panel"))],
        [("broom_insert", 1.0, F(trombone=True, desc="insert sapu berpita")), ("bayu", 0.5, F(face="sinis", fx="broomNew", desc="Bayu datar"))],
        [("kitchen_wide", 2.0, F(desc="wide dapur malam biru: mertua menaruh paha ayam")), ("bowl", 1.0, F(desc="insert mangkuk + paha ayam"))],
        [("mertua_night", None, F(desc="MCU mertua (malam, biru) dipindai"))],
        [("panel_kitchen", None, F(text=["KEBENCIAN", "99% > 98%"], desc="panel malam"))],
        [("bayu_night", 0.5, F(face="nangis", desc="Bayu berkaca-kaca"))],
        [("bayu_night", None, F(face="nangis", desc="Bayu terharu"))],
        [("court_wide", 1.8, F(fx="pop", desc="wide tajam halaman fajar: Bayu menyapu super cepat, debu, DING"))],
        [("panel_court", None, F(text=["MISI BARU!", "SAPU SELURUH ISTANA"], desc="panel fajar"))],
        [("bayu_shock", 0.6, F(face="kaget", desc="zoom kaget"))],
        [("bayu_court", None, F(face="sinis", desc="MCU Bayu datar, fajar"))],
        [("panel_court", None, F(text=["SISTEM", "KEBERSIHAN ISTANA"], hold=0.12, desc="panel"))],
        [("fall", 1.8, F(desc="Bayu jatuh kaku seperti papan, BUK!, pusing"))],
    ]


def colour_words(text, who):
    """[(word, colour)] with at most two key words coloured per sentence"""
    pal = {"r": RED_B, "y": YEL_B, "b": BLUE_B} if who == "sistem" else {"r": RED, "y": YEL, "b": BLUE}
    out, used = [], 0
    for w in text.split():
        k = KEYWORDS.get(re.sub(r"[^a-z]", "", w.lower()))
        if k and used < 2:
            out.append([w, pal[k]])
            used += 1
        else:
            out.append([w, ""])
    return out


def phrases(words, line_end):
    """subtitle chunks per phrase (break after punctuation or ~26 letters), each a full piece of the sentence"""
    out, cur = [], []
    for i, w in enumerate(words):
        cur.append(i)
        text = " ".join(words[j]["w"] for j in cur)
        last = i == len(words) - 1
        if last or re.search(r"[.!?:]$", w["w"]) or (re.search(r",$", w["w"]) and len(text) > 12) or len(text) > 26:
            out.append(cur)
            cur = []
    res = []
    for k, idx in enumerate(out):
        s = words[idx[0]]["s"]
        e = words[out[k + 1][0]]["s"] if k + 1 < len(out) else line_end
        res.append((idx, s, e))
    return res


def build():
    story = json.loads(STORY.read_text(encoding="utf-8"))
    gem = D.split_gemini(story, KEY)
    rows = [{**b, "lokasi": sc["lokasi"]} for sc in story["adegan"] if sc["lokasi"] != "kartu" for b in sc["baris"]]
    P = plan()
    assert len(P) == len(rows), (len(P), len(rows))
    t = 0.0
    shots, lines, subs, events, clips = [], [], [], [], []
    for r, spec in zip(rows, P):
        if r["teks"] in gem:
            pcm, words = gem[r["teks"]]
            pcm, words = D.tighten_arr(pcm, words, 0.6 if "..." in r["teks"] else 0.32)
            d = len(pcm) / SR
            vs = t + PRE
            beat = max(PRE + d + POST + max(x[2].get("hold", 0) for x in spec), max(x[2].get("min", 0) for x in spec))
            clips.append((pcm, vs))
            lines.append({"who": r["siapa"], "start": round(vs, 3), "end": round(vs + d, 3)})
            cw = colour_words(r["teks"], r["siapa"])
            for idx, s, e in phrases(words, d):
                subs.append({"who": r["siapa"], "start": round(vs + s, 3), "end": round(vs + min(e, d) + (0.12 if e >= d else 0), 3),
                             "words": [cw[j] for j in idx]})
            print(f"  {vs:6.2f}s  {r['siapa']:7s} {d:4.2f}s  {r['teks']}")
        else:
            beat = sum(x[1] for x in spec)
        fixed = sum(x[1] for x in spec if x[1] is not None)
        rest = max(0.5, beat - fixed)
        st = t
        for sid, sec, ex in spec:
            dur = sec if sec is not None else rest
            shots.append({"id": sid, "start": round(st, 3), "end": round(st + dur, 3), **{k: v for k, v in ex.items() if k not in ("min", "hold", "trombone")}})
            sfx_for(sid, st, dur, ex, events)
            st += dur
        t = st
    end0 = t
    shots.append({"id": "ending", "start": round(t, 3), "end": round(t + 7.0, 3), "desc": "kartu BERSAMBUNG di atas halaman blur"})
    events.append(("fanfare", t + 0.1, 0.8))
    t += 7.0
    # back-to-back shots of the same character get a tighter crop so every cut reads as a cut
    for prev, cur in zip(shots, shots[1:]):
        if cur["id"] == prev["id"] and cur["id"] in ("bayu", "bayu_night", "bayu_court", "hendra", "bayu_panel") and not prev.get("close"):
            cur["close"] = True
    for s in shots:
        s["start"] = round(round(s["start"] * FPS) / FPS, 4)
        s["end"] = round(round(s["end"] * FPS) / FPS, 4)
    hook = {"start": 0.0, "end": 3.6, "part": "PART 1", "title": ["MENANTU DIHINA", "PUNYA SISTEM"], "sub": "padahal hadiahnya selalu ZONK", "key": "ZONK"}
    ending = {"start": round(end0, 3), "part": "PART 2", "big": "BERSAMBUNG...", "teaser": "Misi berikutnya: istana kaisar...", "button": "Komen LANJUT buat part 2"}
    return {"total": round(t, 3), "shots": shots, "lines": lines, "subs": subs, "events": events, "clips": clips, "hook": hook, "ending": ending}


def sfx_for(sid, st, dur, ex, ev):
    if sid == "slam":
        ev += [("brak", st + 0.3, 1.0)]
    if sid == "bayu_panel" and ex.get("text") == ["DING!"]:
        ev += [("ding", st + 0.05, 0.5), ("firework", st + 0.08, 0.6), ("shimmer", st + 0.1, 0.5)]
    if sid in ("bayu_shock", "mertua_shock"):
        ev += [("sting", st + 0.02, 0.6)]
    if ex.get("fx") == "pop" and sid.startswith("panel"):
        ev += [("ding", st + 0.03, 0.4), ("shimmer", st + 0.05, 0.4)]
    if sid == "hendra" and ex.get("fx") == "scan":
        ev += [("shimmer", st + 0.2, 0.5)]
    if sid == "hendra" and ex.get("face") == "panik":
        ev += [("boing", st + 0.05, 0.4)]
    if sid == "countdown":
        for i in range(int(dur / 0.2)):
            ev.append(("tick", st + i * 0.2, 0.8))
    if sid == "kick":
        ev += [("wush", st + 0.1, 0.4), ("krak", st + 0.4, 1.0), ("roll", st + 0.5, 0.8)]
    if sid == "flee":
        ev += [("wush", st + 0.03, 1.0)]
    if sid == "broom_insert":
        ev += [("shimmer", st + 0.1, 0.6)]
    if sid == "bowl":
        ev += [("plop", st + 0.25, 0.8)]
    if sid == "court_wide":
        ev += [("rooster", st + 0.02, 0.5), ("ding", st + 1.2, 0.45), ("shimmer", st + 1.22, 0.4)]
        k = st + 0.05
        while k < st + dur - 0.1:
            ev.append(("broom", k, 0.45))
            k += 0.18
    if sid == "fall":
        ev += [("wush", st + 0.3, 0.4), ("thud", st + 0.65, 1.0), ("boing", st + 0.9, 0.35)]
    if ex.get("trombone"):
        ev += [("trombone", st + 0.05, 0.5)]


def mix(tl, out_wav):
    n = int((tl["total"] + 0.5) * SR)
    voice = np.zeros(n, np.float32)
    for x, st in tl["clips"]:
        D.place(voice, D.rms_norm(x, -19), st)
    # mouth envelope per video frame (voice RMS, normalised)
    hop = SR // FPS
    nf = int(tl["total"] * FPS) + 2
    env = np.array([np.sqrt(np.mean(voice[i * hop:(i + 1) * hop] ** 2)) if i * hop < n else 0 for i in range(nf)])
    env = np.clip(env / (np.percentile(env[env > 0], 90) + 1e-9), 0, 1)
    amp = [round(float(v), 3) for v in env]
    sfx = np.zeros(n, np.float32)
    bank = {"ding": (D.sfx_ding, 0.32), "thud": (D.sfx_thud, 0.55), "click": (D.sfx_click, 0.22), **D.SFX2}
    cache = {}
    for name, at, g in tl["events"]:
        if name not in cache:
            cache[name] = bank[name][0]()
        D.place(sfx, cache[name], at, bank[name][1] * g)
    mus = D.rms_norm(D.music_bed(tl["total"]), -26)
    gain = np.ones(n, np.float32)
    for l in tl["lines"]:  # ducked under speech, never silent
        gain[max(0, int((l["start"] - 0.08) * SR)):int((l["end"] + 0.1) * SR)] = 10 ** (-10 / 20)
    k = int(0.08 * SR)
    c = np.concatenate([[0], np.cumsum(gain, dtype=np.float64)])
    idx = np.arange(n)
    lo, hi = np.clip(idx - k, 0, n), np.clip(idx + k, 0, n)
    mus *= ((c[hi] - c[lo]) / np.maximum(1, hi - lo)).astype(np.float32)
    mus[int((tl["total"] - 1.0) * SR):] *= np.linspace(1, 0.3, n - int((tl["total"] - 1.0) * SR))
    room = D.rms_norm(D.lp(D.RNG.standard_normal(n).astype(np.float32), 0.004), -52)
    mixd = voice + sfx + mus + room
    raw = out_wav.with_suffix(".raw.wav")
    D._write_wav(raw, np.stack([mixd, mixd], 1))
    m = subprocess.run([D.FFMPEG, "-hide_banner", "-i", str(raw), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    js = json.loads(m[m.rfind("{"): m.rfind("}") + 1])
    af = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={js['input_i']}:measured_TP={js['input_tp']}:measured_LRA={js['input_lra']}:"
          f"measured_thresh={js['input_thresh']}:offset={js['target_offset']}:linear=true,alimiter=limit=0.82:attack=1:release=40:level=false")
    subprocess.run([D.FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw), "-af", af, "-ar", str(SR), "-c:a", "pcm_s16le", str(out_wav)], check=True)
    raw.unlink()
    return amp


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(Path.home() / "Documents" / "My-Ranch" / "drama-flat2d-contoh.mp4"))
    ap.add_argument("--cek")
    ap.add_argument("--siapkan", action="store_true")
    ap.add_argument("--concurrency", default=str(max(2, (os.cpu_count() or 4) - 2)))
    a = ap.parse_args()
    tl = build()
    pub = D.REMOTION / "public" / "_render"
    pub.mkdir(parents=True, exist_ok=True)
    audio = pub / "drama-flat2d-contoh.wav"
    amp = mix(tl, audio)
    props = {"audio": f"_render/{audio.name}", "total": tl["total"], "handle": "@glitchplay", "amp": amp, "shots": tl["shots"], "lines": tl["lines"],
             "subs": tl["subs"], "hook": tl["hook"], "ending": tl["ending"]}
    pf = pub / "drama-flat2d-contoh.props.json"
    pf.write_text(json.dumps(props, ensure_ascii=False))
    (ROOT / "data" / "drama" / "flat2d-contoh-shots.json").write_text(json.dumps(
        {"total": tl["total"], "shot": [{"no": i + 1, "durasi": round(s["end"] - s["start"], 2), **s} for i, s in enumerate(tl["shots"])]},
        ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    durs = [s["end"] - s["start"] for s in tl["shots"]]
    print(f"total {tl['total']:.1f}s, {len(durs)} shot, rata-rata {np.mean(durs):.2f}s, median {np.median(durs):.2f}s, props {pf}")
    if a.siapkan:
        return 0
    if a.cek:
        Path(a.cek).mkdir(parents=True, exist_ok=True)
        for i, s in enumerate(tl["shots"]):
            fr = int(((s["start"] + s["end"]) / 2) * FPS)
            D.remotion(["still", "DramaFlat2D", str(Path(a.cek).resolve() / f"{i + 1:02d}-{s['id']}.jpg"), f"--props={pf}", f"--frame={fr}", "--image-format=jpeg"])
        return 0
    out = Path(a.out).expanduser().resolve()
    D.remotion(["render", "DramaFlat2D", str(out), f"--props={pf}", f"--concurrency={a.concurrency}", "--codec=h264", "--audio-codec=aac",
                "--audio-bitrate=192k", "--crf=18"])
    print(f"selesai: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
