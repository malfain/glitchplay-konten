#!/usr/bin/env python3
"""data/inside/<date>-<slot>.json → data/inside/index.json (newest first) for the app's "Glitchplay Inside" tab."""
import json
from pathlib import Path

D = Path(__file__).resolve().parent.parent / "data" / "inside"
vids = []
for f in sorted(D.glob("20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]-[0-9].json"), reverse=True):
    j = json.loads(f.read_text(encoding="utf-8"))
    vids.append({k: j.get(k) for k in ("tanggal", "slot", "jam", "topic", "title", "video", "thumb", "durasi", "postdun", "youtube", "status", "alasan")}
                | {"cek": (j.get("cek") or {}).get("status"), "file": f.name})
(D / "index.json").write_text(json.dumps({"videos": vids}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"{len(vids)} episode")
