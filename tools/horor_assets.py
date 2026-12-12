#!/usr/bin/env python3
"""Glitchplay Horor: prepares the downloaded CC0/MIT assets for Remotion (Horor3D.tsx).

  .venv/bin/python tools/horor_assets.py

Raw downloads live in ~/.glitchplay/assets/ (rocketbox/, polyhaven/, sfx/); this writes only the processed files Remotion
needs into tools/remotion/public/_render/horor/ (gitignored):
  - avatar textures: Rocketbox TGA → ~2K JPG, clothing recoloured per role (Mas Bayu, narrator, landlady, ghost);
    the hair card texture becomes a colour JPG + a separate alpha JPG
  - the avatar FBX files (loaded in the browser with three's FBXLoader)
  - animation clips: FBX → compact JSON (node + FBXLoader, tools/remotion/scripts/horor-anims.mjs), plus footfall and
    knock-hit times so the sound effects land exactly on the steps
  - Poly Haven glTF props and two textures (plaster, dark wood), copied as they are (already 1K JPG)

Renders on GitHub (no Mac): the processed files + the recorded sound effects the mix uses are kept in the GitHub
release "horor-assets" (MIT / CC0, ~75 MB):
  .venv/bin/python tools/horor_assets.py pack     # Mac: tar them up and upload to the release (after changes)
  .venv/bin/python tools/horor_assets.py fetch    # runner: download + unpack into public/_render/horor and ~/.glitchplay/assets/sfx
"""
import shutil
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
REMOTION = ROOT / "tools" / "remotion"
OUT = REMOTION / "public" / "_render" / "horor"
A = Path.home() / ".glitchplay" / "assets"
RB = A / "rocketbox"
FFMPEG = Path.home() / ".glitchplay" / "bin" / "ffmpeg"

AVATARS = {  # role key → (folder, texture prefix)
    "m024": ("Male_Adult_10", "m024"),     # Mas Bayu + narrator (two shirt colours)
    "f202": ("Female_Adult_06", "f202"),   # Sari (hijab, long dress)
    "f011": ("Female_Adult_11", "f011"),   # the landlady (house dress)
    "f008": ("Female_Adult_08", "f008"),   # the ghost / the young mother (long dark hair)
}


def tga(path):
    """TGA → RGBA numpy via ffmpeg (PIL's TGA reader trips on some Rocketbox files)"""
    probe = subprocess.run([str(FFMPEG), "-hide_banner", "-i", str(path)], capture_output=True, text=True).stderr
    w, h = [int(x) for x in __import__("re").search(r", (\d+)x(\d+)", probe).groups()]
    raw = subprocess.run([str(FFMPEG), "-v", "error", "-i", str(path), "-f", "rawvideo", "-pix_fmt", "rgba", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(h, w, 4).astype(np.float32) / 255


def save(rgb, name, q=88, size=2048):
    im = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8))
    if im.size[0] > size:
        im = im.resize((size, size), Image.LANCZOS)
    im.save(OUT / "tex" / name, quality=q)


def hsv(rgb):
    mx, mn = rgb.max(-1), rgb.min(-1)
    v = mx
    s = np.where(mx > 1e-4, (mx - mn) / np.maximum(mx, 1e-4), 0)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    d = np.maximum(mx - mn, 1e-4)
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, s, v


def recolor(rgb, mask, col, keep=1.0):
    """fabric recolour: keep the original luminance detail, replace hue/saturation"""
    lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32)
    ref = np.percentile(lum[mask > 0.5], 70) if (mask > 0.5).any() else 0.5
    shade = (lum / max(ref, 1e-3))[..., None] ** keep
    new = np.clip(np.array(col, np.float32) * shade, 0, 1)
    m = mask[..., None]
    return rgb * (1 - m) + new * m


def blur_mask(m, r=2):
    im = Image.fromarray((m * 255).astype(np.uint8)).filter(__import__("PIL.ImageFilter", fromlist=["x"]).GaussianBlur(r))
    return np.asarray(im).astype(np.float32) / 255


def batik(shape, seed=4):
    """a simple repeating floral motif (house-dress print) in texture space"""
    h, w = shape
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    cell = 84.0
    cx, cy = (x % cell) - cell / 2, (y % cell) - cell / 2
    r = np.hypot(cx, cy)
    a = np.arctan2(cy, cx)
    petal = (r < 22 + 9 * np.cos(5 * a)) & (r > 5)
    centre = r < 5
    cx2, cy2 = ((x + cell / 2) % cell) - cell / 2, ((y + cell / 2) % cell) - cell / 2
    leaf = np.hypot(cx2 * 0.6, cy2 * 1.4) < 10
    return petal.astype(np.float32), centre.astype(np.float32), leaf.astype(np.float32)


def textures():
    (OUT / "tex").mkdir(parents=True, exist_ok=True)
    for key, (folder, p) in AVATARS.items():
        body = tga(RB / folder / f"{p}_body_color.tga")[..., :3]
        head = tga(RB / folder / f"{p}_head_color.tga")[..., :3]
        hair = tga(RB / folder / f"{p}_opacity_color.tga")
        h, s, v = hsv(body)
        if key == "m024":
            red = blur_mask((((h < 14) | (h > 335)) & (s > 0.42) & (v > 0.12)).astype(np.float32), 1.5)
            save(recolor(body, red, (0.20, 0.27, 0.36), 0.9), "bayu_body.jpg")      # faded navy work jacket
            save(recolor(body, red, (0.30, 0.31, 0.24), 0.9), "narator_body.jpg")   # olive-grey jacket
        elif key == "f011":
            dress = blur_mask(((v < 0.42) & (v > 0.03) & ~((h > 5) & (h < 40) & (s > 0.25) & (v > 0.3))).astype(np.float32), 1.5)
            base = recolor(body, dress, (0.42, 0.12, 0.14), 0.85)   # maroon daster
            pet, cen, leaf = batik(body.shape[:2])
            lum = (body @ np.array([0.299, 0.587, 0.114], np.float32))[..., None]
            shade = np.clip(lum / max(np.percentile(lum[dress > 0.5], 70), 1e-3), 0, 1.4)
            motif = np.zeros_like(body)
            motif += pet[..., None] * np.array([0.66, 0.50, 0.24]) * shade
            motif += cen[..., None] * np.array([0.20, 0.10, 0.06]) * shade
            motif += leaf[..., None] * np.array([0.25, 0.36, 0.22]) * shade
            mm = (np.clip(pet + cen + leaf, 0, 1) * dress)[..., None]
            save(base * (1 - mm) + motif * mm, "ibu_body.jpg")
        elif key == "f008":
            save(body, "ibu_muda_body.jpg")
            lum = (body @ np.array([0.299, 0.587, 0.114], np.float32))[..., None]
            skin = blur_mask(((h > 5) & (h < 45) & (s > 0.2) & (v > 0.35)).astype(np.float32), 1.5)[..., None]
            cloth = np.clip(0.62 + 0.45 * (lum - 0.45), 0, 1) * np.array([0.93, 0.92, 0.88])    # off-white, dirty
            pale = np.clip(0.55 + 0.6 * (lum - 0.5), 0, 1) * np.array([0.86, 0.88, 0.90])      # bloodless skin
            save(cloth * (1 - skin) + pale * skin, "hantu_body.jpg")
            hl = (head @ np.array([0.299, 0.587, 0.114], np.float32))[..., None]
            hh, hs, hv = hsv(head)
            hskin = blur_mask(((hh > 5) & (hh < 45) & (hs > 0.18) & (hv > 0.3)).astype(np.float32), 2)[..., None]
            save(head * 0.3 * (1 - hskin) + np.clip(0.5 + 0.65 * (hl - 0.5), 0, 1) * np.array([0.84, 0.86, 0.88]) * hskin, "hantu_head.jpg")  # hair near-black
            save(head, "ibu_muda_head.jpg")
            save(hair[..., :3] * 0.35, "hantu_hair.jpg")   # near-black hair
        if key == "m024":
            save(head, "m024_head.jpg")
        elif key == "f202":
            save(body, "sari_body.jpg")
            save(head, "sari_head.jpg")
        elif key == "f011":
            save(head, "ibu_head.jpg")
        save(hair[..., :3], f"{p}_hair.jpg")
        save(np.repeat(hair[..., 3:4], 3, -1), f"{p}_hair_a.jpg", q=92)
        shutil.copy(RB / folder / f"{folder}.fbx", OUT / f"{p}.fbx")
        print(f"[assets] {folder}: tekstur + fbx")


def props():
    PH = A / "polyhaven"
    for d in PH.iterdir():
        if d.is_dir() and (d / f"{d.name}.gltf").exists():
            dst = OUT / "ph" / d.name
            if dst.exists():
                shutil.rmtree(dst)
            shutil.copytree(d, dst, ignore=shutil.ignore_patterns("*_nor_gl_*"))  # normal maps not needed at this scale
            g = (dst / f"{d.name}.gltf").read_text()
            # glTF references the normal maps we skip: point them at the colour map so the loader doesn't 404
            import json
            j = json.loads(g)
            for im in j.get("images", []):
                if "_nor_gl_" in im["uri"]:
                    im["uri"] = im["uri"].replace("_nor_gl_", "_diff_")
            (dst / f"{d.name}.gltf").write_text(json.dumps(j))
    (OUT / "tex").mkdir(parents=True, exist_ok=True)
    for f in (PH / "tex").glob("*_diff_1k.jpg"):
        shutil.copy(f, OUT / "tex" / f.name)
    for f in (PH / "tex").glob("*_rough_1k.jpg"):
        shutil.copy(f, OUT / "tex" / f.name)
    print("[assets] poly haven props + tekstur")


def anims():
    subprocess.run(["node", "scripts/horor-anims.mjs"], cwd=REMOTION, check=True)


def rusdi():
    """Berkas Kasus characters: Pak Rusdi, 61 = Rocketbox Male_Adult_03 (m004, the oldest face: grey hair, lines),
    skin warmed to a Javanese tan, a faded work shirt; the culprit = m024 in a dark jacket (mostly a silhouette)"""
    (OUT / "tex").mkdir(parents=True, exist_ok=True)
    folder = "Male_Adult_03"
    body = tga(RB / folder / "m004_body_color.tga")[..., :3]
    head = tga(RB / folder / "m004_head_color.tga")[..., :3]
    hair = tga(RB / folder / "m004_opacity_color.tga")

    def tan(img, sat=0.15):
        h, s_, v = hsv(img)
        skin = blur_mask(((h > 2) & (h < 40) & (s_ > sat) & (v > 0.25)).astype(np.float32), 2)[..., None]
        lum = (img @ np.array([0.299, 0.587, 0.114], np.float32))[..., None]
        ref = np.percentile(lum[skin[..., 0] > 0.5], 60) if (skin > 0.5).any() else 0.6
        warm = np.clip(lum / max(ref, 1e-3), 0, 1.6) * np.array([0.62, 0.43, 0.30])
        return img * (1 - skin) + warm * skin

    save(tan(head), "rusdi_head.jpg")
    hb, sb, vb = hsv(body)
    cloth = blur_mask((~((hb > 2) & (hb < 40) & (sb > 0.15) & (vb > 0.25))).astype(np.float32), 1.5)
    save(recolor(tan(body), cloth, (0.33, 0.27, 0.19), 0.9), "rusdi_body.jpg")      # an old brown jacket, faded
    save(hair[..., :3] * 0.7, "rusdi_hair.jpg")
    save(np.repeat(hair[..., 3:4], 3, -1), "rusdi_hair_a.jpg", q=92)
    shutil.copy(RB / folder / f"{folder}.fbx", OUT / "m004.fbx")
    m = tga(RB / "Male_Adult_10" / "m024_body_color.tga")[..., :3]
    h, s_, v = hsv(m)
    red = blur_mask((((h < 14) | (h > 335)) & (s_ > 0.42) & (v > 0.12)).astype(np.float32), 1.5)
    save(recolor(m, red, (0.10, 0.10, 0.11), 0.9), "pelaku_body.jpg")     # the culprit's dark jacket
    print("[assets] Pak Rusdi (Male_Adult_03) + pelaku")


SFX_USED = ["0015.wav", "0179.wav", "0373.wav", "0374.wav", "0881.wav", "1094.wav", "1293.wav", "1319.wav", "2119.wav", "2143.wav",
            "oga/wood_hit_07.ogg", "oga/wood_hit_08.ogg", "oga/wood_hit_09.ogg", "oga/wood_slam_03.ogg", "oga/lock_open_01.ogg", "oga/wood_squeak_01.ogg", "oga/wood_squeak_02.ogg",
            # Berkas Kasus (BigSoundBank CC0; gamelan from Wikimedia Commons: gong = Artistic License 2.0, Digitópia / Casa
            # da Música CDM Gamelan Sample Library; ensemble = CC BY 4.0, RTB45 — credit both in the description)
            "1065.mp3", "2844.mp3", "0785.mp3", "0115.mp3", "1145.mp3", "1470.mp3", "0615.mp3", "3202.mp3",
            "gamelan/gong_GAf_casa_da_musica.ogg", "gamelan/gamelan_angka_1_kraton_ngayogyakarta.ogg",
            "wikimedia/01_Salute_Cannon_Reveille.ogg", "wikimedia/433589_jackthemurray_stream-river-water-up-close.wav"]
PACK = "horor-assets.tar.gz"
REPO = "malfain/glitchplay-konten"


def pack():
    import tarfile
    import tempfile
    tmp = Path(tempfile.mkdtemp()) / PACK
    with tarfile.open(tmp, "w:gz", compresslevel=6) as tf:
        tf.add(OUT, arcname="horor")
        for f in SFX_USED:
            tf.add(A / "sfx" / f, arcname=f"sfx/{f}")
    print(f"[assets] {tmp} ({tmp.stat().st_size // 1_000_000} MB)")
    gh = lambda *a: subprocess.run(["gh", *a, "-R", REPO], capture_output=True, text=True)
    if gh("release", "view", "horor-assets").returncode != 0:
        gh("release", "create", "horor-assets", "--title", "Glitchplay Mistis: aset 3D + SFX", "--latest=false", "--notes",
           "Aset olahan untuk render Horor3D di GitHub: avatar Microsoft Rocketbox (MIT), props/tekstur Poly Haven (CC0), "
           "efek suara BigSoundBank & OpenGameArt (CC0). Dibuat oleh tools/horor_assets.py pack.")
    r = gh("release", "upload", "horor-assets", str(tmp), "--clobber")
    print("[assets] upload", "ok" if r.returncode == 0 else r.stderr[-300:])


def fetch():
    import tarfile
    import tempfile
    d = Path(tempfile.mkdtemp())
    subprocess.run(["gh", "release", "download", "horor-assets", "-R", REPO, "-p", PACK, "-D", str(d)], check=True)
    with tarfile.open(d / PACK) as tf:
        for m in tf.getmembers():
            if m.name.startswith("horor"):
                tf.extract(m, OUT.parent, filter="data")
            elif m.name.startswith("sfx/"):
                tf.extract(m, A, filter="data")
    print(f"[assets] siap: {OUT}, {A / 'sfx'}")


if __name__ == "__main__":
    import sys
    what = sys.argv[1:] or ["tex", "props", "anims"]
    if "rusdi" in what:
        rusdi()
    if "pack" in what:
        pack()
    if "fetch" in what:
        fetch()
    if "tex" in what:
        textures()
    if "props" in what:
        props()
    if "anims" in what:
        anims()
