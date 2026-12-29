#!/usr/bin/env python3
"""Topic repeat guard: compares the items of one content file against data/riwayat_topik.json.

    python3 tools/cek_topik.py ig    data/2026-11-29.json
    python3 tools/cek_topik.py kids  data/kids/2026-11-29.json
    python3 tools/cek_topik.py sirah data/sirah/2026-11-29.json

Exit 1 (and a list) when an item repeats a topic of the look-back window, so the writer must swap that topic before
committing. IG: no same story (two shared names, or one name + similar words) in the last 7 days, at most 2 stories
per name a week, and no similar title in 14 days.
Kids: no shared subject (animal, planet, thing) in 60 days. Sirah: no repeated episode number or title.
"""
import json
import re
import sys
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STOP = set("""dan di ke yang untuk dari ini itu jadi bisa ada baru gratis rilis resmi dengan pada akan sudah tahun hari kini
fakta seru buat bikin kamu punya tidak lebih eps the of and sampai mulai cuma juga tapi masih belum lagi bakal makin
siap wajib kenapa apa bagaimana jawabannya gak nggak bukan versi sekarang terakhir pertama kedua hingga dalam atau
""".split())
# capitalised words that say nothing about the subject
COMMON = set("""indonesia indonesian game games esports esport update tim team ini baru resmi gratis day hari season patch
trailer the of kenapa fakta seru eps episode grand final finals early access dlc sale diskon rilis
januari februari maret april mei juni juli agustus september oktober november desember""".split())


def words(t):
    return {w for w in re.findall(r"[a-z0-9]{3,}", t.lower()) if w not in STOP and w not in COMMON and not w.isdigit()}


def entities(t):
    """Proper names in an IG title: capitalised / all-caps words and acronyms (GTA, Silksong, Black Friday, FFWS)."""
    toks = re.findall(r"[A-Za-z][A-Za-z0-9&:']+", t)
    out = set()
    for i, w in enumerate(toks):
        w2 = w.strip(":'").lower()
        if w2 in COMMON or w2 in STOP or len(w2) < 3:
            continue
        if w[0].isupper() or any(c.isdigit() for c in w):
            out.add(w2)
    return out


def kids_subject(t):
    """'7 fakta seru penguin: sirip, ...' -> {'penguin'}; else the first content words."""
    head = re.split(r"[:,]", t, maxsplit=1)[0]
    head = re.sub(r"^\s*\d+\s*", "", head.lower())
    return words(head) or set(list(words(t))[:2])


def season(t):
    """Sirah season from the title prefix: 'Eps 3: …' = 1, 'Akhirat Eps 3: …' = 2, 'Para Nabi Eps 3: …' = 3,
    'Wanita Sufi Eps 3: …' = 4, 'Para Sufi Eps 3: …' = 5, 'Abu Nawas Eps 3: …' = 6."""
    t = t.strip().lower()
    for pre, n in (("akhirat", 2), ("para nabi", 3), ("wanita sufi", 4), ("para sufi", 5), ("abu nawas", 6)):
        if t.startswith(pre):
            return n
    return 1


def main():
    if len(sys.argv) != 3 or sys.argv[1] not in ("ig", "kids", "sirah"):
        print(__doc__)
        return 2
    ch, path = sys.argv[1], Path(sys.argv[2])
    data = json.loads(path.read_text())
    items = data["items"] if isinstance(data, dict) else data
    day = data.get("tanggal") if isinstance(data, dict) else None
    day = date.fromisoformat(day or re.search(r"\d{4}-\d{2}-\d{2}", path.name)[0])
    hist = json.loads((ROOT / "data" / "riwayat_topik.json").read_text())[ch]
    mine = {(it.get("judul") or "").strip() for it in items}
    past = [h for h in hist if h["judul"].strip() not in mine]  # the writer may have added today's items already

    problems = []
    for i, it in enumerate(items, 1):
        t = (it.get("judul") or "").strip()
        for h in past:
            age = (day - date.fromisoformat(h["tanggal"])).days
            if age < 0:
                continue
            why = None
            if ch == "ig":
                shared = entities(t) & entities(h["judul"])
                a, b = words(t), words(h["judul"])
                sim = len(a & b) / max(1, min(len(a), len(b)))
                # a big game (Roblox, MLBB) has several different stories a week: one shared name alone is fine,
                # two shared names (Silksong + Sea of Sorrow, Xbox + Black Friday) or one name + similar words is a repeat
                if age <= 7 and (len(shared) >= 2 or (shared and len(a & b) >= 2 and sim >= 0.3)):
                    why = "subjek sama dalam 7 hari: " + ", ".join(sorted(shared))
                elif age <= 14 and len(a & b) >= 2 and sim >= 0.5:
                    why = f"judul mirip dalam 14 hari ({sim:.0%})"
            elif ch == "kids":
                shared = kids_subject(t) & kids_subject(h["judul"])
                if age <= 60 and shared:
                    why = "tema sama dalam 60 hari: " + ", ".join(sorted(shared))
            else:
                # Season 2 is "Akhirat Eps <n>", Season 3 "Para Nabi Eps <n>": numbers start at 1 again each season, so
                # compare within the same season only
                ep = re.search(r"Eps\s*(\d+)", t)
                same_season = season(t) == season(h["judul"])
                if t.lower() == h["judul"].strip().lower() or (ep and same_season and re.search(rf"Eps\s*{ep[1]}\b", h["judul"])):
                    why = "episode sudah pernah dibuat"
            if why:
                problems.append(f"[{i}] {t}\n     bentrok dengan {h['tanggal']}: {h['judul']}\n     ({why})")
                break
        if ch == "ig" and not (problems and problems[-1].startswith(f"[{i}]")):
            # one game / team may come back, but not every day: at most 2 stories per name in 7 days (GTA VI flood)
            recent = [h for h in past if 0 <= (day - date.fromisoformat(h["tanggal"])).days <= 7]
            for name in sorted(entities(t)):
                n = sum(name in entities(h["judul"]) for h in recent)
                if n >= 2:
                    problems.append(f"[{i}] {t}\n     '{name}' sudah {n}x dalam 7 hari terakhir, cari berita lain")
                    break
        for j, other in enumerate(items[: i - 1], 1):  # two items of the same day on one subject
            o = (other.get("judul") or "").strip()
            same = (entities(t) & entities(o) if len(entities(t) & entities(o)) >= 2 else set()) if ch == "ig" else (kids_subject(t) & kids_subject(o)) if ch == "kids" else set()
            if same:
                problems.append(f"[{i}] {t}\n     subjek sama dengan item [{j}] hari ini: " + ", ".join(sorted(same)))
                break
    if problems:
        print("TOPIK BERULANG, ganti topik item berikut lalu jalankan lagi:\n" + "\n".join(problems))
        return 1
    print(f"OK: {len(items)} item, tidak ada topik berulang")
    return 0


if __name__ == "__main__":
    sys.exit(main())
