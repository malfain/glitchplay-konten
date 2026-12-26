"""Sistem Triliuner Eps 2 "Musuh Ayahku Ada di Pesta Ini" (data/drama/dracin-02.json) for tools/dracin.py --ep dracin-02.

Voice: EXACTLY two Gemini multi-speaker requests: A = Raka + Sistem (same voices as Eps 1), B = Pak Surya + Nadia.
User rule: NO recap at the start; the episode opens on the hook flash-forward with the title card over it.
Sound: real recordings only (BigSoundBank CC0, Commons CC BY, OGA CC0) + Kevin MacLeod CC BY music
(data/drama/dracin-02-credits.txt).
"""
import re

import numpy as np

import dracin as R
from dracin import D, F, SR, bsb, blend, env_mask, loop_to, room, seg, speed, MUSD, SFXD

KEY = "dracin-02"
STYLE = R.STYLE_BASE
D.GEMINI_CFG[f"{KEY}-A"] = {
    "model": R.MODEL,
    "speakers": {"raka": {"speaker": "Raka", "voice": "Orus"}, "sistem": {"speaker": "Sistem", "voice": "Kore"}},
    "styles": {
        "raka": STYLE + "pria muda, dingin, tenang, terkendali, berwibawa",
        "sistem": STYLE + "suara wanita seperti AI, datar, tegas, jernih, tanpa emosi",
    },
    "notes": {
        "Anda kenal ayah saya?": "pelan, waspada, dingin",
        "Hadiahnya?": "singkat, dingin",
        "Ayah... kali ini aku yang akan membuat dia berlutut.": "goyah dan lirih pada kata Ayah, lalu dingin, pelan, penuh tekad",
        "Tiga tahun aku minta kalian percaya padaku. Sekarang giliran kalian yang menunggu.": "dingin, tenang, tanpa amarah, final",
        "Peringatan. Tuan sedang diikuti. Jarak lima puluh meter.": "rendah, menegangkan, cepat",
        "Pemindaian selesai. Surya Darmawan. Orang yang menjebak ayah Tuan dua puluh tahun lalu.": "datar, berat, menegangkan",
    },
}
D.GEMINI_CFG[f"{KEY}-B"] = {
    "model": R.MODEL,
    "speakers": {"surya": {"speaker": "Surya", "voice": "Algenib"}, "nadia": {"speaker": "Nadia", "voice": "Leda"}},
    "styles": {
        "surya": STYLE + "pria tua, tenang, berwibawa, kejam, suara rendah dan pelan, tersenyum dingin",
        "nadia": STYLE + "wanita muda, kini ragu, cemas, hampir menangis, tidak lagi angkuh",
    },
    "notes": {
        "Matamu mirip sekali dengan ayahmu, Nak.": "pelan, ramah tapi mengancam",
        "Tentu. Ayahmu berlutut di kakiku sebelum mati.": "dingin, pelan, menikmati, kejam",
        "Satu hotel tidak akan cukup untuk melawanku.": "meremehkan, tenang, mengancam",
        "Raka... perusahaan Papa punya utang ke Darmawan Group. Besok kami bisa disita.": "ragu, suara bergetar, menahan tangis",
    },
}

KEYWORDS = {"ayahmu": "r", "berlutut": "r", "mati": "r", "menjebak": "r", "peringatan": "r", "diikuti": "r", "disita": "r", "utang": "r",
            "hotel": "y", "hadiahnya": "y", "ayah": "b", "menunggu": "y", "rekaman": "y"}
PHRASES = [("surya darmawan", "r"), ("darmawan group", "r"), ("dua puluh tahun", "y"), ("tiga hari", "y"), ("proyek pelabuhan", "y"),
           ("rekaman asli", "y"), ("lima puluh meter", "r"), ("satu hotel", "y"), ("giliran kalian", "y"), ("membuat dia berlutut", "r")]


def plan():
    # speaker shots during a line, reactions only after a line (after=True) or on the silent beats
    return [
        [("surya_walk", 2.8, F(desc="wide: ballroom mulai kosong, emas meredup; tamu keluar; Pak Surya berjalan mendekat, tongkat mengetuk lantai"))],
        [("surya", None, F(face="smirk", push=True, desc="MCU Pak Surya tersenyum dingin"))],
        [("raka_dim", None, F(face="dingin", desc="MCU Raka dingin, waspada"))],
        [("surya", 2.0, F(face="dingin", desc="MCU Pak Surya")), ("surya", None, F(face="smirk", close=True, desc="CU Pak Surya tersenyum kejam"))],
        [("raka_fist", 1.4, F(desc="close-up tangan Raka mengepal gemetar")), ("ding_red", 0.9, F(desc="DING: kilat merah, panel merah"))],
        [("panel_ball", 2.8, F(text=["PEMINDAIAN SELESAI", "SURYA DARMAWAN"], face="warn", room="ballDim", desc="panel merah")),
         ("raka_panel_ball", None, F(face="dingin", text=["MUSUH"], room="ballDim", desc="Raka, panel merah melayang (Sistem bicara)"))],
        [("surya", None, F(face="smirk", desc="MCU Pak Surya meremehkan"))],
        [("photo_drop", 1.7, F(desc="insert: foto lama ayah Raka yang robek jatuh ke lantai")), ("surya_leave", 1.3, F(desc="Pak Surya pergi, tongkat mengetuk"))],
        [("suite_wide", 2.2, F(desc="wide: suite presiden malam, lampu kota, Raka sendirian di meja")), ("photo_desk", 1.6, F(desc="insert: foto robek disatukan di meja"))],
        [("panel_suite", 2.8, F(text=["MISI UTAMA", "KONTRAK PELABUHAN", "DALAM 3 HARI"], desc="panel")),
         ("panel_suite", None, F(text=["LAWAN:", "DARMAWAN GROUP"], desc="panel"))],
        [("raka_suite", None, F(face="dingin", desc="MCU Raka di suite"))],
        [("panel_suite", None, F(text=["HADIAH:", "REKAMAN MALAM ITU"], desc="panel"))],
        [("raka_suite", 1.9, F(face="sedih", desc="MCU Raka goyah pada 'Ayah...'")), ("raka_suite", None, F(face="tegas", close=True, push=True, desc="CU Raka dingin, tekad"))],
        [("house_wide", 1.9, F(desc="wide: rumah Hartono malam (hijau gelap), Bu Ratih membanting map tagihan")), ("bills_insert", 0.9, F(desc="insert: tagihan dibanting")),
         ("kevin_leave", 1.0, F(desc="Kevin pergi tanpa menoleh")), ("phone_contact", 1.4, F(desc="insert: layar ponsel, nama 'Raka', jempol ragu"))],
        [("nadia_house", None, F(face="sedih", desc="MCU Nadia cemas, ponsel di telinga"))],
        [("raka_phone", 2.4, F(face="dingin", desc="MCU Raka menelepon, dingin")), ("raka_phone", None, F(face="dingin", close=True, desc="CU Raka"))],
        [("phone_hangup", 1.5, F(desc="insert: panggilan berakhir, air mata jatuh ke layar")), ("nadia_cry", 1.1, F(desc="Nadia menangis"))],
        [("car_drive", 2.4, F(desc="interior mobil malam: Raka menyetir, lampu jalan menyapu")), ("headlights", 1.1, F(desc="lampu sorot mobil hitam mendekat"))],
        [("car_panel", None, F(text=["PERINGATAN", "DIIKUTI", "50 METER"], desc="Raka menyetir, panel merah (Sistem bicara)"))],
        [("mirror", 2.3, F(desc="insert: kaca spion, mobil hitam tanpa plat, silau")), ("glare", 1.0, F(desc="silau lampu memenuhi layar"))],
    ]


def hook(shots, lines, subs, clips, vo, rows):
    """flash-forward 0–~5 s (NO recap): Surya's line, the fist + red panel, the torn photo, flash, 'BEBERAPA MENIT SEBELUMNYA...'"""
    src = next(b["teks"] for b in rows if b["teks"].startswith("Tentu. Ayahmu"))
    pcm, ws = vo[src]
    i0 = next(i for i, w in enumerate(ws) if re.sub(r"[^a-z]", "", w["w"].lower()) == "ayahmu")
    a0 = max(0.0, ws[i0]["s"] - 0.03)
    hk = pcm[int(a0 * SR):].copy()
    f = int(0.01 * SR)
    hk[:f] *= np.linspace(0, 1, f)
    hws = [{"w": w["w"], "s": round(w["s"] - a0, 3), "e": round(w["e"] - a0, 3)} for w in ws[i0:]]
    hd = len(hk) / SR
    HK = [("hk2_surya", max(1.6, hd + 0.3)), ("hk2_fist", 1.0), ("hk2_photo", 1.0), ("hk2_flash", 0.35), ("hk2_caption", 0.9)]
    t, at = 0.0, {}
    for sid, d in HK:
        at[sid] = t
        shots.append({"id": sid, "start": round(t, 3), "end": round(t + d, 3), "row": -1, "desc": "hook flash-forward",
                      **({"text": ["MUSUH DITEMUKAN"]} if sid == "hk2_fist" else {})})
        t += d
    vs = at["hk2_surya"] + 0.12
    clips.append((hk, vs, "surya"))
    lines.append({"who": "surya", "start": round(vs, 3), "end": round(vs + hd, 3), "words": hws, "text": "Ayahmu berlutut di kakiku sebelum mati."})
    cw = R.colour_words(" ".join(w["w"] for w in hws), "surya", KEYWORDS, PHRASES)
    for idx, s, e in R.phrases(hws, hd):
        subs.append({"who": "surya", "start": round(vs + s, 3), "end": round(min(at["hk2_fist"], vs + min(e, hd) + (0.1 if e >= hd else 0)), 3), "words": [cw[j] for j in idx]})
    return t, at


def extras(shots, lines):
    first = lambda sid: next(s for s in shots if s["id"] == sid)["start"]
    ding = first("ding_red") + 0.1
    car = next(s for s in shots if s["id"] == "car_panel")["start"]
    return {"ding": ding, "dings": [round(ding, 3), round(car + 0.05, 3)], "hit": first("ding_red")}


def mix(tl, out_wav):
    n = int((tl["total"] + 0.5) * SR)
    voice = np.zeros(n, np.float32)
    for x, st, who in tl["clips"]:
        D.place(voice, D.rms_norm(x, -19), st)
    hop = SR // R.FPS
    nf = int(tl["total"] * R.FPS) + 2
    env = np.array([np.sqrt(np.mean(voice[i * hop:(i + 1) * hop] ** 2)) if i * hop < n else 0 for i in range(nf)])
    env = np.clip(env / (np.percentile(env[env > 0], 90) + 1e-9), 0, 1)
    amp = [round(float(v), 3) for v in env]
    shots, cues, hk = tl["shots"], tl["cues"], tl["hk"]
    first = lambda sid: next(s for s in shots if s["id"] == sid)["start"]
    span = lambda rows_: [(s["start"], s["end"]) for s in shots if s["row"] in rows_]
    ball, suite, house, car = span(range(-1, 8)), span(range(8, 13)), span(range(13, 17)), span(range(17, 21))
    # ---- ambience: emptying ballroom (thin murmur, getting quieter), city night through the suite glass, quiet house, car interior
    crowd = D.rms_norm(D.lp(loop_to(blend((0.6, bsb("3515", 5, 100)), (0.4, bsb("0684", 20, 95))), n, 2.0), 0.35), -42)
    fade_out = np.ones(n, np.float32)
    k0, k1 = int(cues[0] * SR), int(cues[3] * SR)
    fade_out[k0:k1] = np.linspace(1, 0.25, k1 - k0)
    fade_out[k1:] = 0.25
    crowd *= env_mask(n, ball, 0.04) * fade_out
    city = D.rms_norm(D.lp(loop_to(bsb("0680", 2, 75), n, 2.0), 0.15), -40) * env_mask(n, suite, 0.04)
    hum = D.rms_norm(D.lp(loop_to(bsb("0621", 2, 60), n, 2.0), 0.1), -48) * env_mask(n, house, 0.04)
    cabin = D.rms_norm(D.lp(loop_to(bsb("3099", 30, 90), n, 2.0), 0.2), -33) * env_mask(n, car, 0.04)
    amb = crowd + city + hum + cabin
    fx = np.zeros(n, np.float32)
    P = lambda clip, at, db: D.place(fx, D.rms_norm(clip, db), at)
    boom = D.lp(speed(bsb("1806"), 0.75), 0.08)
    cane = D.lp(bsb("1025", 0.35, 2.2), 0.3)
    # hook
    P(room(boom, "hall", 0.35), hk["hk2_surya"] + 0.02, -21)
    P(room(cane, "hall", 0.4), hk["hk2_surya"] + 0.05, -31)
    P(room(blend((0.75, bsb("1689", 0.0, 2.0, fade_out=1.0)), (0.35, bsb("2553", 0.0, 2.0, fade_out=1.0))), "hall", 0.3), hk["hk2_fist"] + 0.05, -23)
    P(room(bsb("3239"), "hall", 0.2), hk["hk2_photo"] + 0.1, -30)
    P(room(bsb("1796"), "hall", 0.2), hk["hk2_flash"] - 0.1, -26)
    P(room(boom, "hall", 0.4), hk["hk2_caption"], -27)
    # ballroom
    w0 = first("surya_walk")
    for k in range(3):
        P(room(cane, "hall", 0.4), w0 + 0.1 + k * 0.85, -30 - k)
    P(room(D.lp(bsb("0606", 0.25, 2.6), 0.4), "hall", 0.3), w0 + 0.3, -34)
    P(room(bsb("1796"), "hall", 0.2), first("raka_fist") - 0.3, -32)
    P(room(blend((0.75, bsb("1689", 0.0, 3.0, fade_out=1.5)), (0.35, bsb("2553", 0.0, 3.0, fade_out=1.5))), "hall", 0.35), tl["ding"], -22)
    P(room(boom, "hall", 0.35), tl["ding"], -25)
    P(room(bsb("3239"), "hall", 0.25), first("photo_drop") + 0.25, -30)
    P(room(cane, "hall", 0.45), first("surya_leave") + 0.05, -32)
    # suite
    P(room(D.hp(bsb("0785", 1.25, 0.6), 0.05), "out", 0.1), first("photo_desk") + 0.2, -33)
    # house
    h0 = first("house_wide")
    P(room(blend((0.8, bsb("1410")), (0.5, D.hp(bsb("0785", 0.25, 0.6), 0.05))), "hall", 0.15), h0 + 0.45, -25)
    P(room(bsb("1410"), "hall", 0.15), first("bills_insert") + 0.05, -27)
    if (D.SFX / "oga" / "door_open_01.ogg").exists():
        P(room(seg(D.SFX / "oga" / "door_open_01.ogg"), "hall", 0.2), first("kevin_leave") + 0.4, -31)
    P(D.lp(seg(SFXD / "bsb-1614.wav", 0.0, 1.4), 0.3) if (SFXD / "bsb-1614.wav").exists() else bsb("2645", 0.0, 1.2), first("phone_contact") + 0.6, -33)
    P(bsb("3355"), first("phone_hangup") + 0.05, -27)
    P(bsb("1610", 0.9, 1.6, fade_out=0.2), first("phone_hangup") + 0.35, -34)
    # car
    P(bsb("1021", 0.3, 2.2), first("car_drive") + 0.3, -33)
    P(D.lp(bsb("2987", 4.0, 3.0, fade_in=0.8, fade_out=0.8), 0.2), first("headlights") - 0.6, -29)
    P(blend((0.75, bsb("1689", 0.0, 2.0, fade_out=1.0)), (0.35, bsb("2553", 0.0, 2.0, fade_out=1.0))), first("car_panel") + 0.05, -25)
    P(room(boom, "out", 0.3), first("glare") + 0.05, -23)
    # heartbeat under the threat and the chase
    beat = D.lp(bsb("0243"), 0.1)
    hb = np.zeros(n, np.float32)
    for a, b in ((cues[1], cues[8]), (cues[17], tl["total"] - 2.0)):
        k = a
        while k < b:
            D.place(hb, beat, k)
            k += 60 / 74
    fx += D.rms_norm(hb, -40) * (1 - 0.6 * env_mask(n, [(l["start"], l["end"]) for l in tl["lines"]], 0.1))
    # ---- music: Kevin MacLeod CC BY, edited to the scenes; never silent
    y = np.zeros(n, np.float32)

    def put(name, at, start, dur, db, fin=1.0, fout=1.5):
        x = seg(MUSD / name, start, dur, fade_in=fin, fade_out=fout)
        D.place(y, D.rms_norm(x, db), at)
    he = tl["hook_end"]
    put("Impact-Prelude.mp3", 0.0, 97.0, hk["hk2_flash"] + 0.3, -24, fin=0.02, fout=0.25)
    put("Long-Note-Four.mp3", hk["hk2_caption"], 0.0, cues[8] - hk["hk2_caption"] + 1.0, -28, fin=0.4, fout=1.5)
    put("Heartbreaking.mp3", cues[8] - 0.5, 0.0, cues[17] - cues[8] + 1.0, -28, fin=1.5, fout=1.2)
    put("Dark-Times.mp3", cues[17] - 0.3, 4.0, tl["total"] - cues[17] + 0.5, -27, fin=0.8, fout=2.0)
    duck = 1 - (1 - 10 ** (-9 / 20)) * env_mask(n, [(l["start"] - 0.08, l["end"] + 0.1) for l in tl["lines"]], 0.1)
    mixd = voice + amb + fx + y * duck
    raw = out_wav.with_suffix(".raw.wav")
    D._write_wav(raw, np.stack([mixd, mixd], 1))
    import json
    import subprocess
    m = subprocess.run([D.FFMPEG, "-hide_banner", "-i", str(raw), "-af", "loudnorm=I=-14:TP=-2:LRA=11:print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    js = json.loads(m[m.rfind("{"): m.rfind("}") + 1])
    af = (f"loudnorm=I=-14:TP=-2:LRA=11:measured_I={js['input_i']}:measured_TP={js['input_tp']}:measured_LRA={js['input_lra']}:"
          f"measured_thresh={js['input_thresh']}:offset={js['target_offset']}:linear=true,alimiter=limit=0.74:attack=1:release=40:level=false")
    subprocess.run([D.FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw), "-af", af, "-ar", str(SR), "-c:a", "pcm_s16le", str(out_wav)], check=True)
    raw.unlink()
    return amp


EP = {"key": KEY, "story": R.ROOT / "data" / "drama" / f"{KEY}.json", "plan": plan, "hook": hook, "extras": extras, "mix": mix,
      "hook_card_end": 3.7, "ending_id": "ending2", "musik": ["kevin-impact-prelude", "kevin-long-note-four", "kevin-heartbreaking", "kevin-dark-times"], "kw": (KEYWORDS, PHRASES), "close_ids": ("raka_dim", "raka_suite", "raka_phone", "surya", "nadia_house")}
