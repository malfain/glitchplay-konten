"""Glitchplay Dracin: the reusable LIBRARY a generic episode JSON refers to by id (ROUTINE_DRACIN.md documents it).

Everything here has a twin in tools/remotion/src/DramaDracin.tsx (GSET, LOOK, GINSERT, effects); tools/dracin_check.py
validates an episode against these lists, tools/dracin.py builds the shot list + the sound mix from them, and
tools/dracin_suara.py (Penata Suara) uses the tag tables to find sounds the catalogue still lacks.
"""
import re

# ---------------------------------------------------------------- sets (backgrounds)
# id: (description, catalogue ambience tags, ambience level dB, default rain, reverb room)
SETS = {
    "ballroom": ("ballroom hotel emas hangat, pesta (siang/malam)", ["pesta", "kerumunan"], -37, False, "hall"),
    "ballroom_redup": ("ballroom yang mulai kosong, emas meredup", ["kerumunan-tipis"], -42, False, "hall"),
    "jalan_hujan": ("jalan depan hotel, hujan malam (biru)", ["hujan"], -31, True, "out"),
    "suite_malam": ("suite presiden hotel malam, lampu kota di kaca", ["kota-malam"], -40, False, "room"),
    "rumah_hartono": ("ruang tamu rumah keluarga Hartono malam (hijau gelap)", ["rumah-sepi"], -46, False, "room"),
    "mobil_malam": ("interior mobil malam, lampu jalan menyapu", ["mobil-kabin"], -33, False, "car"),
    "kantor": ("kantor direktur modern siang, jendela gedung tinggi", ["kantor"], -42, False, "room"),
    "ruang_rapat": ("ruang rapat perusahaan, meja panjang, layar presentasi", ["kantor"], -44, False, "room"),
    "lobi_hotel": ("lobi hotel siang, lantai marmer, meja resepsionis", ["lobi"], -40, False, "hall"),
    "rs_lorong": ("lorong rumah sakit, lampu neon pucat", ["rumah-sakit"], -42, False, "room"),
    "kafe": ("kafe hangat, lampu gantung, jendela jalan", ["kafe"], -40, False, "room"),
    "rumah_sederhana": ("rumah sederhana Raka & ayah (kilas balik, sepia)", ["rumah-sepi"], -46, False, "room"),
    "pelabuhan": ("pelabuhan / tumpukan kontainer malam, derek, laut", ["pelabuhan"], -36, False, "out"),
    "pengadilan": ("ruang sidang pengadilan, panel kayu, meja hakim", ["ruang-sidang"], -46, False, "hall"),
    "kantor_polisi": ("kantor polisi, dinding biru, meja interogasi", ["kantor-polisi"], -44, False, "room"),
}

# ---------------------------------------------------------------- characters (2D flat puppets)
# id: (subtitle name, description); the fixed Gemini voice of every speaking character is in data/drama/suara.json
TOKOH = {
    "raka": ("RAKA", "tokoh utama; kemeja biru (basah di set hujan atau 'basah': true)"),
    "nadia": ("NADIA", "mantan istri Raka, gaun merah"),
    "ratih": ("BU RATIH", "mantan ibu mertua, kebaya kuning"),
    "kevin": ("KEVIN", "pacar Nadia, jas putih"),
    "surya": ("PAK SURYA", "Surya Darmawan, rambut putih, jas hitam, tongkat naga"),
    "manajer": ("MANAJER", "manajer hotel, jas gelap, papan nama emas"),
    "tamu": ("TAMU", "tamu pesta (figuran, wide shot)"),
    "asisten_pria": ("ASISTEN", "asisten pria berkacamata, jas abu"),
    "asisten_wanita": ("ASISTEN", "asisten wanita, blazer biru tua, rambut panjang"),
    "preman": ("PREMAN", "preman / bodyguard, kaus hitam, kacamata hitam"),
    "dokter": ("DOKTER", "dokter, jas putih, stetoskop"),
    "polisi": ("POLISI", "polisi, seragam cokelat, topi"),
    "pengacara": ("PENGACARA", "pengacara, jas biru tua, kacamata, map"),
    "ayah": ("AYAH", "ayah Raka (kilas balik), kemeja batik cokelat, kumis"),
    "laksmi": ("LAKSMI", "Laksmi Darmawan, putri Surya, CEO dingin, blazer hitam, rambut panjang"),
    "hadi": ("PAK HADI", "Pak Hadi, pengusaha tua pemegang suara tender, rambut putih, batik hijau"),
}
EKSPRESI = ["netral", "dingin", "sinis", "smirk", "sedih", "kaget", "panik", "tawa", "tegas", "nangis"]
POSE = ["diam", "telepon", "tunjuk", "map", "tongkat", "bungkuk", "gemetar", "tangan_terbuka", "kue"]
FRAMING = ["mcu", "cu", "low", "two", "ots", "wide", "panel", "insert"]

# ---------------------------------------------------------------- inserts (full-frame props)
# id: (description, catalogue sfx tags played on the cut)
INSERTS = {
    "dokumen": ("dokumen / kontrak, 'teks': [judul, ...]", ["kertas"]),
    "tanda_tangan": ("tangan gemetar menandatangani dokumen, 'teks': [judul]", ["kertas", "pena"]),
    "ponsel_notif": ("layar ponsel, notifikasi, 'teks': [aplikasi, judul, isi]", ["notifikasi"]),
    "ponsel_panggilan": ("layar ponsel memanggil, 'teks': [nama]", ["telepon-sambung"]),
    "ponsel_berakhir": ("panggilan berakhir + air mata, 'teks': [nama]", ["telepon-putus"]),
    "ponsel_chat": ("chat ponsel, 'teks': [nama, pesan1, pesan2, ...]", ["notifikasi"]),
    "foto": ("foto lama, 'robek': true = robek di lantai, 'teks': [keterangan]", ["kertas-robek"]),
    "uang": ("notifikasi m-banking / saldo, 'teks': [judul, jumlah]", ["notifikasi", "uang"]),
    "kunci": ("kunci di telapak tangan, 'teks': [label]", ["kunci"]),
    "flashdisk": ("flashdisk / rekaman, 'teks': [label]", ["klik"]),
    "spion": ("kaca spion, mobil hitam tanpa plat", ["mobil-lewat"]),
    "lampu_mobil": ("lampu sorot mobil mendekat (silau)", ["mobil-lewat"]),
    "tagihan": ("map tagihan dibanting, cap JATUH TEMPO", ["banting-map"]),
    "kartu_nama": ("kartu nama, 'teks': [nama, jabatan]", ["kertas"]),
    "tangan_kepal": ("tangan mengepal gemetar", ["kain"]),
    "kue": ("kotak kue jatuh ke lantai", ["jatuh-kotak"]),
    "kartu_teks": ("kartu teks hitam besar (mis. 'BEBERAPA MENIT SEBELUMNYA...'), 'teks': [baris]", ["whoosh"]),
}

# ---------------------------------------------------------------- effects (overlays)
# id: (description, catalogue sfx tags)
EFEK = {
    "ding": ("DING Sistem: kilat putih + panel biru kecil", ["ding-sistem"]),
    "ding_merah": ("DING peringatan: kilat merah + panel merah", ["ding-sistem", "hantaman"]),
    "flash": ("kilat putih di awal shot", ["whoosh"]),
    "putih": ("layar memutih penuh (transisi hook)", ["whoosh"]),
    "hujan": ("hujan di depan layar", []),
    "vignette": ("vignette gelap lebih kuat", []),
    "push": ("push-in kamera pelan", []),
    "tint_merah": ("rona merah (penjahat / ancaman)", []),
    "sepia": ("sepia + butiran (kilas balik)", []),
    "goyang": ("kamera bergetar (benturan)", ["hantaman"]),
    "silau": ("silau putih memenuhi layar di akhir shot", ["hantaman"]),
    "siluet": ("tokoh jadi siluet gelap bermata merah (penjahat misterius)", ["hantaman"]),
}

MOODS = ["hina", "tegang", "sistem", "haru", "menang", "cliffhanger"]
# scene mood → music moods in the catalogue (first that has an unused track wins)
MOOD_MUSIK = {
    "hina": ["sedih", "tegang"],
    "tegang": ["tegang", "misteri"],
    "sistem": ["epik-bangun", "misteri"],
    "haru": ["haru", "sedih"],
    "menang": ["epik", "epik-bangun"],
    "cliffhanger": ["misteri", "tegang"],
}
HEARTBEAT_MOODS = {"hina", "tegang", "cliffhanger"}

# action-line keywords → catalogue sfx tags (the Penata Suara adds what is missing)
KATA_SFX = [
    (r"\bpintu\b.*\b(terbuka|dibuka|membuka)|membuka pintu|pintu terbuka", "pintu-berat"),
    (r"membanting pintu|pintu dibanting|banting pintu", "pintu-banting"),
    (r"\btampar|menampar", "tamparan"),
    (r"\bpukul|meninju|tinju|hantam", "pukulan"),
    (r"\btertawa|menertawakan|tawa\b", "tawa-kerumunan"),
    (r"terkesiap|terkejut|terdiam|membeku|kaget", "kerumunan-kaget"),
    (r"tepuk tangan|bertepuk", "tepuk-tangan"),
    (r"\bkaca\b.*pecah|gelas.*pecah|pecah", "kaca-pecah"),
    (r"\blangkah|berjalan|melangkah", "langkah-marmer"),
    (r"\btongkat", "tongkat"),
    (r"\bmobil\b.*(mendekat|lewat|mengikuti)|lampu sorot", "mobil-lewat"),
    (r"\brem\b|mengerem|ban berdecit", "rem-mobil"),
    (r"pintu mobil", "pintu-mobil"),
    (r"\bmengetik|keyboard|laptop", "mengetik"),
    (r"\blift\b", "lift-ding"),
    (r"\bkertas|\bmap\b|dokumen|kontrak|berkas", "kertas"),
    (r"membanting map|membanting|dibanting", "banting-map"),
    (r"\bdering|berdering|menelepon|telepon masuk", "telepon-dering"),
    (r"\bgetar|bergetar", "ponsel-getar"),
    (r"\bjatuh\b", "jatuh-kotak"),
    (r"\bhujan|petir|guntur", "petir"),
    (r"\bkamera|jepret|wartawan", "kamera-jepret"),
    (r"\bsirene|polisi datang", "sirene"),
    (r"\bborgol", "borgol"),
    (r"\bpalu\b|hakim mengetuk", "palu-sidang"),
    (r"\bmonitor jantung|ekg|detak monitor", "monitor-jantung"),
    (r"\bklakson", "klakson"),
    (r"\bkapal|peluit kapal|terompet kapal", "terompet-kapal"),
    (r"\bmenangis|isak", "isak"),
]


def kata_tags(text):
    t = text.lower()
    return [tag for pat, tag in KATA_SFX if re.search(pat, t)]


def as_list(x):
    if x is None:
        return []
    return x if isinstance(x, list) else [x]


def shot_specs(line):
    """the line's explicit shot specs (dict or list of dicts), [] when it uses the defaults"""
    return [s for s in as_list(line.get("shot")) if isinstance(s, dict)]


def needed_tags(story):
    """every catalogue tag the episode's mix will ask for: {"ambience": set, "sfx": set, "musik": set}"""
    amb, sfx, mus = set(), set(), set()
    for sc in story.get("adegan", []):
        if sc.get("set") in SETS:
            amb.update(SETS[sc["set"]][1])
        mus.update(MOOD_MUSIK.get(sc.get("mood"), [])[:1])
        for b in sc.get("baris", []):
            if b.get("siapa") == "aksi":
                sfx.update(kata_tags(b.get("teks", "")))
            for s in shot_specs(b):
                if s.get("insert") in INSERTS:
                    sfx.update(INSERTS[s["insert"]][1])
                for e in as_list(s.get("efek")):
                    if e in EFEK:
                        sfx.update(EFEK[e][1])
                if s.get("set") in SETS:
                    amb.update(SETS[s["set"]][1])
    for s in as_list((story.get("hook") or {}).get("shot")):
        if isinstance(s, dict) and s.get("insert") in INSERTS:
            sfx.update(INSERTS[s["insert"]][1])
    sfx.update(["ding-sistem", "whoosh", "hantaman", "detak-jantung"])
    mus.add("hook")
    return {"ambience": amb, "sfx": sfx, "musik": mus}
