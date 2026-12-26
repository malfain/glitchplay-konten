#!/usr/bin/env python3
"""Penata Suara Glitchplay Dracin (agent dc_sound): the sound catalogue data/drama/suara-pustaka.json.

Every sound the Dracin mix may use is a REAL recording with a clear free licence, listed once in the catalogue with
tags; tools/dracin.py picks sounds by tag (scene set → ambience, action words / inserts / effects → SFX, scene mood →
music), varies the variants, never repeats the previous episode's music, and writes the credits from the entries it
actually used. Files live under ~/.glitchplay/assets/<file> and, for the GitHub runners, in the release
"dracin-assets" (tools/dracin_assets.py pack|fetch).

  tools/dracin_suara.py cari [--ep data/drama/dracin-03.json] [--unduh]
        which tags the episode needs that the catalogue lacks (or has only one variant of); --unduh searches
        BigSoundBank (CC0) for them and downloads + catalogues the first fitting results
  tools/dracin_suara.py cari-bsb "door slam"            search BigSoundBank, print id + title (nothing downloaded)
  tools/dracin_suara.py tambah-bsb 0063 telepon-dering[,tag2] [--jenis sfx|ambience] [--mood m1,m2]
  tools/dracin_suara.py tambah-kevin "Sad Trio" sedih,haru
  tools/dracin_suara.py cek                              every catalogue file exists locally, licence + credit present
  tools/dracin_suara.py pack                             upload the catalogue's files to the release dracin-assets

Rules (ROUTINE_DRACIN.md "Penata Suara"): legal free sources only (CC0, CC BY with the credit line, Pixabay licence);
downloading them needs no permission; requests carry no personal data; never log in or get around a bot block; never
synthesise an effect unless no legal recording exists, and report it if so.
"""
import argparse
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUSTAKA = ROOT / "data" / "drama" / "suara-pustaka.json"
A = Path.home() / ".glitchplay" / "assets"
UA = {"User-Agent": "Mozilla/5.0 (compatible; GlitchplayPenataSuara/1.0)"}
CC0_BSB = "BigSoundBank (bigsoundbank.com), CC0"
KEVIN = '"{t}" Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0 License'

# what to search on BigSoundBank for each tag (English site); first query that gives results wins
QUERY = {
    "kantor": ["office", "open space"], "lobi": ["hotel lobby", "hall crowd"], "rumah-sakit": ["hospital", "corridor"],
    "kafe": ["cafe", "restaurant"], "pelabuhan": ["harbour", "port"], "ruang-sidang": ["courtroom", "room tone"],
    "kantor-polisi": ["police radio", "office"], "kota-malam": ["city night"], "rumah-sepi": ["clock ticking", "night"],
    "mobil-kabin": ["car interior"], "hujan": ["rain"], "pesta": ["crowd"], "kerumunan": ["crowd"], "kerumunan-tipis": ["walla"],
    "tamparan": ["slap"], "pukulan": ["punch"], "pintu-banting": ["door slam"], "pintu-berat": ["door creak"], "pintu": ["door"],
    "kaca-pecah": ["glass break"], "mengetik": ["typing", "keyboard"], "lift-ding": ["elevator"], "telepon-dering": ["phone ring", "ringtone"],
    "tepuk-tangan": ["applause"], "rem-mobil": ["brake"], "pintu-mobil": ["car door"], "kamera-jepret": ["camera shutter"],
    "sirene": ["siren"], "borgol": ["handcuffs"], "palu-sidang": ["gavel"], "monitor-jantung": ["electrocardiogram"],
    "klakson": ["horn car"], "terompet-kapal": ["foghorn", "boat horn"], "isak": ["crying", "sob"], "kunci": ["keys"],
    "klik": ["click"], "kain": ["clothes"], "uang": ["coins"], "notifikasi": ["notification"], "ponsel-getar": ["vibrator"],
    "langkah-marmer": ["steps marble", "step"], "tawa-kerumunan": ["laughter"], "kerumunan-kaget": ["surprise", "exclamation"],
    "kertas": ["paper"], "kertas-robek": ["torn paper"], "banting-map": ["book closed"], "jatuh-kotak": ["box fall"],
    "petir": ["thunder"], "whoosh": ["whoosh"], "hantaman": ["impact", "explosion"], "detak-jantung": ["heartbeat"],
    "telepon-sambung": ["ringback"], "telepon-putus": ["phone hung up", "busy tone"], "mobil-lewat": ["car passing"],
    "tongkat": ["blows"], "pena": ["pencil signature"], "ding-sistem": ["triangle"],
}


def load():
    return json.loads(PUSTAKA.read_text(encoding="utf-8")) if PUSTAKA.exists() else {"catatan": "", "suara": []}


def save(cat):
    cat["suara"].sort(key=lambda e: (e["jenis"], e["id"]))
    PUSTAKA.write_text(json.dumps(cat, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def get(url, timeout=60):
    import ssl
    try:
        import certifi
        ctx = ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        ctx = ssl.create_default_context()
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout, context=ctx) as r:
        return r.read()


def bsb_search(q, n=10):
    html = get("https://bigsoundbank.com/search?q=" + urllib.parse.quote(q)).decode("utf-8", "replace")
    out, seen = [], set()
    for slug, num, title in re.findall(r"href='/([a-z0-9-]+-s(\d{4})\.html)'>([^<&]+)", html, re.I):
        if num not in seen and not title.startswith("more"):
            seen.add(num)
            out.append((num, title.strip(), slug))
    return out[:n]


def add_bsb(cat, num, tags, jenis="sfx", mood=(), title=None, slug=None):
    num = f"{int(num):04d}"
    eid = f"bsb-{num}"
    have = next((e for e in cat["suara"] if e["id"] == eid), None)
    if have:
        have["tag"] = sorted(set(have["tag"]) | set(tags))
        return have
    if slug is None or title is None:
        hit = next((h for h in bsb_search(num, 30) if h[0] == num), None)
        title, slug = (hit[1], hit[2]) if hit else (title or f"#{num}", slug)
    if slug:
        page = get(f"https://bigsoundbank.com/{slug}").decode("utf-8", "replace")
        if "CC0" not in page:
            raise SystemExit(f"[suara] BigSoundBank #{num} tidak berlisensi CC0: dilewati")
    wav = A / "sfx" / "dracin" / f"{eid}.wav"
    f = wav if wav.exists() else A / "sfx" / "dracin" / f"{eid}.mp3"
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(get(f"https://bigsoundbank.com/UPLOAD/mp3/{num}.mp3", 120))
    e = {"id": eid, "file": str(f.relative_to(A)), "jenis": jenis, "tag": sorted(set(tags)), "mood": list(mood),
         "judul": title, "lisensi": "CC0", "sumber": f"https://bigsoundbank.com/{slug or ''}",
         "kredit": f"BigSoundBank #{num} \"{title}\" (CC0)"}
    cat["suara"].append(e)
    print(f"[suara] + {eid} {title} {tags}")
    return e


def add_kevin(cat, title, moods, tags=()):
    eid = "kevin-" + re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    have = next((e for e in cat["suara"] if e["id"] == eid), None)
    if have:
        have["mood"] = sorted(set(have["mood"]) | set(moods))
        return have
    name = re.sub(r"[^A-Za-z0-9]+", "-", title).strip("-") + ".mp3"
    f = A / "music" / name
    url = "https://incompetech.com/music/royalty-free/mp3-royaltyfree/" + urllib.parse.quote(title) + ".mp3"
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(get(url, 300))
    e = {"id": eid, "file": str(f.relative_to(A)), "jenis": "musik", "tag": sorted(set(tags)), "mood": sorted(set(moods)),
         "judul": title, "lisensi": "CC BY 4.0", "sumber": url, "kredit": KEVIN.format(t=title)}
    cat["suara"].append(e)
    print(f"[suara] + {eid} {moods}")
    return e


def have_tag(cat, tag, jenis=None):
    return [e for e in cat["suara"] if tag in e["tag"] and (jenis is None or e["jenis"] == jenis)]


def have_mood(cat, mood):
    return [e for e in cat["suara"] if e["jenis"] == "musik" and mood in e["mood"]]


def cari(ep=None, unduh=False):
    sys.path.insert(0, str(ROOT / "tools"))
    import dracin_lib as L
    cat = load()
    if ep:
        need = L.needed_tags(json.loads(Path(ep).read_text(encoding="utf-8")))
    else:  # whole library
        need = {"ambience": {t for s in L.SETS.values() for t in s[1]},
                "sfx": {t for _, t in L.KATA_SFX} | {t for i in L.INSERTS.values() for t in i[1]} | {t for e in L.EFEK.values() for t in e[1]},
                "musik": {m for ms in L.MOOD_MUSIK.values() for m in ms} | {"hook"}}
    kurang = []
    for t in sorted(need["ambience"]):
        if not have_tag(cat, t, "ambience"):
            kurang.append(("ambience", t))
    for t in sorted(need["sfx"]):
        if not have_tag(cat, t):
            kurang.append(("sfx", t))
    for m in sorted(need["musik"]):
        if len(have_mood(cat, m)) < 2:
            kurang.append(("musik", m))
    if not kurang:
        print("[suara] katalog lengkap untuk " + (ep or "seluruh pustaka"))
        return 0
    for jenis, t in kurang:
        print(f"[suara] KURANG {jenis}: {t}")
    if not unduh:
        return 1
    left = 0
    for jenis, t in kurang:
        if jenis == "musik":
            print(f"[suara] musik '{t}': tambahkan manual (tambah-kevin \"Judul\" {t}); tidak dicari otomatis")
            left += 1
            continue
        got = None
        for q in QUERY.get(t, [t.replace("-", " ")]):
            hits = bsb_search(q)
            if hits:
                num, title, slug = hits[0]
                got = add_bsb(cat, num, [t], jenis, title=title, slug=slug)
                break
        if not got:
            print(f"[suara] tidak ketemu rekaman legal untuk '{t}': LAPORKAN (jangan disintesis)")
            left += 1
    save(cat)
    return 1 if left else 0


def cek():
    cat = load()
    bad = 0
    for e in cat["suara"]:
        miss = [k for k in ("id", "file", "jenis", "tag", "lisensi", "sumber", "kredit") if k not in e]
        if miss or not (A / e["file"]).exists():
            print(f"[suara] {e.get('id')}: {'kolom kurang ' + str(miss) if miss else 'file tidak ada ' + e['file']}")
            bad += 1
    print(f"[suara] {len(cat['suara'])} entri, {bad} bermasalah")
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["cari", "cari-bsb", "tambah-bsb", "tambah-kevin", "cek", "pack"])
    ap.add_argument("arg", nargs="*")
    ap.add_argument("--ep")
    ap.add_argument("--unduh", action="store_true")
    ap.add_argument("--jenis", default="sfx", choices=["sfx", "ambience"])
    ap.add_argument("--mood", default="")
    a = ap.parse_args()
    if a.cmd == "cari":
        return cari(a.ep, a.unduh)
    if a.cmd == "cari-bsb":
        for num, title, _ in bsb_search(" ".join(a.arg), 20):
            print(num, title)
        return 0
    if a.cmd == "tambah-bsb":
        cat = load()
        add_bsb(cat, a.arg[0], a.arg[1].split(","), a.jenis, [m for m in a.mood.split(",") if m])
        save(cat)
        return 0
    if a.cmd == "tambah-kevin":
        cat = load()
        add_kevin(cat, a.arg[0], a.arg[1].split(","))
        save(cat)
        return 0
    if a.cmd == "cek":
        return cek()
    sys.path.insert(0, str(ROOT / "tools"))
    import dracin_assets
    return dracin_assets.pack()


if __name__ == "__main__":
    sys.exit(main())
