#!/usr/bin/env python3
"""Check a Glitchplay Inside data episode (data/inside/<date>-<slot>.json) before it may be rendered.

  python3 tools/inside_check.py data/inside/2026-12-31-1.json [--tulis]

Errors block the render (cek.status stays/becomes "gagal"); --tulis writes cek {status "lolos"|"gagal", alasan, t}.
Rules: every id exists in the 3D library (tools/remotion/src/inside/library.json); ≥2 trusted sources (≥2 domains) and
every fact backed by ≥2 of them; total 30–60 s; labels ≤24 chars, uppercase, ≤3 lines; disclaimer in the description;
YouTube title ≤100 with #shorts; no gore, no fear-mongering words, no drug names / doses (only standard first aid);
plausible monitor values.
"""
import datetime as dt
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from inside import DISCLAIMER, normalize  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
LIB = json.loads((ROOT / "tools" / "remotion" / "src" / "inside" / "library.json").read_text(encoding="utf-8"))
TRUSTED = ["heart.org", "redcross.org", "redcross.org.uk", "who.int", "nhs.uk", "mayoclinic.org", "clevelandclinic.org", "medlineplus.gov", "nih.gov",
           "cdc.gov", "aaaai.org", "aad.org", "healthychildren.org", "aap.org", "sleepfoundation.org"]
TRUSTED_CORE = {"heart.org", "redcross.org", "redcross.org.uk", "who.int", "nhs.uk", "mayoclinic.org", "clevelandclinic.org", "medlineplus.gov", "nih.gov", "cdc.gov"}
NERVES = {"spinal", "trigeminal", "optic", "vagus", "phrenic", "arm", "leg", "axon", "skin", "muscle", "ear"}
BREATH = {"normal", "fast", "deep", "slow", "hold"}
GORE = r"\b(gore|gory|blood ?bath|splatter|guts|mutilat\w*|dismember\w*|decapitat\w*|corpse|dead body|bleed(?:ing)? out)\b"
FEAR = r"\b(die|dies|dying|death|deadly|kill|kills|killer|fatal|lethal|terrifying|horrifying|nightmare|scariest|you will regret|doctors hate|shocking truth|cancer)\b"
DRUGS = r"\b(\d+\s?mg|mg\b|dose|dosage|ibuprofen|paracetamol|acetaminophen|aspirin|antihistamine|hydrocortisone|tablet|pill|antibiotic\w*|steroid\w*|benadryl|tylenol|advil)\b"
CAPS = re.compile(r"^[A-Z0-9 .,!?'%&+\-/:°]+$")


def domain(url):
    h = urlparse(url).hostname or ""
    for t in TRUSTED:
        if h == t or h.endswith("." + t):
            return t
    return None


def check(ep, today=None):
    err, warn = [], []
    systems, stations, anchors, effects, props = set(LIB["systems"]), set(LIB["stations"]), set(LIB["anchors"]), set(LIB["effects"]), set(LIB["props"])
    title = ep.get("title", "")
    if not title.upper().startswith("WHEN YOU "):
        err.append('title harus diawali "WHEN YOU "')
    if title != title.upper() or len(title) > 40:
        err.append("title harus kapital dan ≤ 40 huruf")
    for k in ("topic", "beats", "end", "sources", "facts", "youtube"):
        if not ep.get(k):
            err.append(f"field '{k}' kosong")
    if err:
        return err, warn
    beats = ep["beats"]
    if not 5 <= len(beats) <= 14:
        err.append(f"{len(beats)} beat (harus 5–14)")
    labels = 0
    texts = [title]
    for i, b in enumerate(beats, 1):
        w = f"beat {i}"
        d = b.get("dur", 0)
        if not 2.0 <= float(d) <= 9.0:
            err.append(f"{w}: dur {d} (2–9 s)")
        cam = b.get("cam") or {}
        if cam.get("target") not in anchors:
            err.append(f"{w}: cam.target '{cam.get('target')}' tidak ada di pustaka")
        if not 0.4 <= float(cam.get("zoom", 1)) <= 2.5:
            err.append(f"{w}: zoom {cam.get('zoom')} (0.4–2.5)")
        for s in b.get("focus", []):
            if s not in systems:
                err.append(f"{w}: focus '{s}' bukan sistem pustaka")
        if b.get("face", "calm") not in LIB["faces"]:
            err.append(f"{w}: face '{b.get('face')}'")
        if b.get("breath", "normal") not in BREATH:
            err.append(f"{w}: breath '{b.get('breath')}'")
        for e in b.get("effects", []):
            if e.get("id") not in effects:
                err.append(f"{w}: efek '{e.get('id')}' tidak ada")
            if e.get("at") and e["at"] not in anchors:
                err.append(f"{w}: efek {e.get('id')} at '{e['at']}' bukan anchor")
            if e.get("id") == "nerve_pulse" and e.get("path") and e["path"] not in NERVES:
                err.append(f"{w}: nerve path '{e['path']}'")
            if float(e.get("t", 0)) >= float(d):
                err.append(f"{w}: efek {e.get('id')} mulai setelah beat selesai")
        for p in b.get("props", []):
            if p.get("id") not in props:
                err.append(f"{w}: prop '{p.get('id')}' tidak ada")
            if p.get("act", "enter") not in LIB["prop_acts"]:
                err.append(f"{w}: act '{p.get('act')}'")
            if p.get("at") and p["at"] not in anchors:
                err.append(f"{w}: prop at '{p['at']}' bukan anchor")
        for lb in b.get("labels", []):
            labels += 1
            lines = lb.get("text") or []
            if not 1 <= len(lines) <= 3:
                err.append(f"{w}: label harus 1–3 baris")
            for ln in lines:
                texts.append(ln)
                if len(ln) > 24:
                    err.append(f"{w}: label '{ln}' > 24 huruf")
                if not CAPS.match(ln):
                    err.append(f"{w}: label '{ln}' harus KAPITAL (A–Z, angka, tanda baca sederhana)")
            if lb.get("anchor") not in anchors:
                err.append(f"{w}: label anchor '{lb.get('anchor')}' tidak ada")
            if lb.get("slot", "top") not in LIB["label_slots"]:
                err.append(f"{w}: slot '{lb.get('slot')}'")
        if len(b.get("labels", [])) > 2:
            err.append(f"{w}: maksimal 2 label sekaligus")
        m = b.get("monitor")
        if m:
            for k, v in m.items():
                if k not in LIB["monitor"]:
                    err.append(f"{w}: monitor '{k}'")
                    continue
                lim = {"hr": (35, 190), "spo2": (80, 100), "temp": (34.5, 41.0), "glucose": (50, 300)}.get(k)
                if lim and not lim[0] <= float(v) <= lim[1]:
                    err.append(f"{w}: monitor {k}={v} tidak masuk akal")
                if k == "bp" and not re.match(r"^\d{2,3}/\d{2,3}$", str(v)):
                    err.append(f"{w}: bp '{v}' (format 120/80)")
    if labels < 4:
        err.append(f"hanya {labels} label (≥ 4)")
    if beats[0].get("labels"):
        warn.append("beat 1 punya label: hook menutupi bagian atas, pakai slot bottom")
    try:
        n = normalize(ep)
        if not 30 <= n["total"] <= 60:
            err.append(f"durasi {n['total']} s (harus 30–60 termasuk kartu akhir 5 s)")
    except (KeyError, ValueError, TypeError) as e:
        err.append(f"normalisasi gagal: {e}")
    end = ep["end"]
    if not end.get("title") or len(end["title"]) > 30 or end["title"] != end["title"].upper():
        err.append("end.title kapital ≤ 30 huruf")
    if not 1 <= len(end.get("lines", [])) <= 4 or any(len(x) > 60 for x in end.get("lines", [])):
        err.append("end.lines 1–4 baris, masing-masing ≤ 60 huruf")
    texts += [end.get("title", "")] + end.get("lines", [])
    # sources + facts
    srcs = ep["sources"]
    doms = [domain(s.get("url", "")) for s in srcs]
    for s, dmn in zip(srcs, doms):
        u = s.get("url", "")
        if not u.startswith("https://"):
            err.append(f"sumber bukan https: {u}")
        elif not dmn:
            err.append(f"sumber bukan domain tepercaya: {u}")
        elif len(urlparse(u).path.strip("/")) < 3:
            err.append(f"sumber harus halaman artikel, bukan beranda: {u}")
    core = {d for d in doms if d in TRUSTED_CORE}
    if len({d for d in doms if d}) < 2 or not core:
        err.append("butuh ≥ 2 sumber tepercaya dari ≥ 2 domain (minimal satu AHA/Red Cross/WHO/NHS/Mayo/Cleveland/MedlinePlus/NIH/CDC)")
    for i, f in enumerate(ep["facts"], 1):
        ids = f.get("sources", [])
        okd = {doms[j] for j in ids if isinstance(j, int) and 0 <= j < len(doms) and doms[j]}
        if len(ids) < 2 or len(okd) < 1 or len([j for j in ids if isinstance(j, int) and 0 <= j < len(doms) and doms[j]]) < 2:
            err.append(f"fakta {i} harus didukung ≥ 2 sumber tepercaya: {f.get('claim', '')[:60]}")
    if len(ep["facts"]) < 3:
        err.append("catat ≥ 3 fakta (facts[]) yang ditampilkan di video")
    # youtube
    yt = ep["youtube"]
    t = yt.get("title", "")
    if not t or len(t) > 100 or "#shorts" not in t.lower():
        err.append("youtube.title ≤ 100 huruf dan memuat #shorts")
    desc = yt.get("description", "")
    if DISCLAIMER.split(".")[0].lower() not in desc.lower() or "not medical advice" not in desc.lower():
        err.append(f'youtube.description wajib memuat "{DISCLAIMER}"')
    if sum(1 for s in srcs if s.get("url", "") in desc) < 2:
        err.append("youtube.description wajib mencantumkan URL sumber")
    if "[KREDIT]" not in desc and "Kevin MacLeod" not in desc:
        err.append("youtube.description wajib punya baris [KREDIT] (diisi kredit musik saat render)")
    tags = yt.get("tags", [])
    if not 3 <= len(tags) <= 15 or sum(len(x) for x in tags) > 400:
        err.append("youtube.tags 3–15 tag, total ≤ 400 huruf")
    texts += [t, desc]
    # tone + medical scope
    blob = "\n".join(texts)
    for rx, why in ((GORE, "gore"), (FEAR, "menakut-nakuti"), (DRUGS, "obat/dosis di luar P3K standar")):
        hit = sorted({m.group(0).lower() for m in re.finditer(rx, blob, re.I)})
        if hit:
            err.append(f"kata terlarang ({why}): {', '.join(hit)}")
    if today and ep.get("tanggal") and ep["tanggal"] < today:
        warn.append("tanggal episode sudah lewat")
    return err, warn


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    f = Path(sys.argv[1])
    ep = json.loads(f.read_text(encoding="utf-8"))
    err, warn = check(ep)
    for w in warn:
        print("  peringatan:", w)
    for e in err:
        print("  GAGAL:", e)
    print("lolos" if not err else f"{len(err)} masalah")
    if "--tulis" in sys.argv:
        ep["cek"] = {"status": "lolos" if not err else "gagal", "alasan": err[:12], "t": dt.datetime.now().isoformat(timespec="seconds")}
        f.write_text(json.dumps(ep, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0 if not err else 1


if __name__ == "__main__":
    sys.exit(main())
