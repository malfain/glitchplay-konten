# Glitchplay Kids (YouTube @glitchplaykids, bahasa Inggris)

Channel animasi 3D untuk anak 4–10 tahun di seluruh dunia (user, 3 Des 2026). Karakter tetap: **Glitchy** (maskot
topi pink + headset, penasaran dan lucu), **Bubbles** (kepiting kecil yang tahu banyak fakta), dan **Narrator**.
Semua video dibuat dari kode (adegan 3D + suara Edge TTS), **tanpa kuota gambar AI**.

## Divisi Glitchplay Kids (status lewat `python3 tools/status.py agent <id> ...`)

- `gk_penulis` (Penulis Cerita): memilih tema dan menulis 1 cerita per hari.
- `gk_bahasa` (Editor Bahasa Inggris): memeriksa SEMUA teks bahasa Inggris (wajib, permintaan user).
- `gk_animator` (Animator 3D): merender di server (job render GitHub, `tools/cerita_3d.py`), tidak disentuh di sini.
- `gk_editor` (Editor Kids): cek & jadwalkan di Postdun (bagian "Glitchplay Kids" di `POSTDUN.md`), tidak di sini.

## Tugas harian: 1 cerita untuk BESOK (user, 7 Des 2026: channel baru, 1 video per hari dulu)

Tanggal besok (WIB): `TZ=Asia/Jakarta date -d tomorrow +%F`. Tulis `data/cerita/<besok>.json` = `{"tanggal": "<besok>", "items": [1 cerita]}`
lalu tambahkan tanggalnya ke `data/cerita/index.json` (`{"days": [...]}`, urut) dan terbitkan:
`tools/publish.sh "cerita: <besok> (1 cerita)"`. Kalau file besok sudah ada, jangan buat lagi.

Format bergiliran per hari (lihat format cerita terakhir di `data/cerita/2*.json`, lalu ambil yang berikutnya di urutan
**animal → whatif → animal → versus/musiman → ulang**; Guess the Animal paling sering karena paling interaktif). Format:
1. `"format": "whatif"` → seri **"Glitchy's Big Questions"**: "What if…?", "Can we…?", "Why…?" (bumi, luar angkasa, tubuh).
2. `"format": "animal"` → seri **"Guess the Animal"**: kotak misteri (`tebak`), 3 petunjuk lucu dengan kartu "Clue 1/2/3",
   lalu hewan muncul (`hewan`) + 1–2 fakta mengejutkan.
3. `"format": "versus"` (seri **"Normal vs Extreme"**) atau `"musiman"` (Desember: salju, musim dingin, Natal yang netral,
   bulan/astronot) → seri "Glitchy's Big Questions".

**Tema**: ambil dari `data/cerita/tema.json` yang BELUM dipakai (cek `judul` di semua `data/cerita/2*.json`; satu hewan
atau satu pertanyaan tidak boleh diulang dalam 60 hari). Boleh tema baru sejenis dari tren konten anak luar negeri
(WebSearch), selama bisa digambarkan dengan adegan & hewan yang tersedia di bawah.

## Format satu cerita

```json
{"id": "kebab-case-pendek", "format": "whatif|animal|versus|musiman", "seri": "Glitchy's Big Questions|Guess the Animal|Normal vs Extreme",
 "judul": "Judul pendek di layar (maks 40 huruf)",
 "baris": [{"adegan": "<id adegan>", "siapa": "glitchy|bubbles|narrator", "teks": "...",
            "ekspresi": "wow|pucker (opsional)", "kartu": {"besar": "71%", "kecil": "of Earth is ocean 🌊"} (opsional),
            "hewan": "<id hewan> (wajib di adegan hewan)", "benda": "sedotan|bebek (opsional, adegan pantai)"}],
 "penutup": {"besar": "What should Glitchy try next?", "pil": "See you next time! 👋", "kecil": "Subscribe for more fun facts ⭐"},
 "youtube": {"judul": "Can We Drink the Whole Ocean? 🌊 | Glitchy's Big Questions #Shorts", "deskripsi": "...", "tags": ["..."],
             "made_for_kids": true, "channel": "Glitchplay Kids"},
 "sumber": [{"nama": "NASA", "url": "https://..."}],
 "cek_bahasa": {"status": "lolos", "catatan": ["apa yang diperbaiki"]}}
```

- **9–13 baris**, total ±60–85 detik. Tiap `teks` maks ±22 kata, kalimat pendek, kata sederhana untuk anak 4–10.
- Baris pertama: Glitchy membuka dengan pertanyaan/misi yang lucu. Akhir: punchline lucu + pesan baik (jaga alam, sayang hewan, dll.).
- 2–4 `kartu` untuk angka penting (angka besar di `besar`, penjelasan singkat + emoji di `kecil`).
- **Adegan yang tersedia** (`adegan`): `pantai`, `dekat` (Glitchy close-up), `bawahlaut`, `lautdalam`, `permukaan`, `bakmandi`,
  `bumi`, `luarangkasa`, `tatasurya`, `bulan`, `gunungberapi`, `dinosaurus`, `sains`, `alam`, `hutan`, `kutub`, `kota`, `lab`,
  `tebak` (kotak misteri), `hewan` (hewan muncul, isi `hewan`). Glitchy & Bubbles tampil di pantai, dekat, bawahlaut, bakmandi,
  bulan, hutan, kutub, kota, lab, tebak; adegan lain untuk Narrator. Ganti adegan setiap 1–3 baris supaya tidak monoton.
- **Hewan yang tersedia** (`hewan`): `ikan`, `paus`, `penyu`, `kepiting`, `gurita`, `penguin`, `axolotl`, `narwhal`,
  `rubahArktik`, `kungkang` (sloth), `trenggiling` (pangolin), `kolibri` (hummingbird),
  `olm`, `udangMantis` (mantis shrimp), `gajah` (elephant), `jerapah` (giraffe), `singa` (lion), `koala`, `panda`,
  `bunglon` (chameleon), `flamingo`, `kudaLaut` (seahorse). Guess the Animal hanya boleh memakai hewan dari daftar ini (hewan baru = minta dibuatkan modelnya dulu).
- **Fakta**: setiap angka/fakta harus ada di minimal 2 sumber tepercaya (NASA, NOAA, National Geographic Kids,
  Britannica, Smithsonian, BBC Science Focus, situs resmi kebun binatang/museum). Pakai "about" untuk angka bulat.
  Jangan mengarang. URL di `sumber` HARUS URL yang benar-benar muncul di hasil WebSearch (jangan menebak alamat halaman).
- **Aman untuk anak**: tanpa kekerasan/menakutkan, tanpa merek dagang, tanpa agama (Natal hanya Santa/salju/hadiah yang
  netral), tanpa meminta data pribadi. Video **Made for Kids = komentar mati**: JANGAN pernah "comment below / tell us in
  the comments". Penutup memakai "Find out next time!" / "See you next time!".
- **youtube.judul** maks 100 huruf, pola `<pertanyaan/judul> <emoji> | <seri> #Shorts`. **deskripsi**: 1 kalimat cerita +
  3–4 fakta dengan emoji + "Find out next time! 👋" + 5–7 hashtag bahasa Inggris (#kids #learning #funfacts ...).

## Editor Bahasa Inggris (`gk_bahasa`, wajib sebelum terbit)

Periksa setiap `teks`, `kartu`, `judul`, `penutup`, `youtube.judul`, `youtube.deskripsi`:
- tata bahasa & ejaan **American English** konsisten (liter, color, meters, favorite);
- kalimat natural seperti penutur asli, mudah dipahami anak 4–10 (hindari kata sulit atau idiom yang membingungkan);
- angka di teks = angka di kartu = angka di deskripsi; tidak ada ajakan berkomentar.
Perbaiki langsung lalu isi `cek_bahasa` (`status: "lolos"` + `catatan` daftar perbaikan, atau `[]`). Cerita tanpa
`cek_bahasa.status = "lolos"` tidak boleh diterbitkan.

## Masukan Divisi Analisa

Kalau ada `data/analisa/<tanggal terbaru>.json` dengan `rekomendasi` `"untuk": "glitchplay_kids"`, ikuti selama tidak
melanggar aturan di file ini.

## Episode panjang mingguan (user, 7 Des 2026)

Selain 1 Short per hari, setiap minggu ada **1 episode panjang 16:9 (±4–6 menit)**: satu cerita petualangan UTUH yang
menyambung dari awal sampai akhir (BUKAN gabungan Shorts, tanpa ajakan subscribe di tengah cerita). Seri:
**"Glitchy's Adventures"**. Tayang **Sabtu 21:00 WIB** (= Sabtu pagi di AS). Contoh: `data/episode/2026-12-13.json`
(Episode 1, Big Ocean Adventure).

**Kapan ditulis:** hari **Senin** (WIB), di shift penulis biasa, SETELAH Short harian. Tulis episode untuk **Sabtu
berikutnya**: `data/episode/<tanggal Sabtu>.json`. Kalau file itu sudah ada, jangan tulis lagi. Nomor `episode` =
jumlah file `data/episode/2*.json` yang sudah ada + 1.

**Tema bergiliran** (cek `tema` di file episode sebelumnya, jangan ulang 8 minggu): laut → luar angkasa (`luarangkasa`,
`bulan`, `tatasurya`, `bumi`) → kutub & salju (`kutub`, penguin, rubahArktik, narwhal) → hutan & alam (`hutan`, `alam`)
→ dinosaurus & gunung berapi (`dinosaurus`, `gunungberapi`) → sains di lab (`lab`, `sains`, `bakmandi`) → ulang.

**Format file** (sama dengan cerita harian, ditambah):
```json
{"id": "<tanggal>", "episode": 2, "tema": "luarangkasa", "komposisi": "Cerita3DWide",
 "judul": "Trip to the Moon", "seri": "Glitchy's Adventures · Episode 2", "tayang": "<tanggal>T21:00:00+07:00",
 "penutup": {"besar": "A new adventure is coming soon!", "pil": "See you next time! 👋", "kecil": "Subscribe for more adventures ⭐"},
 "youtube": {"judul": "<judul> 🚀🌙 | Glitchy's Adventures Episode 2 | Learning Cartoon for Kids", "deskripsi": "...",
             "tags": ["..."], "made_for_kids": true},
 "sumber": [...], "cek_bahasa": {"status": "lolos", "catatan": [...]}, "baris": [...]}
```
- **55–65 baris** (±500–550 kata). Alur: pembuka (masalah/rasa ingin tahu) → 4–6 "pemberhentian" petualangan, masing-masing
  1 fakta dengan `kartu` → momen tegang kecil yang aman untuk anak → pulang → merangkum pelajaran → penutup.
- Boleh 1 segmen kotak misteri (`tebak` + 3 clue, lalu `hewan`). Tokoh: glitchy, bubbles, narrator (suara Edge, tanpa kuota).
- Hanya adegan & hewan yang tersedia (daftar di atas). Di adegan `hewan`, Glitchy & Bubbles otomatis berdiri di samping.
- Fakta: setiap angka/fakta di minimal 2 sumber tepercaya dari hasil WebSearch (NOAA, NASA, National Geographic, Smithsonian,
  Britannica); satuan Amerika (feet, miles) seperti di Short.
- `youtube.deskripsi`: 2 kalimat cerita + daftar fakta beremoji + "A new Glitchy's Adventures episode every Saturday!" +
  hashtag. TANPA ajakan berkomentar (Made for Kids).
- **Editor Bahasa Inggris** memeriksa semua teks episode (sama seperti Short) dan mengisi `cek_bahasa`.
- Render otomatis di job GitHub (`tools/cerita_3d.py --episode`, ±20 menit); Kurir menjadwalkannya sebagai video panjang.
