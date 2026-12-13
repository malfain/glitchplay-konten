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
          "kesimpulan", "pendopo_kosong", "hook_sungai", "sungai_malam", "hutan_malam", "meriam", "tiga_sungai", "istana_malam",
          # the scene library (ROUTINE_MISTIS.md "Berkas Kasus otomatis")
          "pendopo", "pendopo_pagi", "desa", "sungai", "perahu", "hutan", "pertemuan_sungai", "bangunan_tepi_sungai", "rekonstruksi_potong",
          "rekonstruksi_papan", "peta", "makam", "sumur_tua", "rumah_adat", "jembatan", "jalan_beringin", "sekolah_tua", "rumah_sakit",
          "pantai_malam", "gunung_hutan", "pasar_malam", "stasiun_tua"}
NIGHT_SCENES = {"hook_pendopo", "desa_malam", "pendopo_kosong", "rekonstruksi", "hook_sungai", "sungai_malam", "hutan_malam", "meriam", "tiga_sungai",
                "istana_malam", "pendopo", "desa", "sungai", "perahu", "hutan", "pertemuan_sungai", "bangunan_tepi_sungai", "rekonstruksi_potong", "makam",
                "sumur_tua", "rumah_adat", "jembatan", "jalan_beringin", "sekolah_tua", "rumah_sakit", "gunung_hutan", "stasiun_tua"}
WATER_SCENES = {"hook_sungai", "sungai_malam", "hutan_malam", "meriam", "tiga_sungai", "istana_malam", "sungai", "perahu", "hutan", "pertemuan_sungai",
                "bangunan_tepi_sungai", "jembatan", "pantai_malam"}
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
        for key in ("saksi", "catatan", "bukti", "teori", "langkah", "label", "legenda", "riset", "peta", "pelaku", "param"):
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
    # sound beats tied to words: the fall (gong), the padlock (chain), people stepping out (gravel), motors
    word_t = lambda panel, pat: next((w["s"] for ol in out_lines if ol["panel"] == panel for w in ol["words"] if re.match(pat, H.norm(w["w"]))), None)
    hook = [ol for ol in out_lines if ol["panel"] in ("hook_pendopo", "hook_sungai")]
    B["gong_fall"] = hook[1]["start"] + 0.4 if len(hook) > 1 and hook[0]["panel"] == "hook_pendopo" else None
    fire = word_t("meriam", r"meriam")
    B["cannon"] = [fire + 0.3] if fire else []
    B["chain"] = [x for x in [word_t("pagi_ditemukan", r"tergembok|gembok")] if x]
    B["gravel"] = [x for x in [word_t("desa_malam", r"mendengar"), next((p["start"] + 0.3 for p in panels if p["id"] == "pagi_ditemukan"), None)] if x]
    rek = [p for p in panels if p["id"] == "rekonstruksi"]
    steps = [st for ol in out_lines for st in ol.get("langkah", [])]
    gen = next((st["t"] for st in steps if st.get("ikon") == "genset"), None)
    truk = next((st["t"] for st in steps if st.get("ikon") == "truk"), None)
    B["motors"] = []
    if rek and gen:
        B["motors"].append((gen, rek[-1]["end"], GENSET, 6.0, 26.0, 0.09))
    if rek and truk:
        B["motors"].append((truk - 0.3, rek[-1]["end"] + 0.5, TRUCK, 3.0, 30.0, 0.12))
    amb = ambience(total, panels, out_lines, B, whisper, cut, end0, fin)
    pub = H.REMOTION / "public" / "_render"
    pub.mkdir(parents=True, exist_ok=True)
    fake = bool(H.os.environ.get("GP_HOROR_FAKE_VOICE"))
    audio = pub / f"kasus-{slug}{'-fake' if fake else ''}.mp3"
    H.mix(pcm, amb, audio)
    props = {"audio": f"_render/{audio.name}", "total": total, "title": story["judul"], "seri": story.get("seri", "Berkas Kasus"),
             "nomor": story.get("nomor", 1), "dasar": story.get("dasar", "fiksi"), "sumber": story.get("sumber", []),
             "panels": panels, "lines": out_lines, "beats": {**{k: v for k, v in B.items() if k in ("cards", "stamps", "nums", "glitches", "pins")}, "cut": cut, "endStart": end0, "fileCard": fin},
             "ending": dict(story["akhir"])}
    pf = H.CACHE / f"{slug}{'-fake' if fake else ''}.props.json"
    pf.write_text(json.dumps(props, ensure_ascii=False, indent=1))
    for p in panels:
        print(f"  {p['start']:7.2f}–{p['end']:7.2f}  {p['id']:15s} {out_lines[p['lines'][0]]['text'][:50]}")
    print(f"[kasus] total {total:.1f}s ({int(total * 30)} frame), suara {info.get('engine')}, request Gemini baru: {H._REQ['n']}")
    return props, pf


GONG = "gamelan/gong_GAf_casa_da_musica.ogg"            # Digitópia, Casa da Música (CDM Gamelan Sample Library)
KRATON = "gamelan/gamelan_angka_1_kraton_ngayogyakarta.ogg"  # RTB45 (Freesound), CC BY 4.0
TYPE_KEYS = "1065.mp3"     # BigSoundBank CC0: typewriter
TYPE_BELL = "2844.mp3"     # typewriter bell
PAPER = "0785.mp3"         # paper handling
GENSET = "0115.mp3"        # 1 kW generator (start / run / stop)
TRUCK = "1145.mp3"         # diesel truck engine
NIGHT = "1470.mp3"         # nocturnal insects
CHAIN = "0615.mp3"         # small chain
GRAVEL = "3202.mp3"        # footsteps on gravel
CANNON = "wikimedia/01_Salute_Cannon_Reveille.ogg"                    # public domain
RIVER = "wikimedia/433589_jackthemurray_stream-river-water-up-close.wav"  # CC0


def onsets(name, thr=0.25, gap=0.06):
    x = H.sfx(name)
    e = np.abs(x)
    k = int(0.004 * SR)
    e = np.convolve(e, np.ones(k) / k, "same")
    e /= max(1e-6, e.max())
    out, last = [], -1.0
    for i in np.where((e[1:] > thr) & (e[:-1] <= thr))[0]:
        t = i / SR
        if t - last > gap:
            out.append(t)
            last = t
    return out


def seg(name, a, b, fade=0.08):
    """a stretch of a real recording with short fades (no other processing)"""
    x = H.sfx(name)[int(a * SR): int(b * SR)].copy()
    f = min(len(x) // 2, int(fade * SR))
    if f > 0:
        x[:f] *= np.linspace(0, 1, f, dtype=np.float32)
        x[-f:] *= np.linspace(1, 0, f, dtype=np.float32)
    return x


def loop_span(name, n, a=0.0, b=None):
    """a real recording (or a part of it) tiled with crossfades to n samples"""
    x = H.sfx(name)
    x = x[int(a * SR): int(b * SR) if b else len(x)]
    return H.loop_bed(x, n)


def ambience(total, panels, lines, B, whisper, cut, end0, fin):
    """every object sound is a real recording (user, 10 Des 2026): typewriter keys + bell on the cards, paper when a
    card lands, a real tap for pins, a heavy wood hit + paper for stamps, the Kraton gamelan faint and far in the pendopo
    scenes with a real gong on key beats, generator + truck under the reconstruction, a chain on the padlock, night
    insects (and rain) outside, gravel steps when people step out. Only a very low drone underneath is synthesized."""
    H.RNG = np.random.default_rng(17)
    n = int(total * SR)
    t = np.arange(n, dtype=np.float32) / SR
    amb = np.zeros(n, np.float32)
    sp = lambda ids, g=1.0: [(p["start"], p["end"], g) for p in panels if p["id"] in ids]
    night_ids = tuple(NIGHT_SCENES)
    # a very low drone (not an object sound), quieter than before
    bed = np.sin(2 * np.pi * 49 * t) + 0.5 * np.sin(2 * np.pi * 73.5 * t)
    amb += 0.018 * bed * (0.65 + 0.35 * np.sin(2 * np.pi * 0.05 * t)) * (1 - H.mask(n, [(end0, total, 1.0)], 0.6))
    # night: real insects outside (and a little real rain under the village); faint behind the board
    insects = loop_span(NIGHT, n)
    amb += 0.09 * insects * H.mask(n, sp(night_ids) + sp(("papan_saksi", "papan_bukti", "teori", "kesimpulan", "judul_berkas"), 0.25), 1.0)
    rain = H.loop_bed(H.sfx("1293.wav"), n)
    amb += 0.05 * rain * H.mask(n, sp(("desa_malam",)), 1.0)
    # the gamelan: the real Kraton ensemble, far away (quiet, the voice stays clear) in the pendopo scenes
    kraton = loop_span(KRATON, n, 2.0)
    amb += 0.07 * kraton * H.mask(n, sp(("hook_pendopo",)) + sp(("desa_malam",), 0.6) + sp(("pendopo_kosong",), 0.9), 1.5)
    # river scenes: wooden boats creak (OpenGameArt CC0, real wood squeaks), the cannon = a real gong + a heavy wood slam
    boats = [p for p in panels if p["id"] in ("sungai_malam", "meriam", "perahu")]
    squeaks = [H.sfx(f"oga/wood_squeak_0{i}.ogg") for i in (1, 2)] if boats else []
    for p in boats:
        if True:
            x = p["start"] + 0.8
            k = 0
            while x < p["end"] - 0.5:
                H.place(amb, squeaks[k % 2], x, 0.12)
                x += 2.2 + (k % 3) * 0.6
                k += 1
    # the cannon: the real shot of "01 Salute Cannon Reveille" (Wikimedia Commons, public domain), without the bugle
    cannon = seg(CANNON, 0.12, 2.7, fade=0.4)
    for x in B.get("cannon", []):
        H.place(amb, H.reverb(cannon, 0.35, 1.2), x - 0.12, 0.85)
    # the river: a real stream recording (CC0, jackthemurray), low-passed and low so it sounds wide and far, not babbling
    river_ids = tuple(WATER_SCENES)
    if any(p["id"] in river_ids for p in panels):
        water = H.lp(H.loop_bed(H.sfx(RIVER), n), 0.12)
        amb += 0.07 * water * H.mask(n, sp(river_ids) + sp(("hutan_malam", "tiga_sungai"), 0.7), 1.2)
    gong = seg(GONG, 0.0, 9.0, fade=1.5)
    for at, g in [(0.25, 0.32), (B.get("gong_fall"), 0.28), (cut + 0.05, 0.42)]:
        if at:
            H.place(amb, gong, at, g)
    # typewriter: one real key per character while a card types on, the real bell at the end
    keys_t = onsets(TYPE_KEYS)
    keys = [seg(TYPE_KEYS, o - 0.01, o + 0.16, fade=0.03) for o in keys_t]
    bell = seg(TYPE_BELL, 0.0, 1.2, fade=0.2)
    rng = np.random.default_rng(3)
    j = 0
    for l in lines:
        if l.get("kartu"):
            t0 = l["kartu"]["t"] + 0.15
            for c in range(len(l["kartu"]["teks"])):
                if l["kartu"]["teks"][c] != " ":
                    H.place(amb, keys[j % len(keys)], t0 + c * 0.055, 0.32 + rng.uniform(0, 0.08))
                    j += 1
            H.place(amb, bell, t0 + len(l["kartu"]["teks"]) * 0.055 + 0.05, 0.22)
    for c in range(14):   # the closing card types on too
        H.place(amb, keys[(j + c) % len(keys)], fin + 0.3 + c * 0.06, 0.28)
    # paper: a real rustle when a card lands on the board; pins: a real light tap
    pap = [o for o in onsets(PAPER) if o < 20]
    papers = [seg(PAPER, o - 0.05, o + 0.45, fade=0.06) for o in pap]
    tap = seg("0374.wav", 0.0, 0.12, fade=0.03)
    for k, x in enumerate(B["pins"]):
        H.place(amb, papers[k % len(papers)], x - 0.08, 0.35)
        H.place(amb, tap, x, 0.25)
    for l in lines:
        if l.get("kartu"):
            H.place(amb, papers[(int(l["kartu"]["t"] * 10)) % len(papers)], l["kartu"]["t"], 0.3)
    # stamps: a heavy wood hit (OpenGameArt CC0) layered with paper
    hit = H.sfx("oga/wood_hit_08.ogg")
    for x in B["stamps"]:
        H.place(amb, hit, x - 0.01, 0.85)
        H.place(amb, papers[0], x, 0.3)
    # the reconstruction: the generator runs from its step, the truck from "dijual"
    for x0, x1, name, a, b, g in B.get("motors", []):
        ln = int((x1 - x0) * SR)
        if ln > SR:
            body = H.loop_bed(H.sfx(name)[int(a * SR): int(b * SR)], ln)
            env = np.minimum(1, np.arange(ln) / (0.8 * SR)) * np.minimum(1, (ln - np.arange(ln)) / (0.8 * SR))
            H.place(amb, (body * env).astype(np.float32), x0, g)
    # the padlock and chain on "tergembok"; gravel steps when people step out
    for x in B.get("chain", []):
        H.place(amb, seg(CHAIN, 0.1, 1.8, fade=0.1), x - 0.05, 0.4)
    gs = onsets(GRAVEL, 0.3, 0.2)
    for x in B.get("gravel", []):
        for k in range(4):
            o = gs[(k + int(x)) % len(gs)]
            H.place(amb, seg(GRAVEL, o - 0.02, o + 0.35, fade=0.05), x + k * 0.55, 0.22)
    # whisper: the room goes quiet
    if whisper is not None:
        q0, q1 = int((whisper - 0.3) * SR), int(end0 * SR)
        quiet = np.ones(n, np.float32)
        r = int(0.4 * SR)
        quiet[max(0, q0 - r):q0] = np.linspace(1, 0.3, q0 - max(0, q0 - r))
        quiet[q0:q1] = 0.3
        amb *= quiet
        H.place(amb, gong, cut + 0.05, 0.38)   # the gong rings once more in the black
    # the outro button click: one real typewriter key
    H.place(amb, keys[0], end0 + H.CLICK_AT, 0.3)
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
    ap.add_argument("story", nargs="?")
    ap.add_argument("--auto", action="store_true", help="job: every data/horor/kasus-<date>.json that passed the editor and has no video")
    ap.add_argument("--no-render", action="store_true")
    ap.add_argument("--stills", action="store_true")
    ap.add_argument("--frames", help="seconds for --stills (default: the middle of every panel + key moments)")
    ap.add_argument("--out")
    ap.add_argument("--foto", action="store_true", help="render the board portraits again")
    a = ap.parse_args()
    if a.auto:
        return auto()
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
    produce(props, pf, slug, out)
    return 0


def produce(props, pf, slug, out):
    """YouTube MP4 + the TikTok copy (only the outro is rendered again, with "+ FOLLOW", CRF 27) + the cover"""
    conc = max(1, min(6, H.os.cpu_count() or 4))   # Remotion refuses more than the machine's cores (the runner has 4)
    H.remotion(["render", "BerkasKasus", str(out), f"--props={pf}", f"--concurrency={conc}"], H.CACHE / "render-kasus.log", timeout=200 * 60)
    print(f"[kasus] YouTube: {out}")
    fp = pf.with_name(pf.stem + ".follow.json")
    fp.write_text(json.dumps(dict(props, ending=dict(props["ending"], cta="follow")), ensure_ascii=False))
    e0 = int(round(props["beats"]["endStart"] * 30))
    last = int(props["total"] * 30) - 1
    tail = H.CACHE / f"{slug}-follow-tail.mp4"
    H.remotion(["render", "BerkasKasus", str(tail), f"--props={fp}", f"--frames={e0}-{last}", "--muted", f"--concurrency={conc}"], H.CACHE / "render-kasus-tk.log", timeout=30 * 60)
    tk = out.with_name(out.stem + "-tiktok.mp4")
    H.subprocess.run([H.FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(out), "-i", str(tail), "-filter_complex",
                      f"[0:v]trim=end_frame={e0},setpts=PTS-STARTPTS[a];[1:v]setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1:a=0[v]",
                      "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "medium", "-crf", "27", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k",
                      "-movflags", "+faststart", str(tk)], check=True)
    tail.unlink(missing_ok=True)
    fp.unlink(missing_ok=True)
    print(f"[kasus] TikTok: {tk}")
    cover = H.ROOT / "video" / "horor" / f"{slug}.png"
    cover.parent.mkdir(parents=True, exist_ok=True)
    H.remotion(["still", "BerkasCover", str(cover), f"--props={pf}", "--image-format=png", "--log=error"], H.CACHE / "still.log", timeout=300, stall=240)
    print(f"[kasus] cover: {cover}")
    return out, tk, cover


def render_job(f):
    """job (GitHub runner or the Mac): data/horor/kasus-<date>.json that passed the editor and has no video →
    voice (1 Gemini request, guarded + cached in the release) → YouTube + TikTok + cover → release horor-<stem> → index"""
    story = json.loads(f.read_text(encoding="utf-8"))
    if story.get("video") or (story.get("cek") or {}).get("status") != "lolos":
        return 0
    slug, tag = f.stem, H.release_tag(f.stem)
    title = f"Glitchplay Mistis {slug}"
    H.status("kerja", f"Render Berkas Kasus: {story['judul']}")
    props, pf = build(story, slug)
    portraits()
    yt, tk, cover = produce(props, pf, slug, H.CACHE / f"{slug}.mp4")
    out = {"video": H.release_upload(tag, title, H.shrink(yt, H.CACHE / f"mistis-{slug}-youtube.mp4", 23)),
           "video_tiktok": H.release_upload(tag, title, tk.rename(H.CACHE / f"mistis-{slug}-tiktok.mp4")),
           "thumb": str(cover.relative_to(H.ROOT)), "video_durasi": props["total"]}
    H.save_story(f, out)
    H.index_rebuild()
    pushed = publish([f, H.DATA / "index.json", cover], f"mistis: berkas kasus {slug.replace('kasus-', '')} (video + cover)")
    for p in H.CACHE.glob(f"*{slug}*.mp4"):
        p.unlink(missing_ok=True)
    if pushed:
        H.status("selesai", f"Berkas Kasus jadi: {story['judul']}")
    return 1


def git(*a):
    return H.subprocess.run(["git", *a], cwd=H.ROOT, capture_output=True, text=True)


def publish(paths, msg):
    """commit ONLY this job's files (story, index, cover) and push; other local changes (data/status.json, …) are left
    alone (--autostash). A push that does not go through is loud and sets mh_studio to error, never silent."""
    if H.os.environ.get("GP_NO_PUBLISH"):
        return True
    rel = [str(Path(p).resolve().relative_to(H.ROOT)) for p in paths if Path(p).exists()]
    git("add", "--", *rel)
    if git("diff", "--cached", "--quiet", "--", *rel).returncode == 0:
        print("[kasus] tidak ada perubahan untuk diterbitkan")
        return True
    r = git("commit", "-m", msg, "--", *rel)
    if r.returncode != 0:
        why = (r.stderr or r.stdout).strip()[-200:]
    else:
        why = ""
        for _ in range(3):
            pull = git("pull", "--rebase", "--autostash", "origin", "main")
            push = git("push", "origin", "HEAD:main")
            if push.returncode == 0:
                print(f"[kasus] pushed: {msg}")
                return True
            why = (push.stderr or pull.stderr).strip()[-200:]
    print(f"\n!!!!! [kasus] PUBLISH GAGAL: {msg}\n!!!!! {why}\n", file=sys.stderr)
    H.status("error", f"Berkas Kasus sudah dirender tapi gagal di-push ke GitHub ({why[:80]}). File ada di Mac; perlu di-push manual.")
    return False


def failure_reason(e):
    """a short, human-readable cause: the last real error line of the render log named in the error, else the error"""
    m = re.search(r"lihat (\S+\.log)", str(e))
    f = Path(m[1]) if m else None
    if f and f.exists():
        lines = [l.strip() for l in f.read_text(errors="ignore").replace("\r", "\n").splitlines()
                 if re.search(r"error|cannot|failed|timeout|timed out|enoent|404|killed|memory", l, re.I) and "DeprecationWarning" not in l]
        if lines:
            return lines[-1][:140]
    return str(e)[:140]


def auto():
    done = 0
    for f in sorted(H.DATA.glob("kasus-2*.json")):
        try:
            done += render_job(f)
        except (Exception, SystemExit) as e:
            why = failure_reason(e)
            print(f"[kasus] {f.name} gagal: {e}\n[kasus] sebab: {why}", file=sys.stderr)
            tanggal = f.stem.replace("kasus-", "")
            H.status("error", f"Berkas Kasus {tanggal} gagal dirender: {why}. Video belum siap; perlu dicek tim.")
    print(f"[kasus] {done} berkas dirender")
    return 0


if __name__ == "__main__":
    sys.exit(main())
