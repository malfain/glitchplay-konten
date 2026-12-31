# Glitchplay Inside (YouTube @glitchplayinside, bahasa Inggris)

Channel baru pengganti GlitchPlayClips "fakta anak" (user, 29–30 Des 2026): Shorts anatomi 3D **tanpa narasi**, format
**"WHEN YOU <X>… what happens inside your body"**. Gaya A (sinematik 3D): komposisi Remotion `Inside3D`
(`tools/remotion/src/Inside3D.tsx` + pustaka `tools/remotion/src/inside/`). **Tanpa Gemini**: hanya label bahasa Inggris
di layar, SFX rekaman asli, dan musik Kevin MacLeod (CC BY). Otomatis penuh: penulis → cek → render → editor → jadwal.

Divisi Inside (Kantor 3D, ruang 01 Pusat Komando): `in_riset` Salsa, `in_penulis` Adit, `in_animator` Fikri,
`in_sound` Yudha, `in_editor` Anisa.

## Jadwal

| Kapan | Siapa | Tugas |
|---|---|---|
| Pagi (jadwal harian) | `in_riset` + `in_penulis` | tulis `per_hari` episode untuk **hari ini** (`data/inside/config.json`) |
| 14:30 WIB (ulang 17:30) | `in_animator` + `in_sound` | `.github/workflows/render-inside.yml` → `tools/inside.py --auto` |
| Sore (jadwal Kurir) | `in_editor` | cek frame lalu jadwalkan 19:00 (slot 1) / 21:00 (slot 2) WIB, bagian "Glitchplay Inside" di `POSTDUN.md` |

`data/inside/config.json`: `{"per_hari": 1, "slot": ["19:00", "21:00"]}`. Minggu pertama 1 per hari (pustaka masih
tumbuh); user nanti bisa mengubah `per_hari` jadi 2. Slot ke-n = `slot[n-1]`.

## Penulis pagi (`in_riset` riset + `in_penulis` naskah)

1. Baca `data/inside/config.json`. Untuk tiap slot `1..per_hari` hari ini yang belum punya
   `data/inside/<YYYY-MM-DD>-<slot>.json`, tulis satu episode. Jangan menulis untuk hari lain.
2. **Topik**: ambil topik `status: "baru"` teratas dari `data/inside/topik.json` yang aman dan bisa digambar dengan
   pustaka. **Tidak boleh mengulang** topik: cek juga `topic` di semua `data/inside/*.json`. Tandai topik itu
   `status: "dipakai"` + `tanggal`. Boleh menambah topik baru yang aman & menarik ke antrean.
3. **Riset**: setiap fakta yang tampil (label, kartu akhir, judul, deskripsi) dicek di **≥ 2 sumber tepercaya dari ≥ 2
   domain berbeda**: AHA (heart.org), Red Cross, WHO, NHS, Mayo Clinic, Cleveland Clinic, MedlinePlus/NIH (termasuk
   PMC/StatPearls/PubMed), CDC (juga AAAAI, AAD bila relevan). Di sesi cloud **WebFetch ke situs medis sering diblokir
   jaringan (ENOTFOUND), itu normal**: cukup pakai **WebSearch** (mode extended bila perlu); URL wajib persis seperti
   yang muncul di hasil pencarian (tidak boleh mengarang/menebak URL) dan klaimnya harus tertulis di cuplikan/ringkasan
   hasil dari situs itu. Kalau WebFetch berhasil, lebih baik. Catat di `facts[]` (`claim` + indeks `sources`). Kalau
   sumber berbeda, pakai rentang/kata yang aman ("usually", "within minutes"). Fakta tanpa 2 sumber = dibuang; kalau
   sisa fakta terlalu sedikit untuk satu episode, ganti topik (jangan berhenti tanpa naskah).
4. **P3K** harus sesuai panduan AHA/Red Cross (dan NHS) terbaru. **Tidak ada diagnosis, obat, atau dosis** di luar
   P3K standar (boleh: "use an epinephrine auto-injector if prescribed"). Tanda bahaya → "call emergency services".
5. Bahasa Inggris sederhana; **tanpa gore**, tanpa menakut-nakuti ("deadly", "you will die", dst.), tanpa mitos.
   Disclaimer **selalu**: deskripsi memuat "For education only. Not medical advice." (kartu akhir otomatis).
6. Tulis JSON sesuai skema di bawah, lalu `python3 tools/inside_check.py data/inside/<file> --tulis` sampai **lolos**
   (menulis `cek.status: "lolos"`), `python3 tools/inside_index.py`, lalu `tools/publish.sh "inside: naskah <tanggal>"`.
7. Opsional tapi dianjurkan: `tools/inside.py --ep <file> --cek /tmp/cek` (±10 still) dan lihat frame-nya.

## Skema episode `data/inside/<YYYY-MM-DD>-<slot>.json`

```json
{
  "tanggal": "2027-01-02", "slot": 1, "jam": "19:00", "topic": "drink-coffee",
  "title": "WHEN YOU DRINK COFFEE",
  "music": {"mood": "curious"},
  "beats": [
    {"dur": 4.2, "cam": {"target": "face", "zoom": 0.6}, "props": [{"id": "coffee", "at": "mouth", "act": "enter"}]},
    {"dur": 5.0, "cam": {"target": "neuron.synapse", "zoom": 1}, "focus": [],
     "effects": [{"id": "adenosine", "t": 0}, {"id": "caffeine", "t": 1.5, "k": 1}],
     "labels": [{"text": ["CAFFEINE BLOCKS", "SLEEPY SIGNALS"], "anchor": "neuron.synapse", "slot": "top", "t": 1.6}],
     "monitor": {"hr": 78}, "face": "calm", "breath": "normal"}
  ],
  "end": {"title": "COFFEE TIPS", "lines": ["…", "…"]},
  "sources": [{"name": "…", "url": "https://…"}],
  "facts": [{"claim": "…", "sources": [0, 1]}],
  "youtube": {"title": "When You Drink Coffee: What Happens Inside Your Body #shorts",
              "description": "… For education only. Not medical advice. …\n\nSources:\n- … https://…\n\n[KREDIT]\n\n#shorts …",
              "tags": ["glitchplay inside", "…"]},
  "cek": {}
}
```

- **Durasi** total 30–60 detik termasuk kartu akhir 5 detik (otomatis). 5–14 beat, tiap beat 2–9 detik.
- **title** kapital, diawali "WHEN YOU ", ≤ 40 huruf (hook di detik awal: "WHEN YOU" putih + sisanya merah).
- **cam**: `target` = anchor pustaka, `zoom` 0.4–2.5 (1 = framing bawaan anchor), opsional `yaw`, `pitch`, `orbit`.
  Pindah antara tubuh dan stasiun mikro = cut dengan dip hitam + whoosh; di dalam tubuh kamera bergerak halus.
- **labels**: `text` 1–3 baris, **≤ 24 huruf per baris, KAPITAL**; `anchor`; `slot` top/upper/lower/bottom; `t`
  (mulai, detik dalam beat), opsional `t_end`, `count` (kotak hitungan). Maks 2 label per beat, ≥ 4 per episode.
  Beat 1 sebaiknya tanpa label (hook di atas).
- **effects**: `id`, opsional `at` (anchor), `k` (0–1, `pupil` −1…1), `t`, `dur`, parameter (`path`, `dir`, `color`,
  `stinger`). **props**: `id`, `at`, `act` (enter, sip, sting, bite, inject, hover, exit), `t`, `dur`.
- **monitor**: `hr`, `spo2`, `temp` (°C), `glucose` (mg/dL), `bp` ("120/80"): nilai yang dicapai di beat itu;
  `null` menyembunyikan; tidak ditulis = tetap. Hanya angka yang didukung sumber (atau jangan tampilkan monitor).
- **face** calm/wince/closed/wide; **breath** normal/fast/deep/slow/hold; **focus** = sistem yang disorot (organ lain
  di depannya jadi transparan; `brain` membuka wajah).
- **music.mood**: curious, tense, urgent, calm, warm (penutup otomatis lagu warm lain; tidak sama dengan episode
  sebelumnya).
- Field yang diisi mesin: `video`, `thumb`, `durasi`, `status`, `musik_dipakai`, `suara_dipakai`, `dirender`,
  `render_detik`, `postdun`, `alasan`.

## Pustaka 3D (sumber kebenaran: `tools/remotion/src/inside/library.json`)

- **sistem**: airway, lungs, heart, blood, brain, nerves, stomach, intestines, liver, kidneys, skin, muscles, bones,
  eyes, ear, immune, pancreas, adrenals, fat
- **stasiun mikro**: skin, vessel, alveoli, neuron, eyeball, inner_ear, joint, muscle
- **anchor tubuh**: wide, head, face, forehead, mouth, nose, palate, throat, brain, hypothalamus, pituitary, pineal,
  amygdala, brainstem, brain_artery, eye, ear, chest, lungs, heart, diaphragm, stomach, liver, pancreas, gut, kidneys,
  adrenals, bladder, spine, arm, hand, belly_skin, neck_nodes
- **anchor stasiun**: skin(.surface .site .follicle .gland .vessel .nerve .fat), vessel(.wall .flow),
  alveoli(.sac .capillary), neuron(.axon .synapse), eyeball(.pupil .lens .retina .nerve),
  inner_ear(.cochlea .canals .nerve), joint(.gap .capsule), muscle(.fibres .nerve)
- **efek**: bolus, airflow, blockage, rbc_speed, constrict, dilate, nerve_pulse (path spinal/trigeminal/optic/vagus/
  phrenic/arm/leg/axon/skin/muscle/ear; dir up = ke otak), heat, cold, sweat, swelling, histamine, venom,
  inflammation, pain, caffeine, sugar, alcohol, adrenaline, shiver, goosebumps, hiccup, sneeze, heartbeat, o2, co2,
  immune, uv, light, pupil, crack, contract, spin, adenosine, melatonin, endorphins, cortisol, insulin, tears, glow
- **props**: bee, mosquito, ice_drink, coffee, phone, sun, food, needle, pillow

Id baru = implementasi dulu di `tools/remotion/src/inside/` (render gagal keras kalau id di library.json belum ada
implementasinya), baru tambahkan ke `library.json`. Episode tersedak (AnatomiPixel3D) tetap bespoke.

## Render (`in_animator` Fikri) dan suara (`in_sound` Yudha)

- `tools/inside.py --auto` (workflow 14:30 WIB, ulang 17:30): episode hari ini yang lolos cek dan belum punya `video`
  → mix (`tools/inside_mix.py`: SFX BigSoundBank CC0 + Kevin MacLeod CC BY sesuai mood, -14 LUFS) → render 1080x1920
  30 fps (concurrency min(6, core)) → poster → release `inside-<tanggal>` → field `video/thumb/durasi/status "siap"` →
  `data/inside/index.json` → `tools/publish.sh`. Kredit musik CC BY otomatis menggantikan `[KREDIT]` di deskripsi.
- Aset suara: release `inside-assets` (`tools/inside_assets.py pack` dari Mac sekali, dan setiap menambah suara;
  runner `fetch`). Katalog: `data/inside/suara-pustaka.json`. Hanya rekaman asli legal (CC0 / CC BY dengan kredit);
  boleh langsung unduh lalu laporkan. Tidak menyintesis SFX.
- Gagal render → `status: "render gagal"` + `alasan` di file episode, `agents.in_animator` = error; Kurir melapor ke
  Rapat. Render ulang: hapus `video/thumb/durasi/status` (maks 2×).
- Uji lokal: `tools/inside.py --ep <file> --cek DIR` (still) atau `--out FILE.mp4` (video penuh, data tidak diubah).
