#!/usr/bin/env python3
"""Glitchplay Mistis — "Berkas Kasus": a mystical case told as an investigation file, 9:16, ±2–3 minutes, in a dark
flat-vector 2D style (Remotion composition BerkasKasus, tools/remotion/src/BerkasKasus.tsx).

  .venv/bin/python tools/berkas_kasus.py data/horor/kasus-01-gamelan.json --no-render   # voice (1 Gemini request) + props
  GP_HOROR_NO_TTS=1 .venv/bin/python tools/berkas_kasus.py data/horor/kasus-01-gamelan.json        # render (+ TikTok copy + cover)
  GP_HOROR_FAKE_VOICE=1 .venv/bin/python tools/berkas_kasus.py <file> --stills                     # silent layout check

Voice, cache and Gemini guard come from tools/horor_3d.py: exactly ONE request per case (the whole script at once),
the wav cached in ~/.glitchplay/horor/<slug>-p1.wav, never asked again. Whisper word timings drive everything on
screen: each line's panel starts on its first word, cards type on in the pause before their line, numbered evidence
and reconstruction steps appear on the spoken number/key word, stamps hit on the stamped word.
Story format: ROUTINE_MISTIS.md, section "Berkas Kasus". `"dasar": "legenda"` ends on a SUMBER page (real sources),
`"dasar": "fiksi"` on a "Berkas ditutup · Cerita fiksi" index card.
"""
import argparse
import json
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import horor_3d as H  # noqa: E402

SR = H.SR
LEAD = 0.4        # the hook starts almost at once
GAP = 0.45        # between lines in the same panel
PANEL_GAP = 0.75  # when the panel changes
CARD_GAP = 1.25   # a date/title card types on in the pause before its line
STAMP_AFTER = 0.9 # the stamp lands on its word, then a beat of silence
WHISPER_GAP = 0.9
BLACK = 0.8
END = 5.0         # CTA outro (same timing as Horor3D, click at 3.4 s)
FILE_CARD = 3.0   # the closing index card / SUMBER page
PANELS = {"hook_pendopo", "judul_berkas", "desa_malam", "papan_saksi", "pagi_ditemukan", "papan_bukti", "teori", "rekonstruksi",
          "kesimpulan", "pendopo_kosong"}
# words that bring numbered things on screen
NUM = {"satu": 1, "dua": 2, "tiga": 3, "empat": 4, "lima": 5, "enam": 6, "pertama": 1, "kedua": 2, "ketiga": 3, "keempat": 4}


def build(story, slug):
    lines = [{"teks": b["teks"], "panel": b["panel"], **b} for b in story["baris"]]
    for l in lines:
        if l["panel"] not in PANELS:
            sys.exit(f"[kasus] panel tidak dikenal: {l['panel']}")
    H._REQ.update(n=0, max=1)
    text = "\n\n".join(l["teks"] for l in lines)
    wav, info = H.voice_chunk(story, slug, 1, text)
    pcm = H.load(wav)
    ws = H.words(wav, lines, list(range(len(lines))), H.CACHE / f"{slug}-p1.words.json", slug)
    nL = len(lines)
    first = [min(k for k, w in enumerate(ws) if w["line"] == i) for i in range(nL)]
    last = [max(k for k, w in enumerate(ws) if w["line"] == i) for i in range(nL)]
    want = {}

    def wish(k, v):
        if k is not None and k >= 0:
            want[k] = max(want.get(k, 0), v)

    def stamp_word(i):
        st = lines[i].get("stempel")
        if not st:
            return None
        key = H.norm(st.split()[-1])[:5]
        return next((k for k in range(first[i], last[i] + 1) if H.norm(ws[k]["w"]).startswith(key)), last[i])

    for i in range(1, nL):
        g = PANEL_GAP if lines[i]["panel"] != lines[i - 1]["panel"] else GAP
        if lines[i].get("kartu"):
            g = CARD_GAP
        if lines[i].get("bisik"):
            g = max(g, WHISPER_GAP)
        wish(last[i - 1], g)
    for i in range(nL):
        k = stamp_word(i)
        if k is not None:
            wish(k, STAMP_AFTER)
    # silence before a stretch: shift every word after an insert
    ins = []
    for k, v in sorted(want.items()):
        if k + 1 < len(ws):
            gap = ws[k + 1]["s"] - ws[k]["e"]
            if gap < v:
                ins.append(((ws[k]["e"] + ws[k + 1]["s"]) / 2, v - gap))
    shift = lambda t: t + sum(x for p, x in ins if p <= t) + LEAD
    parts, prev = [np.zeros(int(LEAD * SR), np.float32)], 0
    for p, x in ins:
        c = int(p * SR)
        parts += [pcm[prev:c], np.zeros(int(x * SR), np.float32)]
        prev = c
    parts.append(pcm[prev:])
    pcm = np.concatenate(parts)
    ws = [{**w, "s": round(shift(w["s"]), 3), "e": round(shift(w["e"]), 3)} for w in ws]
    starts = [ws[first[i]]["s"] for i in range(nL)]
    ends = [ws[last[i]]["e"] for i in range(nL)]
    cut = round(ends[-1] + 0.3, 3)
    end0 = round(cut + BLACK, 3)
    fin = round(end0 + END, 3)
    total = round(fin + FILE_CARD, 2)
    # panels: consecutive lines with the same panel id
    panels = []
    for i, l in enumerate(lines):
        if panels and panels[-1]["id"] == l["panel"]:
            panels[-1]["lines"].append(i)
            continue
        if panels:
            panels[-1]["end"] = starts[i] - (CARD_GAP - 0.15 if l.get("kartu") else 0.0)
        panels.append({"id": l["panel"], "start": 0.0 if i == 0 else starts[i] - (CARD_GAP - 0.15 if l.get("kartu") else 0.0),
                       "end": 0, "lines": [i], "k": sum(1 for p in panels if p["id"] == l["panel"])})
    panels[-1]["end"] = cut
    for p in panels:
        p["start"], p["end"] = round(p["start"], 3), round(p["end"], 3)
    # per line: card (types on in the pause before), stamp, numbered items, whisper
    out_lines, B = [], {"cards": [], "stamps": [], "nums": [], "glitches": [], "pins": []}
    for i, l in enumerate(lines):
        lw = [w for w in ws if w["line"] == i]
        ol = {"text": l["teks"], "start": starts[i], "end": ends[i], "panel": l["panel"], "words": [{"w": w["w"], "s": w["s"], "e": w["e"]} for w in lw]}
        if l.get("kartu"):
            t = round(starts[i] - CARD_GAP + 0.2, 3)
            ol["kartu"] = {"teks": l["kartu"], "t": t, "sub": l.get("kartu_sub", "")}
            B["cards"].append(t)
        k = stamp_word(i)
        if k is not None:
            ol["stempel"] = {"teks": l["stempel"], "t": ws[k]["s"]}
            B["stamps"].append(ws[k]["s"])
        nums = [{"n": NUM[H.norm(w["w"])], "t": w["s"]} for w in lw if H.norm(w["w"]) in NUM and l["panel"] in ("papan_bukti",)]
        if nums:
            ol["nums"] = nums
            B["pins"] += [x["t"] for x in nums]
        if l.get("bisik"):
            ol["bisik"] = True
            B["glitches"].append({"t": round(starts[i] - 0.05, 3), "d": 0.25})
        for key in ("saksi", "catatan", "bukti", "teori", "langkah", "label"):
            if key in l:
                ol[key] = l[key]
        out_lines.append(ol)
    B["glitches"].append({"t": round(cut - 0.25, 3), "d": 0.25})
    # pins for the teori cards and the reconstruction steps (key words)
    for ol in out_lines:
        if ol["panel"] == "teori" and ol.get("kartu"):
            B["pins"].append(ol["kartu"]["t"] + 0.9)
        for st in ol.get("langkah", []):
            kw = H.norm(st.get("kata", ""))
            st["t"] = next((w["s"] for w in ol["words"] if kw and H.norm(w["w"]).startswith(kw)), ol["start"])
            B["pins"].append(st["t"])
        for bk in ol.get("bukti", []):
            n = bk.get("n")
            bk["t"] = next((x["t"] for x in ol.get("nums", []) if x["n"] == n), ol["start"])
    whisper = next((ol["start"] for ol in out_lines if ol.get("bisik")), None)
    amb = ambience(total, panels, out_lines, B, whisper, cut, end0, fin)
    pub = H.REMOTION / "public" / "_render"
    pub.mkdir(parents=True, exist_ok=True)
    fake = bool(H.os.environ.get("GP_HOROR_FAKE_VOICE"))
    audio = pub / f"kasus-{slug}{'-fake' if fake else ''}.mp3"
    H.mix(pcm, amb, audio)
    props = {"audio": f"_render/{audio.name}", "total": total, "title": story["judul"], "seri": story.get("seri", "Berkas Kasus"),
             "nomor": story.get("nomor", 1), "dasar": story.get("dasar", "fiksi"), "sumber": story.get("sumber", []),
             "panels": panels, "lines": out_lines, "beats": {**B, "cut": cut, "endStart": end0, "fileCard": fin},
             "ending": dict(story["akhir"])}
    pf = H.CACHE / f"{slug}{'-fake' if fake else ''}.props.json"
    pf.write_text(json.dumps(props, ensure_ascii=False, indent=1))
    for p in panels:
        print(f"  {p['start']:7.2f}–{p['end']:7.2f}  {p['id']:15s} {out_lines[p['lines'][0]]['text'][:50]}")
    print(f"[kasus] total {total:.1f}s ({int(total * 30)} frame), suara {info.get('engine')}, request Gemini baru: {H._REQ['n']}")
    return props, pf


def ambience(total, panels, lines, B, whisper, cut, end0, fin):
    """a low investigative bed (drone + filtered room tone), a faint gamelan-like tone in the pendopo panels, typewriter
    clacks while a card types on, paper/pin taps, a stamp thump, the whisper's silence"""
    H.RNG = np.random.default_rng(17)
    n = int(total * SR)
    t = np.arange(n, dtype=np.float32) / SR
    amb = np.zeros(n, np.float32)
    bed = np.sin(2 * np.pi * 49 * t) + 0.5 * np.sin(2 * np.pi * 73.5 * t) + 0.25 * np.sin(2 * np.pi * 98.2 * t)
    bed = bed * (0.65 + 0.35 * np.sin(2 * np.pi * 0.05 * t)) + H.lp(H.noise(n), 0.006) * 4
    amb += 0.03 * bed * (1 - H.mask(n, [(end0, total, 1.0)], 0.6))
    # pendopo panels: a soft bronze tone (struck-metal partials, slow decay) every few seconds, far away
    pend = [p for p in panels if p["id"] in ("hook_pendopo", "desa_malam", "pendopo_kosong")]
    for p in pend:
        x = p["start"] + 0.6
        j = 0
        while x < p["end"] - 0.5:
            ln = int(4.0 * SR)
            tt = np.arange(ln) / SR
            f = [196.0, 220.0, 261.6, 293.7, 233.1][j % 5]
            gong = (np.sin(2 * np.pi * f * tt) + 0.5 * np.sin(2 * np.pi * f * 2.76 * tt) * np.exp(-tt * 3) + 0.3 * np.sin(2 * np.pi * f * 5.4 * tt) * np.exp(-tt * 6)) * np.exp(-tt * 0.9)
            gong *= np.minimum(1, tt / 0.004)
            H.place(amb, H.reverb(gong.astype(np.float32), 0.6, 1.4), x, 0.016 if p["id"] != "pendopo_kosong" else 0.024)
            x += 2.6 + (j % 3) * 0.7
            j += 1
    # rain-less night air outside: the recorded rain, very low and dark, under the village
    rain = H.lp(H.loop_bed(H.sfx("1293.wav"), n), 0.12)
    amb += 0.05 * rain * H.mask(n, [(p["start"], p["end"], 1.0) for p in panels if p["id"] in ("desa_malam",)])
    # typewriter: short filtered clicks (made from the real knock recording's attack) while a card types on
    knock = H.sfx("0015.wav")
    click = H.cut(knock, H.KNOCK_ONSETS[0], 0.05, fade=0.02)
    click = click - H.lp(click, 0.2)
    click = click / max(1e-6, np.abs(click).max())
    rng = np.random.default_rng(3)
    for l in lines:
        if l.get("kartu"):
            t0 = l["kartu"]["t"] + 0.15
            for c in range(len(l["kartu"]["teks"])):
                H.place(amb, click, t0 + c * 0.055 + rng.uniform(-0.01, 0.01), 0.09 + rng.uniform(0, 0.04))
            ding = np.sin(2 * np.pi * 2093 * np.arange(int(0.5 * SR)) / SR) * np.exp(-np.arange(int(0.5 * SR)) / (0.12 * SR))
            H.place(amb, ding.astype(np.float32), t0 + len(l["kartu"]["teks"]) * 0.055 + 0.05, 0.03)
    # pins / paper: a soft tap (knock recording, low-passed) when something is pinned to the board
    tap = H.lp(H.cut(knock, H.KNOCK_ONSETS[1], 0.18), 0.2)
    for x in B["pins"]:
        H.place(amb, tap, x - 0.02, 0.22)
    # stamp: heavy wood hit (OpenGameArt CC0) + a low thump
    hit = H.sfx("oga/wood_hit_08.ogg")
    for x in B["stamps"]:
        H.place(amb, H.reverb(hit, 0.25, 0.4), x - 0.01, 0.8)
        H.place(amb, H.sub_hit(0.9), x, 0.35)
    # whisper: everything quiet, then the cut
    if whisper is not None:
        q0, q1 = int((whisper - 0.3) * SR), int(end0 * SR)
        quiet = np.ones(n, np.float32)
        r = int(0.4 * SR)
        quiet[max(0, q0 - r):q0] = np.linspace(1, 0.25, q0 - max(0, q0 - r))
        quiet[q0:q1] = 0.25
        amb *= quiet
    H.place(amb, H.sub_hit(), cut, 0.7)
    ln = int(0.05 * SR)
    tick = H.lp(H.noise(ln), 0.35) * H.env_ar(ln, 0.0005, 0.004)
    H.place(amb, tick, end0 + H.CLICK_AT, 0.35)
    H.place(amb, H.lp(tick, 0.2), end0 + H.CLICK_AT + 0.07, 0.22)
    for c in range(12):   # the closing card types on too
        H.place(amb, click, fin + 0.3 + c * 0.06, 0.08)
    return amb


def portraits(force=False):
    """the witness / culprit photos on the board: real Rocketbox renders (BerkasPortrait), made once"""
    for who in ("rusdi", "pelaku"):
        out = H.REMOTION / "public" / "_render" / f"kasus-{who}.png"
        if force or not out.exists():
            H.remotion(["still", "BerkasPortrait", str(out), f"--props={json.dumps({'who': who})}", "--image-format=png", "--log=error"], H.CACHE / "still.log", timeout=300, stall=240)
            print(f"[kasus] foto {who}: {out}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("story")
    ap.add_argument("--no-render", action="store_true")
    ap.add_argument("--stills", action="store_true")
    ap.add_argument("--frames", help="seconds for --stills (default: the middle of every panel + key moments)")
    ap.add_argument("--out")
    ap.add_argument("--foto", action="store_true", help="render the board portraits again")
    a = ap.parse_args()
    story = json.loads(Path(a.story).read_text(encoding="utf-8"))
    slug = Path(a.story).stem
    props, pf = build(story, slug)
    if a.no_render:
        return 0
    portraits(a.foto)
    if a.stills:
        sdir = H.CACHE / f"stills-{slug}"
        sdir.mkdir(exist_ok=True)
        secs = [float(x) for x in a.frames.split(",")] if a.frames else [round((p["start"] + p["end"]) / 2, 2) for p in props["panels"]]
        for s in secs:
            H.remotion(["still", "BerkasKasus", str(sdir / f"t{s:06.1f}.jpg"), f"--props={pf}", f"--frame={int(s * 30)}", "--image-format=jpeg", "--log=error"],
                       H.CACHE / "still.log", timeout=300, stall=240)
            print(f"  still {s}")
        return 0
    out = Path(a.out).resolve() if a.out else H.CACHE / f"{slug}.mp4"
    H.remotion(["render", "BerkasKasus", str(out), f"--props={pf}", "--concurrency=6"], H.CACHE / "render-kasus.log", timeout=120 * 60)
    print(f"[kasus] YouTube: {out}")
    fp = pf.with_name(pf.stem + ".follow.json")
    fp.write_text(json.dumps(dict(props, ending=dict(props["ending"], cta="follow")), ensure_ascii=False))
    tk = out.with_name(out.stem + "-tiktok.mp4")
    H.remotion(["render", "BerkasKasus", str(tk), f"--props={fp}", "--concurrency=6"], H.CACHE / "render-kasus-tk.log", timeout=120 * 60)
    print(f"[kasus] TikTok: {tk}")
    cover = H.ROOT / "video" / "horor" / f"{slug}.png"
    cover.parent.mkdir(parents=True, exist_ok=True)
    H.remotion(["still", "BerkasCover", str(cover), f"--props={pf}", "--image-format=png", "--log=error"], H.CACHE / "still.log", timeout=300, stall=240)
    print(f"[kasus] cover: {cover}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
