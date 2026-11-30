#!/usr/bin/env python3
"""Shopee Affiliate catalog: fill in what the user's pasted affiliate links point to.

The user pastes their own affiliate links in the app (data/affiliate.json → produk[].link). For each product this
script, at most 3 tries per product:
  1. follows the short link (s.shopee.co.id/…) once to the product page URL and reads the product name from it
     (Shopee product URLs look like /Nama-Produk-Panjang-i.<shop>.<item>);
  2. saves a product photo as data/affiliate/<id>.jpg: the page's own share picture (og:image) when Shopee lets us
     read it, else `foto_url` (an official brand picture the Shopee Affiliate agent found).
It never logs in and reads one page per product, nothing else.
"""
import html
import json
import re
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "affiliate.json"
PICS = ROOT / "data" / "affiliate"
UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"
FFMPEG = shutil.which("ffmpeg") or str(Path.home() / ".glitchplay/bin/ffmpeg")


def _open(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "id-ID,id;q=0.9"})
    return urllib.request.urlopen(req, timeout=timeout)


def name_from_url(url):
    """'https://shopee.co.id/Sony-DualSense-Controller-PS5-i.123.456?…' → 'Sony DualSense Controller PS5'."""
    path = urllib.parse.unquote(urllib.parse.urlparse(url).path)
    m = re.search(r"/([^/]+?)-i\.\d+\.\d+", path)
    if not m:
        return None
    name = re.sub(r"[-_]+", " ", m[1]).strip()
    return re.sub(r"\s{2,}", " ", name)[:120] or None


def fetch_photo(src_url, out_jpg):
    raw = out_jpg.with_suffix(".raw")
    with _open(src_url) as r, open(raw, "wb") as f:
        f.write(r.read())
    try:
        subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw),
                        "-vf", "scale=800:800:force_original_aspect_ratio=decrease", "-q:v", "3", str(out_jpg)],
                       check=True, capture_output=True)
    finally:
        raw.unlink(missing_ok=True)
    return out_jpg.stat().st_size > 3000


def sync_one(p):
    changed = False
    final = p.get("url_produk")
    if not final:
        try:
            with _open(p["link"]) as r:
                final = r.geturl()
                page = r.read(600_000).decode("utf-8", "ignore")
        except Exception as e:
            print(f"[affiliate] {p['id']}: link tidak bisa dibuka ({e})", file=sys.stderr)
            final, page = None, ""
        if final and "shopee" in urllib.parse.urlparse(final).netloc:
            p["url_produk"] = final.split("?")[0]
            changed = True
    else:
        page = ""
    if not p.get("nama") and p.get("url_produk"):
        n = name_from_url(p["url_produk"])
        if n:
            p["nama"] = n
            changed = True
    out = PICS / f"{p['id']}.jpg"
    if not p.get("foto"):
        srcs = []
        m = re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)', page or "")
        if m:
            srcs.append((html.unescape(m[1]), "Shopee"))
        if p.get("foto_url"):
            srcs.append((p["foto_url"], "resmi brand"))
        PICS.mkdir(parents=True, exist_ok=True)
        for url, label in srcs:
            try:
                if fetch_photo(url, out):
                    p["foto"] = str(out.relative_to(ROOT))
                    p["foto_sumber"] = label
                    changed = True
                    break
            except Exception as e:
                print(f"[affiliate] {p['id']}: foto {label} gagal ({e})", file=sys.stderr)
    return changed


def main():
    if not CAT.exists():
        return 0
    cat = json.loads(CAT.read_text(encoding="utf-8"))
    changed = False
    for p in cat.get("produk", []):
        if not p.get("id") or not p.get("link"):
            continue
        if p.get("nama") and p.get("foto"):
            continue
        retry_photo = p.get("foto_url") and not p.get("foto") and p.get("foto_url_dicoba") != p["foto_url"]
        if p.get("coba", 0) >= 3 and not retry_photo:
            continue  # gave up on this one; a new foto_url from the agent earns one more try
        if p.get("foto_url"):
            p["foto_url_dicoba"] = p["foto_url"]
        p["coba"] = p.get("coba", 0) + 1
        sync_one(p)
        changed = True
    if changed:
        CAT.write_text(json.dumps(cat, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        done = sum(1 for p in cat.get("produk", []) if p.get("nama"))
        print(f"affiliate: {done}/{len(cat.get('produk', []))} produk punya nama")
    return 0


if __name__ == "__main__":
    sys.exit(main())
