#!/usr/bin/env python3
"""Drama "Sistem" (parodi drama China) → MP4 vertikal 3D cel-shaded gaya sitkom deadpan (composition DramaSistem).

Alur sama dengan tools/cerita_3d.py: tiap baris dialog disuarakan Edge TTS (satu suara per tokoh, tanpa kuota Gemini),
waktu kata dari WordBoundary Edge → potongan subtitle 1-3 kata, baris disusun jadi timeline + daftar shot (ditulis ke
data/drama/<id>-shots.json), audio dicampur di sini (dialog + ambience tipis per lokasi + SFX pendek) lalu dinormalkan
ke -14 LUFS / true peak -1,5 dBTP, dan Remotion merender adegan 3D, subtitle, kartu teks, dan watermark.

  tools/drama_sistem.py data/drama/sistem-01.json --out ~/Documents/My-Ranch/drama-sistem-01.mp4
  tools/drama_sistem.py data/drama/sistem-01.json --cek /tmp/cek        # hanya still tengah tiap shot
  tools/drama_sistem.py data/drama/sistem-01.json --siapkan              # TTS + audio + props saja (tanpa render)
"""
import argparse
import asyncio
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
REMOTION = ROOT / "tools" / "remotion"
FFMPEG = shutil.which("ffmpeg") or str(Path.home() / ".glitchplay/bin/ffmpeg")
CACHE = Path.home() / ".cache" / "glitchplay-drama"
SFX = Path.home() / ".glitchplay" / "assets" / "sfx"
SR = 48000
FPS = 30

# voice, rate, pitch (Edge TTS only)
VOICES = {
    "lin": ("id-ID-GadisNeural", "+0%", "+0Hz"),
    "wen": ("id-ID-GadisNeural", "-6%", "-12Hz"),
    "fu": ("id-ID-ArdiNeural", "+12%", "+30Hz"),
    "kaisar": ("id-ID-ArdiNeural", "-10%", "-15Hz"),
    "sistem": ("id-ID-ArdiNeural", "+6%", "+4Hz"),
}
# light machine treatment for the System: band-limited, short metallic comb + slow flanger
ROBOT = "highpass=f=220,lowpass=f=7000,flanger=delay=1.5:depth=1.2:regen=35:width=55:speed=0.35,aecho=0.85:0.55:11:0.32,volume=1.1"
PRE = 0.12    # cut lands a hair before the voice
POST = 0.24   # breath after a line
MAXGAP = {"sistem": 0.34}  # longest pause kept inside a line (Edge pauses a lot at full stops)
MAXGAP_DEF = 0.26

# ---------------------------------------------------------------- shot plan (one entry per script line, in order)
# each shot: (setup, seconds or None = rest of the beat, extra). extra may hold faces, panel text, frame description.
F = lambda **k: k


def plan():
    return [
        # ---- kamar selir
        [("K_wake", 1.7, F(faces={"lin": "netral"}, desc="wide: ranjang berkelambu, Sari bangun tegak")),
         ("K_lin_panel", 1.6, F(faces={"lin": "kaget"}, pop=0.2, text=["SISTEM", "AKTIF"], desc="MCU 3/4: panel muncul di depan wajah Sari (DING)"))],
        [("K_panel", 2.1, F(text=["SELIR", "TINGKAT 9"], desc="CU panel Sistem")),
         ("K_lin_mcu", None, F(faces={"lin": "sinis"}, desc="MCU Sari mendengar"))],
        [("K_lin_mcu", None, F(faces={"lin": "netral"}, desc="MCU Sari bertanya"))],
        [("K_panel", None, F(text=["PERINGKAT", "9 DARI 9"], desc="CU panel"))],
        [("K_lin_cu", 1.6, F(faces={"lin": "sinis"}, desc="CU reaksi datar Sari, diam"))],
        [("K_ots", 2.6, F(text=["MISI 1", "HATI KAISAR", "3 HARI"], desc="OTS dari belakang sanggul Sari ke panel")),
         ("K_lin_mcu", None, F(faces={"lin": "sinis"}, desc="MCU Sari mendengar"))],
        [("K_lin_mcu", None, F(faces={"lin": "netral"}, desc="MCU Sari"))],
        [("K_panel", None, F(text=["HUKUMAN"], desc="CU panel"))],
        [("K_lembur", 1.3, F(desc="insert: panel penuh bertuliskan LEMBUR")),
         ("K_lin_cu", 1.5, F(faces={"lin": "pasrah"}, desc="CU Sari pasrah, mata terpejam"))],
        [("K_lin_cu", None, F(faces={"lin": "pasrah"}, desc="CU Sari pasrah"))],
        # ---- taman istana siang
        [("T_wide", 2.5, F(faces={"lin": "netral", "wen": "sinis", "fu": "netral"}, fan=1.2, desc="wide: Ratna & Budi menghadang Sari di jembatan"))],
        [("T_wen_mcu", None, F(faces={"wen": "sinis"}, desc="MCU Permaisuri Ratna, sedikit low angle"))],
        [("T_panel", 3.4, F(text=["A. BERLUTUT", "B. MELAWAN", "C. PINGSAN", "   DENGAN ELEGAN"], pop=0.0, desc="CU panel pilihan (DING)")),
         ("T_ots_wen", 1.6, F(faces={"wen": "sinis"}, desc="OTS dari belakang Sari ke Ratna yang menunggu")),
         ("T_lin_mcu", None, F(faces={"lin": "sinis"}, desc="MCU Sari menimbang"))],
        [("T_lin_mcu", None, F(faces={"lin": "netral"}, min=1.1, desc="MCU Sari memilih"))],
        [("T_fall", 2.1, F(faces={"lin": "pasrah", "wen": "netral", "fu": "kaget"}, desc="medium samping: Sari jatuh kaku seperti papan (BUK)"))],
        [("T_wen_mcu", 1.8, F(faces={"wen": "sinis"}, fanning=True, fan=0.25, desc="MCU Ratna menatap datar sambil berkipas"))],
        [("T_fu_mcu", 1.9, F(faces={"fu": "netral"}, desc="MCU Kasim Budi menjelaskan")),
         ("T_lin_ground", None, F(faces={"lin": "pasrah"}, desc="top shot: Sari terbaring kaku di jembatan"))],
        [("T_wen_mcu", None, F(faces={"wen": "bangga"}, min=1.2, desc="MCU Ratna terkesan"))],
        [("T_ground_panel", None, F(faces={"lin": "pasrah"}, text=["+10", "POIN AKTING"], pop=0.0, desc="top shot: panel melayang di atas Sari (DING)"))],
        [("T_ground_panel", None, F(faces={"lin": "netral"}, text=["+10", "POIN AKTING"], desc="top shot: Sari membuka mata, bertanya"))],
        [("T_panel", None, F(text=["TIDAK"], hold=0.5, desc="CU panel"))],
        # ---- aula kerja malam
        [("A_wide", 2.3, F(faces={"fu": "netral", "lin": "netral"}, desc="wide: aula malam, lentera kuning, Budi di depan meja Sari")),
         ("A_fu_mcu", None, F(faces={"fu": "netral"}, desc="MCU Kasim Budi"))],
        [("A_scrolls", 1.6, F(desc="insert: gulungan laporan berantakan + sempoa"))],
        [("A_abacus", 2.1, F(faces={"lin": "sinis"}, desc="MCU Sari menghitung cepat dengan sempoa (tek tek tek)"))],
        [("A_kaisar_mcu", None, F(faces={"kaisar": "netral"}, desc="MCU Kaisar memegang laporan"))],
        [("A_lin_mcu", None, F(faces={"lin": "netral"}, desc="MCU Sari di meja"))],
        [("A_kaisar_report", 1.3, F(faces={"kaisar": "bawah"}, desc="MCU Kaisar diam menatap laporan")),
         ("A_report", 1.1, F(desc="insert: laporan rapi dengan grafik"))],
        [("A_ots_lin", None, F(faces={"kaisar": "netral", "lin": "netral"}, desc="OTS dari belakang Sari ke Kaisar"))],
        [("A_lin_mcu", None, F(faces={"lin": "harap"}, desc="MCU Sari berharap"))],
        [("A_kaisar_mcu", None, F(faces={"kaisar": "netral"}, desc="MCU Kaisar"))],
        [("A_lin_cu", 1.7, F(faces={"lin": "sinis"}, desc="CU reaksi datar Sari"))],
        # ---- (kartu teks disisipkan otomatis di antara adegan)
        # ---- aula, penutup
        [("A_end_wide", 2.4, F(faces={"lin": "pasrah"}, pop=1.5, text=["DING!"], desc="wide: Sari di meja, gunungan gulungan, lilin hampir habis (DING)"))],
        [("A_end_panel", None, F(text=["MISI BARU", "TUTUP BUKU", "AKHIR TAHUN"], desc="CU panel di aula gelap"))],
        [("A_end_lin", 2.0, F(faces={"lin": "sinis"}, desc="MCU Sari menatap datar 2 detik"))],
        [("A_end_lin", None, F(faces={"lin": "netral"}, desc="MCU Sari bertanya"))],
        [("A_end_panel", None, F(text=["404", "FITUR TIDAK", "DITEMUKAN"], desc="CU panel")),
         ],
    ]


TAIL = [("A_end_lin", 2.2, F(faces={"lin": "pasrah"}, out=0.5, desc="penutup: Sari pasrah, lilin padam"))]
CARD_DUR = 6.0


# ---------------------------------------------------------------- Gemini TTS: exactly ONE multi-speaker request per story
# (user, 25 Des 2026: one approved request for sistem-02). The body is written to the cache, a marker is written BEFORE
# sending, and once the marker exists nothing is ever sent again; renders read the cached audio only.
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
GEMINI_KEY = Path.home() / ".glitchplay" / "gemini_key"


def gemini_paths(key):
    return CACHE / f"{key}.gemini.json", CACHE / f"{key}.gemini-body.json", CACHE / f"{key}.gemini-raw.wav", CACHE / f"{key}.gemini-response.json"


GEMINI_CFG = {
    "sistem-02": {
        "model": "gemini-3.8-flash-tts",
        "speakers": {"bayu": {"speaker": "Bayu", "voice": "Puck"}, "sistem": {"speaker": "Sistem", "voice": "Kore"}},
        "styles": {
            "bayu": "Bahasa Indonesia, komedi sitkom yang hidup; pemuda ceria, penuh semangat, gampang heboh",
            "sistem": "Bahasa Indonesia, komedi sitkom; wanita ceria seperti pembawa acara kuis TV, cepat dan cerah, sedikit robotik",
        },
        # per-line extra direction (line text -> note); deadpan lines flatter
        "notes": {
            "Itu... kekuatan?": "datar, kecewa, pelan, deadpan",
            "Itu efisiensi.": "datar dan kaku, deadpan",
            "Jadi?": "datar, curiga",
            "Kemajuan!": "terharu, suara bergetar, berkaca-kaca",
            "Sistem. Kamu sebenarnya sistem apa?": "datar, lelah, curiga, deadpan",
            "Sistem... Kebersihan Istana. Ding!": "jeda dramatis lalu ceria seperti mengumumkan pemenang",
            "Dari sembilan puluh sembilan, ke sembilan puluh delapan.": "bangga berlebihan seperti kabar besar",
            "Serius?!": "kaget, heboh",
        },
    },
}


def gemini_body(story, key):
    g = GEMINI_CFG[key]
    spk = {who: cfg["speaker"] for who, cfg in g["speakers"].items()}
    content = []
    for sc in story["adegan"]:
        for b in sc.get("baris", []):
            if b["siapa"] in spk:
                style = g["styles"].get(b["siapa"], "")
                if b["teks"] in g["notes"]:
                    style = f"{style}; baris ini: {g['notes'][b['teks']]}"
                content.append({"type": "text", "text": b["teks"],
                                "annotations": [{"type": "speech_metadata", "speaker": spk[b["siapa"]], "style": style}]})
    return {
        "model": g["model"],
        "input": [{"type": "user_input", "content": content}],
        "response_format": {"type": "audio"},
        "generation_config": {"speech_config": {"speakers": [{"speaker": cfg["speaker"], "voice": cfg["voice"]} for cfg in g["speakers"].values()]}},
    }


def gemini_once(story, key, send=False):
    """returns the cached raw wav; sends the single request only when send=True and no marker exists"""
    marker, bodyf, raw, resp = gemini_paths(key)
    if raw.exists():
        return raw
    if not send:
        raise SystemExit(f"[drama] audio Gemini belum ada di cache ({raw}); render tidak memanggil Gemini. Pakai --kirim-gemini sekali saja.")
    if marker.exists():
        raise SystemExit(f"[drama] marker {marker} sudah ada: request Gemini sudah pernah dikirim, TIDAK dikirim lagi.")
    import base64
    import ssl
    import time
    import urllib.error
    import urllib.request
    import certifi
    CACHE.mkdir(parents=True, exist_ok=True)
    body = gemini_body(story, key)
    bodyf.write_text(json.dumps(body, ensure_ascii=False, indent=1))
    marker.write_text(json.dumps({"requests": 1, "model": body["model"], "sent_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
                                  "voices": body["generation_config"]["speech_config"]["speakers"], "turns": len(body["input"][0]["content"])}, indent=1))
    req = urllib.request.Request(GEMINI_URL, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY.read_text().strip()})
    ctx = ssl.create_default_context(cafile=certifi.where())
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=600, context=ctx) as r:
            status = r.status
            d = json.load(r)
    except urllib.error.HTTPError as e:
        err = e.read().decode(errors="replace")[:2000]
        m = json.loads(marker.read_text())
        m.update({"status": e.code, "error": err})
        marker.write_text(json.dumps(m, indent=1))
        raise SystemExit(f"[drama] Gemini HTTP {e.code}: {err}")
    except Exception as e:  # noqa: BLE001
        m = json.loads(marker.read_text())
        m.update({"status": None, "error": repr(e)[:2000]})
        marker.write_text(json.dumps(m, indent=1))
        raise SystemExit(f"[drama] Gemini gagal: {e!r}")
    data = [c for st in d.get("steps", []) for c in st.get("content", []) if c.get("type") == "audio"]
    slim = json.loads(json.dumps(d))
    for st in slim.get("steps", []):
        for c in st.get("content", []):
            if "data" in c:
                c["data"] = f"<{len(c['data'])} base64 chars>"
    resp.write_text(json.dumps(slim, ensure_ascii=False, indent=1))
    m = json.loads(marker.read_text())
    m.update({"status": status, "seconds": round(time.time() - t0, 1), "audio_items": len(data)})
    marker.write_text(json.dumps(m, indent=1))
    if not data:
        raise SystemExit(f"[drama] Gemini HTTP {status} tanpa audio; respons di {resp}")
    raw.write_bytes(base64.b64decode(data[0]["data"]))
    return raw


# ---------------------------------------------------------------- audio helpers
def load(path, sr=SR):
    pcm = subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(pcm, np.float32).copy()


def duration(path):
    return len(load(path, 16000)) / 16000


async def _speak(text, voice, rate, pitch, out):
    import edge_tts
    words = []
    c = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary="WordBoundary")
    with open(out, "wb") as f:
        async for ch in c.stream():
            if ch["type"] == "audio":
                f.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                words.append({"w": ch["text"], "s": ch["offset"] / 1e7, "e": (ch["offset"] + ch["duration"]) / 1e7})
    return words


def tts(who, text):
    """cached Edge TTS clip (wav 48k mono, System gets the robot chain) + word times"""
    voice, rate, pitch = VOICES[who]
    key = hashlib.sha1(f"{voice}|{rate}|{pitch}|{text}|{ROBOT if who == 'sistem' else ''}".encode()).hexdigest()[:16]
    CACHE.mkdir(parents=True, exist_ok=True)
    wav, js = CACHE / f"{who}-{key}.wav", CACHE / f"{who}-{key}.json"
    if wav.exists() and js.exists():
        return wav, json.loads(js.read_text())
    mp3 = CACHE / f"{who}-{key}.mp3"
    for attempt in range(5):  # Edge TTS sometimes drops the connection
        try:
            words = asyncio.run(_speak(text, voice, rate, pitch, mp3))
            if mp3.stat().st_size > 1000 and words:
                break
        except Exception as e:  # noqa: BLE001
            print(f"  edge-tts gagal ({e}), coba lagi", file=sys.stderr)
        if attempt == 4:
            raise RuntimeError(f"Edge TTS gagal untuk: {text}")
        import time
        time.sleep(2 + attempt * 2)
    af = ["-af", ROBOT] if who == "sistem" else []
    subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(mp3), *af, "-ac", "1", "-ar", str(SR), str(wav)], check=True)
    js.write_text(json.dumps(words, ensure_ascii=False))
    return wav, words


def tighten(who, wav, words):
    """trim Edge's lead/tail silence and shorten long pauses between words; word times follow"""
    x = load(wav)
    g = MAXGAP.get(who, MAXGAP_DEF)
    keep, nw, shift = [], [], 0.0
    a = max(0.0, words[0]["s"] - 0.04)
    for k, w in enumerate(words):
        nxt = words[k + 1] if k + 1 < len(words) else None
        if nxt is not None and nxt["s"] - w["e"] > g:
            b = w["e"] + g / 2
            keep.append((a, b))
            a = nxt["s"] - g / 2
        elif nxt is None:
            keep.append((a, min(len(x) / SR, w["e"] + 0.22)))
    out, t = [], 0.0
    spans = []
    for a, b in keep:
        seg = x[int(a * SR):int(b * SR)].copy()
        f = min(len(seg) // 2, int(0.012 * SR))
        if f:
            seg[:f] *= np.linspace(0, 1, f)
            seg[-f:] *= np.linspace(1, 0, f)
        spans.append((a, b, t))
        out.append(seg)
        t += len(seg) / SR
    def remap(v):
        for a, b, t0 in spans:
            if v <= b + 1e-6:
                return t0 + max(0.0, v - a)
        return t
    nw = [{"w": w["w"], "s": round(remap(w["s"]), 3), "e": round(remap(w["e"]), 3)} for w in words]
    return np.concatenate(out).astype(np.float32), nw


def chunks(words, line_end):
    """subtitle chunks of 1-3 words (<= 15 letters), breaking after punctuation, timed from the spoken words"""
    out, cur = [], []
    for i, w in enumerate(words):
        cur.append(w)
        text = " ".join(x["w"] for x in cur)
        nxt = words[i + 1]["w"] if i + 1 < len(words) else None
        brk = (nxt is None or len(cur) >= 3 or re.search(r"[.,?!]$", w["w"]) or len(text) + 1 + len(nxt) > 15)
        if brk:
            out.append({"s": cur[0]["s"], "text": text})
            cur = []
    for k, c in enumerate(out):
        c["e"] = out[k + 1]["s"] if k + 1 < len(out) else line_end
    return out


def attach_punct(words, text):
    """Edge word boundaries drop punctuation; put it back from the script so chunks break at sentence ends"""
    toks = text.split()
    norm = lambda s: re.sub(r"[^0-9a-z]", "", s.lower())
    j = 0
    for w in words:
        while j < len(toks) and norm(toks[j]) != norm(w["w"]):
            j += 1
        if j < len(toks):
            w["w"] = toks[j]
            j += 1
    return words


# ---------------------------------------------------------------- synthesized ambience + sfx (no licences needed)
RNG = np.random.default_rng(11)


def lp(x, a):
    """one-pole low-pass in the frequency domain (as in horor_3d.py); smaller a = darker"""
    n = len(x)
    w = 2 * np.pi * np.fft.rfftfreq(n)
    return np.fft.irfft(np.fft.rfft(x) * (a / (1 - (1 - a) * np.exp(-1j * w))), n).astype(np.float32)


def hp(x, a):
    return (x - lp(x, a)).astype(np.float32)


def rms_norm(x, db):
    r = np.sqrt(np.mean(x ** 2)) + 1e-9
    return (x / r * 10 ** (db / 20)).astype(np.float32)


def place(buf, clip, t, g=1.0):
    i = int(round(t * SR))
    if i >= len(buf) or i + len(clip) <= 0:
        return
    j = min(len(buf), i + len(clip))
    buf[max(0, i):j] += g * clip[max(0, -i):j - i]


def amb_kamar(n):
    wind = lp(RNG.standard_normal(n).astype(np.float32), 0.004)
    t = np.arange(n) / SR
    wind *= (0.6 + 0.4 * np.sin(2 * np.pi * 0.09 * t) * np.sin(2 * np.pi * 0.031 * t + 1)).astype(np.float32)
    return rms_norm(wind, -42)


def chirp(f0, f1, d):
    t = np.arange(int(d * SR)) / SR
    f = np.linspace(f0, f1, len(t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    env = np.sin(np.pi * np.linspace(0, 1, len(t))) ** 2
    return (np.sin(ph) * env).astype(np.float32)


def amb_taman(n):
    water = lp(RNG.standard_normal(n).astype(np.float32), 0.03)
    water = hp(water, 0.004)
    t = np.arange(n) / SR
    water *= (0.7 + 0.3 * np.sin(2 * np.pi * 0.7 * t) * np.sin(2 * np.pi * 0.23 * t)).astype(np.float32)
    out = rms_norm(water, -44)
    birds = np.zeros(n, np.float32)
    k = 0.4
    while k < n / SR:
        base = RNG.uniform(2600, 4200)
        for j in range(RNG.integers(2, 5)):
            place(birds, chirp(base, base * RNG.uniform(1.15, 1.45), RNG.uniform(0.05, 0.09)), k + j * RNG.uniform(0.09, 0.14), RNG.uniform(0.5, 1))
        k += RNG.uniform(1.4, 3.2)
    return out + birds * 0.02


def amb_aula(n):
    t = np.arange(n) / SR
    out = np.zeros(n, np.float32)
    for f, rate, off, g in ((4600, 0.9, 0.0, 1.0), (4150, 1.15, 0.37, 0.7)):
        car = np.sin(2 * np.pi * f * t)
        pulse = (np.sin(2 * np.pi * 32 * t) > 0.2).astype(np.float32)
        gate = (((t * rate + off) % 1) < 0.35).astype(np.float32)
        out += g * (car * pulse * gate).astype(np.float32)
    out = lp(out, 0.5) * 0.006
    room = rms_norm(lp(RNG.standard_normal(n).astype(np.float32), 0.003), -50)
    crack = np.zeros(n, np.float32)
    for _ in range(int(n / SR * 0.8)):
        c = RNG.standard_normal(int(0.004 * SR)).astype(np.float32) * np.exp(-np.arange(int(0.004 * SR)) / 40)
        place(crack, c, RNG.uniform(0, n / SR), 0.015)
    return (out + room + crack).astype(np.float32)


def sfx_click():
    d = int(0.035 * SR)
    t = np.arange(d) / SR
    tone = np.sin(2 * np.pi * 2300 * t) * np.exp(-t / 0.006) + 0.6 * np.sin(2 * np.pi * 3700 * t) * np.exp(-t / 0.004)
    nz = hp(RNG.standard_normal(d).astype(np.float32), 0.3) * np.exp(-t / 0.002)
    return (0.6 * tone + 0.5 * nz).astype(np.float32)


def sfx_swish():
    d = int(0.22 * SR)
    t = np.linspace(0, 1, d)
    nz = RNG.standard_normal(d).astype(np.float32)
    x = hp(lp(nz, 0.25), 0.05) * (np.sin(np.pi * t) ** 3)
    return (x / np.abs(x).max()).astype(np.float32)


def sfx_thud():
    d = int(0.5 * SR)
    t = np.arange(d) / SR
    f = 95 * np.exp(-t / 0.18) + 45
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.12)
    wood = SFX / "oga" / "wood_hit_07.ogg"
    x = body.astype(np.float32)
    if wood.exists():
        w = load(wood)
        w = w[: d] / (np.abs(w).max() + 1e-9)
        x[: len(w)] += 0.55 * w
    return (x / np.abs(x).max()).astype(np.float32)


def sfx_ding():
    p = REMOTION / "public" / "sfx" / "ding.wav"
    x = load(p)
    return (x / (np.abs(x).max() + 1e-9)).astype(np.float32)


# ================================================================ episode 2 ("Sistem Menantu Super"): livelier
def plan2():
    return [
        # ---- aula keluarga Wijaya, siang
        [("W_sweep_wide", 1.5, F(faces={"bayu": "bangga", "mertua": "sinis"}, desc="wide: Bayu menyapu aula, Nyonya Wijaya di meja")),
         ("W_mertua_slam", 1.0, F(desc="MCU Nyonya Wijaya membanting kipas ke meja (BRAK)")),
         ("W_bayu_jump", 0.9, F(desc="MCU Bayu terlonjak kaget (squash & stretch)"))],
        [("W_bayu_panel", 1.6, F(pop=0.15, text=["DING!"], desc="panel Sistem muncul di depan wajah Bayu + kembang api kecil (DING)"))],
        [("W_panel", None, F(text=["SISTEM", "MENANTU SUPER", "AKTIF!"], desc="CU panel"))],
        [("W_bayu_mcu", None, F(faces={"bayu": "bangga"}, jump=0.1, desc="MCU Bayu heboh"))],
        [("W_panel", None, F(text=["KEMAMPUAN BARU", "MENYAPU x2"], desc="CU panel"))],
        [("W_bayu_cu", 1.5, F(faces={"bayu": "sinis"}, mute=True, sting="trombone", desc="CU Bayu menatap datar memegang sapu (musik berhenti)"))],
        [("W_bayu_cu", None, F(faces={"bayu": "sinis"}, desc="CU Bayu"))],
        [("W_panel", None, F(text=["EFISIENSI!"], hold=0.35, desc="CU panel"))],
        [("W_hendra_enter", 2.8, F(faces={"hendra": "grin"}, desc="wide: Tuan Muda Hendra masuk lewat pintu bulan, pelayan membawa peti emas, Nyonya Wijaya tersenyum"))],
        [("W_scan", 2.6, F(text=["PEMINDAIAN..."], pop=0.05, desc="MCU Hendra tersenyum berkilau, garis pindai")),
         ("W_chest_xray", None, F(text=["ISI ASLI:", "BATU DICAT!"], desc="insert: peti emas tembus pandang, isinya batu"))],
        [("W_bayu_cu", None, F(faces={"bayu": "kaget"}, punch=0.05, min=1.0, desc="CU Bayu kaget (punch-in)"))],
        [("W_panel", None, F(text=["MISI KILAT!", "10 DETIK", "HADIAH 1000 TAEL"], desc="CU panel"))],
        [("W_countdown", 1.2, F(desc="insert: hitung mundur 10 di panel (tik tik)")),
         ("W_kick", 1.7, F(desc="medium: Bayu menendang peti (KRAK), batu bercat menggelinding"))],
        [("W_mertua_shock", 1.4, F(desc="MCU Nyonya Wijaya kaget, kipas jatuh"))],
        [("W_hendra_sweat", 1.0, F(desc="MCU Hendra berkeringat")),
         ("W_flee", 1.1, F(desc="medium: Hendra kabur lewat pintu bulan (WUSH), debu"))],
        [("W_bayu_mcu", None, F(faces={"bayu": "bangga"}, desc="MCU Bayu menagih hadiah"))],
        [("W_panel", 2.6, F(text=["1000 TAEL EMAS", "PAJAK SISTEM", "99%"], desc="CU panel")),
         ("W_bayu_cu", None, F(faces={"bayu": "sinis"}, desc="CU Bayu mendengar"))],
        [("W_bayu_cu", None, F(faces={"bayu": "sinis"}, desc="CU Bayu"))],
        [("W_panel", None, F(text=["10 TAEL", "+ 1 SAPU BARU!"], desc="CU panel"))],
        [("W_broom_insert", 1.3, F(mute=True, sting="trombone", desc="insert: sapu baru berpita muncul di tangan Bayu (kilau)")),
         ("W_bayu_cu", 1.3, F(faces={"bayu": "sinis"}, fresh=True, mute=True, desc="CU Bayu menatap datar"))],
        # ---- dapur malam
        [("D_wide", 2.6, F(faces={"bayu": "netral"}, desc="wide: Bayu makan nasi putih; Nyonya Wijaya meletakkan paha ayam lalu pergi")),
         ("D_bowl", 1.1, F(desc="insert: paha ayam di mangkuk nasi")),
         ("D_mertua_back", 1.1, F(desc="Nyonya Wijaya pergi tanpa menoleh"))],
        [("D_panel", None, F(text=["PEMINDAIAN:", "IBU MERTUA", "KEBENCIAN TURUN..."], pop=0.05, desc="CU panel (DING)"))],
        [("D_panel", None, F(text=["KEBENCIAN", "99% > 98%"], desc="CU panel"))],
        [("D_bayu_cu", 1.7, F(faces={"bayu": "nangis"}, mute=True, desc="CU Bayu menatap paha ayam, mata berkaca-kaca"))],
        [("D_bayu_cu", None, F(faces={"bayu": "nangis"}, punch=0.0, desc="CU Bayu terharu"))],
        # ---- (kartu LEVEL UP!)
        # ---- halaman istana fajar
        [("H_sweep_wide", 2.6, F(pop=2.2, text=["DING!"], desc="wide: Bayu menyapu super cepat, debu berputar, kilau (ayam berkokok, DING)"))],
        [("H_panel", None, F(text=["MISI BARU!", "SAPU SELURUH", "ISTANA KEKAISARAN"], desc="CU panel"))],
        [("H_bayu_stop", 1.9, F(faces={"bayu": "kaget"}, mute=True, desc="Bayu berhenti mendadak, debu turun pelan, diam"))],
        [("H_bayu_mcu", None, F(faces={"bayu": "sinis"}, desc="MCU Bayu datar"))],
        [("H_panel", None, F(text=["SISTEM", "KEBERSIHAN ISTANA"], hold=0.2, desc="CU panel"))],
        [("H_fall", 2.4, F(desc="Bayu jatuh tertelungkup kaku seperti papan (BUK)"))],
    ]


EP = {
    "sistem-01": {"plan": plan, "tail": TAIL, "tail_loc": "aula", "ramai": False},
    "sistem-02": {"plan": plan2, "tail": [], "tail_loc": "halaman", "ramai": True, "hook": True},
}


# ---------------------------------------------------------------- Gemini line split (faster-whisper word times)
def split_gemini(story, key):
    """cut the one Gemini recording into its script lines; returns {line text: (pcm 48k, words)}"""
    import difflib
    _, _, raw, _ = gemini_paths(key)
    wj = CACHE / f"{key}.whisper.json"
    if not wj.exists():
        from faster_whisper import WhisperModel
        m = WhisperModel("small", device="cpu", compute_type="int8")
        segs, _ = m.transcribe(load(raw, 16000), language="id", word_timestamps=True, beam_size=5, vad_filter=False)
        wj.write_text(json.dumps([(w.word.strip(), w.start, w.end) for s in segs for w in s.words]))
    heard = json.loads(wj.read_text())
    x = load(raw)
    spk = GEMINI_CFG[key]["speakers"]
    lines = [b["teks"] for sc in story["adegan"] for b in sc.get("baris", []) if b["siapa"] in spk]
    norm = lambda s: re.sub(r"[^0-9a-z]", "", s.lower())
    toks = [(li, tk) for li, ln in enumerate(lines) for tk in ln.split()]
    a = [norm(tk) for _, tk in toks]
    h = [norm(w) for w, _, _ in heard]
    t_of = {}
    for i, j, n in difflib.SequenceMatcher(None, a, h, autojunk=False).get_matching_blocks():
        for k in range(n):
            t_of[i + k] = (heard[j + k][1], heard[j + k][2])
    print(f"[drama] whisper: {len(t_of)}/{len(a)} kata naskah cocok di audio Gemini")
    first, last = {}, {}
    for ti, (li, _) in enumerate(toks):
        if ti in t_of:
            first.setdefault(li, t_of[ti][0])
            last[li] = t_of[ti][1]
    assert len(first) == len(lines), f"baris tanpa kata cocok: {[l for i, l in enumerate(lines) if i not in first]}"
    # a line whose first script word was not recognised starts at the first heard word after the previous line
    for li in range(1, len(lines)):
        ti0 = next(ti for ti, (l2, _) in enumerate(toks) if l2 == li)
        if ti0 not in t_of:
            after = [w for w in heard if w[1] >= last[li - 1] - 0.01 and w[1] < first[li]]
            if after:
                first[li] = after[0][1]
                for ti, (l2, _) in enumerate(toks):  # give that word its time so the subtitle starts with it
                    if l2 == li:
                        t_of.setdefault(ti, (after[0][1], after[0][2]))
                        break
    # cut points: quietest 20 ms window between the end of a line and the start of the next
    env = np.sqrt(np.convolve(x ** 2, np.ones(960) / 960, mode="same"))
    cuts = [0.0]
    for li in range(1, len(lines)):
        lo, hi = int(last[li - 1] * SR), int(first[li] * SR)
        if hi <= lo:
            cuts.append(first[li])
            continue
        cuts.append((lo + int(np.argmin(env[lo:hi]))) / SR)
    cuts.append(len(x) / SR)
    out = {}
    for li, ln in enumerate(lines):
        a0, a1 = cuts[li], cuts[li + 1]
        seg = x[int(a0 * SR):int(a1 * SR)]
        e = env[int(a0 * SR):int(a1 * SR)]
        thr = e.max() * 0.03
        idx = np.where(e > thr)[0]
        s0 = max(0, idx[0] - int(0.05 * SR))
        s1 = min(len(seg), idx[-1] + int(0.08 * SR))
        seg = seg[s0:s1].copy()
        f = int(0.01 * SR)
        seg[:f] *= np.linspace(0, 1, f)
        seg[-f:] *= np.linspace(1, 0, f)
        off = a0 + s0 / SR
        ws = []
        mine = [(ti, tk) for ti, (l2, tk) in enumerate(toks) if l2 == li]
        for k, (ti, tk) in enumerate(mine):
            ws.append({"w": tk, "s": (t_of[ti][0] - off) if ti in t_of else None, "e": (t_of[ti][1] - off) if ti in t_of else None})
        d = len(seg) / SR
        # fill unmatched words by spreading them between their matched neighbours
        for k, w in enumerate(ws):
            if w["s"] is None:
                prev_e = next((ws[j]["e"] for j in range(k - 1, -1, -1) if ws[j]["e"] is not None), 0.03)
                nxt_s = next((ws[j]["s"] for j in range(k + 1, len(ws)) if ws[j]["s"] is not None), d - 0.05)
                gap = [j for j in range(len(ws)) if ws[j]["s"] is None]
                run = [j for j in gap if j >= k and all(ws[m]["s"] is None for m in range(k, j + 1))]
                n = len(run)
                step = max(0.05, (nxt_s - prev_e) / max(1, n))
                w["s"], w["e"] = prev_e, prev_e + step
        for w in ws:
            w["s"], w["e"] = round(max(0.0, w["s"]), 3), round(min(d, max(w["e"], w["s"] + 0.05)), 3)
        out[ln] = (seg.astype(np.float32), ws)
    return out


def tighten_arr(x, words, g):
    """shorten pauses longer than g between words (array version of tighten)"""
    keep, a = [], 0.0
    for k, w in enumerate(words):
        nxt = words[k + 1] if k + 1 < len(words) else None
        if nxt is not None and nxt["s"] - w["e"] > g:
            keep.append((a, w["e"] + g / 2))
            a = nxt["s"] - g / 2
    keep.append((a, len(x) / SR))
    out, spans, t = [], [], 0.0
    for a, b in keep:
        seg = x[int(a * SR):int(b * SR)].copy()
        f = min(len(seg) // 2, int(0.01 * SR))
        if f:
            seg[:f] *= np.linspace(0, 1, f)
            seg[-f:] *= np.linspace(1, 0, f)
        spans.append((a, b, t))
        out.append(seg)
        t += len(seg) / SR

    def remap(v):
        for a, b, t0 in spans:
            if v <= b + 1e-6:
                return t0 + max(0.0, v - a)
        return t
    return np.concatenate(out).astype(np.float32), [{"w": w["w"], "s": round(remap(w["s"]), 3), "e": round(remap(w["e"]), 3)} for w in words]


# ---------------------------------------------------------------- ep2 sound: synthesized music + punchy sfx
def _env(n, att, dec):
    t = np.arange(n) / SR
    return (np.minimum(1, t / max(att, 1e-4)) * np.exp(-t / dec)).astype(np.float32)


def pluck(f, dur, bright=1.0, bend=0.0):
    """guzheng/pipa-like pluck: harmonics with faster decay up high, a little pitch bend, noise attack"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    fb = f * (1 + bend * np.exp(-t / 0.05))
    ph = 2 * np.pi * np.cumsum(fb) / SR
    y = np.zeros(n, np.float32)
    for h, amp in ((1, 1.0), (2, 0.55 * bright), (3, 0.32 * bright), (4, 0.18 * bright), (5, 0.1 * bright), (6, 0.05 * bright)):
        y += (amp * np.sin(ph * h) * np.exp(-t / (0.9 / (1 + 0.8 * h)))).astype(np.float32)
    y += (RNG.standard_normal(n).astype(np.float32) * np.exp(-t / 0.004) * 0.25)
    return y * _env(n, 0.002, 10)


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def music_loop():
    """8 bars, 120 bpm, G major pentatonic: plucked melody with pipa tremolo, plucked bass, woodblock, small drum, bell"""
    bpm = 120
    e8 = 60 / bpm / 2
    bars = 8
    n = int(bars * 8 * e8 * SR)
    y = np.zeros(n + SR, np.float32)
    _ = None
    phr = [
        [67, _, 69, 71, 74, _, 71, 69, 67, _, 64, 67, 69, _, _, _],
        [74, _, 76, 74, 71, _, 69, 71, 74, _, 79, 76, 74, _, _, _],
        [71, 69, 67, 64, 62, _, 64, 67, 69, 71, 69, 67, 64, _, _, _],
        [67, _, 69, _, 71, 74, 76, 74, 71, 69, 67, 69, 67, _, _, _],
    ]
    mel = [m for p in phr for m in p]
    for i, m in enumerate(mel):
        if m is None:
            continue
        hold = 1
        while i + hold < len(mel) and mel[i + hold] is None:
            hold += 1
        st = i * e8
        place(y, pluck(mtof(m), 0.9, 1.0, bend=0.012 if i % 3 == 0 else 0), st, 0.5)
        if hold >= 3:  # pipa tremolo on long notes
            k = 1
            while k * e8 / 2 < (hold - 0.5) * e8:
                place(y, pluck(mtof(m), 0.25, 0.8), st + k * e8 / 2, 0.22 * (1 - k * 0.06))
                k += 1
        if i % 4 == 2:  # a fifth below, sparse harmony
            place(y, pluck(mtof(m - 5), 0.6, 0.6), st, 0.16)
    roots = [55, 55, 52, 52, 48, 48, 50, 50]  # G G E E C C D D (two bars per phrase)
    for b in range(bars):
        for beat, off in ((0, 0), (2, 7), (3, 12)):
            place(y, pluck(mtof(roots[b] - 12 + off), 0.6, 0.5), (b * 8 + beat * 2) * e8, 0.42 if beat == 0 else 0.3)
    wood = lambda f: (np.sin(2 * np.pi * f * np.arange(int(0.05 * SR)) / SR) * _env(int(0.05 * SR), 0.0005, 0.012)).astype(np.float32)
    drum = (np.sin(2 * np.pi * np.cumsum(150 * np.exp(-np.arange(int(0.25 * SR)) / SR / 0.08) + 60) / SR) * _env(int(0.25 * SR), 0.001, 0.09)).astype(np.float32)
    tick = (hp(RNG.standard_normal(int(0.04 * SR)).astype(np.float32), 0.5) * _env(int(0.04 * SR), 0.0005, 0.008)).astype(np.float32)
    for k in range(bars * 8):
        st = k * e8
        if k % 2 == 1:
            place(y, wood(1250 if (k // 2) % 2 else 980), st, 0.32)
        if k % 8 in (0, 5):
            place(y, drum, st, 0.55)
        place(y, tick, st, 0.06)
        if k % 16 == 0:
            place(y, pluck(mtof(91), 1.2, 0.3), st, 0.08)
    return y[:n]


def music_bed(total):
    loop = music_loop()
    n = int((total + 0.5) * SR)
    reps = int(np.ceil(n / len(loop))) + 1
    return np.tile(loop, reps)[:n]


def fanfare():
    y = np.zeros(int(1.6 * SR), np.float32)
    for i, m in enumerate([67, 71, 74, 79]):
        place(y, pluck(mtof(m), 1.0, 1.0), i * 0.09, 0.6)
    place(y, pluck(mtof(83), 1.4, 1.0), 0.4, 0.5)
    place(y, pluck(mtof(79), 1.4, 1.0), 0.4, 0.4)
    return y / np.abs(y).max()


def sfx_brak():
    d = int(0.35 * SR)
    t = np.arange(d) / SR
    x = hp(RNG.standard_normal(d).astype(np.float32), 0.08) * np.exp(-t / 0.035) + 0.8 * np.sin(2 * np.pi * (110 * np.exp(-t / 0.1) + 70) * t) * np.exp(-t / 0.08)
    p = SFX / "oga" / "wood_slam_03.ogg"
    if p.exists():
        w = load(p)[:d]
        x[: len(w)] += 0.8 * w / (np.abs(w).max() + 1e-9)
    return (x / np.abs(x).max()).astype(np.float32)


def sfx_krak():
    p = SFX / "oga" / "wood_breaking_01.ogg"
    x = load(p)[: int(0.7 * SR)] if p.exists() else hp(RNG.standard_normal(int(0.4 * SR)).astype(np.float32), 0.1) * _env(int(0.4 * SR), 0.001, 0.06)
    x = x / (np.abs(x).max() + 1e-9)
    d = len(x)
    t = np.arange(d) / SR
    x = x + 0.6 * np.sin(2 * np.pi * (90 * np.exp(-t / 0.12) + 50) * t) * np.exp(-t / 0.1)
    return (x / np.abs(x).max()).astype(np.float32)


def sfx_roll():
    d = int(1.1 * SR)
    y = np.zeros(d, np.float32)
    k = 0.0
    while k < 1.0:
        c = sfx_click()
        place(y, lp(c, 0.25), k, RNG.uniform(0.3, 0.8) * (1 - k * 0.6))
        k += RNG.uniform(0.03, 0.08)
    y += lp(RNG.standard_normal(d).astype(np.float32), 0.01) * np.linspace(0.5, 0, d) * 0.6
    return y / np.abs(y).max()


def sfx_wush():
    d = int(0.45 * SR)
    t = np.linspace(0, 1, d)
    nz = RNG.standard_normal(d).astype(np.float32)
    lo, hi = lp(nz, 0.02), lp(nz, 0.25)
    x = (lo * (1 - t) + hi * t) * np.sin(np.pi * t) ** 2
    return (x / np.abs(x).max()).astype(np.float32)


def sfx_broom():
    d = int(0.18 * SR)
    t = np.linspace(0, 1, d)
    x = hp(lp(RNG.standard_normal(d).astype(np.float32), 0.35), 0.1) * np.sin(np.pi * t) ** 2
    return (x / np.abs(x).max()).astype(np.float32)


def sfx_tick():
    d = int(0.03 * SR)
    t = np.arange(d) / SR
    return (np.sin(2 * np.pi * 3200 * t) * np.exp(-t / 0.005)).astype(np.float32)


def sfx_trombone():
    """sad trombone: wah wah wah waaah (descending, last note wobbles)"""
    out = np.zeros(int(2.2 * SR), np.float32)
    for i, (m, dur) in enumerate([(58, 0.32), (57, 0.32), (56, 0.32), (55, 1.0)]):
        n = int(dur * SR)
        t = np.arange(n) / SR
        f = mtof(m) * (1 + (0.02 * np.sin(2 * np.pi * 6 * t) if i == 3 else 0)) * (1 - 0.03 * t / dur)
        ph = 2 * np.pi * np.cumsum(f) / SR
        saw = sum(np.sin(ph * h) / h for h in range(1, 9))
        env = np.minimum(1, t / 0.04) * np.minimum(1, (dur - t) / 0.08)
        wah = 0.5 + 0.5 * np.minimum(1, t / (0.15 if i < 3 else 0.3))
        place(out, (lp(saw.astype(np.float32), 0.08 + 0.15 * float(wah.mean())) * env).astype(np.float32), i * 0.36, 1.0)
    return out / np.abs(out).max()


def sfx_sting():
    y = np.zeros(int(0.8 * SR), np.float32)
    for m in (62, 66, 69):
        place(y, pluck(mtof(m), 0.7, 1.2), 0, 0.5)
    place(y, sfx_click(), 0, 0.6)
    return y / np.abs(y).max()


def sfx_boing():
    d = int(0.3 * SR)
    t = np.arange(d) / SR
    f = 220 + 500 * (t / 0.3)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.12) * (1 + 0.3 * np.sin(2 * np.pi * 30 * t))
    return (x / np.abs(x).max()).astype(np.float32)


def sfx_shimmer():
    y = np.zeros(int(0.9 * SR), np.float32)
    for i in range(10):
        place(y, pluck(mtof(84 + [0, 2, 4, 7, 9][i % 5] + 12 * (i // 5)), 0.4, 0.4), i * 0.045, 0.5 * (1 - i * 0.05))
    return y / np.abs(y).max()


def sfx_firework():
    d = int(1.0 * SR)
    t = np.arange(int(0.35 * SR)) / SR
    y = np.zeros(d, np.float32)
    whistle = np.sin(2 * np.pi * np.cumsum(1200 + 1800 * t / 0.35) / SR) * np.minimum(1, t / 0.05) * 0.3
    place(y, whistle.astype(np.float32), 0, 1)
    place(y, sfx_click() * 2, 0.35, 0.8)
    for _ in range(25):
        c = (hp(RNG.standard_normal(int(0.006 * SR)).astype(np.float32), 0.4) * np.exp(-np.arange(int(0.006 * SR)) / 60)).astype(np.float32)
        place(y, c, 0.38 + RNG.uniform(0, 0.55), RNG.uniform(0.2, 0.6))
    return y / np.abs(y).max()


def sfx_plop():
    d = int(0.15 * SR)
    t = np.arange(d) / SR
    x = np.sin(2 * np.pi * np.cumsum(500 - 1800 * t) / SR) * np.exp(-t / 0.04)
    return (x / np.abs(x).max()).astype(np.float32)


def sfx_rooster():
    """cartoon rooster: four formant-ish sawtooth syllables, ko-ke-ko-kooo"""
    out = np.zeros(int(1.6 * SR), np.float32)
    for i, (f0, f1, dur) in enumerate([(700, 900, 0.14), (900, 1100, 0.14), (1000, 1050, 0.16), (1100, 750, 0.75)]):
        n = int(dur * SR)
        t = np.arange(n) / SR
        f = np.linspace(f0, f1, n) * (1 + 0.03 * np.sin(2 * np.pi * 9 * t))
        ph = 2 * np.pi * np.cumsum(f) / SR
        saw = sum(np.sin(ph * h) / h for h in range(1, 7))
        env = np.minimum(1, t / 0.02) * np.minimum(1, (dur - t) / 0.05)
        place(out, (hp(lp(saw.astype(np.float32), 0.2), 0.05) * env).astype(np.float32), [0, 0.17, 0.34, 0.55][i], 1.0)
    return out / np.abs(out).max()


def amb_dapur(n):
    t = np.arange(n) / SR
    fire = lp(RNG.standard_normal(n).astype(np.float32), 0.02)
    fire *= (0.7 + 0.3 * np.sin(2 * np.pi * 0.5 * t)).astype(np.float32)
    out = rms_norm(fire, -40)
    crack = np.zeros(n, np.float32)
    for _ in range(int(n / SR * 3)):
        c = RNG.standard_normal(int(0.005 * SR)).astype(np.float32) * np.exp(-np.arange(int(0.005 * SR)) / 50)
        place(crack, c, RNG.uniform(0, n / SR), RNG.uniform(0.01, 0.04))
    cr = np.zeros(n, np.float32)
    car = np.sin(2 * np.pi * 4400 * t)
    pulse = (np.sin(2 * np.pi * 30 * t) > 0.2).astype(np.float32)
    gate = (((t * 0.8) % 1) < 0.3).astype(np.float32)
    cr += (car * pulse * gate).astype(np.float32)
    return out + crack + lp(cr, 0.5) * 0.007


def amb_halaman(n):
    wind = rms_norm(lp(RNG.standard_normal(n).astype(np.float32), 0.006), -46)
    birds = np.zeros(n, np.float32)
    k = 0.8
    while k < n / SR:
        base = RNG.uniform(3000, 4600)
        for j in range(RNG.integers(2, 4)):
            place(birds, chirp(base, base * RNG.uniform(1.1, 1.4), RNG.uniform(0.04, 0.08)), k + j * 0.11, RNG.uniform(0.4, 0.9))
        k += RNG.uniform(1.8, 3.5)
    return wind + birds * 0.015


def amb_wijaya(n):
    room = rms_norm(lp(RNG.standard_normal(n).astype(np.float32), 0.004), -48)
    birds = np.zeros(n, np.float32)
    k = 0.5
    while k < n / SR:
        base = RNG.uniform(2800, 4000)
        for j in range(RNG.integers(2, 4)):
            place(birds, chirp(base, base * RNG.uniform(1.15, 1.4), RNG.uniform(0.05, 0.08)), k + j * 0.12, RNG.uniform(0.4, 0.8))
        k += RNG.uniform(2.0, 4.0)
    return room + birds * 0.01


def sfx_riser():
    d = int(1.3 * SR)
    t = np.linspace(0, 1, d)
    nz = RNG.standard_normal(d).astype(np.float32)
    lo, hi = lp(nz, 0.01), hp(lp(nz, 0.3), 0.05)
    tone = np.sin(2 * np.pi * np.cumsum(200 + 900 * t ** 2) / SR) * 0.25
    x = (lo * (1 - t) + hi * t + tone) * t ** 1.5
    return (x / np.abs(x).max()).astype(np.float32)


def sfx_impact():
    d = int(0.7 * SR)
    t = np.arange(d) / SR
    x = np.sin(2 * np.pi * (70 * np.exp(-t / 0.2) + 38) * t) * np.exp(-t / 0.22) + hp(RNG.standard_normal(d).astype(np.float32), 0.1) * np.exp(-t / 0.03) * 0.6
    return (x / np.abs(x).max()).astype(np.float32)


# cold-open hook (user: "di awal ada hook nya"): a flash-forward built only from cached Gemini audio
HOOK_SHOTS = [("HK_slam", 1.2), ("HK_ding", 1.3), ("HK_kick", 1.5), ("HK_flash", 0.4)]


def build_hook(story, gem, tokoh):
    shots, lines, subs, events, clips = [], [], [], [], []
    t = 0.0
    starts = {}
    for sid, d in HOOK_SHOTS:
        starts[sid] = t
        shots.append({"id": sid, "loc": "hook", "start": round(t, 3), "end": round(t + d, 3), "desc": {
            "HK_slam": "hook: CU Nyonya Wijaya membanting kipas (BRAK), tatapan jijik",
            "HK_ding": "hook: DING! panel meledak muncul dengan kembang api di depan Bayu yang kaget",
            "HK_kick": "hook: tendangan peti KRAK, batu bercat beterbangan, Hendra melongo, gerak lambat sebentar",
            "HK_flash": "hook: flash putih/glitch lalu hard cut ke awal cerita"}[sid]})
        t += d
    total = t
    shots[1]["pop"] = round(starts["HK_ding"] + 0.1, 3)
    shots[1]["text"] = ["DING!"]

    def piece(line, w0, w1):
        pcm, ws = gem[line]
        a = max(0.0, ws[w0]["s"] - 0.03)
        b = min(len(pcm) / SR, ws[w1]["e"] + 0.12)
        seg = pcm[int(a * SR):int(b * SR)].copy()
        f = int(0.01 * SR)
        seg[:f] *= np.linspace(0, 1, f)
        seg[-f:] *= np.linspace(1, 0, f)
        return seg, [{"w": w["w"], "s": round(w["s"] - a, 3), "e": round(w["e"] - a, 3)} for w in ws[w0:w1 + 1]]
    first = next(b["teks"] for sc in story["adegan"] for b in sc.get("baris", []) if b["siapa"] == "sistem")
    scan = next(b["teks"] for sc in story["adegan"] for b in sc.get("baris", []) if b["siapa"] == "sistem" and b["teks"].startswith("Pemindaian!"))
    ws_scan = gem[scan][1]
    i_isi = next(i for i, w in enumerate(ws_scan) if w["w"].lower().startswith("isi"))
    for (seg, ws), at in ((piece(first, 0, 0), starts["HK_ding"] + 0.12), (piece(scan, i_isi, len(ws_scan) - 1), starts["HK_kick"] + 0.05)):
        clips.append((seg, at))
        d = len(seg) / SR
        lines.append({"who": "sistem", "start": round(at, 3), "end": round(at + d, 3), "words": [[round(at + w["s"], 3), round(at + w["e"], 3)] for w in ws]})
        for c in chunks(ws, d):
            subs.append({"who": "sistem", "name": tokoh["sistem"]["nama"], "color": tokoh["sistem"]["warna_sub"], "text": c["text"].upper(),
                         "start": round(at + c["s"], 3), "end": round(min(total, at + min(c["e"], d) + 0.1), 3)})
    events += [("riser", 0.0, 0.5), ("brak", starts["HK_slam"] + 0.25, 1.0), ("impact", starts["HK_slam"] + 0.25, 0.7),
               ("ding", starts["HK_ding"] + 0.1, 0.5), ("firework", starts["HK_ding"] + 0.15, 0.7), ("shimmer", starts["HK_ding"] + 0.15, 0.6),
               ("wush", starts["HK_kick"] + 0.2, 0.6), ("krak", starts["HK_kick"] + 0.45, 1.0), ("impact", starts["HK_kick"] + 0.45, 0.8),
               ("roll", starts["HK_kick"] + 0.55, 0.8), ("wush", starts["HK_flash"], 0.9), ("impact", starts["HK_flash"] + 0.38, 0.5)]
    text = story["hook"]["teks_atas"]
    hook = {"start": 0.0, "end": round(total, 3), "lines": [{"text": text[0], "start": 0.05}, {"text": text[1], "start": starts["HK_ding"]}]}
    return {"total": total, "shots": shots, "lines": lines, "subs": subs, "events": events, "clips": clips, "hook": hook}


def ep2_events(setup, st, dur, ex, events):
    """punchy sfx for the livelier episode, keyed to the animation times in DramaSistem.tsx"""
    if "pop" in ex:
        events.append(("shimmer", st + ex["pop"] + 0.05, 0.6))
    if setup == "W_bayu_panel":
        events.append(("firework", st + ex.get("pop", 0) + 0.05, 0.6))
    if setup == "W_sweep_wide":
        k = st + 0.1
        while k < st + dur - 0.1:
            events.append(("broom", k, 0.5))
            k += 0.52
    if setup == "W_mertua_slam":
        events.append(("brak", st + 0.35, 1.0))
    if setup == "W_bayu_jump":
        events.append(("boing", st + 0.1, 0.7))
    if setup == "W_bayu_mcu" and "jump" in ex:
        events.append(("boing", st + ex["jump"], 0.5))
    if setup == "W_countdown":
        for i in range(int(dur / 0.12)):
            events.append(("tick", st + i * 0.12, 0.8))
    if setup == "W_kick":
        events.append(("krak", st + 0.55, 1.0))
        events.append(("roll", st + 0.65, 0.8))
    if setup == "W_mertua_shock":
        events.append(("sting", st + 0.02, 0.8))
        events.append(("click", st + 0.62, 0.5))
    if setup == "W_hendra_sweat":
        events.append(("boing", st + 0.05, 0.3))
    if setup == "W_flee":
        events.append(("wush", st + 0.02, 1.0))
    if setup == "W_broom_insert":
        events.append(("shimmer", st + 0.15, 0.7))
    if setup == "D_bowl":
        events.append(("plop", st + 0.25, 0.8))
    if setup == "D_wide":
        events.append(("plop", st + 1.2, 0.5))
    if setup == "H_sweep_wide":
        events.append(("rooster", st + 0.05, 0.55))
        k = st + 0.05
        while k < st + dur - 0.1:
            events.append(("broom", k, 0.45))
            k += 0.21
    if setup == "H_fall":
        events.append(("thud", st + 0.78, 1.0))
    if ex.get("sting") == "trombone":
        events.append(("trombone", st + 0.1, 0.55))


SFX2 = {"riser": (sfx_riser, 0.35), "impact": (sfx_impact, 0.55), "brak": (sfx_brak, 0.6), "krak": (sfx_krak, 0.6), "roll": (sfx_roll, 0.35), "wush": (sfx_wush, 0.45), "broom": (sfx_broom, 0.14),
        "tick": (sfx_tick, 0.25), "trombone": (sfx_trombone, 0.4), "sting": (sfx_sting, 0.4), "boing": (sfx_boing, 0.3), "shimmer": (sfx_shimmer, 0.28),
        "firework": (sfx_firework, 0.35), "plop": (sfx_plop, 0.4), "rooster": (sfx_rooster, 0.3), "fanfare": (fanfare, 0.45)}


# ---------------------------------------------------------------- timeline
def build(story, key):
    tokoh = story["tokoh"]
    rows = []  # flat list of script lines, with scene + card markers
    for sc in story["adegan"]:
        if sc["lokasi"] == "kartu":
            rows.append({"kartu": sc["kartu"]})
            continue
        for b in sc["baris"]:
            rows.append({**b, "lokasi": sc["lokasi"]})
    cfg = EP[key]
    P = cfg["plan"]()
    gem = split_gemini(story, key) if key in GEMINI_CFG else None
    script_rows = [r for r in rows if "kartu" not in r]
    assert len(P) == len(script_rows), f"plan {len(P)} vs naskah {len(script_rows)}"

    shots, lines, subs, events, card = [], [], [], [], None
    mutes = []
    hook = None
    clips = []
    t = 0.0
    if cfg.get("hook") and story.get("hook"):
        hk = build_hook(story, gem, tokoh)
        shots, lines, subs, events, clips, hook = hk["shots"], hk["lines"], hk["subs"], hk["events"], hk["clips"], hk["hook"]
        t = hk["total"]
        print(f"  hook 0.00–{t:.2f}s")
    pi = 0
    for r in rows:
        if "kartu" in r:
            card = {"start": round(t, 3), "end": round(t + CARD_DUR, 3), "big": r["kartu"]["besar"], "small": r["kartu"]["kecil"]}
            shots.append({"id": "CARD", "loc": "kartu", "start": round(t, 3), "end": round(t + CARD_DUR, 3), "desc": "kartu teks"})
            events.append(("ding", t + 0.15, 0.35))
            if cfg["ramai"]:
                events.append(("fanfare", t + 0.12, 1.0))
            t += CARD_DUR
            continue
        spec = P[pi]
        pi += 1
        who = r["siapa"]
        if gem is not None and r["teks"] in gem:
            pcm, words = gem[r["teks"]]
            pcm, words = tighten_arr(pcm, words, 0.9 if "..." in r["teks"] else 0.42)
        if (gem is not None and r["teks"] in gem) or (gem is None and who in VOICES):
            if gem is None:
                wav, words = tts(who, r["teks"])
                pcm, words = tighten(who, wav, words)
            d = len(pcm) / SR
            words = attach_punct(words, r["teks"])
            extra_hold = max(x[2].get("hold", 0) for x in spec)
            vs = t + PRE
            beat = max(PRE + d + POST + extra_hold, max(x[2].get("min", 0) for x in spec))
            clips.append((pcm, vs))
            le = vs + d
            # mouth moves only while words are spoken
            lines.append({"who": who, "start": round(vs, 3), "end": round(le, 3), "words": [[round(vs + w["s"], 3), round(vs + w["e"], 3)] for w in words]})
            for c in chunks(words, d):
                subs.append({"who": who, "name": tokoh[who]["nama"], "color": tokoh[who]["warna_sub"], "text": c["text"].upper(),
                             "start": round(vs + c["s"], 3), "end": round(vs + min(c["e"], d) + (0.15 if c["e"] >= d else 0), 3)})
            print(f"  {vs:6.2f}s  {who:7s} {d:4.2f}s  {r['teks']}")
        else:
            beat = sum(x[1] for x in spec)
            print(f"  {t:6.2f}s  {who:7s} {beat:4.2f}s  ({r['teks'][:50]})")
        fixed = sum(x[1] for x in spec if x[1] is not None)
        rest = max(0.6, beat - fixed)
        beat = max(beat, fixed + (rest if any(x[1] is None for x in spec) else 0))
        st = t
        for setup, sec, ex in spec:
            dur = sec if sec is not None else rest
            shot = {"id": setup, "loc": r["lokasi"], "start": round(st, 3), "end": round(st + dur, 3), **{k: v for k, v in ex.items() if k not in ("min", "hold")}}
            if "pop" in ex:
                shot["pop"] = round(st + ex["pop"], 3)
                events.append(("ding", st + ex["pop"], 0.45))
            if "fan" in ex:
                events.append(("swish", st + ex["fan"], 0.35))
            if setup == "T_fall":
                events.append(("thud", st + 0.78, 0.9))
            if cfg["ramai"]:
                ep2_events(setup, st, dur, ex, events)
                if ex.get("mute"):
                    mutes.append((st, st + dur))
            if setup == "A_abacus":
                k = st + 0.25
                while k < st + dur - 0.15:
                    events.append(("click", k, 0.4 + 0.2 * RNG.random()))
                    k += 0.105 + 0.03 * RNG.random()
            shots.append(shot)
            st += dur
        t = st
    for setup, sec, ex in cfg["tail"]:
        shots.append({"id": setup, "loc": cfg["tail_loc"], "start": round(t, 3), "end": round(t + sec, 3), **ex})
        t += sec
    total = round(t, 3)
    # consecutive shots on the same setup become one continuous shot (the face may change inside it)
    merged = []
    for s in shots:
        prev = merged[-1] if merged else None
        if prev and prev["id"] == s["id"] and prev["id"] != "CARD" and "pop" not in s and prev.get("text") == s.get("text"):
            prev["end"] = s["end"]
            if s.get("faces") != prev.get("faces"):
                prev.setdefault("faceAt", []).append([s["start"], s.get("faces", {})])
            prev["desc"] = prev.get("desc", "") + " / " + s.get("desc", "")
            continue
        merged.append(dict(s))
    shots = merged
    # snap shot boundaries to frames so cuts and ambience switches line up exactly
    for s in shots:
        s["start"] = round(round(s["start"] * FPS) / FPS, 4)
        s["end"] = round(round(s["end"] * FPS) / FPS, 4)
    return {"total": total, "shots": shots, "lines": lines, "subs": subs, "card": card, "events": events, "clips": clips, "mutes": mutes,
            "key": key, "ramai": cfg["ramai"], "hook": hook}


def mix(tl, out_wav):
    n = int((tl["total"] + 0.5) * SR)
    voice = np.zeros(n, np.float32)
    for x, st in tl["clips"]:
        place(voice, rms_norm(x, -19), st)
    amb = np.zeros(n, np.float32)
    if tl["ramai"]:
        beds = {"aula": amb_wijaya(n), "dapur": amb_dapur(n), "halaman": amb_halaman(n)}
    else:
        beds = {"kamar": amb_kamar(n), "taman": amb_taman(n), "aula": amb_aula(n)}
    fade = int(0.01 * SR)
    for s in tl["shots"]:  # ambience follows the location of each shot and switches exactly at the cut
        bed = beds.get(s["loc"])
        if bed is None:
            continue
        i, j = int(s["start"] * SR), min(n, int(s["end"] * SR))
        seg = bed[i:j].copy()
        if s["loc"] != "kartu":
            seg[:fade] *= np.linspace(0, 1, min(fade, len(seg)))[: len(seg[:fade])]
            seg[-fade:] *= np.linspace(1, 0, min(fade, len(seg)))[: len(seg[-fade:])]
        amb[i:j] += seg
    sfx = np.zeros(n, np.float32)
    bank = {"ding": sfx_ding(), "swish": sfx_swish(), "thud": sfx_thud(), "click": sfx_click()}
    lvl = {"ding": 0.32, "swish": 0.22, "thud": 0.55, "click": 0.22}
    for k2, (fn, lv) in (SFX2.items() if tl["ramai"] else []):
        bank[k2], lvl[k2] = fn(), lv
    for name, at, g in tl["events"]:
        place(sfx, bank[name], at, lvl[name] * g)
    mixd = voice + amb * 1.0 + sfx
    if tl["ramai"]:
        # music under everything: ducked ~18 dB under speech, stopped for the deadpan beats (fast fades)
        mus = rms_norm(music_bed(tl["total"]), -27)
        gain = np.ones(n, np.float32)
        for l in tl["lines"]:
            i, j = int((l["start"] - 0.08) * SR), int((l["end"] + 0.12) * SR)
            gain[max(0, i):j] = 10 ** (-9 / 20)
        for a, b in tl["mutes"]:
            gain[int(a * SR):int(b * SR)] = 0.0
        k = int(0.09 * SR)
        c = np.concatenate([[0], np.cumsum(gain, dtype=np.float64)])
        idx = np.arange(n)
        lo, hi = np.clip(idx - k, 0, n), np.clip(idx + k, 0, n)
        gain = ((c[hi] - c[lo]) / np.maximum(1, hi - lo)).astype(np.float32)
        mus *= gain
        mus[int((tl["total"] - 1.2) * SR):] *= np.linspace(1, 0, n - int((tl["total"] - 1.2) * SR))
        mixd = mixd + mus
    st = np.stack([mixd, mixd], 1)
    raw = out_wav.with_suffix(".raw.wav")
    _write_wav(raw, st)
    # two-pass loudnorm → -14 LUFS, TP -1.5
    m = subprocess.run([FFMPEG, "-hide_banner", "-i", str(raw), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    js = json.loads(m[m.rfind("{"): m.rfind("}") + 1])
    af = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={js['input_i']}:measured_TP={js['input_tp']}:measured_LRA={js['input_lra']}:"
          f"measured_thresh={js['input_thresh']}:offset={js['target_offset']}:linear=true,alimiter=limit=0.82:attack=1:release=40:level=false")
    subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw), "-af", af, "-ar", str(SR), "-c:a", "pcm_s16le", str(out_wav)], check=True)
    raw.unlink()


def _write_wav(path, st):
    import wave
    pcm = (np.clip(st, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def check_sistem(tl, story):
    """faster-whisper on every System clip: are the words intelligible Indonesian?"""
    import difflib
    from faster_whisper import WhisperModel
    m = WhisperModel("small", device="cpu", compute_type="int8")
    norm = lambda s: re.sub(r"[^0-9a-z ]", "", s.lower()).split()
    rows = [b for sc in story["adegan"] for b in sc.get("baris", []) if b["siapa"] == "sistem"]
    for b in rows:
        wav, _ = tts("sistem", b["teks"])
        segs, _ = m.transcribe(load(wav, 16000), language="id", beam_size=5)
        heard = " ".join(s.text.strip() for s in segs)
        r = difflib.SequenceMatcher(None, norm(b["teks"]), norm(heard)).ratio()
        print(f"  [whisper {r:4.2f}] {b['teks']}  →  {heard}")


def remotion(args):
    gl = ["--gl=angle"] if sys.platform == "darwin" else []
    subprocess.run([shutil.which("npx") or "npx", "remotion", *args, *gl, "--license-key=free-license", "--log=error"],
                   cwd=REMOTION, check=True, stdin=subprocess.DEVNULL)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("story")
    ap.add_argument("--out")
    ap.add_argument("--cek", help="folder: render one still per shot (middle frame) instead of the video")
    ap.add_argument("--siapkan", action="store_true", help="only voices + audio + props")
    ap.add_argument("--whisper", action="store_true", help="transcribe the System clips")
    ap.add_argument("--kirim-gemini", action="store_true", help="send the ONE approved Gemini request (only if no marker exists)")
    ap.add_argument("--body-saja", action="store_true", help="only write the Gemini request body (no request)")
    ap.add_argument("--concurrency", default=str(max(2, (os.cpu_count() or 4) - 2)))
    a = ap.parse_args()
    sp = Path(a.story).resolve()
    story = json.loads(sp.read_text(encoding="utf-8"))
    key = sp.stem
    if a.body_saja:
        _, bodyf, _, _ = gemini_paths(key)
        CACHE.mkdir(parents=True, exist_ok=True)
        bodyf.write_text(json.dumps(gemini_body(story, key), ensure_ascii=False, indent=1))
        print(bodyf)
        return 0
    if key in GEMINI_CFG:
        gemini_once(story, key, send=a.kirim_gemini)
        if a.kirim_gemini:
            print("[drama] audio Gemini tersimpan di cache")
            return 0
    tl = build(story, key)
    pub = REMOTION / "public" / "_render"
    pub.mkdir(parents=True, exist_ok=True)
    audio = pub / f"drama-{key}.wav"
    mix(tl, audio)
    if a.whisper:
        check_sistem(tl, story)
    shots_doc = [{"no": i + 1, "durasi": round(s["end"] - s["start"], 2), **s} for i, s in enumerate(tl["shots"])]
    (sp.parent / f"{key}-shots.json").write_text(json.dumps({"judul": story["judul"], "total": tl["total"], "shot": shots_doc}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    props = {"audio": f"_render/{audio.name}", "total": tl["total"], "shots": tl["shots"], "lines": tl["lines"], "subs": tl["subs"],
             "card": tl["card"], "handle": "@glitchplay", **({"hook": tl["hook"]} if tl.get("hook") else {})}
    pf = pub / f"drama-{key}.props.json"
    pf.write_text(json.dumps(props, ensure_ascii=False))
    durs = [s["end"] - s["start"] for s in tl["shots"]]
    print(f"total {tl['total']:.1f}s, {len(durs)} shot, rata-rata {sum(durs) / len(durs):.2f}s, props {pf}")
    if a.siapkan:
        return 0
    if a.cek:
        Path(a.cek).mkdir(parents=True, exist_ok=True)
        for i, s in enumerate(tl["shots"]):
            fr = int(((s["start"] + s["end"]) / 2) * FPS)
            remotion(["still", "DramaSistem", str(Path(a.cek).resolve() / f"{i + 1:02d}-{s['id']}.jpg"), f"--props={pf}", f"--frame={fr}", "--image-format=jpeg"])
        return 0
    out = Path(a.out).expanduser().resolve() if a.out else ROOT / "video" / "drama" / f"{key}.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    print(f"render {tl['total']:.1f}s → {out}")
    remotion(["render", "DramaSistem", str(out), f"--props={pf}", f"--concurrency={a.concurrency}", "--codec=h264", "--audio-codec=aac",
              "--audio-bitrate=192k", "--crf=18"])
    print(f"selesai: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
