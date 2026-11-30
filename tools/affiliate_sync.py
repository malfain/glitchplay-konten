#!/usr/bin/env python3
"""Shopee Affiliate catalog: fill in what the user's pasted affiliate links point to.

The user pastes their own affiliate links in the app (data/affiliate.json → produk[].link). For each product this
script, at most 3 tries per product:
  1. opens the short link (s.shopee.co.id/…) once and reads the product's shop/item id from it;
  2. opens that product page once: name from its title, photo from its share picture (og:image, only a real
     product picture from Shopee's image CDN), else `foto_url` (an official brand picture the agent found);
     the photo is saved as data/affiliate/<id>.jpg.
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
    import ssl
    try:
        import certifi
        ctx = ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        ctx = ssl.create_default_context()
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "id-ID,id;q=0.9"})
    return urllib.request.urlopen(req, timeout=timeout, context=ctx)


def name_from_url(url):
    """'https://shopee.co.id/Sony-DualSense-Controller-PS5-i.123.456?…' → 'Sony DualSense Controller PS5'."""
    path = urllib.parse.unquote(urllib.parse.urlparse(url).path)
    m = re.search(r"/([^/]+?)-i\.\d+\.\d+", path)
    if not m:
        return None
    name = re.sub(r"[-_]+", " ", m[1]).strip()
    return re.sub(r"\s{2,}", " ", name)[:120] or None


def product_ids(text):
    r"""(shop, item) from a product URL or from a short-link page: the short link answers 200 with a page whose script
    holds the target as httpUrl:"https:\/\/shopee.co.id\/opaanlp\/<shop>\/<item>?…" (no HTTP redirect)."""
    t = text.replace("\\/", "/")
    m = re.search(r'httpUrl:"https://shopee\.co\.id/[a-z]+/(\d{3,})/(\d{3,})', t) \
        or re.search(r"shopee\.co\.id/(?:product|opaanlp|universal-link/product)/(\d{3,})/(\d{3,})", t) \
        or re.search(r"-i\.(\d{3,})\.(\d{3,})", t)
    return (m[1], m[2]) if m else None


def meta(page, prop):
    m = re.search(rf'<meta[^>]+property=["\']{prop}["\'][^>]+content=["\']([^"\']+)', page or "")
    return html.unescape(m[1]) if m else None


def fetch_photo(src_url, out_jpg):
    """Download a picture and store it as an 800 px JPG (Pillow; ffmpeg as fallback)."""
    raw = out_jpg.with_suffix(".raw")
    with _open(src_url) as r, open(raw, "wb") as f:
        f.write(r.read())
    try:
        try:
            from PIL import Image
            with Image.open(raw) as im:
                im = im.convert("RGB")
                im.thumbnail((800, 800))
                im.save(out_jpg, "JPEG", quality=85)
        except ImportError:
            subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw),
                            "-vf", "scale=800:800:force_original_aspect_ratio=decrease", "-q:v", "3", str(out_jpg)],
                           check=True, capture_output=True)
    finally:
        raw.unlink(missing_ok=True)
    return out_jpg.stat().st_size > 3000


def sync_one(p):
    """Short link → product page (shopee.co.id/product/<shop>/<item>) → name (og:title) + product photo (og:image).
    Only real product pictures (Shopee's image CDN) are kept: the short-link page's own og:image is the Shopee logo."""
    page = ""
    ids = product_ids(p.get("url_produk") or "") or product_ids(p["link"])
    if not ids:
        try:
            with _open(p["link"]) as r:
                ids = product_ids(r.geturl()) or product_ids(r.read(800_000).decode("utf-8", "ignore"))
        except Exception as e:
            print(f"[affiliate] {p['id']}: link tidak bisa dibuka ({e})", file=sys.stderr)
    if ids:
        p["url_produk"] = f"https://shopee.co.id/product/{ids[0]}/{ids[1]}"
        try:
            with _open(p["url_produk"]) as r:
                page = r.read(1_500_000).decode("utf-8", "ignore")
                print(f"[affiliate] {p['id']}: halaman produk {r.status}, {len(page)} byte, og:image={'ya' if meta(page, 'og:image') else 'tidak'}", file=sys.stderr)
        except Exception as e:
            print(f"[affiliate] {p['id']}: halaman produk tidak bisa dibuka ({e})", file=sys.stderr)
    title = meta(page, "og:title")
    if not p.get("nama"):
        n = re.sub(r"^\s*Jual\s+", "", re.sub(r"\s*\|\s*Shopee.*$", "", title or "")).strip() or name_from_url(p.get("url_produk") or "")
        if n:
            p["nama"] = n[:120]
    if not p.get("foto"):
        srcs = []
        img = meta(page, "og:image")
        if img and "susercontent.com" in img:  # a product picture, not the generic Shopee banner
            srcs.append((img, "Shopee"))
        if p.get("foto_url"):
            srcs.append((p["foto_url"], "resmi brand"))
        PICS.mkdir(parents=True, exist_ok=True)
        out = PICS / f"{p['id']}.jpg"
        for url, label in srcs:
            try:
                if fetch_photo(url, out):
                    p["foto"] = str(out.relative_to(ROOT))
                    p["foto_sumber"] = label
                    break
            except Exception as e:
                print(f"[affiliate] {p['id']}: foto {label} gagal ({e})", file=sys.stderr)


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
