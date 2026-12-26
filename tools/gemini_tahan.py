#!/usr/bin/env python3
"""Exit 1 while a Gemini hold is active (data/gemini_tahan.json {"sampai": ISO time, "alasan": ..., optional
"hanya": [scopes]}), else 0. Usage: gemini_tahan.py [scope]; with "hanya" set, only those scopes are held
(scopes: ig, sirah, kids, mistis, dokumenter, dracin).

User, 16 Des 2026: after extra Gemini requests were spent outside the daily renders, wait for the quota reset
(15:00 WIB) instead of letting the daily renders fall back to Flash-Lite. Render jobs call this before any work
that needs Gemini and simply try again on their next hourly run.
"""
import datetime as dt
import json
import sys
from pathlib import Path

f = Path(__file__).resolve().parent.parent / "data/gemini_tahan.json"
try:
    hold = json.loads(f.read_text())
    until = dt.datetime.fromisoformat(hold["sampai"])
except (OSError, ValueError, KeyError):
    sys.exit(0)
scope = sys.argv[1] if len(sys.argv) > 1 else ""
only = hold.get("hanya")
if only and scope not in only:
    sys.exit(0)
now = dt.datetime.now(dt.timezone.utc)
if now < until:
    print(f"[tahan] render Gemini ditahan sampai {hold['sampai']} ({hold.get('alasan', '')}); coba lagi nanti")
    sys.exit(1)
sys.exit(0)
