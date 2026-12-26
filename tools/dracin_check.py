#!/usr/bin/env python3
"""Validate a Glitchplay Dracin episode JSON before it may be voiced (ROUTINE_DRACIN.md).

  tools/dracin_check.py data/drama/dracin-03.json            report errors + warnings, exit 1 on any error
  tools/dracin_check.py data/drama/dracin-03.json --tulis    and, when clean, write "cek": {"status": "lolos", ...}

Checks: every library id exists (sets, characters, expressions, poses, framings, inserts, effects, moods); at most 4
speaking characters split into EXACTLY 2 Gemini requests of 2 speakers, A = raka + sistem, all with a fixed voice in
data/drama/suara.json; a hook block whose line is spoken in the episode; no recap phrases; a title card; a BERSAMBUNG
ending; 14–20 spoken lines (≈90–110 s); unique line texts; YouTube title/description rules. dracin-01/02 (bespoke
shot plans) only get warnings for the generic-only rules.
"""
import argparse
import datetime as dt
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import dracin_lib as L  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
RECAP = [r"episode kemarin", r"sebelumnya di\b", r"episode sebelumnya", r"episode lalu", r"di episode \d", r"previously", r"kemarin kita"]
BRANDS = [r"\biphone\b", r"\bsamsung\b", r"\bgojek\b", r"\bgrab\b", r"\btokopedia\b", r"\bshopee\b", r"\bbca\b", r"\bmandiri\b", r"\bwhatsapp\b",
          r"\binstagram\b", r"\btiktok\b", r"\bgoogle\b", r"\btesla\b", r"\bmercedes\b", r"\bbmw\b", r"\btoyota\b"]


def check(path):
    err, warn = [], []
    f = Path(path)
    s = json.loads(f.read_text(encoding="utf-8"))
    bespoke = f.stem in ("dracin-01", "dracin-02")
    soft = warn if bespoke else err
    reg = json.loads((ROOT / "data" / "drama" / "suara.json").read_text(encoding="utf-8"))["tokoh"]
    n = s.get("episode")
    if not isinstance(n, int):
        err.append("'episode' harus angka")
        n = 0
    if not re.fullmatch(r"(_.*|dracin-\d\d)", f.stem) or (f.stem.startswith("dracin-") and int(f.stem[-2:]) != n):
        err.append(f"nama file {f.name} harus dracin-{n:02d}.json")
    for k in ("seri", "judul", "kartu_judul", "hook", "adegan", "penutup", "youtube", "suara"):
        if not s.get(k):
            err.append(f"kolom '{k}' tidak ada")
    kj = s.get("kartu_judul") or {}
    if not (isinstance(kj.get("judul"), list) and 1 <= len(kj["judul"]) <= 2 and all(len(x) <= 20 for x in kj["judul"])):
        err.append("kartu_judul.judul = 1–2 baris, maks 20 huruf per baris")
    if not re.search(r"[A-Z]{4,}", kj.get("sub_hook", "")):
        err.append("kartu_judul.sub_hook perlu satu KATA KAPITAL (≥4 huruf) sebagai kata kunci kuning")
    if kj.get("part") != f"EPS {n}":
        soft.append(f"kartu_judul.part harus \"EPS {n}\"")
    pn = s.get("penutup") or {}
    if "BERSAMBUNG" not in pn.get("teks", ""):
        err.append("penutup.teks harus 'BERSAMBUNG...'")
    if pn.get("ajakan") != f"Komen LANJUT buat Eps {n + 1}":
        soft.append(f"penutup.ajakan harus \"Komen LANJUT buat Eps {n + 1}\"")
    if pn.get("part") != f"EPS {n + 1}":
        soft.append(f"penutup.part harus \"EPS {n + 1}\"")
    if not pn.get("teaser"):
        err.append("penutup.teaser (pertanyaan cliffhanger) kosong")
    # ---- lines, speakers, voices
    rows = [(si, b) for si, sc in enumerate(s.get("adegan", [])) for b in sc.get("baris", [])]
    spoken = [b for _, b in rows if b.get("siapa") not in ("aksi",)]
    who = {b["siapa"] for b in spoken}
    if not 14 <= len(spoken) <= 20:
        soft.append(f"{len(spoken)} baris bicara (aturan: 14–20)")
    words = sum(len(b["teks"].split()) for b in spoken)
    # calibrated on Eps 1 (16 lines, 119 words, 9 action beats → 110.7 s with the real Gemini voices)
    est = words / 2.3 + len(spoken) * 0.6 + sum(sum(x.get("durasi", 2.0) for x in L.shot_specs(b)) or 3.2 for _, b in rows if b["siapa"] == "aksi") + 12
    if not 85 <= est <= 125:
        soft.append(f"perkiraan durasi ±{est:.0f} dtk (target 90–110)")
    texts = [b["teks"] for b in spoken]
    dup = {t for t in texts if texts.count(t) > 1}
    if dup:
        err.append(f"teks baris bicara harus unik (dipakai untuk memotong suara): {sorted(dup)}")
    if len(who) > 4:
        err.append(f"{len(who)} tokoh bicara {sorted(who)} (maks 4)")
    sv = s.get("suara") or {}
    A, B = sv.get("A", []), sv.get("B", [])
    if sorted(A) != ["raka", "sistem"]:
        err.append("suara.A harus [\"raka\", \"sistem\"]")
    if len(B) != 2 or set(B) & {"raka", "sistem"} or len(set(B)) != 2:
        err.append("suara.B harus tepat 2 tokoh lain (bukan raka/sistem)")
    if set(sv) - {"A", "B"}:
        err.append("suara hanya boleh punya request A dan B (tepat 2 request)")
    for w in who - set(A) - set(B):
        err.append(f"'{w}' bicara tapi tidak ada di suara.A / suara.B")
    for w in set(A) | set(B):
        if w not in reg:
            err.append(f"'{w}' belum punya suara tetap di data/drama/suara.json")
        if w not in who:
            warn.append(f"'{w}' ada di request suara tapi tidak punya baris")
    for b in spoken:
        if b["siapa"] not in L.TOKOH and b["siapa"] != "sistem":
            err.append(f"tokoh '{b['siapa']}' tidak ada di pustaka")
    # ---- library ids
    def ids(spec, where):
        for t in L.as_list(spec.get("tokoh")):
            tid = t if isinstance(t, str) else t.get("id")
            if tid not in L.TOKOH:
                err.append(f"{where}: tokoh '{tid}' tidak ada")
            if isinstance(t, dict):
                if t.get("ekspresi") and t["ekspresi"] not in L.EKSPRESI:
                    err.append(f"{where}: ekspresi '{t['ekspresi']}' tidak ada")
                if t.get("pose") and t["pose"] not in L.POSE:
                    err.append(f"{where}: pose '{t['pose']}' tidak ada")
        for k, lib in (("set", L.SETS), ("insert", L.INSERTS), ("framing", L.FRAMING), ("ekspresi", L.EKSPRESI), ("pose", L.POSE)):
            v = spec.get(k)
            if v is not None and v not in lib:
                err.append(f"{where}: {k} '{v}' tidak ada di pustaka")
        for e in L.as_list(spec.get("efek")):
            if e not in L.EFEK:
                err.append(f"{where}: efek '{e}' tidak ada")
        if spec.get("framing") == "insert" and not spec.get("insert"):
            err.append(f"{where}: framing insert tanpa 'insert'")
    for si, sc in enumerate(s.get("adegan", [])):
        if sc.get("set") not in L.SETS:
            soft.append(f"adegan {si + 1}: set '{sc.get('set')}' tidak ada di pustaka")
        if sc.get("mood") not in L.MOODS:
            soft.append(f"adegan {si + 1}: mood '{sc.get('mood')}' (pilih {L.MOODS})")
        for t in sc.get("tokoh", []):
            if t not in L.TOKOH:
                err.append(f"adegan {si + 1}: tokoh '{t}' tidak ada")
    for i, (si, b) in enumerate(rows):
        where = f"adegan {si + 1} baris '{b['teks'][:28]}'"
        for spec in L.shot_specs(b):
            ids(spec, where)
        for r in L.as_list(b.get("reaksi")):
            ids({"tokoh": r} if isinstance(r, str) else r, where + " reaksi")
        ids({k: b[k] for k in ("ekspresi", "pose") if k in b}, where)
        if b["siapa"] == "sistem" and not b.get("panel"):
            soft.append(f"{where}: baris Sistem perlu 'panel': [teks layar]")
        if b["siapa"] == "aksi" and not L.shot_specs(b):
            soft.append(f"{where}: baris aksi tanpa 'shot' (pakai wide default)")
    # ---- hook, recap, brands
    hk = s.get("hook") or {}
    if hk.get("baris") not in texts:
        err.append("hook.baris harus sama persis dengan satu baris bicara di episode ini")
    elif hk.get("mulai_kata"):
        line = hk["baris"]
        if re.sub(r"[^a-z]", "", hk["mulai_kata"].lower()) not in [re.sub(r"[^a-z]", "", w.lower()) for w in line.split()]:
            err.append("hook.mulai_kata tidak ada di hook.baris")
    for sp in L.as_list(hk.get("shot")):
        if isinstance(sp, dict):
            ids(sp, "hook")
    alltext = " ".join([b["teks"] for _, b in rows] + kj.get("judul", []) + [kj.get("sub_hook", ""), " ".join(hk.get("caption", []))]).lower()
    for p in RECAP:
        if re.search(p, alltext):
            err.append(f"ada frasa rekap '{p}' (DILARANG: langsung hook, tanpa rekap)")
    for p in BRANDS:
        if re.search(p, alltext + " " + json.dumps(s.get("youtube", {})).lower()):
            err.append(f"merek/nama nyata '{p.strip(chr(92) + 'b')}' tidak boleh")
    # ---- YouTube
    yt = s.get("youtube") or {}
    if len(yt.get("judul", "")) > 100 or f"| Eps {n} #dracin" not in yt.get("judul", ""):
        err.append(f"youtube.judul maks 100 huruf dan memuat \"| Eps {n} #dracin\"")
    d = yt.get("deskripsi", "")
    if "[KREDIT]" not in d and not ("Kevin MacLeod" in d and "Creative Commons" in d):
        err.append("youtube.deskripsi harus memuat [KREDIT] (diisi otomatis saat render) atau kalimat kredit CC BY")
    if "fiksi" not in d.lower():
        err.append("youtube.deskripsi harus menyebut 'Cerita fiksi'")
    return s, err, warn


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("file")
    ap.add_argument("--tulis", action="store_true", help="when clean: write cek.status = lolos into the file")
    a = ap.parse_args()
    s, err, warn = check(a.file)
    for w in warn:
        print(f"  peringatan: {w}")
    for e in err:
        print(f"  SALAH: {e}")
    print(f"[dracin_check] {Path(a.file).name}: {'LOLOS' if not err else f'{len(err)} kesalahan'}, {len(warn)} peringatan")
    if err:
        return 1
    if a.tulis:
        now = dt.datetime.now(dt.timezone(dt.timedelta(hours=7))).isoformat(timespec="seconds")
        s["cek"] = {"status": "lolos", "t": now, "oleh": "tools/dracin_check.py", "peringatan": warn}
        Path(a.file).write_text(json.dumps(s, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("[dracin_check] cek.status = lolos ditulis")
    return 0


if __name__ == "__main__":
    sys.exit(main())
