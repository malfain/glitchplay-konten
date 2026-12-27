#!/usr/bin/env python3
"""Glitchplay Mistis: a 3D horror story video from a story file (Remotion Horor3D 9:16 / Horor3DWide 16:9).

  .venv/bin/python tools/horor_3d.py data/horor/<file>.json               # voice → timings → mix → render
  .venv/bin/python tools/horor_3d.py data/horor/<file>.json --stills      # one still per scene (or --frames 3,10.5)
  .venv/bin/python tools/horor_3d.py data/horor/<file>.json --tall        # long story: the 9:16 (TikTok) version
  .venv/bin/python tools/horor_3d.py data/horor/<file>.json --thumb       # hook thumbnail PNG (long: 1280x720)
  .venv/bin/python tools/horor_3d.py data/horor/<file>.json --tiktok      # Short: + the TikTok copy (+ FOLLOW outro)
  .venv/bin/python tools/horor_3d.py --date 2026-12-11                    # job: data/horor/<date>.json (daily Short)
  .venv/bin/python tools/horor_3d.py --episode                            # job: data/horor/episode-*.json (weekly long)
  .venv/bin/python tools/horor_3d.py --auto                               # job: Shorts yesterday..tomorrow + episodes
  .venv/bin/python tools/horor_3d.py --shorts                             # job: only the Shorts
  .venv/bin/python tools/horor_3d.py --episode --part suara|wide|tall|catat   # GitHub: the long story in parallel parts

Two kinds of story (ROUTINE_MISTIS.md): `"jenis": "short"` (daily, 9:16, 60–90 s, a 2-second hook card, fast pace,
ONE Gemini request) and `"jenis": "panjang"` (weekly, 5–6 min, 16:9 for YouTube + 9:16 for TikTok from the same
audio, TWO Gemini requests: the voice is split at the part marked `"pisah": true`, or at the part boundary closest to
half the words). Every wav is cached in ~/.glitchplay/horor/<slug>-p<n>.wav and, with GP_RELEASE=1, also kept in the
story's GitHub release (with a marker written BEFORE the request), so no later run ever asks Gemini again. A failed
request is never retried or replaced by another engine. GP_HOROR_NO_TTS=1 = never call Gemini (stop if a voice is
missing); GP_HOROR_FAKE_VOICE=1 = silent dummy voice with estimated word timings (layout tests: no Gemini, no Whisper).

Then faster-whisper word timings → each line's start/end (the scene changes exactly when its line starts; the beats
the writer put on lines fire on their key words) → pauses stretched → ambience + recorded sound effects ducked under
the voice → Remotion. The first story (Nina Bobo dari Kamar 7: no "versi", no "beat"/"param" on any line) keeps its
original hand-tuned beats (legacy_beats), so its output does not change.
"""
import argparse
import difflib
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import wave
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import render_video as rv  # noqa: E402  (gemini_tts, LAST_VOICE, FFMPEG)

ROOT = Path(__file__).resolve().parent.parent
REMOTION = ROOT / "tools" / "remotion"
DATA = ROOT / "data" / "horor"
CACHE = Path(os.environ.get("GP_HOROR_CACHE", str(Path.home() / ".glitchplay" / "horor")))
REPO = "malfain/glitchplay-konten"
WIB = timezone(timedelta(hours=7))
FFMPEG = rv.FFMPEG
SR = 48000
CLICK_AT = 3.4     # same as CLICK_AT in Horor3D.tsx
MODEL = os.environ.get("GP_HOROR_MODEL", "gemini-3.8-flash-tts")
_REQ = {"n": 0, "max": 2}

# pacing per kind of story. "panjang" = the values Nina Bobo was made with (do not change them).
MODES = {
    "panjang": dict(LEAD=2.2, GAP=0.95, PART_GAP=2.6, BLACK=1.5, END=6.2, TAIL=1.2, REQ=2, WHISPER_GAP=1.3),
    "short": dict(LEAD=0.35, GAP=0.42, PART_GAP=0.6, BLACK=0.9, END=5.0, TAIL=0.7, REQ=1, WHISPER_GAP=0.75),
}
# scene ids the writer may use → the composition's ids (the old names stay valid)
ALIAS = {"kos_malam": "kos_luar", "kos_siang": "kos_pagi", "teras_siang": "teras", "ibu_kos": "ibukos", "pintu": "pintu7",
         "jendela": "jendela7"}
SCENES = {"kos_luar", "kos_pagi", "teras", "teras_malam", "ibukos", "kamar", "kamar_gelap", "bawah_kasur", "dinding", "pintu7",
          "pintu_kamar", "lorong", "lorong_lari", "jendela7", "buaian", "kenangan", "dapur", "hitam",
          "rumah_tua", "jalan_desa", "kamar_mandi", "lorong_sekolah", "lorong_rs"}
CORRIDORS = ("lorong", "lorong_sekolah", "lorong_rs")
# sound character of each scene: siang = daytime bed, no drone; malam=False = no drone either; tegang = the drone
# swells; hujan = (outside|inside, gain) when it rains; kipas = the narrator's fan; neon = fluorescent tube buzz
META = {
    "kos_luar": dict(hujan=("luar", 1.0), hujan_default=True),
    "kos_pagi": dict(siang=True), "ibukos": dict(siang=True), "teras": dict(siang=True), "dapur": dict(siang=True),
    "teras_malam": dict(hujan=("dalam", 0.75), hujan_default=True),
    "jendela7": dict(hujan=("dalam", 0.45), hujan_default=True, tegang=True),
    "buaian": dict(tegang=True, hujan=("dalam", 0.6)),
    "kenangan": dict(malam=False), "hitam": dict(malam=False),
    "kamar": dict(kipas=True, hujan=("dalam", 0.4)), "dinding": dict(kipas=True, tegang=True),
    "pintu_kamar": dict(kipas=True, tegang=True, hujan=("dalam", 0.35)),
    "kamar_gelap": dict(kipas=True, tegang=True, hujan=("dalam", 0.4)), "bawah_kasur": dict(tegang=True, hujan=("dalam", 0.3)),
    "lorong": dict(neon=1.0, hujan=("dalam", 0.3)), "lorong_lari": dict(neon=0.7, hujan=("dalam", 0.3)),
    "pintu7": dict(hujan=("dalam", 0.4)),
    "rumah_tua": dict(tegang=True, hujan=("dalam", 0.55)), "jalan_desa": dict(hujan=("luar", 0.9)),
    "kamar_mandi": dict(tegang=True, hujan=("dalam", 0.3)),
    "lorong_sekolah": dict(neon=0.9, hujan=("dalam", 0.35)), "lorong_rs": dict(neon=1.0, hujan=("dalam", 0.25)),
}
ANGKA = {"satu": 1, "dua": 2, "tiga": 3, "empat": 4, "lima": 5, "enam": 6, "tujuh": 7, "delapan": 8, "sembilan": 9,
         "sepuluh": 10, "sebelas": 11, "duabelas": 12}


# ---------------------------------------------------------------- story → flat lines
def kind(story):
    return story.get("jenis") or ("short" if story.get("format") == "short" else "panjang")


def parts_of(story):
    return story["bagian"] if story.get("bagian") else [{"nama": story.get("judul", ""), "baris": story["baris"]}]


def norm_beats(b):
    if not b:
        return []
    return [{"jenis": x} if isinstance(x, str) else dict(x) for x in (b if isinstance(b, list) else [b])]


def flatten(story):
    lines = []
    for p, part in enumerate(parts_of(story)):
        for b in part["baris"]:
            sid = ALIAS.get(b["adegan"], b["adegan"])
            if sid not in SCENES:
                sys.exit(f"[horor] adegan tidak dikenal: {b['adegan']} (lihat ROUTINE_MISTIS.md)")
            lines.append({"part": p, "adegan": sid, "teks": b["teks"], "param": dict(b.get("param") or {}), "beats": norm_beats(b.get("beat"))})
    return lines


def is_legacy(story):
    """the hand-tuned first story (no versi, no beats/params on any line): keep its original beat rules"""
    return not story.get("versi") and kind(story) == "panjang" and not any(
        b.get("beat") or b.get("param") for part in parts_of(story) for b in part["baris"])


def chunks_of(story, lines):
    """1 voice chunk for a Short, 2 for a long story (split at the part with "pisah": true, else nearest half)"""
    nL = len(lines)
    if kind(story) == "short":
        return [list(range(nL))]
    parts = parts_of(story)
    split = next((p for p, x in enumerate(parts) if x.get("pisah")), None)
    if split is None and len(parts) > 1:
        words_n = [len(l["teks"].split()) for l in lines]
        half, best = sum(words_n) / 2, None
        for p in range(1, len(parts)):
            i = next(i for i, l in enumerate(lines) if l["part"] == p)
            d = abs(sum(words_n[:i]) - half)
            if best is None or d < best[0]:
                best = (d, p)
        split = best[1]
    if split is None:
        return [list(range(nL))]
    i = next(i for i, l in enumerate(lines) if l["part"] == split)
    return [list(range(0, i)), list(range(i, nL))]


# ---------------------------------------------------------------- voice (Gemini, one request per chunk, cached)
def release_tag(slug):
    return f"horor-{slug}"


def gh(*a):
    return subprocess.run(["gh", *a, "-R", REPO], capture_output=True, text=True)


def remote_get(slug, names):
    """GP_RELEASE: fetch cached voice files from the story's release (a later run never asks Gemini again)"""
    if not os.environ.get("GP_RELEASE"):
        return
    r = gh("release", "view", release_tag(slug), "--json", "assets")
    if r.returncode != 0:
        return
    have = {a["name"] for a in json.loads(r.stdout)["assets"]}
    for n in names:
        if f"voice-{n}" in have and not (CACHE / n).exists():
            gh("release", "download", release_tag(slug), "-p", f"voice-{n}", "-D", str(CACHE), "--clobber")
            if (CACHE / f"voice-{n}").exists():
                (CACHE / f"voice-{n}").rename(CACHE / n)


def remote_put(slug, path, title=""):
    if not os.environ.get("GP_RELEASE"):
        return
    tag = release_tag(slug)
    if gh("release", "view", tag).returncode != 0:
        gh("release", "create", tag, "--title", title or f"Glitchplay Mistis {slug}", "--notes", "Glitchplay Mistis (cerita fiksi), otomatis.", "--latest=false")
    tmp = path.with_name(f"voice-{path.name}")
    shutil.copy(path, tmp)
    gh("release", "upload", tag, str(tmp), "--clobber")
    tmp.unlink(missing_ok=True)


def fake_voice(wav, text):
    """GP_HOROR_FAKE_VOICE: silence as long as the text would take (≈2.7 words/s), for layout tests"""
    secs = len(text.split()) / 2.7 + text.count("\n\n") * 0.5 + 0.5
    with wave.open(str(wav), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(24000)
        f.writeframes(np.zeros(int(secs * 24000), np.int16).tobytes())


def voice_chunk(story, slug, n, text):
    CACHE.mkdir(parents=True, exist_ok=True)
    if os.environ.get("GP_HOROR_FAKE_VOICE"):
        wav = CACHE / f"{slug}-fake-p{n}.wav"
        fake_voice(wav, text)
        return wav, {"engine": "fake"}
    wav = CACHE / f"{slug}-p{n}.wav"
    meta = CACHE / f"{slug}-p{n}.voice.json"
    remote_get(slug, [wav.name, meta.name, f"{slug}-p{n}.words.json"])
    h = hashlib.sha1(text.encode()).hexdigest()[:12]
    if wav.exists() and wav.stat().st_size > 10000:
        info = json.loads(meta.read_text()) if meta.exists() else {}
        if info.get("teks") and info["teks"] != h:
            print(f"[horor] PERINGATAN: naskah bagian {n} berubah sejak suara dibuat; suara lama tetap dipakai (Gemini tidak diminta lagi).")
        print(f"[horor] suara bagian {n} dari cache: {wav.name} ({info.get('engine', '?')})")
        return wav, info
    if os.environ.get("GP_HOROR_NO_TTS"):
        sys.exit(f"[horor] {wav.name} tidak ada di cache dan GP_HOROR_NO_TTS aktif: berhenti tanpa memanggil Gemini.")
    if meta.exists() and json.loads(meta.read_text()).get("requests", 0) >= 1:
        sys.exit(f"[horor] request Gemini untuk {wav.name} sudah pernah dipakai dan gagal; berhenti (tidak minta lagi).")
    if _REQ["n"] >= _REQ["max"]:
        sys.exit("[horor] jatah request Gemini cerita ini habis; berhenti.")
    s = story["suara"]
    rv.CH.update(voice=s["voice"], style=s["style"], models=[MODEL])
    os.environ["GP_GEMINI_VOICE"] = s["voice"]  # gemini_tts lets this env override CH["voice"]
    import urllib.error, urllib.request
    real = urllib.request.urlopen
    mine = {"n": 0}

    def once(req, *a, **k):  # hard guard: ONE request per chunk, whatever gemini_tts's retry loop wants
        if "generativelanguage" in (getattr(req, "full_url", None) or str(req)):
            if mine["n"] >= 1 or _REQ["n"] >= _REQ["max"]:
                raise RuntimeError("horor: request Gemini tambahan diblok")
            mine["n"] += 1
            _REQ["n"] += 1
            meta.write_text(json.dumps({"requests": 1, "model": MODEL, "voice": s["voice"], "teks": h, "at": time.strftime("%F %T")}))
            remote_put(slug, meta, story.get("judul", ""))  # the marker survives a crashed job: never a second request
            try:
                return real(req, *a, **k)
            except urllib.error.HTTPError as e:
                if e.code == 429:  # quota used up: no audio was made, so this part may be asked again after the reset
                    mine["kuota"] = True
                raise
        return real(req, *a, **k)

    urllib.request.urlopen = once
    try:
        ok = rv.gemini_tts(text, wav)
    finally:
        urllib.request.urlopen = real
    info = {"requests": mine["n"], "model": MODEL, "voice": s["voice"], "teks": h, "engine": rv.LAST_VOICE.get("engine") if ok else None}
    meta.write_text(json.dumps(info))
    remote_put(slug, meta, story.get("judul", ""))
    if not ok and mine.get("kuota"):
        wav.unlink(missing_ok=True)
        info.update(requests=0, kuota_habis=True)
        meta.write_text(json.dumps(info))
        remote_put(slug, meta, story.get("judul", ""))
        sys.exit(f"[horor] kuota Gemini habis (429) di bagian {n}: tidak ada suara dibuat; coba lagi setelah reset 15:00 WIB.")
    if not ok:
        wav.unlink(missing_ok=True)
        sys.exit(f"[horor] Gemini TTS bagian {n} gagal ({mine['n']} request). Berhenti tanpa fallback.")
    remote_put(slug, wav, story.get("judul", ""))
    print(f"[horor] Gemini bagian {n}: {info['engine']} (1 request) → {wav.name}")
    return wav, info


def load(path, sr=SR):
    pcm = subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(pcm, np.float32).copy()


# ---------------------------------------------------------------- word timings (faster-whisper on a numpy array)
_W = {}
norm = lambda t: re.sub(r"[^0-9a-z]", "", t.lower())


def fake_words(wav, lines, idxs):
    """even spread of the script over the silent dummy voice"""
    dur = len(load(wav)) / SR
    toks = [(i, tok) for i in idxs for tok in lines[i]["teks"].split() if norm(tok)]
    step = (dur - 0.5 - 0.5 * (len(idxs) - 1)) / max(1, len(toks))
    out, t, prev = [], 0.25, None
    for i, w in toks:
        if prev is not None and i != prev:
            t += 0.5
        out.append({"line": i, "w": w, "s": round(t, 3), "e": round(t + step * 0.85, 3)})
        t += step
        prev = i
    return out


def words(wav, lines, idxs, cache, slug=None):
    if os.environ.get("GP_HOROR_FAKE_VOICE"):
        return fake_words(wav, lines, idxs)
    if cache.exists() and cache.stat().st_mtime > wav.stat().st_mtime:
        return json.loads(cache.read_text())
    if "m" not in _W:
        from faster_whisper import WhisperModel
        _W["m"] = WhisperModel("small", device="cpu", compute_type="int8")
    segs, _ = _W["m"].transcribe(load(wav, 16000), language="id", word_timestamps=True, vad_filter=False, beam_size=5)
    heard = [(w.word.strip(), w.start, w.end) for sg in segs for w in (sg.words or [])]
    script = [(i, tok) for i in idxs for tok in lines[i]["teks"].split() if norm(tok)]
    a = [norm(w) for _, w in script]
    h = [norm(w) for w, _, _ in heard]
    t_of = {}
    for x, y, n in difflib.SequenceMatcher(None, a, h, autojunk=False).get_matching_blocks():
        for k in range(n):
            t_of[x + k] = (heard[y + k][1], heard[y + k][2])
    print(f"[horor] whisper {wav.name}: {len(heard)} kata terdengar, {len(t_of)}/{len(a)} kata naskah cocok")
    if len(t_of) < 0.5 * len(a):
        sys.exit("[horor] whisper terlalu beda dengan naskah; cek audio")
    known = sorted(t_of)
    for k in range(len(a)):  # unmatched words: spread between matched neighbours
        if k in t_of:
            continue
        p = max((j for j in known if j < k), default=None)
        n = min((j for j in known if j > k), default=None)
        if p is not None and n is not None:
            t0, t1 = t_of[p][1], t_of[n][0]
            t_of[k] = (t0 + (t1 - t0) * (k - p) / (n - p), t0 + (t1 - t0) * (k - p + 1) / (n - p))
        elif p is not None:
            t_of[k] = (t_of[p][1], t_of[p][1] + 0.3)
        else:
            t_of[k] = (max(0, t_of[n][0] - 0.3), t_of[n][0])
    out = [{"line": i, "w": w, "s": round(t_of[k][0], 3), "e": round(t_of[k][1], 3)} for k, (i, w) in enumerate(script)]
    cache.write_text(json.dumps(out, ensure_ascii=False))
    if slug:
        remote_put(slug, cache)
    return out


def find(ws, line, pat, start=0):
    for k in range(start, len(ws)):
        if ws[k]["line"] == line and re.match(pat, norm(ws[k]["w"])):
            return k
    return None


# ---------------------------------------------------------------- beats the writer puts on lines (Shorts / "versi": 2)
# jenis → key-word patterns (prefix of the spoken word) tried in order when the beat has no "kata", and whether the
# beat fires at the END of that word. None = the start of the line.
DEFAULT_KATA = {
    "ketuk": [("kali", True), ("mengetuk|ketuk|diketuk|ketukan", True)],
    "gedor": [("gedor|menggedor|digedor", True)],
    "hp_getar": [("bergetar|getar|berdering|dering|nelpon|menelepon", False), ("hp", False)],
    "kaki_bawah_pintu": [("bayangan", False), ("kaki", False)],
    "bisik": [(None, False)],
    "potong": [(None, False)],
    "padam": [("padam", False), ("mati", False)],
    "lampu_mati": [("matiin|mematikan|kumatikan", False), ("padam|mati", False)],
    "kedip": [("berkedip|kedip|kelap", False)],
    "kunci": [("kunci|mengunci|kukunci", False)],
    "kaget": [("kebangun|terbangun|bangun|kaget", False)],
    "tutup_telinga": [("tutup|menutup", False)],
    "muncul": [("muncul|sosok|berdiri|bayangan|perempuan|rambut", False)],
    "kejut": [("muncul|sosok|wajah|mata", False)],
    "langkah": [("langkah|pelan", False)],
    "jantung": [(None, False)],
    "tangis": [("tangis|menangis|bayi", False)],
    "ayun": [("bergoyang|berayun|mengayun|goyang|ayun", False)],
    "nyala": [("menyala|nyala", False)],
    "bayangan": [("bayangan|siluet", False)],
    "gembok": [("dikunci|gembok|terkunci", False)],
    "dengar": [("dengar|mendengar|ingat", False)],
    "gemetar": [("gemetar|tangan", False)],
    "pucat": [("pucat", False)],
    "papan": [("disewakan|papan|iklan", False)],
    "jeda": [(None, True)],
    "mata": [("mata|bawah", False)],
    "tangan": [("tangan", False)],
    "cermin": [("cermin|kaca", False)],
}
STRETCH_AFTER = {"gedor": 1.4, "hp_getar": 0.9, "muncul": 0.45, "kejut": 0.5}


def beat_word(ws, i, b):
    """word index of beat b on line i (None = line start), and whether it fires at the word's end"""
    pats = [(re.escape(norm(b["kata"])), bool(b.get("akhir")))] if b.get("kata") else DEFAULT_KATA.get(b["jenis"], [(None, False)])
    for pat, end in pats:
        if pat is None:
            return None, end
        k = find(ws, i, pat)
        if k is not None:
            return k, end
    return None, False


def timeline(pcm, ws, lines, story, legacy):
    M = MODES[kind(story)]
    nL = len(lines)
    last = [max(k for k, w in enumerate(ws) if w["line"] == i) for i in range(nL)]
    first = [min(k for k, w in enumerate(ws) if w["line"] == i) for i in range(nL)]
    inserts = []  # (original time, extra seconds)

    def stretch(k_before, want):  # make the pause between word k_before and the next at least `want`
        if k_before < 0 or k_before + 1 >= len(ws):
            return
        gap = ws[k_before + 1]["s"] - ws[k_before]["e"]
        if gap < want:
            inserts.append(((ws[k_before]["e"] + ws[k_before + 1]["s"]) / 2, want - gap))

    beats = {}
    if legacy:
        for i in range(1, nL):
            new_part = lines[i]["part"] != lines[i - 1]["part"]
            want = M["PART_GAP"] if new_part else M["GAP"]
            if lines[i - 1]["adegan"] == "bawah_kasur":
                want = 0.25 + M["BLACK"] + 1.0   # whisper → cut → black → epilogue
            stretch(last[i - 1], want)
        for i, l in enumerate(lines):  # pauses inside lines, where something happens on screen
            if l["adegan"] == "bawah_kasur":
                k = find(ws, i, r"kok")
                if k:
                    stretch(k - 1, 1.3)
                    beats["kok"] = k
            if l["adegan"] == "pintu_kamar":
                k = find(ws, i, r"kali")
                if k:
                    stretch(k, 1.7)          # three knocks
                    beats["kali"] = k
            if l["adegan"] == "lorong":
                k = find(ws, i, r"bersamaan")
                if k:
                    stretch(k, 0.9)
            if l["adegan"] == "lorong_lari":
                k = find(ws, i, r"pintunya")
                if k:
                    stretch(k, 1.2)          # banging on the door
    else:
        want = {}   # word index → the pause wanted after it (one insert per gap, the largest wish wins)

        def wish(k, w):
            if k is not None and k >= 0:
                want[k] = max(want.get(k, 0), w)
        for i in range(1, nL):
            new_part = lines[i]["part"] != lines[i - 1]["part"]
            g = M["PART_GAP"] if new_part else M["GAP"]
            if any(b["jenis"] == "potong" for b in lines[i - 1]["beats"]):
                g = 0.25 + M["BLACK"] + 1.0
            wish(last[i - 1], g)
        for i, l in enumerate(lines):
            for b in l["beats"]:
                k, end = beat_word(ws, i, b)
                j = b["jenis"]
                if j == "bisik":
                    wish((k if k is not None else first[i]) - 1, M["WHISPER_GAP"])
                elif j == "ketuk" and k is not None:
                    wish(k, 0.46 + 0.62 * (int(b.get("kali", 3)) - 1))
                elif j == "jeda":
                    wish(k if k is not None else last[i], float(b.get("detik", 1.0)))
                elif j in STRETCH_AFTER and k is not None:
                    wish(k, float(b.get("detik", STRETCH_AFTER[j])))
        for k, w in sorted(want.items()):
            stretch(k, w)
    inserts.sort()
    lead = M["LEAD"]
    shift = lambda t: t + sum(x for p, x in inserts if p <= t) + lead
    parts, prev = [np.zeros(int(lead * SR), np.float32)], 0
    for p, x in inserts:
        c = int(p * SR)
        parts += [pcm[prev:c], np.zeros(int(x * SR), np.float32)]
        prev = c
    parts.append(pcm[prev:])
    out = np.concatenate(parts)
    nws = [{**w, "s": round(shift(w["s"]), 3), "e": round(shift(w["e"]), 3)} for w in ws]
    return out, nws, beats


# ---------------------------------------------------------------- ambience (all synthesized here, kept low)
RNG = np.random.default_rng(7)


def lp(x, a):
    """one-pole low-pass in the frequency domain (no scipy); smaller a = darker"""
    n = len(x)
    w = 2 * np.pi * np.fft.rfftfreq(n)
    return np.fft.irfft(np.fft.rfft(x) * (a / (1 - (1 - a) * np.exp(-1j * w))), n).astype(np.float32)


def noise(n):
    return RNG.standard_normal(n).astype(np.float32)


def env_ar(n, att, rel):
    t = np.arange(n) / SR
    return (np.minimum(1, t / max(att, 1e-4)) * np.exp(-t / rel)).astype(np.float32)


def place(buf, clip, t, g=1.0):
    i = int(t * SR)
    if i >= len(buf) or i + len(clip) <= 0:
        return
    j = min(len(buf), i + len(clip))
    buf[max(0, i):j] += g * clip[max(0, -i):j - i]


def mask(n, spans, fade=0.8):
    m = np.zeros(n, np.float32)
    for a, b, g in spans:
        i, j = int(a * SR), min(n, int(b * SR))
        m[i:j] = np.maximum(m[i:j], g)
    k = int(fade * SR)
    if k > 1:  # smooth edges with a cumulative-sum box filter (fast)
        c = np.concatenate([[0], np.cumsum(m, dtype=np.float64)])
        idx = np.arange(n)
        lo, hi = np.clip(idx - k // 2, 0, n), np.clip(idx + k // 2, 0, n)
        m = ((c[hi] - c[lo]) / np.maximum(1, hi - lo)).astype(np.float32)
    return m


# ---------------------------------------------------------------- recorded sound effects (CC0, ~/.glitchplay/assets/sfx)
SFX = Path(os.environ.get("GP_HOROR_SFX", str(Path.home() / ".glitchplay" / "assets" / "sfx")))
_SFX = {}
# event onsets measured in the recordings (seconds): single knocks, slipper steps, running footfalls, swing creaks
KNOCK_ONSETS = [0.13, 0.87, 1.50, 2.15]
STEP_ONSETS = [1.49, 2.92, 4.29, 5.74, 7.21, 8.52, 9.92, 11.31, 14.16]
RUN_ONSETS = [2.42, 2.82, 3.99, 4.75, 5.11, 5.53, 6.31, 7.10, 7.51, 8.29, 8.66, 9.07, 9.46, 11.85, 12.25, 12.65, 14.24, 15.02, 15.83, 17.0, 18.21, 18.99, 19.38, 19.79]
CREAK_ONSETS = [0.06, 1.35, 2.80, 4.14, 5.64, 6.89, 8.29, 9.60, 11.03, 13.73, 15.27, 17.77, 19.19]


def sfx(name):
    if name not in _SFX:
        x = load(SFX / name)
        _SFX[name] = (x / max(1e-6, np.abs(x).max())).astype(np.float32)
    return _SFX[name]


def cut(x, at, dur, pre=0.012, fade=0.06):
    i, j = max(0, int((at - pre) * SR)), min(len(x), int((at + dur) * SR))
    y = x[i:j].copy()
    f = min(len(y) // 2, int(fade * SR))
    if f > 0:
        y[-f:] *= np.linspace(1, 0, f, dtype=np.float32)
    k = min(len(y), int(0.003 * SR))
    if k > 0:
        y[:k] *= np.linspace(0, 1, k, dtype=np.float32)
    return y / max(1e-6, np.abs(y).max())


def loop_bed(x, n, xf=1.0):
    """tile a recording to n samples with equal-power crossfades"""
    k = int(xf * SR)
    out = np.zeros(n + len(x), np.float32)
    pos, step = 0, len(x) - k
    fade_in = np.sin(np.linspace(0, np.pi / 2, k, dtype=np.float32))
    fade_out = np.cos(np.linspace(0, np.pi / 2, k, dtype=np.float32))
    while pos < n:
        seg = x.copy()
        if pos > 0:
            seg[:k] *= fade_in
        seg[-k:] *= fade_out
        out[pos:pos + len(seg)] += seg
        pos += step
    out = out[:n]
    return out / max(1e-6, np.sqrt(np.mean(out ** 2)) * 6)   # RMS = 1/6


def barefoot(j):
    src = [("0179.wav", o) for o in STEP_ONSETS] + [("0373.wav", o) for o in (0.84, 1.54, 3.65, 4.40, 5.81)]
    name, o = src[(j * 5) % len(src)]
    x = cut(sfx(name), o, 0.5)
    n = int(len(x) / 0.78)   # 0.78× speed: heavier, softer
    x = np.interp(np.arange(n) * 0.78, np.arange(len(x)), x).astype(np.float32)
    x = lp(lp(x, 0.05), 0.08)
    a = int(0.035 * SR)
    x[:a] *= np.linspace(0, 1, a, dtype=np.float32) ** 2
    drag = lp(x[int(0.06 * SR):], 0.04) * np.exp(-np.arange(len(x) - int(0.06 * SR)) / (0.18 * SR)).astype(np.float32)
    y = mixdown(x, 1.0, np.concatenate([np.zeros(int(0.13 * SR), np.float32), drag]), 0.45)
    return y / max(1e-6, np.abs(y).max())


def phone_buzz(pulses=2, on=0.42, off=0.28):
    """a phone vibrating on a wooden nightstand, made from a real recording: the transformer hum (BigSoundBank 2119)
    sped up 1.8× to a vibration motor's pitch, gated into pulses, plus its own upper band as the wood rattle"""
    hum = sfx("2119.wav")[: int(1.6 * SR)]
    n = int(len(hum) / 1.8)
    hum = np.interp(np.arange(n) * 1.8, np.arange(len(hum)), hum).astype(np.float32)
    rattle = hum - lp(hum, 0.25)
    one = min(len(hum), int(on * SR))
    body = hum[:one] + 0.6 * rattle[:one]
    env = np.minimum(1, np.arange(one) / (0.012 * SR)) * np.minimum(1, (one - np.arange(one)) / (0.03 * SR))
    body = (body * env).astype(np.float32)
    out = np.zeros(int((on + off) * pulses * SR), np.float32)
    for p in range(pulses):
        place(out, body, p * (on + off))
    return out / max(1e-6, np.abs(out).max())


def mixdown(a, ga, b, gb):
    n = max(len(a), len(b))
    y = np.zeros(n, np.float32)
    y[:len(a)] += ga * a
    y[:len(b)] += gb * b
    return y


def reverb(x, wet=0.3, rt=0.4):
    """small room: convolution with a decaying noise tail (processing only; the source stays the recording)"""
    ln = int(rt * SR)
    ir = (np.random.default_rng(11).standard_normal(ln) * np.exp(-np.arange(ln) / (rt * SR / 6.9))).astype(np.float32)
    ir = lp(ir, 0.3)
    ir /= max(1e-6, np.sqrt(np.sum(ir ** 2)))
    m = len(x) + ln
    nfft = 1 << (m - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(ir, nfft), nfft)[:m].astype(np.float32)
    out = np.zeros(m, np.float32)
    out[:len(x)] += x
    return out + wet * y * (np.abs(x).max() / max(1e-6, np.abs(y).max()))


def mask_smooth(m, sec):
    k = max(1, int(sec * SR))
    c = np.concatenate([[0], np.cumsum(m, dtype=np.float64)])
    idx = np.arange(len(m))
    lo, hi = np.clip(idx - k // 2, 0, len(m)), np.clip(idx + k // 2, 0, len(m))
    return ((c[hi] - c[lo]) / np.maximum(1, hi - lo)).astype(np.float32)


def swing_amp(sw, t):
    """amplitude envelope of a swing, identical to swingAngle() in Horor3D.tsx"""
    if t < sw["t0"]:
        return 0.0
    a = sw["amp"] * min(1.0, max(0.0, (t - sw["t0"]) / max(0.01, sw["ramp"])))
    if t > sw["t1"]:
        a *= max(0.0, 1 - (t - sw["t1"]) / 1.5)
    return a


ANIM_META = REMOTION / "public" / "_render" / "horor" / "anims" / "meta.json"


def footfalls(clip, t0, t1):
    """scene times of every foot strike of a looping clip that starts (clip time 0) at t0, until t1"""
    meta = json.loads(ANIM_META.read_text())[clip]
    out, n = [], 0
    while t0 + n * meta["duration"] <= t1:
        for st in meta["steps"]:
            x = t0 + n * meta["duration"] + st["t"]
            if x <= t1 + 0.05:
                out.append(round(x, 3))
        n += 1
    return sorted(out)


def sub_hit(ln_s=2.6):
    ln = int(ln_s * SR)
    tt = np.arange(ln) / SR
    return (np.sin(2 * np.pi * (55 * np.exp(-tt * 1.2) + 28) * tt) * np.exp(-tt * 1.5) + lp(noise(ln), 0.05) * 3 * np.exp(-tt * 9)).astype(np.float32)


def ambience(total, scenes, B):
    global RNG
    RNG = np.random.default_rng(7)   # same noise for every story in one process (and the first story's exact mix)
    n = int(total * SR)
    t = np.arange(n, dtype=np.float32) / SR
    fl = lambda key: [s for s in scenes if s["amb"].get(key)]
    span = lambda ss: [(s["start"], s["end"], 1.0) for s in ss]
    amb = np.zeros(n, np.float32)
    # 1. low drone (night scenes only), slowly breathing; swells in the scariest scenes
    drone = np.sin(2 * np.pi * 43 * t) + 0.7 * np.sin(2 * np.pi * 43.6 * t) + 0.3 * np.sin(2 * np.pi * 64.5 * t)
    drone = drone * (0.6 + 0.4 * np.sin(2 * np.pi * 0.06 * t)) + lp(noise(n), 0.004) * 5
    night = 1 - mask(n, span([s for s in scenes if s["amb"].get("siang") or s["amb"].get("malam") is False]), 1.2)
    swell = 0.5 + 0.7 * mask(n, span(fl("tegang")), 2.0)
    amb += 0.035 * drone * night * swell
    # 2. rain: the real recording (BigSoundBank 1293, rain on a metal roof), loud outside, muffled indoors
    rain = loop_bed(sfx("1293.wav"), n)
    rain_in = lp(rain, 0.25)
    rm_out = mask(n, [(s["start"], s["end"], s["amb"]["hujan"][1]) for s in scenes if s["amb"].get("hujan") and s["amb"]["hujan"][0] == "luar"])
    rm_in = mask(n, [(s["start"], s["end"], s["amb"]["hujan"][1]) for s in scenes if s["amb"].get("hujan") and s["amb"]["hujan"][0] == "dalam"])
    amb += 0.11 * rain * rm_out + 0.13 * rain_in * rm_in
    # 3. the fan in the narrator's room (dies with the light)
    fan = lp(noise(n), 0.08) * (0.75 + 0.25 * np.sin(2 * np.pi * 0.35 * t)) + 0.15 * np.sin(2 * np.pi * 50 * t)
    fm = mask(n, [(s["start"], min(s["end"], s["amb"].get("kipas_sampai") or 1e9), 1.0) for s in fl("kipas")], 0.4)
    amb += 0.05 * fan * fm
    # 4. daytime bed: distant street hiss, passing motorbikes, birds
    day = mask(n, span(fl("siang")), 1.0)
    street = lp(noise(n), 0.02) * 2.5
    for s in scenes:
        if s["amb"].get("siang"):
            x = s["start"] + 1.5
            while x < s["end"] - 1:
                ln = int(3.5 * SR)
                tt = np.arange(ln) / SR
                moto = (np.sin(2 * np.pi * (95 + 25 * np.tanh((tt - 1.7) * 2) * -1) * tt) + 0.4 * lp(noise(ln), 0.1)) * np.hanning(ln)
                place(street, moto.astype(np.float32), x, 0.25)
                x += 7 + RNG.random() * 6
            for j in range(int((s["end"] - s["start"]) / 2.2)):
                at = s["start"] + 0.5 + j * 2.2 + RNG.random() * 1.2
                ln = int(0.1 * SR)
                tt = np.arange(ln) / SR
                f0 = 2800 + RNG.random() * 1500
                ch = (np.sin(2 * np.pi * (f0 + 700 * np.sin(tt * 70)) * tt) * np.hanning(ln)).astype(np.float32)
                place(street, ch, at, 0.12)
                place(street, ch, at + 0.14, 0.09)
    amb += 0.05 * street * day
    # 5. flashback: a soft music-box drone (slow bell notes, long decays)
    for s in scenes:
        if s["amb"].get("kenangan"):
            notes = [523.3, 659.3, 784.0, 659.3, 587.3, 523.3, 440.0, 392.0]
            x, j = s["start"] + 0.2, 0
            while x < s["end"]:
                ln = int(2.5 * SR)
                tt = np.arange(ln) / SR
                f = notes[j % len(notes)]
                bell = (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(2 * np.pi * f * 2.76 * tt) * np.exp(-tt * 4)) * np.exp(-tt * 1.4)
                place(amb, bell.astype(np.float32), x, 0.022)
                x += 0.9
                j += 1
            ln = int((s["end"] - s["start"]) * SR)
            tt = np.arange(ln) / SR
            pad = (np.sin(2 * np.pi * 261.6 * tt) + np.sin(2 * np.pi * 392 * tt) * 0.6) * np.minimum(1, tt / 1.5) * np.minimum(1, (tt[-1] - tt) / 1.0 + 1e-3)
            place(amb, (pad * 0.006).astype(np.float32), s["start"])
    # 6. fluorescent buzz (BigSoundBank 2119) in the corridor scenes, ducked while a tube flickers, gone after "padam";
    #    every flicker gets the real flickering-tube recording (2143)
    buzz = loop_bed(sfx("2119.wav"), n)
    gate = np.ones(n, np.float32)
    for f in B["flicks"]:
        gate[int(f["t"] * SR):int((f["t"] + f["d"]) * SR)] = 0.08
    for s in scenes:
        p = s["cue"].get("padam")
        if s["amb"].get("neon") and p and s["start"] <= p < s["end"]:
            gate[int(p * SR):int(s["end"] * SR)] = 0
    gate = mask_smooth(gate, 0.01)
    amb += 0.05 * buzz * mask(n, [(s["start"], s["end"], s["amb"]["neon"]) for s in fl("neon")], 0.3) * gate
    flick = sfx("2143.wav")
    for f in B["flicks"]:
        place(amb, flick, f["t"] - 0.01, 0.16)
    for key, g in (("padam", 0.4), ("matiin", 0.22)):
        for x in B.get(f"{key}_all") or ([B[key]] if B.get(key) else []):
            place(amb, flick[: int(0.25 * SR)], x - 0.01, g)
    # 7. soft barefoot steps (her walk), the last one exactly on the stop word. Made from the gentlest recorded steps
    #    (0179/0373): slowed down, heavily low-passed, attack softened so no slipper slap is left, each with a faint
    #    drag of the sole after it; far apart and quiet, a little louder as she nears
    for j, at in enumerate(B.get("walk_steps", [])):
        k = j / max(1, len(B["walk_steps"]) - 1)
        place(amb, barefoot(j), at - 0.03, 0.1 + 0.2 * k)
    # the dead tubes stutter on whenever she is glimpsed
    for g in B.get("glimpses", []):
        place(amb, flick, g["t"] - 0.01, 0.1)
    # 8. knocks: real knuckle knocks (0015) with a little room; pounding on a door layers heavy wood hits (OpenGameArt
    #    CC0) with the door-knocker recording (0374), one per fist hit of the knock clip
    for j, k in enumerate(B["knocks"]):
        place(amb, reverb(cut(sfx("0015.wav"), KNOCK_ONSETS[j % len(KNOCK_ONSETS)], 0.45), 0.3, 0.4), k - 0.015, 0.75)
    heavy = [sfx(f"oga/{x}") for x in ("wood_hit_07.ogg", "wood_hit_08.ogg", "wood_hit_09.ogg", "wood_slam_03.ogg")]
    knocker = [cut(sfx("0374.wav"), o, 0.3) for o in (0.02, 0.33, 0.64)]
    for j, k in enumerate(B["bangs"]):
        hit = mixdown(heavy[j % len(heavy)], 0.8, knocker[j % len(knocker)], 0.45)
        place(amb, reverb(hit, 0.35, 0.5), k - 0.01, 0.9)
    # running (BigSoundBank 1319, running on concrete): one recorded footfall per foot strike of the run clip
    runs = [cut(sfx("1319.wav"), o, 0.32) for o in RUN_ONSETS]
    for j, at in enumerate(B.get("run_steps", [])):
        place(amb, runs[j % len(runs)], at - 0.02, 0.55)
    for x in B.get("kunci_all") or ([B["kunci"]] if B.get("kunci") else []):
        place(amb, sfx("oga/lock_open_01.ogg"), x - 0.02, 0.55)
    # 9. cradle / sling: the real creaking swing (BigSoundBank 1094), one creak on every turn-around of the swing the
    #    picture shows (same formula as swingAngle in Horor3D.tsx), louder with the amplitude; through a window it is
    #    faint and muffled
    creaks = [cut(sfx("1094.wav"), o, 0.85) for o in CREAK_ONSETS]
    j = 0
    for sw in B["swings"]:
        x = sw["t0"] + sw["p"] / 4
        while x < sw["t1"] + 1.5:
            a = swing_amp(sw, x) / sw["amp"]
            if a > 0.12:
                c = creaks[j % len(creaks)]
                j += 1
                if sw["id"] == "jendela7":
                    c = lp(c, 0.15)
                place(amb, c, x - 0.08, sw["g"] * a)
            x += sw["p"] / 2
    # a baby crying, very faint and far away (0881)
    for d0, d1 in B.get("cry", []):
        cry = lp(sfx("0881.wav")[int(20 * SR): int((20 + max(1.0, d1 - d0)) * SR)], 0.06)
        ramp = np.minimum(np.arange(len(cry)), len(cry) - np.arange(len(cry))) / (0.8 * SR)
        cry = cry * np.minimum(1, ramp).astype(np.float32)
        place(amb, reverb(cry, 0.5, 0.8), d0, 0.035)
    # 10. heartbeat, faster and louder towards the whisper
    if B.get("heart"):
        a, b = B["heart"]
        lub = np.sin(2 * np.pi * 52 * np.arange(int(0.16 * SR)) / SR).astype(np.float32) * env_ar(int(0.16 * SR), 0.004, 0.05)
        x = a
        while x < b:
            k = (x - a) / max(1, b - a)
            place(amb, lub, x, 0.08 + 0.4 * k ** 1.5)
            place(amb, lub, x + 0.2, 0.05 + 0.28 * k ** 1.5)
            x += 60 / (56 + 54 * k ** 1.3)
    # 11. silence for the whisper, sub-bass hit on the cut, black, then the epilogue / outro
    if B.get("hush") is not None:
        # no epilogue (epi None, e.g. a long story that ends on the cut): stay silent until the story's end
        q1t = B["epi"] if B.get("epi") is not None else (B.get("end") if B.get("end") is not None else n / SR)
        q0, q1 = int(B["hush"] * SR), min(n, int(q1t * SR))
        ramp = int(0.4 * SR)
        quiet = np.ones(n, np.float32)
        quiet[max(0, q0 - ramp):q0] = np.linspace(1, 0, q0 - max(0, q0 - ramp))
        quiet[q0:q1] = 0
        amb *= quiet
    if B.get("cut") is not None:
        place(amb, sub_hit(), B["cut"], 0.9)
    e0 = B["end"]
    ln = int((total - e0) * SR)
    tt = np.arange(ln) / SR
    pad = (np.sin(2 * np.pi * 43 * tt) + 0.5 * np.sin(2 * np.pi * 65 * tt)) * np.minimum(1, tt / 1.2) * np.minimum(1, (tt[-1] - tt) / 0.8 + 1e-3)
    place(amb, pad.astype(np.float32), e0, 0.12)
    # the outro's button click: a soft, short click (two tiny filtered ticks), no voice
    ln = int(0.05 * SR)
    tick = lp(noise(ln), 0.35) * env_ar(ln, 0.0005, 0.004)
    place(amb, tick, e0 + CLICK_AT, 0.35)
    place(amb, lp(tick, 0.2), e0 + CLICK_AT + 0.07, 0.22)
    # ---- the beat library's extra layers (after everything above, so the first story's mix is untouched)
    for at in B.get("getar", []):   # a phone vibrating on the nightstand
        place(amb, phone_buzz(), at, 0.3)
    for g in B.get("muncul", []):   # she is there: the lights stutter, a low pressure swell
        place(amb, flick, g["t"] - 0.01, 0.14)
        ln = int(1.6 * SR)
        tt = np.arange(ln) / SR
        place(amb, (np.sin(2 * np.pi * 38 * tt) * np.sin(np.pi * tt / 1.6)).astype(np.float32), g["t"] - 0.1, 0.18)
    for at in B.get("kejut", []):
        place(amb, sub_hit(1.6), at, 0.7)
    if B.get("hook_hit") is not None:
        place(amb, sub_hit(1.4), B["hook_hit"], 0.45)
    return amb


def mix(voice_pcm, amb, out_mp3):
    n = len(amb)
    v = np.zeros(n, np.float32)
    v[: min(n, len(voice_pcm))] = voice_pcm[:n]
    v *= 0.8 / max(1e-6, np.abs(v).max())
    w = int(0.05 * SR)
    c = np.concatenate([[0], np.cumsum(v.astype(np.float64) ** 2)])
    idx = np.arange(n)
    env = np.sqrt((c[np.clip(idx + w, 0, n)] - c[np.clip(idx - w, 0, n)]) / (2 * w))
    w2 = int(0.3 * SR)
    c2 = np.concatenate([[0], np.cumsum(env)])
    env = (c2[np.clip(idx + w2, 0, n)] - c2[np.clip(idx - w2, 0, n)]) / (2 * w2)
    loud = env[env > 1e-4]
    env = np.clip(env / (np.percentile(loud, 90) if loud.size else 1.0), 0, 1)
    a = (amb * (1 - 0.6 * env)).astype(np.float32)
    d = int(0.012 * SR)  # a little width on the ambience only
    st = np.stack([v + a, v + np.concatenate([np.zeros(d, np.float32), a[:-d]])], 1)
    st = np.tanh(st * 1.1) / np.tanh(1.1)
    st *= 0.95 / max(1e-6, np.abs(st).max())
    tmpw = out_mp3.with_suffix(".wav")
    with wave.open(str(tmpw), "wb") as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes((st.clip(-1, 1) * 32767).astype(np.int16).tobytes())
    subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(tmpw), "-b:a", "192k", str(out_mp3)], check=True)
    tmpw.unlink()


def grain(path):
    if path.exists():
        return
    from PIL import Image
    g = (np.random.default_rng(1).standard_normal((1024, 1024)) * 40 + 128).clip(0, 255).astype(np.uint8)
    Image.fromarray(g, "L").save(path)


# ---------------------------------------------------------------- scenes, cues, params
# the cues each old scene reacted to, matched the way the composition used to (a substring of the spoken word, first
# match in the scene's lines) — only for the first story
LEGACY_CUES = {
    "kamar": {"kaget": "kebangun", "tutup_telinga": "tutup"}, "kamar_gelap": {"lampu_mati": "matiin", "kunci": "kunci"},
    "bawah_kasur": {"mata": "bawah", "tangan": "kasurku"}, "pintu7": {"gembok": "dikunci"}, "lorong": {"dekat": "dekat|mendekat", "padam": "padam"},
    "lorong_lari": {"redup": "shift"}, "pintu_kamar": {"dengar": "ingat"}, "jendela7": {"nyala": "menyala", "bayangan": "bayangan"},
    "buaian": {"lihat": "apa", "pagi": "paginya"}, "ibukos": {"pucat": "pucat", "gugup": "berhenti"}, "teras": {"fokus": "bayu"},
    "dapur": {"gemetar": "tangannya"}, "kos_pagi": {"papan": "disewakan"},
}


def jam_of(text):
    """'jam tiga lewat' → (3, 6); 'jam dua kurang lima' → (1, 55); 'jam 2' → (2, 7); none → None"""
    m = re.search(r"jam (dua belas|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|\d{1,2})( (?:kurang|lewat))?", text.lower())
    if not m:
        return None
    w = m[1].replace(" ", "")
    h = int(w) if w.isdigit() else ANGKA[w]
    if m[2] and "kurang" in m[2]:
        return ((h - 1) % 12 or 12, 55)
    return (h % 12 or 12, 6 if m[2] else 7)


def scene_params(s, lines, story, legacy, rains):
    """the full parameter set of a scene (the composition reads these, never the story text)"""
    p = {}
    for i in s["lines"]:
        p.update(lines[i]["param"])
    sid, k = s["id"], s["k"]
    text = " ".join(lines[i]["teks"] for i in s["lines"])
    if legacy:
        if sid == "kamar":
            p.update(mode="begadang" if k == 3 else "tidur", jam=[1, 55] if k == 3 else [2, 7] if k == 0 else [2, 12])
        if sid in ("kamar_gelap", "bawah_kasur"):
            p["jam"] = [2, 14]
        if sid == "buaian":
            p["kenangan"] = k == 0
        if sid == "pintu7":
            p.update(nomor="7", gembok=True, bunga=bool(re.search(r"melati", text, re.I)))
        if sid == "lorong":
            p["nomor_ujung"] = "7"
        if sid == "kos_pagi":
            p["papan"] = "DISEWAKAN|KAMAR 6|Rp300rb/bln · termasuk listrik"
        if sid == "kamar_gelap":
            p["lampu"] = True
        if sid == "jendela7":
            p["ayun"] = True
        if sid == "pintu_kamar":
            p["kaki"] = "selalu"
        return p
    if sid in ("kamar", "kamar_gelap", "bawah_kasur"):
        if sid == "kamar":
            p.setdefault("mode", "tidur")
        if "jam" not in p:
            j = jam_of(text) or story.get("_jam")
            p["jam"] = list(j) if j else [2, 12]
        story["_jam"] = (p["jam"][0], p["jam"][1] + 4)   # later rooms: the clock moves on a little
    if sid == "kamar_gelap":
        p.setdefault("lampu", False)
    if sid == "buaian":
        p.setdefault("kenangan", False)
    if sid == "pintu7":
        p.setdefault("nomor", "")
        p.setdefault("gembok", False)
        p.setdefault("bunga", False)
    if sid in CORRIDORS:
        p.setdefault("nomor_ujung", "")
    if sid == "jendela7":
        p.setdefault("ayun", False)
    if sid == "pintu_kamar":
        p.setdefault("kaki", "ketuk")   # the shadow of two feet under the door appears with the knock / kaki beat
    if "hujan" not in p and rains:
        p["hujan"] = True
    return p


def amb_of(s, legacy):
    m = META.get(s["id"], {})
    p = s["param"]
    a = {k: m[k] for k in ("siang", "tegang", "kipas", "neon") if m.get(k)}
    if m.get("malam") is False:
        a["malam"] = False
    if legacy:
        if s["id"] == "buaian":
            if p.get("kenangan"):
                a.update(kenangan=True, hujan=("dalam", 0.6))
        elif m.get("hujan_default"):
            a["hujan"] = m["hujan"]
        if s["id"] == "kenangan":
            a["kenangan"] = True
        if s["id"] == "kamar_gelap":
            a["kipas_sampai"] = s["cue"].get("lampu_mati")
        return a
    if s["id"] == "kenangan" or p.get("kenangan"):
        a["kenangan"] = True
        a["malam"] = False
    if p.get("hujan", m.get("hujan_default", False)) and not a.get("siang"):
        a["hujan"] = m.get("hujan") or ("dalam", 0.4)
    if s["id"] == "kamar_gelap":
        lm = s["cue"].get("lampu_mati")
        a["kipas_sampai"] = lm if lm else (None if p.get("lampu") else s["start"] + 0.001)
    return a


def make_scenes(lines, starts, cut_at, cut_line, end0):
    scenes, count = [], {}
    for i, l in enumerate(lines):
        new_after_cut = cut_line is not None and i == cut_line + 1
        if scenes and scenes[-1]["id"] == l["adegan"] and not new_after_cut:
            scenes[-1]["lines"].append(i)
            continue
        if new_after_cut:
            scenes[-1]["end"] = cut_at
            scenes.append({"id": "hitam", "start": cut_at, "end": starts[i], "lines": [], "k": 0, "part": l["part"]})
        k = count.get(l["adegan"], 0)
        count[l["adegan"]] = k + 1
        if scenes and scenes[-1]["id"] != "hitam":
            scenes[-1]["end"] = starts[i]
        scenes.append({"id": l["adegan"], "start": 0.0 if i == 0 else starts[i], "end": 0, "lines": [i], "k": k, "part": l["part"]})
    if cut_line is not None and cut_line == len(lines) - 1:   # the twist is the last line: cut → black → outro
        scenes[-1]["end"] = cut_at
        scenes.append({"id": "hitam", "start": cut_at, "end": end0, "lines": [], "k": 0, "part": lines[-1]["part"]})
    else:
        scenes[-1]["end"] = end0
    for s in scenes:
        s["start"], s["end"] = round(s["start"], 3), round(s["end"], 3)
    return scenes


def legacy_beats(lines, ws, wb, scenes, starts, ends, cut, whisper, epi, end0):
    """the original hand-tuned beats of "Nina Bobo dari Kamar 7" (unchanged)"""
    def kw(sc_id, pat, k=None, end=False):
        for s in scenes:
            if s["id"] == sc_id and (k is None or s["k"] == k):
                for i in s["lines"]:
                    j = find(ws, i, pat)
                    if j is not None:
                        return ws[j]["e" if end else "s"]
        return None

    B = {"flicks": [], "knocks": [], "bangs": [], "swings": [], "glitches": []}
    rng = np.random.default_rng(3)
    for s in scenes:  # corridor flicker from "berkedip" to the end of that scene
        if s["id"] == "lorong":
            kd = next((ws[j]["s"] for i in s["lines"] for j in [find(ws, i, r"berkedip")] if j is not None), None)
            if kd:
                x = kd
                while x < s["end"] - 0.3:
                    d = float(rng.uniform(0.05, 0.16))
                    B["flicks"].append({"t": round(x, 3), "d": round(d, 3)})
                    x += d + float(rng.choice([0.1, 0.2, 0.5, 1.0, 1.6]))
    B["padam"] = kw("lorong", r"padam")
    kali = kw("pintu_kamar", r"kali", end=True)
    if kali:
        B["knocks"] = [round(kali + 0.3 + 0.62 * j, 3) for j in range(3)]
    nak = kw("pintu_kamar", r"nak")
    if nak:
        B["glitches"].append({"t": round(nak - 0.1, 3), "d": 0.35})
    w0, w1 = kw("lorong", r"pelan"), kw("lorong", r"berhenti")
    if w0 and w1:
        B["walk"] = {"t0": round(w0, 3), "t1": round(w1, 3)}
        n = max(2, int((w1 - w0 - 0.3) / 1.2) + 1)
        jit = np.random.default_rng(5).uniform(-0.09, 0.09, n)
        B["walk_steps"] = sorted(round(w1 - 0.02 - j * 1.2 + (jit[j] if j else 0), 3) for j in range(n))
        B["glimpses"] = [{"t": round(w0 + 0.5 + i * (w1 - w0 - 0.5) / 3, 3), "d": [0.17, 0.17, 0.22, 0.55][i], "z": [-13.4, -11.0, -8.7, -6.6][i]} for i in range(4)]
    ged = kw("lorong_lari", r"gedor")
    pin = kw("lorong_lari", r"pintunya", end=True)
    if ged:
        r0 = next(s["start"] for s in scenes if s["id"] == "lorong_lari")
        B["run"] = {"t0": round(r0, 3), "t1": round(ged - 0.6, 3)}
        B["run_steps"] = footfalls("m_run_neutral", r0, ged - 0.6)
        hits = json.loads(ANIM_META.read_text())["m_knock_door"]["hits"]
        hits = [h for i, h in enumerate(hits) if i == 0 or h - hits[i - 1] > 0.05]
        B["pound"] = [round(ged + 0.1, 3)] + ([round(pin + 0.15, 3)] if pin and pin + 0.15 > ged + 0.1 + (hits[-1] - hits[0]) + 0.8 else [])
        for gi, p0 in enumerate(B["pound"]):
            stop = B["pound"][gi + 1] - 0.6 if gi + 1 < len(B["pound"]) else 1e9
            B["bangs"] += [round(p0 + h - hits[0], 3) for h in hits if p0 + h - hits[0] < stop]
    B["kunci"] = kw("kamar_gelap", r"kunci")
    B["matiin"] = kw("kamar_gelap", r"matiin")

    def scene_of(i, k=0):
        return next((s for s in scenes if s["id"] == i and s["k"] == k), None)
    sk = scene_of("kenangan")
    if sk:
        last = max(s["end"] for s in scenes if s["id"] == "kenangan")
        B["swings"].append({"id": "kenangan", "k": 0, "t0": sk["start"], "t1": last, "p": 2.6, "amp": 0.1, "ramp": 0.5, "g": 0.3})
    b0 = scene_of("buaian", 0)
    if b0:
        B["swings"].append({"id": "buaian", "k": 0, "t0": b0["start"], "t1": kw("buaian", r"sunyi", k=0) or b0["end"], "p": 2.6, "amp": 0.06, "ramp": 0.5, "g": 0.22})
        B["cry"] = [(b0["start"] + 0.5, kw("buaian", r"tolong", k=0, end=True) or (b0["start"] + 6))]
    b1 = scene_of("buaian", 1)
    if b1:
        g = kw("buaian", r"bergoyang", k=1) or b1["start"]
        B["swings"].append({"id": "buaian", "k": 1, "t0": g, "t1": b1["end"], "p": 2.6, "amp": 0.2, "ramp": 2.5, "g": 0.5})
    j7 = scene_of("jendela7")
    if j7:
        g = kw("jendela7", r"bayangan") or j7["start"]
        B["swings"].append({"id": "jendela7", "k": 0, "t0": g, "t1": j7["end"], "p": 2.6, "amp": 0.22, "ramp": 1.5, "g": 0.12})
    if B["padam"]:
        B["glitches"].append({"t": round(B["padam"], 3), "d": 0.25})
    B["glitches"].append({"t": round(whisper - 0.05, 3), "d": 0.3})
    B["glitches"].append({"t": round(cut - 0.3, 3), "d": 0.3})
    p5 = next((s["start"] for s in scenes if s["part"] == 4), None)
    if p5:
        B["heart"] = (p5 + 1.0, whisper - 0.4)
    B.update(hush=whisper - 0.25, cut=cut, epi=epi, end=end0)
    for s in scenes:   # the composition's cues: the first spoken word in the scene that matched its old keyword
        s["cue"] = {}
        for name, pat in LEGACY_CUES.get(s["id"], {}).items():
            for i in s["lines"]:
                hit = next((w["s"] for w in ws if w["line"] == i and re.search(pat, norm(w["w"]))), None)
                if hit is not None:
                    s["cue"][name] = hit
                    break
        if s["id"] == "bawah_kasur":
            s["cue"]["bisik"] = whisper
    return B


def v2_beats(story, lines, ws, scenes, starts, ends, cut, whisper, epi, end0):
    """beats from the writer's "beat" entries on each line (ROUTINE_MISTIS.md)"""
    B = {"flicks": [], "knocks": [], "bangs": [], "swings": [], "glitches": [], "muncul": [], "getar": [], "kejut": [], "cry": [],
         "padam_all": [], "kunci_all": [], "matiin_all": [], "pound": []}
    rng = np.random.default_rng(3)
    scene_at = {i: s for s in scenes for i in s["lines"]}
    for s in scenes:
        s["cue"] = {}
    hits = json.loads(ANIM_META.read_text())["m_knock_door"]["hits"]
    hits = [h for i, h in enumerate(hits) if i == 0 or h - hits[i - 1] > 0.05]
    for i, l in enumerate(lines):
        s = scene_at[i]
        for b in l["beats"]:
            j = b["jenis"]
            k, end = beat_word(ws, i, b)
            t = round(ws[k]["e" if end else "s"] if k is not None else starts[i], 3)
            s["cue"].setdefault(j, t)
            if j == "ketuk":
                B["knocks"] += [round(t + 0.3 + 0.62 * x, 3) for x in range(int(b.get("kali", 3)))]
            elif j == "gedor":
                if s["id"] == "lorong_lari" and not B.get("run"):
                    B["run"] = {"t0": s["start"], "t1": round(t - 0.6, 3)}
                    B["run_steps"] = footfalls("m_run_neutral", s["start"], t - 0.6)
                p0 = round(t + 0.1, 3)
                B["pound"].append(p0)
                B["bangs"] += [round(p0 + h - hits[0], 3) for h in hits]
            elif j == "hp_getar":
                B["getar"] += [t, round(t + 1.5, 3)]
            elif j == "kedip":
                x = t
                while x < s["end"] - 0.3:
                    d = float(rng.uniform(0.05, 0.16))
                    B["flicks"].append({"t": round(x, 3), "d": round(d, 3)})
                    x += d + float(rng.choice([0.1, 0.2, 0.5, 1.0, 1.6]))
            elif j == "padam":
                B["padam_all"].append(t)
                B["glitches"].append({"t": t, "d": 0.25})
            elif j == "lampu_mati":
                B["matiin_all"].append(t)
            elif j == "kunci":
                B["kunci_all"].append(t)
            elif j == "langkah":
                kk = find(ws, i, re.escape(norm(b["sampai"]))) if b.get("sampai") else find(ws, i, r"berhenti")
                w0, w1 = t, (ws[kk]["s"] if kk is not None else ends[i])
                w1 = max(w1, w0 + 1.2)
                B["walk"] = {"t0": round(w0, 3), "t1": round(w1, 3)}
                n = max(2, int((w1 - w0 - 0.3) / 1.2) + 1)
                jit = np.random.default_rng(5).uniform(-0.09, 0.09, n)
                B["walk_steps"] = sorted(round(w1 - 0.02 - x * 1.2 + (jit[x] if x else 0), 3) for x in range(n))
                if s["id"] in CORRIDORS:   # in a corridor she is only glimpsed in the dark, a little closer each time
                    B["glimpses"] = [{"t": round(w0 + 0.5 + x * (w1 - w0 - 0.5) / 3, 3), "d": [0.17, 0.17, 0.22, 0.55][x], "z": [-13.4, -11.0, -8.7, -6.6][x]} for x in range(4)]
                    s["cue"].setdefault("padam", round(w0 - 0.05, 3))
            elif j == "muncul":
                B["muncul"].append({"t": t, "d": float(b.get("detik", 0.6)), "sc": s["id"]})
            elif j == "kejut":
                B["kejut"].append(t)
                B["glitches"].append({"t": t, "d": 0.3})
                B["muncul"].append({"t": t, "d": float(b.get("detik", 0.5)), "sc": s["id"], "dekat": True})
            elif j == "jantung":
                B["heart"] = (t + 0.6, None)
            elif j == "tangis":
                kk = find(ws, i, re.escape(norm(b["sampai"]))) if b.get("sampai") else None
                B["cry"].append((t, ws[kk]["e"] if kk is not None else ends[i]))
    # swings: buaian (from its "ayun" cue), a window with "ayun" (from "bayangan"), the flashback cradle
    for s in scenes:
        if s["id"] == "buaian":
            if s["param"].get("kenangan"):
                B["swings"].append({"id": "buaian", "k": s["k"], "t0": s["start"], "t1": s["end"], "p": 2.6, "amp": 0.06, "ramp": 0.5, "g": 0.22})
            else:
                B["swings"].append({"id": "buaian", "k": s["k"], "t0": s["cue"].get("ayun", s["start"]), "t1": s["end"], "p": 2.6, "amp": 0.2, "ramp": 2.5, "g": 0.5})
        if s["id"] == "jendela7" and s["param"].get("ayun"):
            B["swings"].append({"id": "jendela7", "k": s["k"], "t0": s["cue"].get("bayangan", s["start"]), "t1": s["end"], "p": 2.6, "amp": 0.22, "ramp": 1.5, "g": 0.12})
    ks = [s for s in scenes if s["id"] == "kenangan"]
    if ks:
        B["swings"].append({"id": "kenangan", "k": 0, "t0": ks[0]["start"], "t1": max(s["end"] for s in ks), "p": 2.6, "amp": 0.1, "ramp": 0.5, "g": 0.3})
    if whisper is not None:
        B["glitches"].append({"t": round(whisper - 0.05, 3), "d": 0.3})
        for s in scenes:
            if s["start"] <= whisper < s["end"]:
                s["cue"]["bisik"] = whisper
    if cut is not None:
        B["glitches"].append({"t": round(cut - 0.3, 3), "d": 0.3})
    if B.get("heart"):
        B["heart"] = (B["heart"][0], (whisper if whisper is not None else cut if cut is not None else end0) - 0.4)
    B["padam"] = B["padam_all"][0] if B["padam_all"] else None
    B["kunci"] = B["kunci_all"][0] if B["kunci_all"] else None
    B["matiin"] = B["matiin_all"][0] if B["matiin_all"] else None
    for s in scenes:
        for key, xs in (("padam", B["padam_all"]), ("lampu_mati", B["matiin_all"])):
            for x in xs:
                if s["start"] <= x < s["end"]:
                    s["cue"].setdefault(key, x)
    hush = whisper - 0.25 if whisper is not None else (cut - 0.2 if cut is not None else None)
    B.update(hush=hush, cut=cut, epi=epi, end=end0)
    if kind(story) == "short":   # the hook: a glitch and a low hit on the very first frame
        B["glitches"].append({"t": 0.0, "d": 0.22})
        B["hook_hit"] = 0.0
    B["glitches"].sort(key=lambda g: g["t"])
    return B


# ---------------------------------------------------------------- props
def build(story, slug):
    lines = flatten(story)
    legacy = is_legacy(story)
    M = MODES[kind(story)]
    _REQ.update(n=0, max=M["REQ"])
    nL = len(lines)
    chunks = chunks_of(story, lines)
    fake = bool(os.environ.get("GP_HOROR_FAKE_VOICE"))
    pcm, ws, infos = [], [], []
    for n, idxs in enumerate(chunks, 1):
        wav, info = voice_chunk(story, slug, n, "\n\n".join(lines[i]["teks"] for i in idxs))
        infos.append(info)
        p = load(wav)
        off = sum(len(x) for x in pcm) / SR
        cw = words(wav, lines, idxs, CACHE / f"{slug}-p{n}.words.json", slug)
        ws += [{**w, "s": round(w["s"] + off, 3), "e": round(w["e"] + off, 3)} for w in cw]
        pcm.append(p)
    pcm, ws, wb = timeline(np.concatenate(pcm), ws, lines, story, legacy)
    starts = [next(w["s"] for w in ws if w["line"] == i) for i in range(nL)]
    ends = [[w["e"] for w in ws if w["line"] == i][-1] for i in range(nL)]
    if legacy:
        cut_line = next(i for i, l in enumerate(lines) if l["adegan"] == "bawah_kasur")
        whisper = ws[wb["kok"]]["s"] if "kok" in wb else ends[cut_line] - 1.2
    else:
        cut_line = next((i for i, l in enumerate(lines) if any(b["jenis"] == "potong" for b in l["beats"])), None)
        bis = next(((i, b) for i, l in enumerate(lines) for b in l["beats"] if b["jenis"] == "bisik"), None)
        whisper = None
        if bis:
            k, _ = beat_word(ws, bis[0], bis[1])
            whisper = ws[k]["s"] if k is not None else starts[bis[0]]
            if cut_line is None and bis[0] == nL - 1:
                cut_line = nL - 1   # a whisper on the last line = the twist: glitch + hard cut, then the outro
    cut = round(ends[cut_line] + 0.25, 3) if cut_line is not None else None
    epi = starts[cut_line + 1] if cut_line is not None and cut_line + 1 < nL else (round(cut + M["BLACK"], 3) if cut is not None else None)
    end0 = round(ends[-1] + M["TAIL"], 3)
    if cut_line is not None and cut_line == nL - 1:
        end0 = round(cut + M["BLACK"], 3)
    total = round(end0 + M["END"], 2)
    scenes = make_scenes(lines, starts, cut, cut_line, end0)
    rains = bool(re.search(r"\bhujan\b", " ".join(l["teks"] for l in lines), re.I))
    for s in scenes:
        s["param"] = scene_params(s, lines, story, legacy, rains)
    story.pop("_jam", None)
    if legacy:
        B = legacy_beats(lines, ws, wb, scenes, starts, ends, cut, whisper, epi, end0)
    else:
        B = v2_beats(story, lines, ws, scenes, starts, ends, cut, whisper, epi, end0)
    for s in scenes:
        s["amb"] = amb_of(s, legacy)
    amb = ambience(total, scenes, B)
    pub = REMOTION / "public" / "_render"
    pub.mkdir(parents=True, exist_ok=True)
    audio = pub / f"horor-{slug}{'-fake' if fake else ''}.mp3"
    mix(pcm, amb, audio)
    grain(pub / "horor-grain.png")
    parts = [{"nama": p["nama"], "start": next(starts[i] for i, l in enumerate(lines) if l["part"] == n)}
             for n, p in enumerate(parts_of(story)) if any(l["part"] == n for l in lines)]
    beats = {"flicks": B["flicks"], "knocks": B["knocks"], "bangs": B["bangs"], "glitches": B["glitches"],
             "swings": [{k: s[k] for k in ("id", "k", "t0", "t1", "p", "amp", "ramp")} for s in B["swings"]],
             "walk": B.get("walk"), "glimpses": B.get("glimpses", []), "run": B.get("run"), "pound": B.get("pound", []),
             "padam": B["padam"] or 0, "kunci": B["kunci"] or 0, "matiin": B["matiin"] or 0, "whisper": whisper or 0,
             "cut": cut or 0, "endStart": end0}
    if not legacy:
        beats.update(muncul=B["muncul"], getar=B["getar"])
    props = {
        "audio": f"_render/{audio.name}", "grain": "_render/horor-grain.png", "total": total, "title": story["judul"],
        "parts": parts, "scenes": [{k: v for k, v in s.items() if k != "amb"} for s in scenes],
        "lines": [{"text": l["teks"], "start": starts[i], "end": ends[i], "words": [{"w": w["w"], "s": w["s"], "e": w["e"]} for w in ws if w["line"] == i]}
                  for i, l in enumerate(lines)],
        "beats": beats,
        "ending": dict(story["akhir"]),
    }
    if kind(story) == "short":
        props["mode"] = "short"
        props["hook"] = story.get("hook") or story["judul"]
    if isinstance(story.get("thumb"), dict):   # after the render "thumb" is the PNG path
        props["thumb"] = story["thumb"]
    pf = CACHE / f"{slug}{'-fake' if fake else ''}.props.json"
    pf.write_text(json.dumps(props, ensure_ascii=False, indent=1))
    for s in scenes:
        print(f"  {s['start']:7.2f}–{s['end']:7.2f}  {s['id']:12s} k{s['k']}  {lines[s['lines'][0]]['teks'][:50] if s['lines'] else ''}")
    print(f"[horor] {kind(story)}: total {total:.1f}s ({int(total * 30)} frame), suara {[i.get('engine') for i in infos]}, request Gemini baru: {_REQ['n']}")
    return props, pf, infos


# ---------------------------------------------------------------- render (watched: frames must keep advancing)
def remotion(args, log, timeout, stall=300):
    gl = ["--gl=angle"] if sys.platform == "darwin" else []
    cmd = [shutil.which("npx") or "npx", "remotion", *args, *gl, "--license-key=free-license"]
    with open(log, "w") as f:
        p = subprocess.Popen(cmd, cwd=REMOTION, stdout=f, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL)
    t0, last, last_t = time.time(), None, time.time()
    while p.poll() is None:
        time.sleep(15)
        txt = Path(log).read_text(errors="ignore")[-4000:]
        nums = re.findall(r"(\d+)/(\d+)", txt)
        cur = nums[-1] if nums else None
        if cur != last:
            last, last_t = cur, time.time()
            print(f"  render {cur[0]}/{cur[1]}  ({(time.time() - t0) / 60:.1f} mnt)" if cur else "  render: menyiapkan…", flush=True)
        if time.time() - last_t > stall or time.time() - t0 > timeout:
            p.kill()
            raise RuntimeError(f"render macet/timeout (posisi {cur}); lihat {log}")
    if p.returncode != 0:
        raise RuntimeError(f"remotion gagal ({p.returncode}); lihat {log}")


def thumb(story, props, pf, slug, out, tall=False):
    """hook thumbnail as a Remotion still (HororThumb 1280x720 / HororCover 1080x1920): one clean frame of the story
    (no captions, no title) with the hook in Anton, white with red, an optional red ring around the glowing ghost eyes
    and a yellow quote tag. Story "thumb": {"teks": "JANGAN LIHAT *BAWAH KASUR!*", "kutipan": "Kok belum bobo?",
    "detik": 338.5, "mata": [0.62, 0.55]} (all optional; default text = the hook / title, frame = the whisper)."""
    th = dict(story["thumb"]) if isinstance(story.get("thumb"), dict) else {}
    b = props["beats"]
    th.setdefault("detik", (b["whisper"] + 0.6) if b.get("whisper") else max(0.5, b["endStart"] - 3))
    th.setdefault("teks", (story.get("hook") or story["judul"]).upper())
    tf = pf.with_name(pf.stem + ".thumb.json")
    tf.write_text(json.dumps(dict(props, thumb=th), ensure_ascii=False))
    out.parent.mkdir(parents=True, exist_ok=True)
    comp = "HororCover" if tall else "HororThumb"
    remotion(["still", comp, str(out), f"--props={tf}", "--image-format=png", "--log=error"], CACHE / "still.log", timeout=600, stall=420)
    tf.unlink(missing_ok=True)
    try:   # keep it small for the repo / the app
        from PIL import Image
        Image.open(out).convert("RGB").save(out, optimize=True)
    except Exception:
        pass
    print(f"[horor] thumbnail → {out}")
    return out


def tiktok_cut(src, props, pf, out):
    """the Short's TikTok copy: the same video with only the outro's button swapped to "+ FOLLOW" (renders just the
    outro, which has no 3D, and joins it to the YouTube render)"""
    fp = pf.with_name(pf.stem + ".follow.json")
    fp.write_text(json.dumps(dict(props, ending=dict(props["ending"], cta="follow")), ensure_ascii=False))
    e0 = int(round(props["beats"]["endStart"] * 30))
    last = int(props["total"] * 30) - 1
    tail = CACHE / f"{pf.stem}-follow-tail.mp4"
    remotion(["render", "Horor3D", str(tail), f"--props={fp}", f"--frames={e0}-{last}", "--muted"], CACHE / "render-follow.log", timeout=1800)
    subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(src), "-i", str(tail),
                    "-filter_complex", f"[0:v]trim=end_frame={e0},setpts=PTS-STARTPTS[a];[1:v]setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1:a=0[v]",
                    "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "medium", "-crf", "27", "-pix_fmt", "yuv420p", "-c:a", "copy",
                    "-movflags", "+faststart", str(out)], check=True)
    tail.unlink(missing_ok=True)
    fp.unlink(missing_ok=True)
    return out


def shrink(src, out, crf=23):
    subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(src), "-c:v", "libx264", "-preset", "medium", "-crf", str(crf),
                    "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(out)], check=True)
    return out


# ---------------------------------------------------------------- jobs (GitHub runner or the Mac): render + release + index
def release_upload(tag, title, path):
    if gh("release", "view", tag).returncode != 0:
        gh("release", "create", tag, "--title", title, "--notes", "Video Glitchplay Mistis (cerita fiksi), otomatis.", "--latest=false")
    r = gh("release", "upload", tag, str(path), "--clobber")
    if r.returncode != 0:
        raise RuntimeError("gh release upload: " + r.stderr[-300:])
    return f"https://github.com/{REPO}/releases/download/{tag}/{path.name}"


def status(st, msg, agent="mh_studio"):
    subprocess.run([sys.executable, str(ROOT / "tools" / "status.py"), "agent", agent, st, msg], capture_output=True)


def index_rebuild():
    sys.path.insert(0, str(ROOT / "tools"))
    import horor_index
    horor_index.rebuild()


def save_story(f, upd):
    story = json.loads(f.read_text(encoding="utf-8"))
    story.update(upd)
    f.write_text(json.dumps(story, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return story


def release_assets(tag):
    r = gh("release", "view", tag, "--json", "assets")
    return {a["name"] for a in json.loads(r.stdout)["assets"]} if r.returncode == 0 else set()


def render_job(f, part="semua"):
    """one story file → MP4s in the release horor-<stem>, thumbnail/cover in video/horor/, the story's fields, index.json.
    A long story on GitHub runs in parts (render-mistis.yml): "suara" (the 2 Gemini requests, once), then "wide" and
    "tall" on two runners at the same time (voice from the release, never Gemini), then "catat" (fields + index).
    "semua" = everything in one go (the Mac, or a Short)."""
    story = json.loads(f.read_text(encoding="utf-8"))
    if story.get("video") or not (story.get("baris") or story.get("bagian")):
        return 0
    if (story.get("cek") or {}).get("status") != "lolos":
        print(f"[horor] {f.name}: belum lolos cek Editor & Publikasi Mistis, dilewati", file=sys.stderr)
        return 0
    slug, jenis, tag = f.stem, kind(story), release_tag(f.stem)
    title = f"Glitchplay Mistis {slug}"
    vid = ROOT / "video" / "horor"
    yt_name, tk_name = f"mistis-{slug}-youtube.mp4", f"mistis-{slug}-tiktok.mp4"
    if part == "catat":   # long story on GitHub: the parts are in the release, write what is there
        have = release_assets(tag)
        if yt_name not in have:
            print(f"[horor] {slug}: video YouTube belum ada di release", file=sys.stderr)
            return 0
        out = {"video": f"https://github.com/{REPO}/releases/download/{tag}/{yt_name}"}
        if tk_name in have:
            out["video_tiktok"] = f"https://github.com/{REPO}/releases/download/{tag}/{tk_name}"
        info = {}
        if f"mistis-{slug}-info.json" in have:
            gh("release", "download", tag, "-p", f"mistis-{slug}-info.json", "-D", str(CACHE), "--clobber")
            info = json.loads((CACHE / f"mistis-{slug}-info.json").read_text())
        if f"mistis-{slug}-thumb.png" in have:
            vid.mkdir(parents=True, exist_ok=True)
            gh("release", "download", tag, "-p", f"mistis-{slug}-thumb.png", "-D", str(vid), "--clobber")
            (vid / f"mistis-{slug}-thumb.png").replace(vid / f"{slug}.png")
            out["thumb"] = f"video/horor/{slug}.png"
        save_story(f, {**out, **({"video_durasi": info["total"]} if info.get("total") else {})})
        index_rebuild()
        status("selesai", f"Cerita panjang jadi: {story['judul']}")
        return 1
    status("kerja", f"{'Suara' if part == 'suara' else 'Render'} {'Short' if jenis == 'short' else 'cerita panjang'}: {story['judul']}")
    props, pf, infos = build(story, slug)
    if part == "suara":
        return 0
    out = {}
    if jenis == "short":
        mp4 = CACHE / f"{slug}.mp4"
        remotion(["render", "Horor3D", str(mp4), f"--props={pf}", "--concurrency=4"], CACHE / "render.log", timeout=200 * 60)
        yt = shrink(mp4, CACHE / yt_name, 21)
        out["video"] = release_upload(tag, title, yt)
        out["thumb"] = str(thumb(story, props, pf, slug, vid / f"{slug}.png", tall=True).relative_to(ROOT))
        save_story(f, {**out, "video_durasi": props["total"]})
        try:
            out["video_tiktok"] = release_upload(tag, title, tiktok_cut(yt, props, pf, CACHE / tk_name))
        except Exception as e:
            print(f"[horor] salinan TikTok {slug} gagal: {e}", file=sys.stderr)
    else:
        if part in ("semua", "wide"):
            wide = CACHE / f"{slug}-wide.mp4"
            remotion(["render", "Horor3DWide", str(wide), f"--props={pf}", "--concurrency=4"], CACHE / "render.log", timeout=280 * 60)
            out["video"] = release_upload(tag, title, shrink(wide, CACHE / yt_name))
            th = thumb(story, props, pf, slug, vid / f"{slug}.png")
            if part == "wide":   # parallel runners never commit; the catat job takes these from the release
                tmp = CACHE / f"mistis-{slug}-thumb.png"
                shutil.copy(th, tmp)
                release_upload(tag, title, tmp)
                (CACHE / f"mistis-{slug}-info.json").write_text(json.dumps({"total": props["total"]}))
                release_upload(tag, title, CACHE / f"mistis-{slug}-info.json")
                return 1
            out["thumb"] = str(th.relative_to(ROOT))
            save_story(f, {**out, "video_durasi": props["total"]})   # YouTube can go out even if the 9:16 copy fails
        if part in ("semua", "tall"):
            try:
                tall = CACHE / f"{slug}-tall.mp4"
                remotion(["render", "Horor3D", str(tall), f"--props={pf}", "--concurrency=4"], CACHE / "render-tall.log", timeout=280 * 60)
                out["video_tiktok"] = release_upload(tag, title, shrink(tall, CACHE / tk_name, 27))   # small for phones
            except Exception as e:
                print(f"[horor] versi 9:16 {slug} gagal: {e}", file=sys.stderr)
                if part == "tall":
                    raise
            if part == "tall":
                return 1
    save_story(f, {**out, "video_durasi": props["total"]})
    index_rebuild()
    for p in CACHE.glob(f"*{slug}*.mp4"):
        p.unlink(missing_ok=True)
    status("selesai", f"{'Short' if jenis == 'short' else 'Cerita panjang'} jadi: {story['judul']}")
    return 1


def auto(dates=None, episodes=True, part="semua"):
    now = datetime.now(WIB).date()
    days = [str(now - timedelta(days=1)), str(now), str(now + timedelta(days=1))] if dates is None else dates
    done = 0
    for d in days:
        f = DATA / f"{d}.json"
        if f.exists():
            try:
                done += render_job(f)
            except (Exception, SystemExit) as e:
                print(f"[horor] Short {d} gagal: {e}", file=sys.stderr)
                status("error", f"Short {d} gagal: {str(e)[:80]}")
    if episodes:
        for f in sorted(DATA.glob("episode-*.json")):
            try:
                done += render_job(f, part)
            except (Exception, SystemExit) as e:
                print(f"[horor] {f.name} gagal: {e}", file=sys.stderr)
                status("error", f"{f.stem} gagal: {str(e)[:80]}")
                if part in ("suara", "wide", "tall"):
                    raise SystemExit(1)
    print(f"[horor] {done} video Mistis dirender")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("story", nargs="?")
    ap.add_argument("--date", help="job: data/horor/<date>.json")
    ap.add_argument("--episode", action="store_true", help="job: every data/horor/episode-*.json without a video")
    ap.add_argument("--auto", action="store_true", help="job: Shorts yesterday..tomorrow + episodes")
    ap.add_argument("--shorts", action="store_true", help="job: only the Shorts yesterday..tomorrow")
    ap.add_argument("--part", default="semua", choices=["semua", "suara", "wide", "tall", "catat"], help="--episode on GitHub: one part of the job")
    ap.add_argument("--stills", action="store_true", help="only still frames")
    ap.add_argument("--frames", help="comma-separated seconds for --stills (default: one per scene)")
    ap.add_argument("--no-render", action="store_true", help="voice, timings, audio and props only")
    ap.add_argument("--tall", action="store_true", help="long story: 9:16 (Horor3D) instead of 16:9 (Horor3DWide)")
    ap.add_argument("--thumb", action="store_true", help="hook thumbnail PNG (long: 1280x720; Short: 1080x1920 cover)")
    ap.add_argument("--tiktok", action="store_true", help="Short: also the TikTok copy (+ FOLLOW outro)")
    ap.add_argument("--concurrency", default="4")
    ap.add_argument("--out")
    a = ap.parse_args()
    if a.auto:
        return auto()
    if a.shorts:
        return auto(episodes=False)
    if a.episode:
        return auto(dates=[], episodes=True, part=a.part)
    if a.date:
        return auto(dates=[a.date], episodes=False)
    story = json.loads(Path(a.story).read_text(encoding="utf-8"))
    slug = Path(a.story).stem
    props, pf, infos = build(story, slug)
    if a.no_render:
        return 0
    short = kind(story) == "short"
    comp, tag = ("Horor3D", "tall") if (a.tall or short) else ("Horor3DWide", "wide")
    if a.thumb:
        out = Path(a.out).resolve() if a.out else ROOT / "video" / "horor" / f"{slug}.png"
        thumb(story, props, pf, slug, out, tall=short)
        return 0
    if a.stills:
        sdir = CACHE / f"stills-{slug}-{tag}"
        sdir.mkdir(exist_ok=True)
        if a.frames:
            frames = {f"t{float(x):06.1f}": float(x) for x in a.frames.split(",")}
        else:
            frames = {f"{n:02d}-{s['id']}": (s["start"] + s["end"]) / 2 for n, s in enumerate(props["scenes"])}
        for name, sec in frames.items():
            remotion(["still", comp, str(sdir / f"{name}.jpg"), f"--props={pf}", f"--frame={int(sec * 30)}", "--image-format=jpeg", "--log=error"],
                     CACHE / "still.log", timeout=300, stall=240)
            print(f"  still {name} @ {sec:.1f}s")
        return 0
    out = Path(a.out).resolve() if a.out else CACHE / (f"{slug}.mp4" if short else f"{slug}-{tag}.mp4")
    print(f"[horor] render {comp} → {out}")
    remotion(["render", comp, str(out), f"--props={pf}", f"--concurrency={a.concurrency}"], CACHE / "render.log", timeout=200 * 60)
    print(f"[horor] selesai: {out} ({out.stat().st_size // 1_000_000} MB)")
    if short and a.tiktok:
        print(f"[horor] TikTok: {tiktok_cut(out, props, pf, out.with_name(out.stem + '-tiktok.mp4'))}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
