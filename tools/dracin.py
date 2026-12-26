#!/usr/bin/env python3
"""Glitchplay Dracin "Sistem Triliuner" (data/drama/dracin-NN.json) → 2D flat serious drama, 9:16
(composition DramaDracin, style drama-2d-flat-suara-hati).

dracin-01 and dracin-02 keep their hand-made shot plans (this file / tools/dracin_ep2.py); every later episode is
GENERIC: rendered from its JSON alone through the library in tools/dracin_lib.py (tools/dracin_gen.py, schema in
ROUTINE_DRACIN.md).

Voice: EXACTLY two Gemini multi-speaker requests per episode, A = Raka + Sistem, B = the two other speakers (fixed
voices in data/drama/suara.json). Each request writes a marker BEFORE sending (with GP_RELEASE=1 the marker is also
uploaded to the release dracin-NN first, so a crashed job never sends again); no retry, no fallback model. A 429 made
no audio: the marker is reset to requests 0 / kuota_habis and the part may be asked again after the quota reset.
Renders only ever read the cached audio (local cache or the release).

  tools/dracin.py --ep dracin-03 --body-saja          write both request bodies (no network)
  tools/dracin.py --ep dracin-03 --kirim-gemini A     the ONE request for Raka + Sistem
  tools/dracin.py --ep dracin-03 --out ~/Documents/My-Ranch/dracin-03.mp4   render from the cached audio
  tools/dracin.py --ep dracin-03 --fake --cek /tmp/cek   dummy beep voices + one still per shot (no network)
  tools/dracin.py --auto [--suara]                    job: oldest checked episode without video; voices only with --suara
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
import drama_sistem as D  # noqa: E402

ROOT = D.ROOT
SR, FPS = D.SR, D.FPS
STORY = ROOT / "data" / "drama" / "dracin-01.json"
KEY = "dracin-01"
PRE, POST = 0.05, 0.16      # dialogue nearly continuous (gap between lines ≈ 0.2–0.35 s)
F = lambda **k: k
MODEL = "gemini-3.8-flash-tts"
STYLE_BASE = "Bahasa Indonesia, drama serius ala drama China (dracin), BUKAN komedi; "
D.GEMINI_CFG[f"{KEY}-A"] = {
    "model": MODEL,
    "speakers": {"raka": {"speaker": "Raka", "voice": "Orus"}, "sistem": {"speaker": "Sistem", "voice": "Kore"}},
    "styles": {
        "raka": STYLE_BASE + "pria muda, suara tertahan dan terluka, pelan, menahan emosi",
        "sistem": STYLE_BASE + "suara wanita seperti AI, datar, tegas, jernih, tanpa emosi",
    },
    "notes": {
        "Bu, itu saya buat sendiri. Semalaman.": "lirih, terluka, hampir patah",
        "Mulai hari ini, aku bukan siapa-siapa kalian lagi.": "pelan, dingin, final, menahan air mata",
        "Siapa itu? Suara apa ini?": "kaget, bingung, berbisik di tengah hujan",
        "Seratus miliar... dalam satu jam?": "tak percaya, pelan, terengah",
        "Pesta ini dibayar pakai uang hotel saya, Bu.": "dingin, tenang, percaya diri, berwibawa",
        "Tolong semua tamu keluarga Hartono, keluar dari hotel saya.": "dingin dan tegas, berwibawa, tidak berteriak",
        "Peringatan. Seseorang di ruangan ini adalah musuh lama ayah Tuan.": "rendah, misterius, menegangkan",
        "Hadiah: hotel tempat Tuan diusir tadi.": "datar dengan jeda kecil sebelum kata hotel",
    },
}
D.GEMINI_CFG[f"{KEY}-B"] = {
    "model": MODEL,
    "speakers": {"nadia": {"speaker": "Nadia", "voice": "Leda"}, "ratih": {"speaker": "Ratih", "voice": "Gacrux"}},
    "styles": {
        "nadia": STYLE_BASE + "wanita muda, dingin, angkuh, merendahkan",
        "ratih": STYLE_BASE + "wanita paruh baya, tajam, sinis, merendahkan, berwibawa",
    },
    "notes": {
        "Tanda tangan. Tiga tahun aku malu punya suami pengangguran.": "dingin, tajam, menghina di depan tamu",
        "Justru itu. Sampah, buatan sampah.": "menghina, pelan tapi tajam",
        "Ngapain kamu balik? Mau ngemis?": "mengejek, sinis",
        "Ka... kamu ngomong apa?": "terbata-bata, kaget, gemetar",
    },
}

RED, YEL, BLUE = "#FF4F6B", "#FFD34D", "#6FD0FF"
RED_B, YEL_B, BLUE_B = "#D61F45", "#C86A00", "#1F6FD1"
KEYWORDS = {"pengangguran": "r", "sampah": "r", "murahan": "r", "ngemis": "r", "malu": "r", "peringatan": "r", "kevin": "y", "semalaman": "b",
            "triliuner": "y", "hotel": "y", "keluar": "r", "gemetar": "r"}
PHRASES = [("satu triliun", "y"), ("seratus miliar", "y"), ("hotel saya", "y"), ("musuh lama", "r"), ("bukan siapa-siapa", "r"),
           ("grand arunika", "y"), ("tanda tangan", "y"), ("sistem pewaris triliuner", "y"), ("uang hotel saya", "y")]


def plan():
    # the face on screen always matches the voice: speaker shots during a line; listener reactions only AFTER the line
    # (after=True) or on the silent action beats. Sistem lines show the panel (alone or floating over Raka).
    return [
        [("throw", 2.4, F(desc="HOOK: Nadia melempar map surat cerai ke dada Raka; kartu judul"))],
        [("nadia", None, F(face="dingin", push=True, desc="MCU Nadia dingin, push-in pelan, ballroom blur"))],
        [("ratih", 2.4, F(face="sinis", desc="MCU Bu Ratih sinis")), ("ratih", None, F(face="sinis", close=True, desc="CU Bu Ratih")),
         ("kevin", 0.8, F(face="smirk", after=True, desc="reaksi: Kevin senyum sinis"))],
        [("cake_drop", 1.6, F(desc="insert: kotak kue buatan tangan jatuh ke lantai")), ("guests_laugh", 1.4, F(desc="wide tajam: tamu tertawa")),
         ("kevin", 0.9, F(face="smirk", desc="Kevin senyum"))],
        [("raka", None, F(face="sedih", push=True, desc="MCU Raka terluka, push-in"))],
        [("ratih", None, F(face="sinis", desc="MCU Bu Ratih"))],
        [("hand_sign", 2.4, F(desc="close-up tangan Raka gemetar menandatangani"))],
        [("raka", 2.3, F(face="dingin", push=True, desc="MCU Raka dingin, final")), ("raka", None, F(face="dingin", close=True, desc="CU Raka")),
         ("nadia", 0.9, F(face="smirk", after=True, desc="reaksi: Nadia tersenyum puas"))],
        [("rain_wide", 2.4, F(desc="wide: Raka diusir satpam, berdiri di bawah hujan")), ("phone_buzz", 1.0, F(desc="insert: ponsel bergetar")),
         ("ding_flash", 1.0, F(desc="DING: kilat putih + panel biru"))],
        [("panel_rain", 2.7, F(text=["SISTEM PEWARIS", "TRILIUNER", "AKTIF"], desc="panel Sistem di tengah hujan")),
         ("raka_panel", None, F(face="kaget", text=["AKTIF"], desc="Raka terpana, panel Sistem melayang di atasnya (Sistem bicara)"))],
        [("raka_rain", None, F(face="kaget", desc="MCU Raka basah kuyup, bingung"))],
        [("panel_rain", 2.8, F(text=["SALDO AWAL", "Rp 1 TRILIUN"], desc="panel")), ("panel_rain", None, F(text=["MISI 1", "HABISKAN 100 MILIAR", "DALAM 1 JAM"], desc="panel misi"))],
        [("bank_insert", 1.8, F(desc="insert: notifikasi m-banking saldo Rp 1.000.000.000.000")), ("raka_eyes", 0.9, F(desc="close-up mata Raka membesar"))],
        [("raka_rain", None, F(face="netral", desc="MCU Raka, masih terpana, mulai tenang"))],
        [("panel_hotel", None, F(text=["HADIAH:", "HOTEL GRAND ARUNIKA"], desc="panel: kepemilikan hotel")),
         ("raka_rain", 1.0, F(face="tegas", after=True, desc="reaksi: Raka mengangkat kepala, tekad"))],
        [("door_open", 2.6, F(desc="wide: pintu ballroom terbuka, Raka masuk basah kuyup, musik turun"))],
        [("nadia", None, F(face="sinis", desc="MCU Nadia mengejek"))],
        [("manager_bow", 2.0, F(desc="manajer hotel membungkuk dalam-dalam")), ("guests_shock", 1.2, F(desc="wide: semua terdiam, terkesiap"))],
        [("panel_ball", None, F(text=["MISI SELESAI", "HOTEL GRAND ARUNIKA", "MILIK TUAN"], desc="panel di ballroom"))],
        [("raka_wet", 2.1, F(face="dingin", push=True, desc="MCU Raka dingin, tenang")), ("raka_wet", None, F(face="dingin", close=True, desc="CU Raka dingin")),
         ("ratih", 0.8, F(face="kaget", after=True, desc="reaksi: Bu Ratih terkejut"))],
        [("ratih", None, F(face="panik", desc="MCU Bu Ratih panik"))],
        [("raka_wet", 2.6, F(face="tegas", push=True, desc="MCU Raka dingin percaya diri, push-in")), ("raka_wet", None, F(face="tegas", close=True, low=True, desc="CU Raka sudut sedikit rendah (hit musik)")),
         ("guests_shock", 1.0, F(after=True, desc="reaksi: tamu membeku"))],
        [("kevin", 1.1, F(face="kaget", desc="Kevin pucat")), ("nadia_cake", 2.0, F(desc="Nadia memungut kotak kue, tangan gemetar"))],
        [("panel_ball", 2.8, F(text=["PERINGATAN", "MUSUH LAMA AYAH TUAN", "ADA DI RUANGAN INI"], face="warn", desc="panel peringatan merah")),
         ("raka_panel_ball", None, F(face="dingin", text=["PERINGATAN"], desc="Raka waspada, panel merah melayang (Sistem bicara)"))],
        [("faces_pan", 2.7, F(desc="wajah-wajah tamu satu per satu")), ("villain", 2.0, F(desc="bayangan pria tua tersenyum, merah"))],
    ]


def colour_words(text, who, KEYWORDS=KEYWORDS, PHRASES=PHRASES):
    pal = {"r": RED_B, "y": YEL_B, "b": BLUE_B} if who == "sistem" else {"r": RED, "y": YEL, "b": BLUE}
    toks = text.split()
    norm = [re.sub(r"[^a-z\-]", "", w.lower()) for w in toks]
    col = [""] * len(toks)
    keys = 0
    for ph, k in sorted(PHRASES, key=lambda p: -len(p[0])):
        p = ph.split()
        for i in range(len(toks) - len(p) + 1):
            if norm[i:i + len(p)] == p and all(c == "" for c in col[i:i + len(p)]) and keys < 2:
                for j in range(i, i + len(p)):
                    col[j] = pal[k]
                keys += 1
    for i, n in enumerate(norm):
        if keys >= 2:
            break
        if not col[i] and n in KEYWORDS:
            col[i] = pal[KEYWORDS[n]]
            keys += 1
    return [[w, c] for w, c in zip(toks, col)]


def phrases(words, line_end):
    out, cur = [], []
    for i, w in enumerate(words):
        cur.append(i)
        text = " ".join(words[j]["w"] for j in cur)
        if i == len(words) - 1 or re.search(r"[.!?:]$", w["w"]) or (w["w"].endswith(",") and len(text) > 14) or len(text) > 30:
            out.append(cur)
            cur = []
    # never leave a lone word hanging on its own (merge it into the phrase before when that phrase did not end a sentence)
    merged = []
    for idx in out:
        if merged and len(idx) == 1 and not re.search(r"[.!?:]$", words[merged[-1][-1]]["w"]):
            merged[-1] = merged[-1] + idx
        else:
            merged.append(idx)
    out = merged
    return [(idx, words[idx[0]]["s"], words[out[k + 1][0]]["s"] if k + 1 < len(out) else line_end) for k, idx in enumerate(out)]


def fake_voice(text, who):
    """silent-ish dummy voice: one soft beep per word, durations from the word count (no network)"""
    ws, t = [], 0.08
    for w in text.split():
        d = 0.16 + 0.055 * len(re.sub(r"[^A-Za-z]", "", w))
        ws.append({"w": w, "s": round(t, 3), "e": round(t + d, 3)})
        t += d + (0.28 if re.search(r"[.!?]$", w) else 0.12 if w.endswith(",") or w.endswith("...") else 0.04)
    n = int((t + 0.1) * SR)
    x = np.zeros(n, np.float32)
    f0 = {"raka": 150, "sistem": 330, "nadia": 260, "ratih": 210, "surya": 115}.get(who, 200)
    for w in ws:
        a, b = int(w["s"] * SR), int(w["e"] * SR)
        tt = np.arange(b - a) / SR
        x[a:b] += (np.sin(2 * np.pi * f0 * tt) * np.sin(np.pi * tt / max(1e-3, tt[-1] if len(tt) else 1)) * 0.3).astype(np.float32)
    return x, ws


def speakers(story):
    if story.get("suara"):
        return [w for p in ("A", "B") for w in story["suara"][p]]
    return ["raka", "sistem", "nadia", "ratih", "surya"]


def voices(story, fake, KEY=KEY):
    who = speakers(story)
    rows = [b for sc in story["adegan"] for b in sc.get("baris", []) if b["siapa"] in who]
    if fake:
        return {b["teks"]: fake_voice(b["teks"], b["siapa"]) for b in rows}
    out = {}
    for part in ("A", "B"):
        _, _, raw, _ = D.gemini_paths(f"{KEY}-{part}")
        remote_get(KEY, [raw.name, f"{KEY}-{part}.whisper.json"])
        if not raw.exists():
            raise SystemExit(f"[dracin] audio {part} belum ada di cache ({raw}). Kirim dulu: tools/dracin.py --kirim-gemini {part} (sekali saja), atau pakai --fake.")
        wj = D.CACHE / f"{KEY}-{part}.whisper.json"
        had = wj.exists()
        out.update(D.split_gemini(story, f"{KEY}-{part}"))
        if not had and wj.exists():
            remote_put(KEY, wj)  # word timings once, so every later render cuts the lines the same way
    return out


def hook_01(shots, lines, subs, clips, vo, rows):
    # ---- cold-open hook (user 26 Des: "hook lebih kuat"): flash-forward from cached audio only
    HK = [("hk_raka", 1.6), ("hk_bow", 0.95), ("hk_bank", 0.95), ("hk_flash", 0.35), ("hk_caption", 0.8)]
    t = 0.0
    hk_at = {}
    for sid, d_ in HK:
        hk_at[sid] = t
        shots.append({"id": sid, "start": round(t, 3), "end": round(t + d_, 3), "row": -1, "desc": "hook flash-forward"})
        t += d_
    climax = next(b["teks"] for b in rows if b["teks"].startswith("Tolong semua tamu"))
    cpcm, cws = vo[climax]
    i0 = next(i for i, w in enumerate(cws) if re.sub(r"[^a-z]", "", w["w"].lower()) == "keluar")
    a0 = max(0.0, cws[i0]["s"] - 0.03)
    hk_pcm = cpcm[int(a0 * SR):].copy()
    f_ = int(0.01 * SR)
    hk_pcm[:f_] *= np.linspace(0, 1, f_)
    hk_ws = [{"w": w["w"], "s": round(w["s"] - a0, 3), "e": round(w["e"] - a0, 3)} for w in cws[i0:]]
    hvs = hk_at["hk_raka"] + 0.12
    hd = len(hk_pcm) / SR
    clips.append((hk_pcm, hvs, "raka"))
    lines.append({"who": "raka", "start": round(hvs, 3), "end": round(hvs + hd, 3), "words": hk_ws, "text": "keluar dari hotel saya."})
    cw = colour_words(" ".join(w["w"] for w in hk_ws), "raka")
    subs.append({"who": "raka", "start": round(hvs, 3), "end": round(min(hk_at["hk_bow"], hvs + hd + 0.1), 3), "words": cw})
    return t, hk_at


def extras_01(shots, lines):
    ding = next(s for s in shots if s["id"] == "ding_flash")["start"] + 0.1
    keluar = next(l for l in lines if l["text"].startswith("Tolong semua tamu"))
    w_keluar = next((w for w in keluar["words"] if re.sub(r"[^a-z]", "", w["w"].lower()) == "keluar"), keluar["words"][0])
    return {"ding": ding, "hit": keluar["start"] + w_keluar["s"], "dings": [round(ding, 3)]}


EP1 = {"key": "dracin-01", "story": STORY, "plan": plan, "hook": hook_01, "extras": extras_01, "hook_card_end": 3.7, "kw": (KEYWORDS, PHRASES),
       "musik": ["kevin-heartbreaking", "kevin-impact-prelude", "kevin-long-note-four"],
       "close_ids": ("raka", "raka_rain", "raka_wet", "nadia", "ratih", "kevin")}


def episode(name, generik=False):
    """dracin-01 / dracin-02: bespoke shot plans; any other episode (and _tes-* test files): generic from its JSON.
    generik=True forces the generic path (comparison renders of dracin-02, whose JSON carries the generic fields too)"""
    if name == "dracin-01" and not generik:
        return EP1
    if name == "dracin-02" and not generik:
        import dracin_ep2  # noqa: E402
        return dracin_ep2.EP
    import dracin_gen  # noqa: E402
    f = ROOT / "data" / "drama" / f"{name}.json"
    ep = dracin_gen.episode(json.loads(f.read_text(encoding="utf-8")), name.lstrip("_"))
    ep["story"] = f
    return ep


def build(fake, ep=EP1):
    story = json.loads(Path(ep["story"]).read_text(encoding="utf-8"))
    vo = voices(story, fake, ep["key"])
    rows = [b for sc in story["adegan"] for b in sc.get("baris", [])]
    P = ep["plan_fn"](vo) if ep.get("generic") else ep["plan"]()
    assert len(P) == len(rows), (len(P), len(rows))
    shots, lines, subs, clips, cues = [], [], [], [], {}
    t, hk_at = ep["hook"](shots, lines, subs, clips, vo, rows)
    hook_end = t
    kw, ph = ep["kw"]
    for i, (r, spec) in enumerate(zip(rows, P)):
        cues[i] = t
        if r["teks"] in vo:
            pcm, words = vo[r["teks"]]
            if not fake:
                pcm, words = D.tighten_arr(pcm, words, 0.55 if "..." in r["teks"] else 0.4)
            d = len(pcm) / SR
            vs = t + PRE
            beat = max(PRE + d + POST, max(x[2].get("min", 0) for x in spec))
            clips.append((pcm, vs, r["siapa"]))
            lines.append({"who": r["siapa"], "start": round(vs, 3), "end": round(vs + d, 3), "words": words, "text": r["teks"]})
            cw = colour_words(r["teks"], r["siapa"], kw, ph)
            for idx, s, e in phrases(words, d):
                subs.append({"who": r["siapa"], "start": round(vs + s, 3), "end": round(vs + min(e, d) + (0.12 if e >= d else 0), 3), "words": [cw[j] for j in idx]})
            print(f"  {vs:6.2f}s  {r['siapa']:7s} {d:4.2f}s  {r['teks']}")
        else:
            beat = sum(x[1] for x in spec)
            print(f"  {t:6.2f}s  {r['siapa']:7s} {beat:4.2f}s  ({r['teks'][:60]})")
        main = [x for x in spec if not x[2].get("after")]
        after = [x for x in spec if x[2].get("after")]
        fixed = sum(x[1] for x in main if x[1] is not None)
        rest = max(0.5, beat - fixed)
        st = t
        for sid, sec, ex in main + after:
            dur = sec if sec is not None else rest
            shots.append({"id": sid, "start": round(st, 3), "end": round(st + dur, 3), "row": i, **{k: v for k, v in ex.items() if k not in ("min", "after")}})
            st += dur
        t = st
    end0 = t
    shots.append({"id": ep.get("ending_id", "ending"), "start": round(t, 3), "end": round(t + 6.5, 3), "row": len(rows), "desc": "kartu BERSAMBUNG"})
    t += 6.5
    for prev, cur in zip(shots, shots[1:]):
        if cur["id"] == prev["id"] and cur["id"] in ep["close_ids"] and not prev.get("close") and "close" not in cur:
            cur["close"] = True
    for s in shots:
        s["start"] = round(round(s["start"] * FPS) / FPS, 4)
        s["end"] = round(round(s["end"] * FPS) / FPS, 4)
    kj, pn = story["kartu_judul"], story["penutup"]
    key = re.search(r"[A-Z]{4,}", kj["sub_hook"]).group(0)
    hook = {"start": 0.0, "end": ep.get("hook_card_end", 3.7), "part": kj["part"], "title": kj["judul"], "sub": kj["sub_hook"], "key": key}
    ending = {"start": round(end0, 3), "part": pn["part"], "big": pn["teks"], "teaser": pn["teaser"], "button": pn["ajakan"]}
    tl = {"total": round(t, 3), "shots": shots, "lines": lines, "subs": subs, "clips": clips, "hook": hook, "ending": ending, "cues": cues,
          "rows": rows, "hk": hk_at, "hook_end": hook_end, **ep["extras"](shots, lines)}
    if ep.get("generic"):
        import dracin_gen  # noqa: E402
        dracin_gen.finish(tl, story)
    return tl


# ---------------------------------------------------------------- real recorded sound (user, 26 Des 2026: the synth SFX sounded AI)
# Every effect and the music are real recordings with clear licences (data/drama/dracin-01-credits.txt):
# BigSoundBank (CC0), Wikimedia Commons (CC BY 3.0), OpenGameArt (CC0), Kevin MacLeod / incompetech (CC BY 4.0).
SFXD = Path.home() / ".glitchplay" / "assets" / "sfx" / "dracin"
MUSD = Path.home() / ".glitchplay" / "assets" / "music"


def seg(path, start=0.0, dur=None, fade_in=0.01, fade_out=0.05):
    """slice of a recording (ffmpeg seek), mono 48k, normalised to peak 1, with short fades"""
    cmd = [D.FFMPEG, "-hide_banner", "-loglevel", "error", "-ss", f"{start:.3f}"]
    if dur:
        cmd += ["-t", f"{dur:.3f}"]
    cmd += ["-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"]
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).copy()
    x /= np.abs(x).max() + 1e-9
    fi, fo = int(fade_in * SR), int(fade_out * SR)
    if fi and len(x) > fi:
        x[:fi] *= np.linspace(0, 1, fi)
    if fo and len(x) > fo:
        x[-fo:] *= np.linspace(1, 0, fo)
    return x.astype(np.float32)


def bsb(n, start=0.0, dur=None, **k):
    return seg(SFXD / f"bsb-{n}.wav", start, dur, **k)


_IR = {}


def room(x, size="hall", wet=0.25):
    """convolution with an exponential-decay noise impulse: 'hall' = big marble ballroom, 'out' = open street"""
    if size not in _IR:
        rt = {"hall": 1.7, "out": 0.35}[size]
        n = int(rt * SR)
        t = np.arange(n) / SR
        ir = D.RNG.standard_normal(n).astype(np.float32) * np.exp(-6.9 * t / rt).astype(np.float32)
        ir = D.lp(ir, 0.25 if size == "hall" else 0.4)
        _IR[size] = ir / np.sqrt(np.sum(ir ** 2))
    ir = _IR[size]
    m = len(x) + len(ir) - 1
    nf = 1 << (m - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, nf) * np.fft.rfft(ir, nf), nf)[:m].astype(np.float32)
    dry = np.concatenate([x, np.zeros(len(ir) - 1, np.float32)])
    return dry * (1 - wet) + y * wet * 0.9


def blend(*parts):
    """sum of (gain, clip) pairs of different lengths (zero-padded to the longest)"""
    n = max(len(c) for _, c in parts)
    out = np.zeros(n, np.float32)
    for g, c in parts:
        out[: len(c)] += g * c
    return out


def speed(x, f):
    """resample to play f times faster (f<1 = slower and lower: heavier)"""
    n = int(len(x) / f)
    return np.interp(np.arange(n) * f, np.arange(len(x)), x).astype(np.float32)


def loop_to(x, n, xf=1.0):
    k = int(xf * SR)
    out = np.zeros(n + len(x), np.float32)
    pos, step = 0, len(x) - k
    fi = np.sin(np.linspace(0, np.pi / 2, k, dtype=np.float32))
    fo = np.cos(np.linspace(0, np.pi / 2, k, dtype=np.float32))
    while pos < n:
        s_ = x.copy()
        if pos:
            s_[:k] *= fi
        s_[-k:] *= fo
        out[pos:pos + len(s_)] += s_
        pos += step
    return out[:n]


def env_mask(n, spans, fade=0.3):
    """0..1 gain curve that is 1 inside the spans, with smooth edges"""
    m = np.zeros(n, np.float32)
    for a, b in spans:
        m[max(0, int(a * SR)):min(n, int(b * SR))] = 1
    k = int(fade * SR)
    c = np.concatenate([[0], np.cumsum(m, dtype=np.float64)])
    idx = np.arange(n)
    lo, hi = np.clip(idx - k, 0, n), np.clip(idx + k, 0, n)
    return ((c[hi] - c[lo]) / np.maximum(1, hi - lo)).astype(np.float32)


def music_edit(tl, n):
    """three Kevin MacLeod tracks cut to the scenes: humiliation / System + return / cliffhanger"""
    shots, cues = tl["shots"], tl["cues"]
    first = lambda sid: next(s for s in shots if s["id"] == sid)["start"]
    ding, door, villain = tl["ding"], first("door_open"), first("villain")
    cliff = cues[22]
    y = np.zeros(n, np.float32)

    def put(path, at, start, dur, db, fin=1.0, fout=1.5):
        x = seg(path, start, dur, fade_in=fin, fade_out=fout)
        D.place(y, D.rms_norm(x, db), at)
    he = tl["hook_end"]
    put(MUSD / "Impact-Prelude.mp3", 0.0, 97.0, tl["hk"]["hk_flash"] + 0.3, -24, fin=0.02, fout=0.25)
    put(MUSD / "Heartbreaking.mp3", tl["hk"]["hk_caption"], 0.0, ding - tl["hk"]["hk_caption"] + 0.6, -27, fin=0.3, fout=1.4)
    # System activation: Impact Prelude rises in under the DING
    put(MUSD / "Impact-Prelude.mp3", ding - 1.2, 0.0, door - ding + 1.2 + 0.4, -27, fin=1.6, fout=0.4)
    # the doors open: the room goes quiet (only a low bed of the build remains), then the return swells in
    put(MUSD / "Impact-Prelude.mp3", door, 60.0, 2.8, -44, fin=0.3, fout=0.8)
    put(MUSD / "Impact-Prelude.mp3", door + 2.2, 96.0, cliff - door - 2.2 + 1.0, -26, fin=2.0, fout=1.5)
    # cliffhanger: Long Note Four, timed so its first swell lands on the villain's smile
    off = max(0.0, 10.0 - (villain - cliff))
    put(MUSD / "Long-Note-Four.mp3", cliff, off, tl["total"] - cliff + 0.3, -28, fin=1.2, fout=2.0)
    return y


def mix(tl, out_wav):
    n = int((tl["total"] + 0.5) * SR)
    voice = np.zeros(n, np.float32)
    for x, st, who in tl["clips"]:
        D.place(voice, D.rms_norm(x, -19), st)
    hop = SR // FPS
    nf = int(tl["total"] * FPS) + 2
    env = np.array([np.sqrt(np.mean(voice[i * hop:(i + 1) * hop] ** 2)) if i * hop < n else 0 for i in range(nf)])
    env = np.clip(env / (np.percentile(env[env > 0], 90) + 1e-9), 0, 1)
    amp = [round(float(v), 3) for v in env]
    shots, cues = tl["shots"], tl["cues"]
    first = lambda sid: next(s for s in shots if s["id"] == sid)["start"]
    street = [(s["start"], s["end"]) for s in shots if 8 <= s["row"] <= 14]
    ball = [(s["start"], s["end"]) for s in shots if not (8 <= s["row"] <= 14)]
    # ---- ambience beds: party crowd in the ballroom (hushed after the manager bows), steady rain outside
    crowd = loop_to(blend((0.6, bsb("3515", 5, 100)), (0.4, bsb("0684", 20, 95))), n, 2.0)
    crowd = D.rms_norm(D.lp(crowd, 0.35), -37)
    hush = np.ones(n, np.float32)
    k0 = int(first("door_open") * SR)
    hush[k0:] = 0.35
    hush[int(first("manager_bow") * SR + 1.6 * SR):] = 0.12
    crowd *= env_mask(n, ball, 0.04) * D.lp(hush, 0.0005)
    rain = loop_to(blend((0.55, bsb("1289", 2, 75)), (0.45, bsb("1290", 2, 72))), n, 2.0)
    rain_bed = D.rms_norm(rain, -31) * (env_mask(n, street, 0.04) + 0.06 * env_mask(n, [(first("door_open"), first("door_open") + 2.6)], 0.3))
    amb = crowd + rain_bed
    # ---- effects (real recordings), processed per scene
    fx = np.zeros(n, np.float32)
    P = lambda clip, at, db: D.place(fx, D.rms_norm(clip, db), at)
    hk = tl["hk"]
    boom0 = D.lp(speed(bsb("1806"), 0.75), 0.08)
    P(room(boom0, "hall", 0.35), hk["hk_raka"] + 0.02, -21)
    g2 = np.zeros(int(1.6 * SR), np.float32)
    D.place(g2, bsb("3534", 0.55, 0.9), 0.0, 1.0)
    D.place(g2, bsb("1345", 0.8, 0.7), 0.08, 0.7)
    D.place(g2, bsb("1103", 0.75, 0.6), 0.15, 0.6)
    P(room(D.lp(g2, 0.35), "hall", 0.35), hk["hk_bow"] + 0.05, -26)
    P(room(blend((0.75, bsb("1689", 0.0, 2.0, fade_out=1.0)), (0.35, bsb("2553", 0.0, 2.0, fade_out=1.0))), "out", 0.3), hk["hk_bank"] + 0.1, -22)
    P(bsb("2066"), hk["hk_bank"] + 0.15, -24)
    P(room(bsb("1796"), "hall", 0.2), hk["hk_bank"] - 0.35, -29)
    P(room(bsb("1796"), "hall", 0.2), hk["hk_flash"] - 0.1, -26)
    P(room(boom0, "hall", 0.4), hk["hk_caption"], -27)
    t0 = first("throw")
    P(room(bsb("1797"), "hall", 0.2), t0 + 0.22, -30)
    P(room(D.hp(bsb("0785", 0.25, 0.55), 0.05), "hall", 0.25), t0 + 0.4, -28)
    c0 = first("cake_drop")
    box = D.lp(seg(D.SFX / "oga" / "wood_hit_02.ogg"), 0.15) if (D.SFX / "oga" / "wood_hit_02.ogg").exists() else bsb("1022", 0.25, 0.5)
    P(room(box, "hall", 0.3), c0 + 0.5, -27)
    P(room(D.hp(bsb("0785", 1.25, 0.5), 0.05), "hall", 0.25), c0 + 0.52, -34)
    g0 = first("guests_laugh")
    laugh = blend((0.7, seg(SFXD / "commons-lonemonk-laughter-only-1.wav", 0.3, 2.6, fade_out=0.6)), (0.45, bsb("0490", 0.3, 2.4, fade_out=0.6)))
    P(room(D.lp(laugh, 0.3), "hall", 0.3), g0 - 0.2, -27)
    P(room(bsb("3236", 0.2, 2.6), "hall", 0.12), first("hand_sign") + 0.35, -30)
    r0 = first("rain_wide")
    P(room(bsb("2718", 0.2, 4.5, fade_out=1.5), "out", 0.15), r0 + 0.15, -22)
    P(bsb("0023", 0.25, 1.1), first("phone_buzz") + 0.15, -27)
    ding = tl["ding"]
    P(room(blend((0.75, bsb("1689", 0.0, 3.0, fade_out=1.5)), (0.35, bsb("2553", 0.0, 3.0, fade_out=1.5))), "out", 0.4), ding, -21)
    P(room(bsb("1796"), "out", 0.2), ding - 0.45, -30)
    P(bsb("2066"), first("bank_insert") + 0.12, -24)
    P(bsb("0023", 0.25, 0.45), first("bank_insert") + 0.05, -32)
    d0 = first("door_open")
    door = blend((0.7, speed(bsb("3211"), 0.82)), (0.5, D.lp(speed(bsb("1703", 0.5, 2.5), 0.8), 0.3)))
    P(room(door, "hall", 0.35), d0 + 0.02, -24)
    P(room(D.lp(bsb("0606", 0.25, 2.4), 0.4), "hall", 0.3), d0 + 0.9, -32)
    m0 = first("manager_bow")
    P(room(bsb("1318", 0.5, 1.4), "hall", 0.3), m0 - 0.15, -31)
    gasp = np.zeros(int(1.6 * SR), np.float32)
    D.place(gasp, bsb("3534", 0.55, 0.9), 0.0, 1.0)
    D.place(gasp, bsb("1345", 0.8, 0.7), 0.08, 0.7)
    D.place(gasp, bsb("1103", 0.75, 0.6), 0.15, 0.6)
    P(room(D.lp(gasp, 0.35), "hall", 0.35), next(s for s in shots if s["id"] == "guests_shock")["start"] + 0.05, -27)
    hit = tl["hit"]
    boom = D.lp(speed(bsb("1806"), 0.75), 0.08)
    P(room(bsb("1796"), "hall", 0.25), hit - 0.5, -29)
    P(room(boom, "hall", 0.35), hit, -22)
    P(room(boom, "hall", 0.4), first("villain") + 0.05, -26)
    # heartbeat (real recording, looped) under the humiliation and the tense return
    beat = D.lp(bsb("0243"), 0.1)
    hb = np.zeros(n, np.float32)
    for a, b in ((cues[1], cues[8] - 0.5), (cues[16], cues[22]), (first("faces_pan"), first("villain") + 2.0)):
        k = a
        while k < b:
            D.place(hb, beat, k)
            k += 60 / 70
    fx += D.rms_norm(hb, -40) * (1 - 0.6 * env_mask(n, [(l["start"], l["end"]) for l in tl["lines"]], 0.1))
    # ---- music, ducked ~9 dB under every line, never silent
    mus = music_edit(tl, n)
    duck = 1 - (1 - 10 ** (-9 / 20)) * env_mask(n, [(l["start"] - 0.08, l["end"] + 0.1) for l in tl["lines"]], 0.1)
    mus *= duck
    mixd = voice + amb + fx + mus
    raw = out_wav.with_suffix(".raw.wav")
    D._write_wav(raw, np.stack([mixd, mixd], 1))
    m = subprocess.run([D.FFMPEG, "-hide_banner", "-i", str(raw), "-af", "loudnorm=I=-14:TP=-2:LRA=11:print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    js = json.loads(m[m.rfind("{"): m.rfind("}") + 1])
    af = (f"loudnorm=I=-14:TP=-2:LRA=11:measured_I={js['input_i']}:measured_TP={js['input_tp']}:measured_LRA={js['input_lra']}:"
          f"measured_thresh={js['input_thresh']}:offset={js['target_offset']}:linear=true,alimiter=limit=0.74:attack=1:release=40:level=false")
    subprocess.run([D.FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw), "-af", af, "-ar", str(SR), "-c:a", "pcm_s16le", str(out_wav)], check=True)
    raw.unlink()
    return amp


# ---------------------------------------------------------------- release dracin-NN: voice cache + markers (GP_RELEASE=1)
REPO = "malfain/glitchplay-konten"


def gh(*a):
    return subprocess.run(["gh", *a, "-R", REPO], capture_output=True, text=True)


def remote_get(KEY, names):
    """GP_RELEASE: fetch cached voice files / markers / word timings from the episode's release (never ask Gemini twice)"""
    if not os.environ.get("GP_RELEASE"):
        return
    r = gh("release", "view", KEY, "--json", "assets")
    if r.returncode != 0:
        return
    have = {a["name"] for a in json.loads(r.stdout)["assets"]}
    D.CACHE.mkdir(parents=True, exist_ok=True)
    for n in names:
        if n in have and not (D.CACHE / n).exists():
            gh("release", "download", KEY, "-p", n, "-D", str(D.CACHE), "--clobber")


def remote_put(KEY, path, title=""):
    if not os.environ.get("GP_RELEASE"):
        return True
    if gh("release", "view", KEY).returncode != 0:
        gh("release", "create", KEY, "--title", title or f"Glitchplay Dracin {KEY}", "--notes", "Glitchplay Dracin (cerita fiksi), otomatis.", "--latest=false")
    r = gh("release", "upload", KEY, str(path), "--clobber")
    if r.returncode != 0:
        print(f"[dracin] upload {path.name} ke release {KEY} gagal: {r.stderr[-200:]}", file=sys.stderr)
    return r.returncode == 0


def kirim(story, KEY, part):
    """the ONE Gemini request of part A or B: marker first (local + release), then one urlopen, no retry, no fallback"""
    import base64
    import ssl
    import time
    import urllib.error
    import urllib.request
    import certifi
    k = f"{KEY}-{part}"
    marker, bodyf, raw, resp = D.gemini_paths(k)
    remote_get(KEY, [raw.name, marker.name])
    if raw.exists():
        print(f"[dracin] suara {part} sudah ada (cache/release): {raw.name}")
        return raw
    if marker.exists():
        m = json.loads(marker.read_text())
        if m.get("requests", 0) >= 1:
            raise SystemExit(f"[dracin] marker {marker.name}: request {part} sudah pernah dikirim ({m.get('status')}, {str(m.get('error', ''))[:120]}); TIDAK dikirim lagi.")
    D.CACHE.mkdir(parents=True, exist_ok=True)
    body = D.gemini_body(story, k)
    bodyf.write_text(json.dumps(body, ensure_ascii=False, indent=1))
    info = {"requests": 1, "model": body["model"], "sent_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "voices": body["generation_config"]["speech_config"]["speakers"], "turns": len(body["input"][0]["content"])}
    marker.write_text(json.dumps(info, indent=1))
    if not remote_put(KEY, marker, story.get("judul", "")) and os.environ.get("GP_RELEASE"):
        raise SystemExit("[dracin] marker tidak bisa disimpan di release: request TIDAK dikirim (aman, coba lagi nanti).")
    req = urllib.request.Request(D.GEMINI_URL, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", "x-goog-api-key": D.GEMINI_KEY.read_text().strip()})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=600, context=ssl.create_default_context(cafile=certifi.where())) as r:
            status = r.status
            d = json.load(r)
    except urllib.error.HTTPError as e:
        err = e.read().decode(errors="replace")[:2000]
        if e.code == 429:  # quota used up: no audio was made, so this part may be asked again after the reset
            info.update(requests=0, kuota_habis=True, status=429, error=err[:500])
            marker.write_text(json.dumps(info, indent=1))
            remote_put(KEY, marker)
            raise SystemExit(f"[dracin] kuota Gemini habis (429) di request {part}: tidak ada suara; dicoba lagi setelah reset 15:00 WIB.")
        info.update(status=e.code, error=err)
        marker.write_text(json.dumps(info, indent=1))
        remote_put(KEY, marker)
        raise SystemExit(f"[dracin] Gemini HTTP {e.code} di request {part}: {err[:300]} (tidak diulang)")
    except Exception as e:  # noqa: BLE001
        info.update(status=None, error=repr(e)[:2000])
        marker.write_text(json.dumps(info, indent=1))
        remote_put(KEY, marker)
        raise SystemExit(f"[dracin] Gemini gagal di request {part}: {e!r} (tidak diulang)")
    data = [c for st in d.get("steps", []) for c in st.get("content", []) if c.get("type") == "audio"]
    info.update(status=status, seconds=round(time.time() - t0, 1), audio_items=len(data))
    marker.write_text(json.dumps(info, indent=1))
    if not data:
        remote_put(KEY, marker)
        raise SystemExit(f"[dracin] Gemini HTTP {status} tanpa audio di request {part} (tidak diulang)")
    raw.write_bytes(base64.b64decode(data[0]["data"]))
    remote_put(KEY, raw)
    remote_put(KEY, marker)
    print(f"[dracin] suara {part}: 1 request, {info['seconds']} s → {raw.name}")
    return raw


# ---------------------------------------------------------------- render + job
def status(st, msg, agent="dc_animator"):
    subprocess.run([sys.executable, str(ROOT / "tools" / "status.py"), "agent", agent, st, msg], capture_output=True)


def concurrency():
    return str(min(6, os.cpu_count() or 4))


def prepare(ep, fake):
    """timeline + mixed audio + props (Remotion public/_render)"""
    story = json.loads(Path(ep["story"]).read_text(encoding="utf-8"))
    KEY = ep["key"]
    tl = build(fake, ep)
    pub = D.REMOTION / "public" / "_render"
    pub.mkdir(parents=True, exist_ok=True)
    tag = f"{KEY}-fake" if fake else KEY
    audio = pub / f"{tag}.wav"
    amp = (ep.get("mix") or mix)(tl, audio)
    props = {"audio": f"_render/{audio.name}", "total": tl["total"], "handle": "@glitchplay", "amp": amp,
             "shots": [{k: v for k, v in s.items() if k != "row"} for s in tl["shots"]],
             "lines": [{"who": l["who"], "start": l["start"], "end": l["end"]} for l in tl["lines"]], "subs": tl["subs"], "hook": tl["hook"],
             "ending": tl["ending"], "dings": tl["dings"]}
    if ep.get("names"):
        props["names"] = ep["names"]
    pf = pub / f"{tag}.props.json"
    pf.write_text(json.dumps(props, ensure_ascii=False))
    if re.fullmatch(r"dracin-\d\d", KEY):  # test renders (_tes-*, --generik) leave the data folder alone
        (ROOT / "data" / "drama" / f"{KEY}-shots.json").write_text(json.dumps(
            {"total": tl["total"], "suara": "dummy (--fake)" if fake else "Gemini cache", "shot": [{"no": i + 1, "durasi": round(s["end"] - s["start"], 2), **s} for i, s in enumerate(tl["shots"])]},
            ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    durs = [s["end"] - s["start"] for s in tl["shots"]]
    print(f"total {tl['total']:.1f}s, {len(durs)} shot, rata-rata {np.mean(durs):.2f}s, median {np.median(durs):.2f}s, props {pf}")
    return story, tl, pf


def stills(tl, pf, folder):
    """one still per shot (middle frame) from ONE bundle and ONE browser (tools/remotion/scripts/horor-stills.mjs)"""
    folder = Path(folder).resolve()
    folder.mkdir(parents=True, exist_ok=True)
    bundle = D.CACHE / "dracin-bundle"
    subprocess.run(["npx", "remotion", "bundle", f"--out-dir={bundle}", "--log=error"], cwd=D.REMOTION, check=True, stdin=subprocess.DEVNULL)
    names = [f"{i + 1:02d}-{(s.get('g') or {}).get('insert') or (s.get('g') or {}).get('framing') or s['id']}={(s['start'] + s['end']) / 2:.3f}" for i, s in enumerate(tl["shots"])]
    env = {**os.environ, "BUNDLE": str(bundle), "COMP": "DramaDracin", "SCALE": "0.5"}
    subprocess.run(["node", "scripts/horor-stills.mjs", str(pf), str(folder), *names], cwd=D.REMOTION, check=True, env=env, stdin=subprocess.DEVNULL)


def render(pf, out, conc=None):
    D.remotion(["render", "DramaDracin", str(out), f"--props={pf}", f"--concurrency={conc or concurrency()}", "--codec=h264", "--audio-codec=aac",
                "--audio-bitrate=192k", "--crf=18"])


def pick_episode():
    """oldest data/drama/dracin-NN.json that passed tools/dracin_check.py, has no video and is not held back"""
    for f in sorted((ROOT / "data" / "drama").glob("dracin-[0-9][0-9].json")):
        j = json.loads(f.read_text(encoding="utf-8"))
        if (j.get("cek") or {}).get("status") == "lolos" and not j.get("video") and j.get("siap_suara") is not False:
            return f
    return None


def save_story(f, upd):
    j = json.loads(f.read_text(encoding="utf-8"))
    j.update(upd)
    f.write_text(json.dumps(j, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return j


def auto(suara):
    """job (GitHub runner): voice (only with --suara, 2 requests, guarded) → render 9:16 + poster → release dracin-NN →
    the episode's fields (video, thumb, durasi, status "siap", musik_dipakai, credits) → data/drama/index.json.
    Publishing (git push) is done by the workflow with tools/publish.sh."""
    f = pick_episode()
    if not f:
        print("[dracin] tidak ada episode yang menunggu render")
        return 0
    KEY = f.stem
    story = json.loads(f.read_text(encoding="utf-8"))
    ep = episode(KEY)
    names = [f"{KEY}-{p}.gemini-raw.wav" for p in ("A", "B")] + [f"{KEY}-{p}.gemini.json" for p in ("A", "B")] + [f"{KEY}-{p}.whisper.json" for p in ("A", "B")]
    remote_get(KEY, names)
    missing = [p for p in ("A", "B") if not D.gemini_paths(f"{KEY}-{p}")[2].exists()]
    if missing:
        if not suara:
            print(f"[dracin] {KEY}: suara {missing} belum ada; menunggu jam suara (Jumat–Minggu 13:00–14:59 WIB)")
            return 0
        status("kerja", f"Menyuarakan {KEY}: {story['judul']} (2 request Gemini)", "dc_suara")
        try:
            for p in missing:
                kirim(story, KEY, p)
        except SystemExit as e:
            if "429" in str(e):  # not permanent: the part is asked again on the next voice window
                status("idle", f"{KEY}: kuota Gemini habis (429), suara dicoba lagi di jadwal suara berikutnya", "dc_suara")
                print(e)
                return 0
            status("error", f"{KEY}: {str(e)[:150]}", "dc_suara")
            raise
        status("selesai", f"Suara {KEY} jadi (2 request)", "dc_suara")
        save_story(f, {"status": "dirender"})
    status("kerja", f"Render {KEY}: {story['judul']}")
    try:
        return render_job(f, ep, KEY)
    except (Exception, SystemExit) as e:
        status("error", f"Render {KEY} gagal: {str(e)[-150:]}. Video belum siap; perlu dicek tim.")
        raise


def render_job(f, ep, KEY):
    story, tl, pf = prepare(ep, False)
    out = D.CACHE / f"dracin-sistem-triliuner-eps{int(story['episode']):02d}.mp4"
    render(pf, out)
    poster = ROOT / "video" / "drama" / f"{KEY}.jpg"
    poster.parent.mkdir(parents=True, exist_ok=True)
    D.remotion(["still", "DramaDracin", str(poster), f"--props={pf}", f"--frame={int(1.4 * FPS)}", "--image-format=jpeg", "--jpeg-quality=88"])
    if not remote_put(KEY, out, story.get("judul", "")):
        raise SystemExit("[dracin] upload video ke release gagal")
    remote_put(KEY, poster)
    url = f"https://github.com/{REPO}/releases/download/{KEY}/{out.name}"
    upd = {"video": url, "thumb": str(poster.relative_to(ROOT)), "durasi": tl["total"], "status": "siap", "dirender": __import__("time").strftime("%Y-%m-%dT%H:%M:%S")}
    if ep.get("generic"):
        import dracin_gen  # noqa: E402
        used = tl["suara_dipakai"]
        upd["musik_dipakai"] = tl["musik_dipakai"]
        upd["suara_dipakai"] = sorted(e["id"] for e in used)
        dracin_gen.write_credits(story, KEY, used, {p: D.GEMINI_CFG[f"{KEY}-{p}"] for p in ("A", "B")})
        if story.get("youtube", {}).get("deskripsi"):
            upd["youtube"] = {**story["youtube"], "deskripsi": dracin_gen.fill_description(story["youtube"]["deskripsi"], used)}
    else:
        upd["musik_dipakai"] = ep.get("musik", [])
    save_story(f, upd)
    subprocess.run([sys.executable, str(ROOT / "tools" / "drama_index.py")], check=True)
    out.unlink(missing_ok=True)
    status("selesai", f"{KEY} siap dijadwalkan: {story['judul']}")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ep", default="dracin-01", help="episode file name in data/drama (dracin-01, dracin-02, ..., or _tes-generik)")
    ap.add_argument("--out")
    ap.add_argument("--fake", action="store_true", help="dummy voices from word counts (no network)")
    ap.add_argument("--cek", help="folder: one still per shot instead of the video")
    ap.add_argument("--siapkan", action="store_true")
    ap.add_argument("--body-saja", action="store_true")
    ap.add_argument("--kirim-gemini", choices=["A", "B"])
    ap.add_argument("--auto", action="store_true", help="job: the oldest checked episode without a video")
    ap.add_argument("--suara", action="store_true", help="with --auto: voicing allowed now (the workflow decides the hour)")
    ap.add_argument("--generik", action="store_true", help="force the generic path (test: --ep dracin-02 --generik --fake --cek DIR)")
    ap.add_argument("--concurrency", default=concurrency())
    a = ap.parse_args()
    if a.auto:
        return auto(a.suara)
    ep = episode(a.ep, a.generik)
    if a.generik and a.ep in ("dracin-01", "dracin-02"):
        ep["key"] = f"{a.ep}-generik"  # never overwrite the bespoke shot list / cache names
    KEY = ep["key"]
    story = json.loads(Path(ep["story"]).read_text(encoding="utf-8"))
    if a.body_saja:
        D.CACHE.mkdir(parents=True, exist_ok=True)
        for part in ("A", "B"):
            _, bodyf, _, _ = D.gemini_paths(f"{KEY}-{part}")
            bodyf.write_text(json.dumps(D.gemini_body(story, f"{KEY}-{part}"), ensure_ascii=False, indent=1))
            print(bodyf)
        return 0
    if a.kirim_gemini:
        kirim(story, KEY, a.kirim_gemini)
        return 0
    story, tl, pf = prepare(ep, a.fake)
    if a.siapkan:
        return 0
    if a.cek:
        stills(tl, pf, a.cek)
        return 0
    if a.fake:
        raise SystemExit("[dracin] --fake hanya untuk uji visual (pakai --cek atau --siapkan); video final dirender dari suara Gemini.")
    out = Path(a.out or Path.home() / "Documents" / "My-Ranch" / f"{KEY}.mp4").expanduser().resolve()
    render(pf, out, a.concurrency)
    print(f"selesai: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
