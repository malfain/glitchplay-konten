#!/usr/bin/env python3
"""data/drama/dracin-NN.json → data/drama/index.json (newest episode first) for the app's "Glitchplay Dracin" tab."""
import json
from pathlib import Path

D = Path(__file__).resolve().parent.parent / "data" / "drama"
vids = []
for f in sorted(D.glob("dracin-[0-9][0-9].json"), reverse=True):
    j = json.loads(f.read_text(encoding="utf-8"))
    vids.append({k: j.get(k) for k in ("episode", "seri", "judul", "video", "thumb", "durasi", "postdun", "youtube", "status", "alasan")}
                | {"cek": (j.get("cek") or {}).get("status"), "file": f.name})
(D / "index.json").write_text(json.dumps({"videos": vids}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"{len(vids)} episode")
