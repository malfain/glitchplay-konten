#!/usr/bin/env python3
"""Glitchplay Dokumenter: a long 16:9 YouTube documentary (±30 min) from a story file in data/sirah/, rendered by the
Remotion composition DokumenterWide (tools/remotion/src/DokumenterWide.tsx). First use: "Sejarah Islam Masuk ke
Indonesia" (data/sirah/panjang-islam-nusantara.json); the weekly "Jejak Walisongo" episodes use the same engine.

  .venv/bin/python tools/dokumenter.py data/sirah/<file>.json --status            # which voice parts exist (no Gemini)
  .venv/bin/python tools/dokumenter.py data/sirah/<file>.json --voice-batch 3     # make AT MOST 3 missing parts, then stop
  .venv/bin/python tools/dokumenter.py data/sirah/<file>.json --no-render         # all parts cached → timings, mix, props
  .venv/bin/python tools/dokumenter.py data/sirah/<file>.json                     # … and render the MP4 + thumbnail
  .venv/bin/python tools/dokumenter.py data/sirah/<file>.json --fake --stills     # silent dummy voice: layout check
  .venv/bin/python tools/dokumenter.py data/sirah/<file>.json --thumb             # only the 1280x720 thumbnail

Voice (Gemini TTS, the channel narrator Charon): the script is split at chapter boundaries into the parts listed in
story["suara"]["bagian"] (≈5 minutes each). Each part is ONE Gemini request, cached in ~/.glitchplay/dokumenter/
<slug>-p<n>.wav (+ a marker written BEFORE the request, so a crashed or failed request is never asked again).
Gemini is only ever called with --voice-batch N: at most N requests in that run (the daily free quota is shared with
the other channels), and never more than the number of parts for the whole story. Partial progress is fine: the next
run continues with the missing parts. GP_RELEASE=1 also keeps every part in the GitHub release dok-<slug> (runners).

Then faster-whisper word timings per part → the parts are joined with a chapter card in the silence between chapters,
short pauses are stretched → calm ambience (real recordings: sea, harbour gulls, night insects, the Kraton gamelan far
away, a gong on chapter cards, paper on documents) ducked under the voice → Remotion.
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import horor_3d as H  # noqa: E402  (whisper words, sfx loader, remotion runner with watchdog, gh)
import render_video as rv  # noqa: E402  (gemini_tts, CHANNELS)

ROOT = H.ROOT
SR = H.SR
CACHE = Path(os.environ.get("GP_DOK_CACHE", str(Path.home() / ".glitchplay" / "dokumenter")))
OUT_DIR = Path(os.environ.get("GP_DOK_OUT", str(Path.home() / ".glitchplay" / "sirah")))
MODEL = os.environ.get("GP_DOK_MODEL", "gemini-3.8-flash-tts")  # ONE model for every part: the voice must not change
LEAD = 0.7         # the hook starts almost at once
GAP = 0.6          # minimum pause between lines
SCENE_GAP = 0.85   # … when the picture changes
CARD = 4.2         # chapter card (silence with the card on screen)
TITLE_CARD = 6.0   # after the hook: the title of the film + chapter 2
TAIL = 1.4         # after the last word, before the outro
END = 7.0          # outro (subscribe + next)
FILE_CARD = 4.0    # "sumber lengkap di deskripsi"
CLICK_AT = 3.4     # same as CLICK_AT in DokumenterWide.tsx
FPS = 30
_RUN = {"n": 0, "max": 0}

# ---------------------------------------------------------------- story


def flatten(story):
    out = []
    for b in story["naskah"]:
        for l in b["baris"]:
            out.append({**l, "bab": b["bab"], "bab_judul": b["judul"]})
    return out


def parts_of(story, lines):
    groups = story["suara"]["bagian"]
    known = [b["bab"] for b in story["naskah"]]
    flat = [x for g in groups for x in g]
    if sorted(flat) != sorted(known):
        sys.exit(f"[dok] suara.bagian {groups} tidak cocok dengan bab {known}")
    return [[i for i, l in enumerate(lines) if l["bab"] in g] for g in groups]


def part_text(lines, idxs):
    return "\n\n".join(lines[i]["teks"] for i in idxs)


# ---------------------------------------------------------------- voice (Gemini, guarded + cached)


def gh(*a):
    return subprocess.run(["gh", *a, "-R", H.REPO], capture_output=True, text=True)


def tag_of(slug):
    return f"dok-{slug}"


def remote_get(slug, names):
    if not os.environ.get("GP_RELEASE"):
        return
    r = gh("release", "view", tag_of(slug), "--json", "assets")
    if r.returncode != 0:
        return
    have = {a["name"] for a in json.loads(r.stdout)["assets"]}
    for n in names:
        if f"voice-{n}" in have and not (CACHE / n).exists():
            gh("release", "download", tag_of(slug), "-p", f"voice-{n}", "-D", str(CACHE), "--clobber")
            if (CACHE / f"voice-{n}").exists():
                (CACHE / f"voice-{n}").rename(CACHE / n)


def remote_put(slug, path, title=""):
    if not os.environ.get("GP_RELEASE"):
        return
    tag = tag_of(slug)
    if gh("release", "view", tag).returncode != 0:
        gh("release", "create", tag, "--title", title or f"Glitchplay Dokumenter {slug}", "--notes", "Glitchplay dokumenter panjang (otomatis).", "--latest=false")
    tmp = path.with_name(f"voice-{path.name}")
    shutil.copy(path, tmp)
    gh("release", "upload", tag, str(tmp), "--clobber")
    tmp.unlink(missing_ok=True)


def fake(a):
    return bool(a.fake or os.environ.get("GP_HOROR_FAKE_VOICE"))


def part_files(slug, n, is_fake):
    base = f"{slug}-fake-p{n}" if is_fake else f"{slug}-p{n}"
    return CACHE / f"{base}.wav", CACHE / f"{base}.voice.json", CACHE / f"{base}.words.json"


def used_requests(slug, total):
    """Gemini requests ever spent on this story (one marker per part, written before the request)"""
    n = 0
    for k in range(1, total + 1):
        m = part_files(slug, k, False)[1]
        if m.exists() and json.loads(m.read_text()).get("requests", 0) >= 1:
            n += 1
    return n


def voice_part(story, slug, n, total, text, is_fake, allow):
    """→ wav path, or None when the part is missing and this run may not make it"""
    CACHE.mkdir(parents=True, exist_ok=True)
    wav, meta, words = part_files(slug, n, is_fake)
    if is_fake:
        H.fake_voice(wav, text)
        return wav
    remote_get(slug, [wav.name, meta.name, words.name])
    h = hashlib.sha1(text.encode()).hexdigest()[:12]
    if wav.exists() and wav.stat().st_size > 10000:
        info = json.loads(meta.read_text()) if meta.exists() else {}
        if info.get("teks") and info["teks"] != h:
            print(f"[dok] PERINGATAN: naskah bagian {n} berubah sejak suaranya dibuat; suara lama tetap dipakai (Gemini tidak diminta lagi).")
        return wav
    if not allow:
        return None
    if meta.exists() and json.loads(meta.read_text()).get("requests", 0) >= 1:
        sys.exit(f"[dok] request Gemini untuk bagian {n} sudah pernah dipakai dan gagal ({meta}); berhenti, tidak minta lagi.")
    if _RUN["n"] >= _RUN["max"]:
        return None
    if used_requests(slug, total) >= total:
        sys.exit(f"[dok] jatah {total} request Gemini untuk cerita ini sudah habis; berhenti.")
    s = story["suara"]
    rv.CH.update(rv.CHANNELS["sirah"])
    rv.CH.update(voice=s.get("voice", "Charon"), style=s.get("style") or rv.CHANNELS["sirah"]["style"], models=[MODEL])
    os.environ["GP_GEMINI_VOICE"] = rv.CH["voice"]
    real = urllib.request.urlopen
    mine = {"n": 0}

    def once(req, *x, **k):  # hard guard: ONE request for this part, whatever gemini_tts's retry loop wants
        if "generativelanguage" in (getattr(req, "full_url", None) or str(req)):
            if mine["n"] >= 1 or _RUN["n"] >= _RUN["max"]:
                raise RuntimeError("dok: request Gemini tambahan diblok")
            mine["n"] += 1
            _RUN["n"] += 1
            meta.write_text(json.dumps({"requests": 1, "model": MODEL, "voice": rv.CH["voice"], "teks": h, "at": time.strftime("%F %T")}))
            remote_put(slug, meta, story.get("judul", ""))  # the marker survives a crashed job
        try:
            return real(req, *x, **k)
        except urllib.error.HTTPError as e:
            if e.code == 429:  # quota used up: no audio was made, so this part may be asked again after the reset
                mine["kuota"] = True
            raise

    urllib.request.urlopen = once
    try:
        ok = rv.gemini_tts(text, wav)
    finally:
        urllib.request.urlopen = real
    info = {"requests": mine["n"], "model": MODEL, "voice": rv.CH["voice"], "teks": h, "engine": rv.LAST_VOICE.get("engine") if ok else None,
            "at": time.strftime("%F %T")}
    meta.write_text(json.dumps(info))
    remote_put(slug, meta, story.get("judul", ""))
    if not ok and mine.get("kuota"):
        wav.unlink(missing_ok=True)
        info.update(requests=0, kuota_habis=True)
        meta.write_text(json.dumps(info))
        remote_put(slug, meta, story.get("judul", ""))
        sys.exit(f"[dok] kuota Gemini habis (429) di bagian {n}: tidak ada suara dibuat; coba lagi setelah reset 15:00 WIB.")
    if not ok:
        wav.unlink(missing_ok=True)
        sys.exit(f"[dok] Gemini TTS bagian {n} gagal ({mine['n']} request). Berhenti tanpa fallback; bagian ini tidak diminta lagi.")
    remote_put(slug, wav, story.get("judul", ""))
    print(f"[dok] Gemini bagian {n}/{total}: {info['engine']} (1 request) → {wav.name}", flush=True)
    return wav


def voices(story, slug, lines, parts, a, batch):
    """every part's wav (None = missing). batch = max NEW Gemini requests in this run (0 = none)."""
    _RUN.update(n=0, max=batch)
    is_fake = fake(a)
    out = []
    for n, idxs in enumerate(parts, 1):
        out.append(voice_part(story, slug, n, len(parts), part_text(lines, idxs), is_fake, allow=batch > 0))
    return out


def progress(story_path, slug, have, total):
    """voice progress for the app: data/sirah/panjang.json or data/sirah/seri-walisongo.json"""
    rel = str(Path(story_path).resolve().relative_to(ROOT))
    for f, key in ((ROOT / "data/sirah/panjang.json", "videos"), (ROOT / "data/sirah/seri-walisongo.json", "episode")):
        if not f.exists():
            continue
        d = json.loads(f.read_text())
        hit = [v for v in d.get(key, []) if v.get("file") == rel]
        for v in hit:
            v["suara"] = {"selesai": have, "total": total}
            if v.get("status") in (None, "rencana", "naskah", "suara"):
                v["status"] = "suara" if have < total else "render"
        if hit:
            f.write_text(json.dumps(d, ensure_ascii=False, indent=1))
            return f
    return None


# ---------------------------------------------------------------- text on screen

ANGKA = {"nol": 0, "satu": 1, "dua": 2, "tiga": 3, "empat": 4, "lima": 5, "enam": 6, "tujuh": 7, "delapan": 8, "sembilan": 9,
         "sepuluh": 10, "sebelas": 11, "seratus": 100, "seribu": 1000}
MULT = {"belas": None, "puluh": 10, "ratus": 100, "ribu": 1000, "juta": 10 ** 6}


def parse_num(toks):
    """Indonesian number words → int (None if not a number): "enam ratus tujuh puluh empat" → 674"""
    units = {"satu": 1, "dua": 2, "tiga": 3, "empat": 4, "lima": 5, "enam": 6, "tujuh": 7, "delapan": 8, "sembilan": 9}
    total, cur, u = 0, 0, 0
    for t in toks:
        if t in units:
            u = units[t]
            cur += u
        elif t == "nol":
            u = 0
        elif t == "sepuluh":
            cur, u = cur + 10, 0
        elif t == "sebelas":
            cur, u = cur + 11, 0
        elif t == "belas":
            cur, u = cur + 10, 0
        elif t == "puluh":
            cur, u = cur - u + u * 10, 0
        elif t == "ratus":
            cur, u = cur - u + u * 100, 0
        elif t == "seratus":
            cur, u = cur + 100, 0
        elif t == "seribu":
            total, u = total + 1000, 0
        elif t == "ribu":
            total, cur, u = total + cur * 1000, 0, 0
        else:
            return None
    return total + cur


def display_words(words):
    """what the captions show: years as digits ("seribu delapan puluh dua" → 1082, only with ratus/ribu), the shalawat
    as ﷺ. Each output word keeps the timing of the spoken words it replaces."""
    out, i = [], 0
    low = [H.norm(w["w"]) for w in words]
    while i < len(words):
        if low[i] == "shallallahu" and i + 3 < len(words) and low[i + 3].startswith("sallam"):
            tail = re.sub(r"^[^.,;:!?]*", "", words[i + 3]["w"])
            out.append({"w": "ﷺ" + tail, "s": words[i]["s"], "e": words[i + 3]["e"]})
            i += 4
            continue
        # one number = one run of number words, ending at punctuation or where a new thousand starts
        # ("seribu tiga ratus delapan puluh sembilan, seribu tiga ratus sembilan puluh dua" = 1389 and 1392, not 2781)
        j = i
        while j < len(words) and (low[j] in ANGKA or low[j] in MULT) and low[j] != "juta":
            if j > i and low[j] == "seribu":
                break
            j += 1
            if re.search(r"[.,;:!?]$", words[j - 1]["w"]):
                break
        span = low[i:j]
        if j - i >= 2 and any(t in ("ratus", "ribu", "seratus", "seribu", "puluh", "belas") for t in span):
            v = parse_num(span)
            if v is not None:
                tail = re.sub(r"^[^.,;:!?]*", "", words[j - 1]["w"])
                out.append({"w": f"{v}{tail}", "s": words[i]["s"], "e": words[j - 1]["e"]})
                i = j
                continue
        out.append(dict(words[i]))
        i += 1
    return out


def captions(words, max_words=7):
    """lower-third caption chunks: ≤ max_words, broken after punctuation"""
    caps, cur = [], []
    for w in words:
        cur.append(w)
        if len(cur) >= max_words or re.search(r"[.,;:!?]$", w["w"]) and len(cur) >= 3:
            caps.append(cur)
            cur = []
    if cur:
        if caps and len(cur) <= 2 and len(caps[-1]) + len(cur) <= max_words + 2:
            caps[-1] += cur
        else:
            caps.append(cur)
    return [{"s": c[0]["s"], "e": c[-1]["e"], "w": c} for c in caps]


# ---------------------------------------------------------------- timeline


def build(story, slug, a, wavs):
    lines = flatten(story)
    parts = parts_of(story, lines)
    is_fake = fake(a)
    if is_fake:
        os.environ["GP_HOROR_FAKE_VOICE"] = "1"
    segs, starts, ends, words_of = [], [None] * len(lines), [None] * len(lines), [None] * len(lines)
    t = LEAD
    chapters = []
    prev_bab = None
    for n, idxs in enumerate(parts, 1):
        wav = wavs[n - 1]
        pcm = H.load(wav)
        ws = H.words(wav, lines, idxs, part_files(slug, n, is_fake)[2], None)
        if not is_fake:
            remote_put(slug, part_files(slug, n, is_fake)[2])
        first = {i: min(k for k, w in enumerate(ws) if w["line"] == i) for i in idxs}
        last = {i: max(k for k, w in enumerate(ws) if w["line"] == i) for i in idxs}
        # cut points: the middle of the pause between two lines (the audio between cuts is kept untouched)
        cuts = [max(0.0, ws[first[idxs[0]]]["s"] - 0.3)]
        for i, j in zip(idxs, idxs[1:]):
            cuts.append((ws[last[i]]["e"] + ws[first[j]]["s"]) / 2)
        cuts.append(min(len(pcm) / SR, ws[last[idxs[-1]]]["e"] + 0.7))
        for k, i in enumerate(idxs):
            l = lines[i]
            if l["bab"] != prev_bab:
                if prev_bab is not None:
                    d = TITLE_CARD if prev_bab == 1 and chapters[0]["no"] == 1 else CARD
                    chapters.append({"no": l["bab"], "judul": l["bab_judul"], "t": round(t, 3), "d": d, "judul_film": d == TITLE_CARD})
                    t += d
                else:
                    chapters.append({"no": l["bab"], "judul": l["bab_judul"], "t": 0.0, "d": 0.0, "judul_film": False})
                prev_bab = l["bab"]
            elif k > 0 or n > 1:
                # pause before this line: at least GAP (SCENE_GAP when the picture changes)
                same = l.get("adegan") == lines[i - 1].get("adegan") and l.get("p") == lines[i - 1].get("p")
                want = GAP if same else SCENE_GAP
                if l.get("tahun") or l.get("angka"):
                    want += 0.35
                if k > 0:
                    have = ws[first[i]]["s"] - ws[last[idxs[k - 1]]]["e"]
                    if have < want:
                        t += want - have
            a0, a1 = cuts[k], cuts[k + 1]
            seg = pcm[int(a0 * SR): int(a1 * SR)]
            shift = t - a0
            lw = [{"w": w["w"], "s": round(w["s"] + shift, 3), "e": round(w["e"] + shift, 3)} for w in ws if w["line"] == i]
            words_of[i] = lw
            starts[i], ends[i] = lw[0]["s"], lw[-1]["e"]
            segs.append((t, seg))
            t += len(seg) / SR
    cut = round(ends[-1] + TAIL, 3)
    end0 = round(cut, 3)
    fin = round(end0 + END, 3)
    total = round(fin + FILE_CARD, 2)
    voice = np.zeros(int(total * SR) + SR, np.float32)
    for t0, seg in segs:
        i = int(t0 * SR)
        voice[i:i + len(seg)] += seg[: len(voice) - i]
    # scenes: consecutive lines with the same picture; a scene starts a beat before its first line (or when a card ends)
    card_end = {c["no"]: c["t"] + c["d"] for c in chapters}
    scenes = []
    for i, l in enumerate(lines):
        key = (l["adegan"], json.dumps(l.get("p", {}), sort_keys=True))
        new_ch = i == 0 or l["bab"] != lines[i - 1]["bab"]
        if scenes and scenes[-1]["key"] == key and not new_ch:
            scenes[-1]["lines"].append(i)
            continue
        st = 0.0 if i == 0 else (card_end[l["bab"]] if new_ch else (ends[i - 1] + starts[i]) / 2)
        if scenes:
            scenes[-1]["end"] = (next(c["t"] for c in chapters if c["no"] == l["bab"]) if new_ch else st)
        scenes.append({"key": key, "id": l["adegan"], "p": l.get("p", {}), "start": st, "end": 0, "lines": [i], "bab": l["bab"]})
    scenes[-1]["end"] = cut
    for k, s in enumerate(scenes):
        s["k"] = k
        s["start"], s["end"] = round(s["start"], 3), round(s["end"], 3)
        del s["key"]
    out_lines = []
    for i, l in enumerate(lines):
        dw = display_words(words_of[i])
        ol = {"text": l["teks"], "start": starts[i], "end": ends[i], "bab": l["bab"], "caps": captions(dw)}
        for k in ("tahun", "tahun_sub", "angka", "sumber_layar", "tag"):
            if l.get(k):
                ol[k] = l[k]
        out_lines.append(ol)
    amb = ambience(total, scenes, chapters, out_lines, cut, end0, fin)
    pub = H.REMOTION / "public" / "_render"
    pub.mkdir(parents=True, exist_ok=True)
    H.grain(pub / "horor-grain.png")  # the film grain texture DokumenterWide overlays (made once)
    audio = pub / f"dok-{slug}{'-fake' if is_fake else ''}.mp3"
    mix(voice, amb, audio)
    ytc = [{"no": c["no"], "judul": c["judul"], "t": c["t"]} for c in chapters]
    props = {"audio": f"_render/{audio.name}", "total": total, "title": story["judul"], "seri": story.get("seri", "Glitchplay Dokumenter"),
             "chapters": chapters, "scenes": scenes, "lines": out_lines,
             "beats": {"cut": cut, "endStart": end0, "fileCard": fin},
             "ending": story.get("akhir", {"big": "Subscribe *Glitchplay*", "sub": "", "channel": "Glitchplay"}),
             "thumb": story.get("thumb")}
    CACHE.mkdir(parents=True, exist_ok=True)
    pf = CACHE / f"{slug}{'-fake' if is_fake else ''}.props.json"
    pf.write_text(json.dumps(props, ensure_ascii=False))
    for c in chapters:
        print(f"  {fmt(c['t'])}  Bab {c['no']}: {c['judul']}")
    print(f"[dok] total {total:.1f}s = {total / 60:.1f} menit ({int(total * FPS)} frame), {len(scenes)} adegan, request Gemini run ini: {_RUN['n']}")
    return props, pf, ytc


def fmt(s):
    s = int(s)
    return f"{s // 3600}:{s % 3600 // 60:02d}:{s % 60:02d}" if s >= 3600 else f"{s // 60}:{s % 60:02d}"


# ---------------------------------------------------------------- sound

SEA = "0266.mp3"       # BigSoundBank CC0: sea waves
SHORE = "1046.mp3"     # BigSoundBank CC0: small waves facing the ocean
GULLS = "2573.mp3"     # BigSoundBank CC0: gulls on the harbor
NIGHT = "1470.mp3"     # BigSoundBank CC0: nocturnal insects
PAPER = "0785.mp3"     # BigSoundBank CC0: paper
GONG = "gamelan/gong_GAf_casa_da_musica.ogg"                # Digitópia, Casa da Música (Artistic License 2.0)
KRATON = "gamelan/gamelan_angka_1_kraton_ngayogyakarta.ogg"  # RTB45 (Freesound), CC BY 4.0
SQUEAK = ("oga/wood_squeak_01.ogg", "oga/wood_squeak_02.ogg")  # OpenGameArt CC0
TYPE_KEYS = "1065.mp3"  # BigSoundBank CC0: typewriter (one soft key = the outro click)

NIGHTY = {"malam", "senja"}
BEDS = {  # scene → [(recording, gain, offset into the file)]
    "kapal": [(SEA, 0.26, 0)], "pantai": [(SHORE, 0.24, 0), (GULLS, 0.05, 0)], "pelabuhan": [(SHORE, 0.14, 30), (GULLS, 0.10, 0)],
    "pasar": [(GULLS, 0.035, 20)], "pulau_cengkih": [(SHORE, 0.18, 60)], "bukit": [(SHORE, 0.08, 90)], "penutup": [(SHORE, 0.13, 120)],
    "peta_samudra": [(SEA, 0.05, 40)], "wayang": [(KRATON, 0.09, 2)], "gamelan": [(KRATON, 0.11, 40)], "kalender": [(KRATON, 0.035, 80)],
    "menara": [(KRATON, 0.03, 120)], "masjid": [(KRATON, 0.025, 160)], "istana": [], "pesantren": [], "nisan": [], "gapura": [],
}


def bed_span(amb, name, a, b, gain, off=0.0, fade=1.2):
    n = int((b - a) * SR)
    if n < SR // 2:
        return
    x = H.sfx(name)
    o = int(off * SR) % max(1, len(x) - SR)
    x = np.concatenate([x[o:], x[:o]])
    body = H.loop_bed(x, n)[:n]
    f = min(n // 2, int(fade * SR))
    env = np.ones(n, np.float32)
    env[:f] = np.linspace(0, 1, f, dtype=np.float32)
    env[-f:] = np.linspace(1, 0, f, dtype=np.float32)
    H.place(amb, body * env, a, gain)


def onsets(name, thr=0.25, gap=0.06):
    x = np.abs(H.sfx(name))
    k = int(0.004 * SR)
    e = np.convolve(x, np.ones(k) / k, "same")
    e /= max(1e-6, e.max())
    out, last = [], -1.0
    for i in np.where((e[1:] > thr) & (e[:-1] <= thr))[0]:
        if i / SR - last > gap:
            out.append(i / SR)
            last = i / SR
    return out


def seg(name, a, b, fade=0.08):
    x = H.sfx(name)[int(a * SR): int(b * SR)].copy()
    f = min(len(x) // 2, int(fade * SR))
    if f > 0:
        x[:f] *= np.linspace(0, 1, f, dtype=np.float32)
        x[-f:] *= np.linspace(1, 0, f, dtype=np.float32)
    return x


def ambience(total, scenes, chapters, lines, cut, end0, fin):
    n = int(total * SR) + SR
    amb = np.zeros(n, np.float32)
    # a very soft pad under everything (not an object sound): two low sines breathing slowly, a little louder on cards
    block = SR * 30
    for b0 in range(0, n, block):
        tt = np.arange(b0, min(n, b0 + block), dtype=np.float32) / SR
        pad = 0.55 * np.sin(2 * np.pi * 110 * tt) + 0.35 * np.sin(2 * np.pi * 164.8 * tt) + 0.25 * np.sin(2 * np.pi * 220.5 * tt)
        amb[b0:b0 + len(tt)] += 0.006 * pad * (0.75 + 0.25 * np.sin(2 * np.pi * 0.04 * tt))
    for s in scenes:
        a, b = s["start"], s["end"] + 0.6
        p = s.get("p") or {}
        for name, g, off in BEDS.get(s["id"], []):
            bed_span(amb, name, a, b, g, off + s["k"] * 7.3)
        if p.get("waktu") in NIGHTY or s["id"] in ("nisan", "gapura") and p.get("waktu") != "pagi":
            bed_span(amb, NIGHT, a, b, 0.05 if s["id"] != "pesantren" else 0.07, s["k"] * 5.1)
        if s["id"] == "kapal":  # wooden hull creaks (real recordings)
            x, j = a + 0.9, 0
            while x < s["end"] - 0.5:
                H.place(amb, H.sfx(SQUEAK[j % 2]), x, 0.08)
                x += 2.6 + (j % 3) * 0.7
                j += 1
        if s["id"] in ("kitab", "daftar", "teori", "koin"):  # a page turns / a card is laid down
            ps = [o for o in onsets(PAPER) if o < 20]
            o = ps[s["k"] % len(ps)]
            H.place(amb, seg(PAPER, o - 0.05, o + 0.45, 0.06), a + 0.25, 0.22)
    gong = seg(GONG, 0.0, 9.0, fade=1.5)
    H.place(amb, gong, 0.15, 0.22)
    for c in chapters[1:]:
        H.place(amb, gong, c["t"] + 0.2, 0.3)
        bed_span(amb, KRATON, c["t"], c["t"] + c["d"] + 0.8, 0.07, 10 + c["no"] * 13, fade=0.9)
    H.place(amb, gong, cut + 0.1, 0.34)
    keys = [seg(TYPE_KEYS, o - 0.01, o + 0.16, fade=0.03) for o in onsets(TYPE_KEYS)[:4]]
    H.place(amb, keys[0], end0 + CLICK_AT, 0.3)
    return amb


def mix(voice, amb, out_mp3):
    """voice on top, ambience ducked under it (envelope on 10 ms blocks: memory-light for 30 minutes)"""
    n = min(len(voice), len(amb))
    v = voice[:n] * (0.8 / max(1e-6, np.abs(voice).max()))
    blk = 480
    m = n // blk
    rms = np.sqrt(np.mean(v[: m * blk].reshape(m, blk) ** 2, axis=1))
    k = 30  # ±0.3 s smoothing
    c = np.concatenate([[0], np.cumsum(rms)])
    idx = np.arange(m)
    env = (c[np.clip(idx + k, 0, m)] - c[np.clip(idx - k, 0, m)]) / (2 * k)
    loud = env[env > 1e-4]
    env = np.clip(env / (np.percentile(loud, 90) if loud.size else 1.0), 0, 1)
    duck = np.ones(n, np.float32)
    duck[: m * blk] = np.repeat(1 - 0.6 * env, blk).astype(np.float32)
    a = amb[:n] * duck
    d = int(0.012 * SR)
    left = v + a
    right = v + np.concatenate([np.zeros(d, np.float32), a[:-d]])
    st = np.stack([left, right], 1)
    st = np.tanh(st * 1.1) / np.tanh(1.1)
    st *= 0.95 / max(1e-6, np.abs(st).max())
    tmpw = out_mp3.with_suffix(".wav")
    with wave.open(str(tmpw), "wb") as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes((st.clip(-1, 1) * 32767).astype(np.int16).tobytes())
    subprocess.run([H.FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(tmpw), "-b:a", "192k", str(out_mp3)], check=True)
    tmpw.unlink()


# ---------------------------------------------------------------- YouTube text


def youtube(story, ytc, total):
    y = dict(story.get("youtube") or {})
    bab = "\n".join(f"{fmt(c['t'])} {'Pembuka: ' if c['no'] == 1 else ''}{c['judul']}" for c in ytc)
    src = "\n".join(f"- {s['judul']}: {s['url']}" for s in story.get("sumber", []))
    y["bab"] = bab
    head = y.get("pembuka", "")
    y["deskripsi"] = (f"{head}\n\nBAB\n{bab}\n\nSUMBER\n{src}\n\nCatatan: bagian yang berasal dari hikayat, babad, atau cerita tutur "
                      f"ditandai di layar dan di narasi. Ilustrasi dibuat dengan kode (tanpa AI), tanpa wajah tokoh.\n\n"
                      f"Suara latar: {'; '.join(story.get('sfx_kredit', []))}\n\n{' '.join(y.get('hashtags', []))}").strip()
    y["durasi"] = round(total, 1)
    return y


# ---------------------------------------------------------------- render


def stills(props, pf, slug, frames):
    """review stills (one per scene, or --frames) from ONE bundle via tools/remotion/stills.mjs"""
    sdir = CACHE / f"stills-{slug}"
    sdir.mkdir(parents=True, exist_ok=True)
    secs = [float(x) for x in frames.split(",")] if frames else [round(s["start"] + min(6.0, (s["end"] - s["start"]) * 0.6), 2) for s in props["scenes"]]
    subprocess.run(["node", "stills.mjs", "DokumenterWide", str(pf), str(sdir), *[str(x) for x in secs]], cwd=H.REMOTION, check=True)
    return sdir


def thumb(props, pf, slug, out):
    out.parent.mkdir(parents=True, exist_ok=True)
    H.remotion(["still", "DokumenterThumb", str(out), f"--props={pf}", "--image-format=png", "--log=error"], CACHE / "still.log", timeout=300, stall=240)
    try:
        from PIL import Image
        Image.open(out).convert("RGB").save(out, optimize=True)
    except Exception:
        pass
    print(f"[dok] thumbnail → {out}")
    return out



# ---------------------------------------------------------------- jobs: assets, the weekly series, split render, publish
DOK_SFX = ["0266.mp3", "1046.mp3", "2573.mp3"]  # BigSoundBank CC0 (sea, shore, harbour gulls); the rest comes with horor-assets
ASSET_TAG = "dok-assets"


def pack_assets():
    import tarfile
    import tempfile
    tmp = Path(tempfile.mkdtemp()) / "dok-assets.tar.gz"
    with tarfile.open(tmp, "w:gz") as tf:
        for f in DOK_SFX:
            tf.add(H.SFX / f, arcname=f"sfx/{f}")
    if gh("release", "view", ASSET_TAG).returncode != 0:
        gh("release", "create", ASSET_TAG, "--title", "Glitchplay Dokumenter: SFX", "--latest=false", "--notes",
           "Efek suara tambahan untuk tools/dokumenter.py: BigSoundBank (CC0) 0266 sea waves, 1046 small waves, 2573 gulls on the harbor.")
    r = gh("release", "upload", ASSET_TAG, str(tmp), "--clobber")
    print("[dok] assets upload", "ok" if r.returncode == 0 else r.stderr[-300:])


def fetch_assets():
    import tarfile
    import tempfile
    d = Path(tempfile.mkdtemp())
    subprocess.run(["gh", "release", "download", ASSET_TAG, "-R", H.REPO, "-p", "dok-assets.tar.gz", "-D", str(d)], check=True)
    with tarfile.open(d / "dok-assets.tar.gz") as tf:
        tf.extractall(H.SFX.parent, filter="data")
    print(f"[dok] SFX siap di {H.SFX}")


SERI = ROOT / "data" / "sirah" / "seri-walisongo.json"


def seri_now():
    """the Jejak Walisongo episode this week's jobs work on: airs within the next 8 days, not scheduled/aired yet, and
    its script was reviewed ("siap_suara": true in the story). Prints JSON for the workflow."""
    from datetime import datetime, timedelta, timezone
    wib = timezone(timedelta(hours=7))
    now = datetime.now(wib)
    out = {"file": "", "slug": "", "missing": 0, "video": False, "total": 0}
    for e in json.loads(SERI.read_text()).get("episode", []):
        f = ROOT / e["file"]
        t = datetime.fromisoformat(e["tayang"])
        if not f.exists() or e.get("status") in ("terjadwal", "tayang") or not (now - timedelta(hours=6) <= t <= now + timedelta(days=8)):
            continue
        st = json.loads(f.read_text())
        if not st.get("siap_suara"):
            continue
        n = len(st["suara"]["bagian"])
        remote_get(f.stem, [part_files(f.stem, k, False)[0].name for k in range(1, n + 1)])
        have = sum(1 for k in range(1, n + 1) if part_files(f.stem, k, False)[0].exists())
        out = {"file": e["file"], "slug": f.stem, "missing": n - have, "video": bool(st.get("video")), "total": n}
        break
    print(json.dumps(out))
    return out


def frame_range(total, k, n):
    frames = int(np.ceil(total * FPS))
    a = frames * (k - 1) // n
    b = frames * k // n - 1
    return a, b


def render_part(props, pf, slug, k, n, conc):
    a, b = frame_range(props["total"], k, n)
    out = OUT_DIR / f"{slug}-part{k}.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    H.remotion(["render", "DokumenterWide", str(out), f"--props={pf}", f"--frames={a}-{b}", "--muted", f"--concurrency={conc}", "--crf=20"],
               CACHE / f"render-part{k}.log", timeout=330 * 60)
    print(f"[dok] bagian render {k}/{n}: frame {a}-{b} → {out}")
    return out


def join_parts(props, slug, n, out):
    """parts (video only) → one MP4 with the mixed audio; the parts share every encoder setting, so concat copies"""
    lst = CACHE / f"{slug}-parts.txt"
    lst.write_text("".join(f"file '{OUT_DIR / f'{slug}-part{k}.mp4'}'\n" for k in range(1, n + 1)))
    audio = H.REMOTION / "public" / props["audio"]
    subprocess.run([H.FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst), "-i", str(audio),
                    "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(out)], check=True)
    print(f"[dok] digabung → {out}")
    return out


def publish(story_path, story, props, video, th, ytc):
    """release dok-<slug> ← the video; the thumbnail into the repo (video/sirah/); story + app index updated"""
    slug = Path(story_path).stem
    title = story.get("judul_layar") or story["judul"]
    url = H.release_upload(tag_of(slug), f"Glitchplay: {title}", video)
    rel_th = ROOT / "video" / "sirah" / f"{slug}-thumb.png"
    rel_th.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(th, rel_th)
    thumb_rel = str(rel_th.relative_to(ROOT))
    story.update(video=url, thumb_file=thumb_rel, video_durasi=props["total"], youtube=youtube(story, ytc, props["total"]))
    Path(story_path).write_text(json.dumps(story, ensure_ascii=False, indent=1))
    rel = str(Path(story_path).resolve().relative_to(ROOT))
    for f, key in ((ROOT / "data/sirah/panjang.json", "videos"), (SERI, "episode")):
        if not f.exists():
            continue
        d = json.loads(f.read_text())
        for v in d.get(key, []):
            if v.get("file") == rel:
                v.update(video=url, thumb=thumb_rel, status="siap", suara={"selesai": len(story["suara"]["bagian"]), "total": len(story["suara"]["bagian"])})
        f.write_text(json.dumps(d, ensure_ascii=False, indent=1))
    print(f"[dok] rilis: {url}\n[dok] thumbnail: {thumb_rel}")
    return url


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("story", nargs="?")
    ap.add_argument("--voice-batch", type=int, default=0, help="make at most N missing voice parts (Gemini), then stop")
    ap.add_argument("--status", action="store_true")
    ap.add_argument("--no-render", action="store_true")
    ap.add_argument("--stills", action="store_true")
    ap.add_argument("--frames")
    ap.add_argument("--thumb", action="store_true")
    ap.add_argument("--fake", action="store_true", help="silent dummy voice (no Gemini, no Whisper)")
    ap.add_argument("--out")
    ap.add_argument("--concurrency", type=int, default=0)
    ap.add_argument("--part", help="render only frames K/N (video only, for parallel runners), e.g. 2/3")
    ap.add_argument("--gabung", type=int, default=0, help="join N rendered parts + audio, thumbnail, publish")
    ap.add_argument("--publish", action="store_true", help="after a full render: release + thumbnail + story/app index")
    ap.add_argument("--seri-now", action="store_true", help="print the Jejak Walisongo episode this week's jobs work on")
    ap.add_argument("--pack-assets", action="store_true")
    ap.add_argument("--fetch-assets", action="store_true")
    a = ap.parse_args()
    if a.pack_assets:
        return pack_assets()
    if a.fetch_assets:
        return fetch_assets()
    if a.seri_now:
        seri_now()
        return 0
    sp = Path(a.story)
    story = json.loads(sp.read_text(encoding="utf-8"))
    slug = sp.stem
    lines = flatten(story)
    parts = parts_of(story, lines)
    if a.status:
        for n, idxs in enumerate(parts, 1):
            wav, meta, _ = part_files(slug, n, False)
            st = "ADA" if wav.exists() and wav.stat().st_size > 10000 else ("GAGAL (request terpakai)" if meta.exists() else "belum")
            print(f"  bagian {n}: bab {story['suara']['bagian'][n - 1]}, {len(part_text(lines, idxs).split())} kata → {st}")
        print(f"  request Gemini terpakai: {used_requests(slug, len(parts))}/{len(parts)}")
        return 0
    if a.voice_batch and fake(a):
        sys.exit("[dok] --voice-batch tidak bisa bersama --fake")
    wavs = voices(story, slug, lines, parts, a, a.voice_batch)
    have = sum(1 for w in wavs if w)
    if not fake(a):
        f = progress(sp, slug, have, len(parts))
        print(f"[dok] suara: {have}/{len(parts)} bagian ada (request Gemini run ini: {_RUN['n']})" + (f"; progres dicatat di {f.relative_to(ROOT)}" if f else ""))
    if a.voice_batch:
        missing = [n for n, w in enumerate(wavs, 1) if not w]
        print(f"[dok] selesai untuk hari ini. Bagian yang belum: {missing or 'tidak ada'}" + ("" if missing else " → siap: jalankan tanpa --voice-batch untuk render."))
        return 0
    if have < len(parts):
        missing = [n for n, w in enumerate(wavs, 1) if not w]
        sys.exit(f"[dok] suara belum lengkap (belum: bagian {missing}). Jalankan dulu --voice-batch N (N request Gemini).")
    props, pf, ytc = build(story, slug, a, wavs)
    if not fake(a):
        story["youtube"] = youtube(story, ytc, props["total"])
        sp.write_text(json.dumps(story, ensure_ascii=False, indent=1))
        print("[dok] youtube.deskripsi diperbarui dengan timestamp bab")
    if a.no_render:
        return 0
    if a.stills:
        print(f"[dok] stills → {stills(props, pf, slug, a.frames)}")
        return 0
    conc = a.concurrency or max(1, min(8, (os.cpu_count() or 4) - 2))
    if a.part:
        k, n = (int(x) for x in a.part.split("/"))
        render_part(props, pf, slug, k, n, conc)
        return 0
    th = thumb(props, pf, slug, OUT_DIR / f"{slug}-thumb.png")
    if a.thumb:
        return 0
    out = Path(a.out).resolve() if a.out else OUT_DIR / f"{slug}{'-fake' if fake(a) else ''}.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    if a.gabung:
        join_parts(props, slug, a.gabung, out)
    else:
        H.remotion(["render", "DokumenterWide", str(out), f"--props={pf}", f"--concurrency={conc}", "--crf=20"], CACHE / "render.log", timeout=600 * 60)
    print(f"[dok] video → {out}\n[dok] thumbnail → {th}")
    if (a.gabung or a.publish) and not fake(a):
        publish(sp, story, props, out, th, ytc)
    return 0


if __name__ == "__main__":
    sys.exit(main())
