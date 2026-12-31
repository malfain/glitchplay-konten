# Kurir Postdun + Editor Publikasi: konten jadi → dicek → terjadwal di Postdun

User meminta (1 Des 2026) semua konten Instagram dan YouTube kisah Nabi otomatis masuk Postdun, dan
agent **Editor Publikasi** yang memeriksanya, bukan user. Konten yang **lolos cek dijadwalkan otomatis**
(`action: "schedule"`) dan akan terposting sendiri; yang **tidak lolos** masuk **draft** dengan tag
`⚠️ perlu dicek` + alasan singkat, untuk dicek user.

Yang boleh: `upload-media`, `create-post` dengan `action` `"schedule"` (lolos) atau `"draft"` (tidak lolos),
`update-post` (ganti teks/media) dan `schedule-post` **hanya untuk draft milik item kita** (uuid tercatat di
`postdun`/`postdun_tiktok`). **Jangan pernah** `"publish"`
(posting saat itu juga), `"queue"`, `publish-post`, `delete-post`, atau mengubah post milik orang lain /
post yang tidak tercatat di data kita. Ragu = tidak lolos (draft).

## Tujuan (workspace `mamen`)

| Konten | Data | Channel Postdun | content_type |
|---|---|---|---|
| Reel IG | `data/<tanggal>.json`, item tanpa `"format"` | Instagram @glitchplayclips `fb75f659-4429-4e9d-92bb-56ee5a14aa76` | `instagram_reel`, `options.share_to_feed: true` |
| Postingan gambar IG | `data/<tanggal>.json`, `"format": "foto"` | sama | `instagram_feed` (carousel: semua `foto_slides` berurutan) |
| Kisah Nabi | `data/sirah/<tanggal>.json` | YouTube Glitchplay `dc715cfa-7610-4fe8-b664-7e9dfba7f29e` | `youtube_short`, `options: {title, privacy: "public", made_for_kids: false}` |
| Kisah Nabi (video yang sama) | `data/sirah/<tanggal>.json` | TikTok Glitchplay @glitch_play0 `86ec34e3-b88b-4b3b-9830-6b845ddc1596` (grup "Kisah Nabi") | `tiktok_video`, `options: {privacy: "PUBLIC_TO_EVERYONE", allow_comments: true, allow_duet: false, allow_stitch: false, commercial_content: false}` |

TikTok @glitch_play0 ada di grup (social set) "Kisah Nabi", YouTube di grup "Mamen", jadi tidak bisa satu post.
**Jangan pernah** upload ke TikTok lain (mis. @glitchplayclips1). Kisah Nabi dibuat **dua post terpisah** (YouTube dan TikTok, `create-post` masing-masing karena opsinya beda),
memakai media video yang sama (cukup 1× `upload-media`). Status TikTok dicatat di field **`postdun_tiktok`**
(format sama dengan `postdun`); YouTube tetap di `postdun`. TikTok `content` = `youtube.judul` + baris kosong +
2–3 kalimat pertama `youtube.deskripsi` + hashtag item (maks 2200). Jam tayang TikTok mengikuti **Antrean TikTok** (bukan jam YouTube).

| Fakta anak | `data/kids/<tanggal>.json` | YouTube GlitchPlayClips @glitchplayclips `4b030b36-4c11-4514-8ec5-31d10179ea77` (grup "Kisah Nabi" di Postdun) | `youtube_short`, `options: {title: youtube.judul, privacy: "public", made_for_kids: true}` |

**Fakta anak** (sejak 1 Des 2026): `content` = `youtube.deskripsi` (maks 5000), judul = `youtube.judul` (maks 100,
boleh berisi #Shorts), **wajib `made_for_kids: true`** (konten anak 6–10 tahun). Status di field `postdun`.
Cek tambahan Editor untuk anak: gambar ramah anak (tanpa hal menakutkan, kekerasan, atau darah), **setiap gambar
cocok dengan topiknya** (mis. video semut = gambar semut, bukan ayam/burung), fakta di narasi = `sumber`.
Tidak ada produk affiliate di konten anak. Cek dobel: judul/topik yang sama tidak boleh sudah ada di channel
(daftar `kids` di `data/youtube_tayang.json`, lihat "Cek dobel YouTube") maupun di Postdun.
Jam tayang: `jam_posting` item (kalau lewat, jam kosong berikutnya; minimal 45 menit antar video anak).

## Editor Publikasi (cek sebelum dijadwalkan)

Pekerjaan dibagi **per divisi** (permintaan user, 1 Des 2026); laporkan status dengan id agen divisinya:
- **Divisi Instagram** → `editor` (Editor IG): semua konten `data/<tanggal>.json`.
- **Divisi YouTube** → `yt_editor` (Editor YT): post YouTube kisah Nabi (`data/sirah/`) dan fakta anak (`data/kids/`).
- **Divisi TikTok** → `tt_kurator` (Kurator TikTok: memilih episode berikutnya & jam tayang, lihat "Antrean
  TikTok"), `tt_copy` (Copywriter TikTok: caption TikTok), `tt_editor` (Editor TikTok: cek & jadwalkan).
- **Divisi Inside** → `in_editor` (Editor Inside): Shorts anatomi `data/inside/`, lihat bagian "Glitchplay Inside".
Contoh: `python3 tools/status.py agent yt_editor kerja "Cek 3 video YouTube"` lalu
`agent yt_editor selesai "<a> terjadwal, <b> diperbaiki"`; terbitkan dengan `tools/publish.sh`. Aturan cek di
bawah berlaku sama untuk ketiga editor.

Untuk tiap item, **lolos hanya kalau semua benar**:
1. **Visual**: unduh videonya, ambil 6 frame merata (pasang ffmpeg lewat `pip install imageio-ffmpeg`, pakai
   `imageio_ffmpeg.get_ffmpeg_exe()`), plus semua slide gambar; **lihat** setiap gambar (Read). Gagal kalau:
   layar hitam/rusak, teks keluar layar atau saling menimpa, teks menutupi wajah/kepala tokoh, gambar tidak
   nyambung dengan beritanya, **wajah orang buatan AI yang jelek** (IG: wajah AI **boleh** kalau bagus, kata user; gagal hanya
   kalau wajahnya rusak/aneh/cacat, menyerupai orang terkenal asli seperti pemain pro/streamer/artis, atau
   tidak nyambung dengan berita). Maskot kartun channel dan gambar/trailer resmi game (label "Gambar: <nama game>",
   "Foto: …") selalu boleh; untuk konten IG **tanggal 2026-12-03 ke atas** (yang lebih lama dibiarkan apa adanya, kata user), **IG gagal** kalau reel memakai video kreator lain (label "Klip: <nama
   YouTuber/kreator>" yang bukan kanal resmi game/publisher; user, 2 Des 2026: hindari dianggap akun agregator,
   perbaikan = isi `"game"` + hapus field render supaya dirender ulang dengan materi resmi), atau slide/kartu produk affiliate tidak ada (IG). Kisah Nabi (aturan **ketat**): Nabi ﷺ **tidak boleh tampil
   sebagai sosok** (hanya cahaya); gagal kalau ada sosok yang jelas dimaksud sebagai beliau, atau **orang
   berjubah putih mana pun yang kepalanya terlihat** (satu frame saja = gagal). Saat perbaikan otomatis, tulis
   ulang prompt: beliau = "a warm golden glowing orb of light", orang lain "in dark brown, indigo, green or maroon
   robes"; jangan pakai kata "white" dan jangan menulis larangan (AI gambar menggambar apa yang disebut). Kalau
   video belum ada karena kuota gambar habis, item bisa diberi `tunda_render` (ISO, WIB) supaya Studio menunggu reset.
2. **Teks**: caption tidak kosong & ≤ 2200 (YouTube deskripsi ≤ 5000, judul ≤ 100), tanpa salah ketik
   mencolok, 3–5 hashtag, IG berakhir dengan baris `🛒 Produk yang dibahas ada di link bio.` (tanpa tulisan "(link affiliate)"), tidak menyebut/menandai akun lain
   (mis. @indonesiangamer), tanpa kata terlarang (judi/slot, SARA, politik, hujatan), tanpa klaim yang tidak
   ada di `sumber`. Status `rumor` harus tertulis "rumor/belum resmi" di caption.
3. **Fakta**: angka, tanggal, nama di caption sama dengan `ringkasan`/naskah item (tidak saling bertentangan),
   `sumber` minimal 2 URL.
4. **Durasi**: reel IG 15–90 detik, kisah Nabi ≤ 3 menit.
5. **Tidak dobel** (wajib sebelum upload apa pun):
   - **Kisah Nabi**: nomor episode (`episode`) **tidak boleh** sudah ada di channel tujuan. Cek per channel
     (YouTube dan TikTok masing-masing) `list-posts` channel itu (`search: "Eps <N>"`, tanpa filter status =
     draft, terjadwal, terbit, gagal) **dan** field `postdun` (YouTube) / `postdun_tiktok` (TikTok) di semua
     `data/sirah/*.json`. Kalau episode itu sudah pernah masuk Postdun
     (status apa pun), **jangan upload**: catat `"postdun": {"status": "dobel", "alasan": "Eps <N> sudah ada (<uuid>)"}`.
     Dua item dengan nomor episode sama di data = hanya yang pertama yang diproses.
     **Season 2 "Perjalanan Menuju Akhirat"** (item `"musim": 2`, judul "Akhirat Eps <N>", mulai 6 Des 2026): nomornya
     mulai dari 1 lagi, jadi semua cek dobel & urutan memakai teks **"Akhirat Eps <N>"** (bukan "Eps <N>"), dan hanya
     dibandingkan dengan item Season 2. Akhirat Eps 1 boleh langsung dijadwalkan setelah Kisah Nabi Eps 33.
   - **Urutan**: episode N dijadwalkan **setelah** episode N−1 (jam tayang lebih lambat). Kalau Eps N−1 belum
     terjadwal/terbit, Eps N jadi draft dengan status **`menunggu`** dan alasan "menunggu Eps N−1" (dicek ulang tiap jadwal).
   - **IG**: judul/berita yang sama tidak boleh dijadwalkan dua kali: cek `list-posts` channel Instagram
     (`search` 3–4 kata khas dari caption, 7 hari terakhir); kalau sudah ada, `status: "dobel"`.

Jam tayang (`scheduled_at`, WIB, `+07:00`): `jam_posting` hari itu kalau masih ≥ 20 menit dari sekarang.
Kalau sudah lewat, pakai jam kosong berikutnya hari itu dari 07:00, 09:00, 11:00, 13:00, 15:00, 17:00, 19:00,
20:00, 21:00, 22:00 (minimal 45 menit dari post kita yang lain di channel yang sama, cek `list-posts`
status scheduled). Kalau hari itu sudah tidak ada jam kosong (lewat 22:00), jadwalkan besok di `jam_posting`.
Catat di item: `"postdun": {"post": "<uuid>", "t": "<ISO>", "status": "terjadwal", "jam": "<ISO scheduled_at>"}`
atau `{"post": …, "status": "perlu dicek", "alasan": "<maks 80 karakter>"}`.

Item dengan `postdun.status` `terjadwal`, `dobel`, atau `perlu dicek` (final) tidak pernah diproses lagi (kisah Nabi:
dicek terpisah untuk `postdun` YouTube dan `postdun_tiktok` TikTok; item yang YouTube-nya sudah terjadwal tapi
`postdun_tiktok`-nya belum ada tetap diproses untuk TikTok).
Item yang sudah punya `postdun` **tanpa** field `status` (draft lama dari uji coba) ikut dicek; kalau lolos,
`schedule-post` post itu (jangan buat post baru) lalu isi `status`/`jam`; kalau tidak, isi `status: "perlu dicek"`.

## Antrean TikTok (Divisi TikTok)

> **DIHENTIKAN SEMENTARA (user, 1 Des 2026).** TikTok hanya mengizinkan Postdun memposting ke akun privat ("Only
> me"), dan Eps 2 gagal "chunk size is invalid". Eps 3–8 sudah dijadikan draft. **Divisi TikTok tidak membuat,
> menjadwalkan, atau mengubah post TikTok apa pun** sampai baris ini dihapus oleh user/Bos. Cukup tulis di ringkasan:
> "TikTok dijeda". Aturan di bawah berlaku lagi setelah dibuka (mulai ulang dari Eps 1, yang gagal di-`update-post`
> lalu dijadwalkan ulang, bukan post baru).

TikTok @glitch_play0 punya **antrean sendiri**, tidak ikut jam YouTube: mulai **Eps 1**, berurutan, maksimal
**6 episode per hari** di slot 07:00, 09:30, 12:00, 15:00, 18:30, 21:00 WIB sampai menyusul YouTube; setelah
menyusul, episode baru dijadwalkan di slot kosong berikutnya.
- `tt_kurator`: cari nomor episode terakhir di TikTok (`list-posts` channel TikTok, semua status, dari tag
  `eps N` / teks "Eps N"). Episode berikutnya = N+1. Videonya diambil dari item episode itu di
  `data/sirah/*.json` atau `data/sirah/ulang-*.json` (video render ulang khusus TikTok; **utamakan** versi
  `ulang-*` kalau ada). Jadwalkan di slot kosong berikutnya setelah post TikTok terakhir (maks 6/hari), ulangi
  sampai slot 2 hari ke depan terisi. Eps 1–2 gagal, Eps 3–8 draft (lihat catatan jeda di atas).
- `tt_copy`: caption = judul YouTube episode + baris kosong + 2–3 kalimat pertama `youtube.deskripsi` + hashtag
  (`#kisahnabi #sejarahislam #sirahnabawiyah #fyp`), maks 2200.
- `tt_editor`: cek video dengan aturan cahaya **ketat** (lihat atas). Gagal = jangan dijadwalkan; render ulang
  untuk TikTok lewat `data/sirah/ulang-<nama>.json` (Studio merendernya) dan antrean berhenti di episode itu
  sampai lolos (urutan tidak boleh lompat). Catat status TikTok di `postdun_tiktok` item episode itu.

## Perbaikan otomatis (user: "saya perbaiki otomatis", 1 Des 2026)

Konten yang gagal cek **diperbaiki sendiri**, bukan menunggu user:
- **Masalah teks** (caption rumor tanpa "masih rumor/belum resmi", baris affiliate hilang, hashtag kurang/lebih,
  kepanjangan, salah ketik): perbaiki `caption`/`hashtags` di data item, `update-post` draft-nya dengan teks baru,
  cek ulang, lalu `schedule-post`. Status → `terjadwal`.
- **Masalah gambar/video** (wajah AI, gambar tidak nyambung, teks menimpa, kepala Nabi ﷺ terlihat, layar rusak):
  tulis ulang `prompt` adegan yang bermasalah (IG: wajah AI boleh asal bagus, ganti kalau wajah rusak/mirip orang
  terkenal/tidak nyambung dengan berita; untuk berita game tertentu isi `"game"` (judul resmi Steam) di adegan yang
  gambarnya tidak nyambung supaya dipakai screenshot/trailer resmi; kisah Nabi: Nabi ﷺ hanya "a warm golden glowing orb of light", semua tokoh
  berjubah coklat tua/indigo/hijau/marun, jangan pernah menulis kata "white" atau kalimat larangan di prompt), lalu **hapus field
  hasil render** supaya Studio merender ulang: reel `video`, `poster`, `video_durasi`, `video_suara`; gambar
  `foto`, `foto_slides`, `poster`. Status → `render ulang` (alasan tetap ditulis). Jadwal berikutnya memeriksa
  hasil render baru, `update-post` draft lama dengan media baru, lalu `schedule-post` kalau lolos.
- Maksimal **2× render ulang** per item (`postdun.ulang` dihitung). Kalau masih gagal: status `perlu dicek`
  dan berhenti (user yang memutuskan). Kisah Nabi yang **sudah tayang di YouTube** tidak dirender ulang untuk
  YouTube (hanya dicatat), render ulang hanya untuk TikTok kalau perlu.

Status yang **diproses ulang** tiap jadwal: tanpa `status`, `render ulang` (kalau videonya/gambarnya sudah jadi
lagi), dan `menunggu` (episode yang menunggu Eps N−1: begitu Eps N−1 terjadwal/terbit di channel itu, cek & jadwalkan).
Status akhir: `terjadwal`, `dobel`, `perlu dicek` (setelah 2× gagal).

**Cek dobel YouTube** (user: "cek lewat Postdun", 1 Des 2026): sandbox routine tidak bisa membuka YouTube, jadi
**jangan pakai yt-dlp/WebFetch ke YouTube** dan jangan menahan upload karena itu. Daftar judul yang sudah tayang ada
di **`data/youtube_tayang.json`** (`sirah` = channel kisah Nabi, `kids` = GlitchPlayClips; diperbarui job render
di GitHub/Mac, lihat `diperbarui`). Sebelum membuat post YouTube, cek tiga sumber:
1. `data/youtube_tayang.json`: kisah Nabi = ada judul berisi `Eps <N>`; anak = judul/topik sama atau sangat mirip;
2. `list-posts` channel YouTube itu (semua status, `search` "Eps <N>" / 3–4 kata khas judul);
3. field `postdun` di semua file data channel itu.
Kalau ketemu di salah satu: episode/topik itu **sudah ada** → `postdun.status = "dobel"`, jangan buat/jadwalkan
(draft lama dibiarkan, sebutkan di ringkasan). Kalau tidak ketemu di ketiganya → lanjut cek konten lalu jadwalkan.
Urutan kisah Nabi: Eps N−1 ada di `youtube_tayang.json` atau terjadwal/terbit di Postdun = boleh.

## Langkah

1. Tanggal WIB: `TZ=Asia/Jakarta date +%Y-%m-%d`. Proses hari ini (dan kemarin kalau masih ada item yang belum).
2. Ambil item yang **sudah jadi** dan **belum punya field `postdun`** (atau `postdun` tanpa `status`, lihat atas):
   - reel: `video` berisi URL `https://…` (GitHub Releases);
   - gambar: `foto` ada (pakai `foto_slides` kalau ada, kalau tidak `[foto]`);
   - kisah Nabi: `video` berisi URL;
   - fakta anak (`data/kids/<tanggal>.json`): `video` berisi URL.
   Item yang belum jadi dilewati (jadwal berikutnya akan mengambilnya).
3. Media: `upload-media` dengan `url` publik:
   - video: URL `video` apa adanya; isi `width: 1080`, `height: 1920`, `duration_ms` ≈ (`video_durasi` + 3) × 1000;
   - gambar: `https://raw.githubusercontent.com/malfain/glitchplay-konten/main/<path>` untuk setiap slide.
   Nama file: `<channel>-<tanggal>-<nomor>-<slug>.mp4/.jpg`.
4. Jalankan **Editor Publikasi** (bagian atas), lalu `create-post` dengan `action: "schedule"` + `scheduled_at`
   (lolos) atau `action: "draft"` + tag `⚠️ perlu dicek` (tidak lolos):
   - IG: `content` = `caption` + baris kosong + `hashtags` dipisah spasi (maks 2200 karakter, potong caption
     kalau perlu, jangan potong hashtag & baris affiliate);
   - YouTube: `content` = `youtube.deskripsi` (maks 5000), `options.title` = `youtube.judul` (maks 100);
   - `tags`: `["glitchplay", "jam HH:MM"]` dari `jam_posting` (kisah Nabi: `["kisah nabi", "jam HH:MM", "eps N"]`),
     supaya user tahu jam posting yang disarankan.
5. Catat `postdun` di item (format di bagian Editor Publikasi) lalu terbitkan:
   `tools/publish.sh "postdun: <tanggal> (<a> terjadwal, <b> perlu dicek)"`. Satu item = satu draft; item yang sudah punya
   `postdun` tidak pernah diupload lagi.
6. Kalau sebuah upload/draft gagal, lewati item itu (jangan isi `postdun`), lanjut item lain, dan sebutkan di ringkasan.
7. **Lapor kendala ke user lewat Rapat** (user, 2 Des 2026: "kalau ada kendala, Bos langsung chat ke saya").
   Di akhir setiap jadwal, cek keempat channel Postdun (`list-posts` `status: "failed"`, post yang gagal sejak jadwal
   sebelumnya) dan hasil jadwal ini. **Kendala** = post gagal terbit, item `perlu dicek` (setelah 2× render ulang),
   item yang videonya belum jadi padahal jam tayangnya sudah lewat, upload/draft Postdun yang gagal, kuota/akses
   yang memblokir kerja, atau hal lain yang butuh keputusan user. Yang **bukan** kendala: perbaikan otomatis yang
   sedang berjalan (`render ulang` ke-1), item `dobel` yang wajar, TikTok yang sedang dijeda (cukup disebut sekali,
   saat jeda baru dimulai/berakhir).
   - Kalau ada kendala **baru** (belum pernah dilaporkan: cek `data/rapat/pesan/*.json` 3 hari terakhir), tulis
     `data/rapat/pesan/<YYYYMMDD-HHMMSS>-bos.json` (jam WIB dari `TZ=Asia/Jakarta date`):
     `{"id": "<nama file tanpa .json>", "t": "<TZ=Asia/Jakarta date -Iseconds>", "dari": "bos", "pesan": "..."}`.
     `pesan` dengan **bahasa kantor** (baku, sopan, sapa "Anda"): kendalanya apa, dampaknya (konten/jam), apa yang
     sudah dilakukan tim, dan keputusan apa yang dibutuhkan dari user. Maks ±10 baris. Satu file per jadwal.
   - Lalu kirim **PushNotification** singkat: "Bos Glitch: ada kendala, silakan cek tab Rapat." + satu kalimat inti.
   - Tidak ada kendala baru = jangan tulis pesan apa pun.
8a. **Divisi Analisa** (jadwal pagi saja, sebelum langkah 8; lihat bagian "Divisi Analisa" di bawah).
8. **Rapat pagi semua divisi** (user, 2 Des 2026: "setiap pagi abis render, semua divisi rapat"). Hanya di jadwal
   **pagi** (07:30 WIB) dan hanya kalau `data/rapat/pagi/<tanggal>.json` hari ini belum ada. Setelah langkah 1–7, tulis
   notulen rapat dengan **bahasa kantor** (baku, sopan, sapa "Anda"), dari data asli hari ini:
   `{"tanggal": "<YYYY-MM-DD>", "t": "<TZ=Asia/Jakarta date -Iseconds>", "notulen": [{"dari": "<id>", "teks": "..."}]}`
   Urutan `notulen` (5–7 baris, tiap `teks` maks ±220 karakter):
   1. `bos`: membuka rapat ("Selamat pagi. Rapat pagi <tanggal> kita mulai…").
   2. `div_ig`: konten Instagram yang dibuat & dirender, berapa yang terjadwal hari ini (rentang jam), yang
      diperbaiki/digeser.
   3. `div_yt`: kisah Nabi (episode + jam) dan fakta anak (topik + jam), yang dirender ulang.
   4. `div_tt`: status antrean TikTok (episode yang terjadwal, atau masih dijeda dan alasannya).
   4a. `div_gk` (dibacakan Editor Kids): animasi Glitchplay Kids hari ini (1 per hari: judul + jam), yang dirender ulang.
   4c. `div_mh` (dibacakan Editor & Publikasi Mistis): Short Glitchplay Mistis hari ini (judul + 19:00), cerita panjang
       minggu ini (judul + Kamis 21:00, thumbnail sudah dipasang user atau belum), video TikTok yang menunggu diunggah user.
   4b. `div_an` (dibacakan Analis Data): angka YouTube kemarin (subscriber naik/turun, video terlaris kedua channel)
       + 1 rekomendasi dari Strategist Performa.
   5. (opsional) agen lain yang punya catatan penting, mis. `affiliate` (produk katalog tanpa foto) atau `studio`.
   6. `bos`: menutup rapat: kendala yang perlu keputusan user (atau "tidak ada kendala"), lalu "Rapat selesai,
      silakan kembali bekerja."
   Aplikasi memutar notulen ini sebagai animasi rapat di Kantor 3D dan menampilkannya di tab Rapat.
9. **Pemicu suara siang** (31 Des 2026; WAJIB di jadwal 13:30 WIB, setiap hari, walaupun tidak ada yang dijadwalkan):
   tulis `data/pemicu.json` = `{"t": "<TZ=Asia/Jakarta date -Iseconds>", "oleh": "kurir"}` dan sertakan di
   `tools/publish.sh` SEBELUM 14:00 WIB. Push file ini memicu `render-dracin.yml` dan `render-dokumenter.yml` (suara hanya
   13:00–14:59 WIB; cron GitHub telat berjam-jam). Jangan ubah file ini di jadwal pagi atau sore.


## Glitchplay Kids (user, 3 Des 2026; aturan tim di ROUTINE_GLITCHPLAY_KIDS.md)

Channel YouTube **Glitchplay Kids** `ebbbe6a0-fc22-4072-9764-6b9477b203e4` (@glitchplaykids, grup "Glitchplay Kids"),
animasi 3D bahasa Inggris untuk anak. Data: `data/cerita/<tanggal>.json` (`items`). Editor: `gk_editor` (Editor Kids).
- Ambil item yang `video`-nya URL `https://…` dan belum punya `postdun`, untuk file **hari ini dan besok**.
- **Cek** (lihat ±6 frame video, seperti biasa): animasi tidak rusak (layar hitam, karakter terpotong parah, teks keluar
  layar), kartu & caption terbaca, ramah anak; `cek_bahasa.status` = `"lolos"`; **bahasa Inggris** di `youtube.judul` &
  `youtube.deskripsi` benar (American English) dan **tidak ada ajakan berkomentar** (Made for Kids = komentar mati).
  Teks salah → perbaiki di data lalu lanjut; video rusak → hapus `video`/`poster`/`video_durasi` (dirender ulang),
  `postdun.status = "render ulang"` (maks 2×, lalu `perlu dicek` + lapor Rapat).
- Tidak dobel: judul yang sama tidak boleh sudah ada di `list-posts` channel ini.
- Lolos → `upload-media` (url `video`, `width: 1080`, `height: 1920`, `duration_ms` = `video_durasi` × 1000),
  `create-post` `action: "schedule"`, `content_type: "youtube_short"`, `content` = `youtube.deskripsi`,
  `options: {title: youtube.judul, privacy: "public", made_for_kids: true}`, tags `["glitchplay kids", "<format>"]`.
- **Jam tayang: maksimal 1 video Glitchplay Kids per hari** (user, 7 Des 2026), pukul **07:00 WIB** (= sore hari di AS).
  Ambil hari pertama mulai tanggal file (D) yang **belum punya** post Glitchplay Kids terjadwal/terbit (cek `list-posts`
  channel ini); kalau 07:00 hari itu sudah lewat, pakai hari berikutnya. Video yang lebih lama didahulukan; jangan pernah
  2 video di hari yang sama.
- Catat `postdun` di item (format sama seperti channel lain).

### Episode panjang mingguan Glitchplay Kids (user, 7 Des 2026)

`data/episode/<tanggal>.json` yang `video`-nya URL `https://…` dan belum punya `postdun` (Editor Kids `gk_editor`):
- Cek seperti Short Glitchplay Kids (lihat ±8 frame di seluruh durasi, `cek_bahasa.status` = `"lolos"`, judul & deskripsi
  bahasa Inggris benar, tanpa ajakan berkomentar). Episode = cerita utuh: tidak boleh ada ajakan subscribe di tengah.
- Lolos → `upload-media` (`width: 1920`, `height: 1080`, `duration_ms` = `video_durasi` × 1000), lalu `create-post`
  `action: "schedule"`, **`content_type: "youtube_video"`** (BUKAN short), channel Glitchplay Kids
  `ebbbe6a0-fc22-4072-9764-6b9477b203e4`, `content` = `youtube.deskripsi`,
  `options: {title: youtube.judul, privacy: "public", made_for_kids: true}`, tags `["glitchplay kids", "episode panjang"]`,
  `scheduled_at` = `tayang` (Sabtu 21:00 WIB; kalau sudah lewat, jadwalkan 1 jam dari sekarang dan catat di ringkasan).
- Episode panjang TIDAK dihitung dalam batas 1 Short per hari.
- Catat `postdun` di file episode.

## Glitchplay Mistis (user, 10 Des 2026; aturan cerita di ROUTINE_MISTIS.md)

Channel YouTube **Glitchplay Mistis** `d2960f68-2153-45c3-b8fe-e1b033be1d60` (@glitchplaymistis, nama tampil
"Glitchplay Mistis ID"): horor **fiksi** 3D berbahasa Indonesia. Editor: `mh_editor` (Editor & Publikasi Mistis).
**TikTok diunggah MANUAL oleh user** (akunnya belum ada): Kurir TIDAK pernah membuat post TikTok untuk Mistis; video 9:16
(`video_tiktok`) dan `tiktok.caption` cukup tersedia di aplikasi (tab Hasil → Glitchplay Mistis). **Thumbnail juga
dipasang manual oleh user** dari aplikasi (tombol "Download thumbnail"): Postdun tidak mengunggah thumbnail.

Data: Short harian `data/horor/<tanggal>.json`, cerita panjang `data/horor/episode-<tanggal Kamis>.json`; daftar untuk
aplikasi `data/horor/index.json` (`videos`, satu entri per video, `id` = nama file tanpa `.json`).
- Ambil file yang `video`-nya URL `https://…`, `cek.status` = `"lolos"`, dan belum punya `postdun` (Short: tanggal hari
  ini dan besok; cerita panjang: semua).
- **Cek** (lihat ±6 frame Short / ±10 frame cerita panjang di seluruh durasi): layar tidak hitam/rusak (kecuali hitam
  sesaat setelah twist), teks tidak keluar layar, tidak ada gore, hantu hanya sekilas, tidak ada label "Cerita Fiksi" /
  "Bagian n" di layar, outro "SUBSCRIBE" + nama channel ada; `youtube.deskripsi` menyebut **"cerita fiksi"** dan tidak ada
  klaim "kisah nyata"; judul ≤ 100 huruf. Teks salah → perbaiki di data. Video rusak → hapus `video`/`video_tiktok`/`thumb`/
  `video_durasi` (dirender ulang dari suara cache, tanpa Gemini), `postdun.status = "render ulang"` (maks 2×, lalu
  `perlu dicek` + lapor Rapat).
- Tidak dobel: judul yang sama tidak boleh sudah ada di `list-posts` channel ini (semua status).
- **Short** → `upload-media` (url `video`, `width: 1080`, `height: 1920`, `duration_ms` = `video_durasi` × 1000),
  `create-post` `action: "schedule"`, `content_type: "youtube_short"`, `content` = `youtube.deskripsi`,
  `options: {title: youtube.judul, privacy: "public", made_for_kids: false}`, tags `["glitchplay mistis", "short"]`.
  **Jam tayang 19:00 WIB** pada `tanggal` file (maks 1 Short Mistis per hari; kalau 19:00 sudah lewat < 20 menit lagi,
  pakai 20:30 hari itu; kalau hari itu sudah ada Short Mistis, hari berikutnya 19:00).
- **Cerita panjang** → `upload-media` (`width: 1920`, `height: 1080`), `create-post` `action: "schedule"`,
  **`content_type: "youtube_video"`**, sama seperti Short, tags `["glitchplay mistis", "cerita panjang"]`,
  `scheduled_at` = `tayang` (**Kamis 21:00 WIB**, malam Jumat; kalau sudah lewat, 1 jam dari sekarang + catat di ringkasan).
  Tidak dihitung dalam batas 1 Short per hari. Ingatkan user (ringkasan/Rapat) untuk memasang thumbnail dari aplikasi.
- **Berkas Kasus** (`data/horor/kasus-<tanggal>.json`, mulai 14 Des 2026, selang-seling dengan Short): `video` URL +
  `cek.status` "lolos" + belum ada `postdun` → `upload-media` (`width: 1080`, `height: 1920`, `duration_ms` =
  `video_durasi` × 1000), `create-post` `action: "schedule"`, `content_type: "youtube_short"`, `content` =
  `youtube.deskripsi`, `options: {title: youtube.judul, privacy: "public", made_for_kids: false}`, tags
  `["glitchplay mistis", "berkas kasus"]`, **19:00 WIB** pada `tanggal` file. Berkas Kasus menggantikan Short hari itu:
  **maksimal 1 post Mistis per hari** (Short ATAU Berkas Kasus), di luar cerita panjang Kamis. Cek tambahan: kalau
  `dasar` = "legenda", deskripsi memuat "legenda rakyat, diceritakan ulang, bukan fakta yang terbukti" + daftar sumber;
  kalau "fiksi", memuat "cerita fiksi". `video_tiktok` + `tiktok.caption` tetap untuk unggah manual oleh user.
- **Render gagal = kendala** (langkah 7, laporan Rapat): kalau `agents.mh_studio.status` di `data/status.json` = `error`,
  atau file Short/Berkas Kasus yang sudah `cek.status` "lolos" belum punya `video` 3 jam sebelum jam tayang, tulis pesan
  Rapat dari `bos`: judul + tanggal, sebab dari `agents.mh_studio.aktivitas` (sudah kalimat yang bisa dibaca), dampak
  (jam tayang terancam), dan keputusan yang dibutuhkan (render ulang di Mac, atau geser jadwal). Jangan jadwalkan apa pun.
- **Templat `youtube.deskripsi`** (ditulis Penulis, dicek Editor):
  ```
  <2–3 kalimat pengantar yang bikin penasaran, tanpa membocorkan twist>

  Cerita fiksi. Kesamaan nama, tempat, dan kejadian hanyalah kebetulan.
  🔔 Subscribe Glitchplay Mistis: Short horor setiap hari 19:00 WIB, cerita panjang setiap Kamis malam 21:00 WIB.

  #ceritahoror #horor #ceritaseram #<tema> #glitchplaymistis
  ```
- Catat `postdun` (format sama seperti channel lain) di file cerita **dan** di entri yang sama di `data/horor/index.json`
  (supaya aplikasi menampilkan "YouTube terjadwal"). Kalau user sudah mengunggah ke TikTok dan memberi tahu, isi
  `tiktok.status = "diunggah"` di kedua tempat.

## Glitchplay Dracin (user, 26 Des 2026; aturan cerita di ROUTINE_DRACIN.md)

Channel YouTube **Glitchplay Dracin** `6487990b-3aa0-4e7f-83f3-4d18ca155425` (@glitchplaydracin, social set "Dracin"):
drama "Sistem" berseri 2D, serial **Sistem Triliuner**. Editor: `dc_editor` (Mira). **Otomatis penuh** (user, 26 Des
2026: "otomatis aja", diizinkan langsung oleh user): Editor mengecek sendiri lalu menjadwalkan, tanpa menunggu user.

Data: `data/drama/dracin-<NN>.json`; daftar aplikasi `data/drama/index.json` (`python3 tools/drama_index.py`).
- Ambil file yang `video`-nya URL `https://…`, `status` = `"siap"`, dan belum punya `postdun`; episode terkecil dulu.
- **Cek** (lihat ±8 frame di seluruh durasi dengan ffmpeg): hook flash-forward ada di detik awal + kartu judul; TIDAK ada
  rekap "episode kemarin"; wajah di layar cocok dengan suara/label nama; teks tidak menutupi wajah; kartu judul &
  BERSAMBUNG terbaca; tidak ada gore; terasa fiksi. `youtube.judul` ≤ 100 huruf dengan `| Eps N #dracin`;
  `youtube.deskripsi` memuat "Cerita fiksi" + baris kredit CC BY (Kevin MacLeod dll.), tidak ada `[KREDIT]` tersisa.
  Tidak dobel: judul sama belum ada di `list-posts` channel ini.
- **Lolos** → `upload-media` (url `video`, `width: 1080`, `height: 1920`, `duration_ms` = `durasi` × 1000),
  `create-post` `action: "schedule"`, `content_type: "youtube_short"`, `content` = `youtube.deskripsi`,
  `options: {title: youtube.judul, privacy: "public", made_for_kids: false}`, tags
  `["glitchplay dracin", "sistem triliuner", "eps N"]`, **20:00 WIB** pada hari **Kamis/Jumat/Sabtu/Minggu** pertama ≥ hari ini
  yang belum punya post Dracin (maks 1 per hari, episode berurutan; video yang jadi di hari lain menunggu slot berikutnya;
  kalau 20:00 hari itu tinggal < 20 menit, pakai slot Kamis–Minggu berikutnya).
- Catat `postdun` {post, channel, status: "terjadwal", jam, media} di file episode, lalu `python3 tools/drama_index.py`.
- **Gagal** → `status: "perlu dicek"` + `alasan`, tulis pesan Rapat dari `bos` (data/rapat/pesan/). Render ulang tanpa
  Gemini: hapus `video/thumb/durasi/status` (maks 2×, lalu lapor). Render error (`agents.dc_animator.status` = error di
  `data/status.json`) = kendala, lapor Rapat; 429 kuota bukan kendala (dicoba lagi otomatis).
- JANGAN publish/queue/delete-post.

## Glitchplay Inside (user, 29–30 Des 2026; aturan konten di ROUTINE_INSIDE.md)

Channel YouTube **Glitchplay Inside** `81dbc8af-e786-4c15-b27b-659873627829` (@glitchplayinside, social set "Kisah Nabi"):
Shorts anatomi 3D bahasa Inggris tanpa narasi, "WHEN YOU … what happens inside your body". Menggantikan channel
GlitchPlayClips "fakta anak" yang sudah berhenti. Editor: `in_editor` (Anisa). **Otomatis penuh** (user, 29–30 Des
2026, diizinkan langsung oleh user): Editor mengecek sendiri lalu menjadwalkan, tanpa menunggu user.

Data: `data/inside/<YYYY-MM-DD>-<slot>.json`; daftar aplikasi `data/inside/index.json` (`python3 tools/inside_index.py`).
Jumlah per hari dan jam: `data/inside/config.json` (`per_hari`, `slot` = ["19:00", "21:00"]).
- Ambil file yang `video`-nya URL `https://…`, `status` = `"siap"`, dan belum punya `postdun`; tanggal lalu slot terkecil dulu.
- **Cek** (lihat ±8 frame di seluruh durasi dengan ffmpeg): hook "WHEN YOU …" terbaca di detik awal; label tidak
  keluar layar dan tidak menutupi organ yang dijelaskan; tidak ada layar kosong/rusak/hitam lama; tidak ada gore;
  kartu akhir + disclaimer terbaca; isi label cocok dengan `facts[]` dan `sources` (P3K sesuai AHA/Red Cross, tanpa
  obat/dosis). `youtube.title` ≤ 100 huruf dengan #shorts; `youtube.description` memuat "For education only. Not
  medical advice.", daftar sumber (URL), dan kredit musik CC BY Kevin MacLeod; tidak ada `[KREDIT]` tersisa.
  Tidak dobel: judul/topik sama belum ada di `list-posts` channel ini.
- **Lolos** → `upload-media` (url `video`, `width: 1080`, `height: 1920`, `duration_ms` = `durasi` × 1000),
  `create-post` `action: "schedule"`, channel Glitchplay Inside, `content_type: "youtube_short"`,
  `content` = `youtube.description`, `options: {title: youtube.title, privacy: "public", made_for_kids: false}`,
  tags = `youtube.tags`, `scheduled_at` = tanggal file pukul `slot[slot-1]` WIB (slot 1 = **19:00**, slot 2 = **21:00**).
  Kalau jam itu sudah lewat atau tinggal < 20 menit, pakai slot kosong berikutnya (19:00/21:00, hari ini atau besok)
  yang belum punya post Glitchplay Inside; maksimal `per_hari` post per hari.
- Catat `postdun` {post, channel, status: "terjadwal", jam, media} di file episode, lalu `python3 tools/inside_index.py`.
- **Gagal** → `status: "perlu dicek"` + `alasan`, tulis pesan Rapat dari `bos` (data/rapat/pesan/). Render ulang:
  hapus `video/thumb/durasi/status` (maks 2×, lalu lapor). Render error (`status: "render gagal"` atau
  `agents.in_animator.status` = error di `data/status.json`) = kendala, lapor Rapat. Jam 18:30 WIB episode slot 1 hari
  ini belum `"siap"` → pesan Rapat (sebab, keputusan yang dibutuhkan).
- JANGAN publish/queue/delete-post.

## Video panjang Glitchplay: Jejak Walisongo (user, 14 Des 2026)

Seri mingguan **Jejak Walisongo** (9 episode, 16:9, tools/dokumenter.py) di channel YouTube **Glitchplay**
`dc715cfa-7610-4fe8-b664-7e9dfba7f29e`. Daftar & status: `data/sirah/seri-walisongo.json` (`episode[]`: `nomor`, `wali`,
`tayang`, `file`, `status`, `video`, `thumb`). Editor: `yt_editor`.
- Ambil episode yang `status` = `"siap"`, `video` URL `https://…`, dan file ceritanya belum punya `postdun`.
- **Cek** (lihat ±12 frame di seluruh durasi): tidak ada layar kosong/rusak, teks tidak keluar layar, **tidak ada wali,
  nabi, atau ulama yang digambar** (hanya tempat, benda, cahaya, teks; orang hanya siluet kecil gelap, tidak berjubah
  putih), tag "MENURUT BABAD / CERITA TUTUR" tampil di bagian legenda, outro "SUBSCRIBE" ada. `youtube.judul` ≤ 100
  huruf; `youtube.deskripsi` memuat **timestamp bab** dan **daftar sumber**. Video rusak → `postdun.status = "perlu dicek"`
  + lapor Rapat; jangan jadwalkan.
- Tidak dobel: judul yang sama tidak boleh sudah ada di `list-posts` channel Glitchplay.
- Lolos → `upload-media` (url `video`, `width: 1920`, `height: 1080`, `duration_ms` = `video_durasi` × 1000), lalu
  `create-post` `action: "schedule"`, **`content_type: "youtube_video"`** (BUKAN short), channel Glitchplay,
  `content` = `youtube.deskripsi`, `options: {title: youtube.judul, privacy: "public", made_for_kids: false}`,
  tags `["jejak walisongo", "video panjang"]`, `scheduled_at` = `tayang` (**Jumat 19:00 WIB**; kalau sudah lewat,
  1 jam dari sekarang + catat di ringkasan).
- Tidak dihitung dalam 3 Short Kisah Nabi per hari. **Thumbnail dipasang manual oleh user** dari aplikasi: ingatkan di
  ringkasan/Rapat.
- Catat `postdun` di file cerita, dan di `seri-walisongo.json` set `status` = `"terjadwal"`; setelah tayang `"tayang"` +
  `youtube_url`.
- **Kendala**: Kamis 21:00 WIB episode minggu ini belum `"siap"` → pesan Rapat dari `bos` (episode, sebab, keputusan
  yang dibutuhkan: render di Mac / geser jadwal).
- "Sejarah Islam Masuk ke Indonesia" (`data/sirah/panjang.json`) **tidak** dijadwalkan Kurir (koordinator yang menjadwalkan).

## Video gabungan Season Kisah Nabi (user, 3 Des 2026)

Setelah satu season selesai, semua episodenya digabung jadi **satu video YouTube panjang 16:9 (bukan Short)** di
channel Glitchplay `dc715cfa-7610-4fe8-b664-7e9dfba7f29e`. Manifest: `data/sirah/gabung-s<N>.json`. Tugas `yt_editor`:

1. **Cek render ulang Season** (setiap jadwal): item di `data/sirah/ulang-s1*.json` yang `video`-nya sudah ada tapi belum
   punya `cek`: lihat frame-nya dengan aturan cahaya **ketat** (lihat atas). Lolos → isi `"cek": "lolos"`. Gagal →
   perbaikan otomatis seperti biasa (tulis ulang `prompt` adegan bermasalah: Nabi ﷺ hanya "a warm golden glowing orb of
   light", nabi lain juga tidak digambar sebagai sosok, tanpa kata "white"; hapus `video`/`poster`/`video_durasi`/
   `video_suara`; `"ulang"` +1, maks 2× lalu `"cek": "perlu dicek"` dan laporkan ke Rapat). File ini **tidak** diupload
   ke YouTube sebagai Short (YouTube Eps lama dibiarkan, kata user); dipakai untuk video gabungan dan antrean TikTok.
2. `tools/gabung_sirah.py` (job render) merakit videonya sendiri begitu semua episode punya sumber lolos; manifest
   lalu berisi `video`, `durasi`, `bab` (jam mulai tiap episode), `status: "jadi"`.
3. Kalau `status` = `"jadi"` dan belum ada `postdun`: lihat 1 frame per episode (detik `bab.t` + 20) dengan aturan
   ketat. Lolos → `upload-media` (url `video`, `width: 1920`, `height: 1080`, `duration_ms` = `durasi` × 1000), lalu
   `create-post` `action: "schedule"` ke channel Glitchplay, `content_type: "youtube_video"` (BUKAN short),
   `options: {title: <judul manifest, maks 100>, privacy: "public", made_for_kids: false}`, `content` =
   2–3 kalimat pengantar (bahasa santun, isi season ini) + baris kosong + **daftar bab** satu per baris
   `"<t> Eps <n> – <judul>"` (baris pertama harus `0:00`) + baris kosong + `#kisahnabi #sirahnabawiyah #sejarahislam`;
   `scheduled_at` = hari berikutnya pukul 19:00 WIB; tags `["kisah nabi", "season 1", "video panjang"]`.
   Catat `"postdun": {"post", "t", "status": "terjadwal", "jam"}` di manifest.
   Gagal di satu episode → buat/isi ulang item episode itu di `data/sirah/ulang-s1*.json` (perbaikan seperti langkah 1),
   lalu kosongkan `video`, `durasi`, `bab` dan set `status: "menunggu"` di manifest supaya dirakit ulang.
4. Cek dobel: kalau `data/youtube_tayang.json` (`sirah`) atau `list-posts` sudah punya judul berisi "Season 1 Lengkap",
   jangan upload lagi.

## Divisi Analisa (user, 2 Des 2026: "tim analisa buat menganalisa akun sosmed")

Agen: `analis` (Analis Data) dan `an_strategi` (Strategist Performa); laporkan status mereka lewat
`tools/status.py` seperti agen lain. Jalan **sekali sehari di jadwal pagi**, sebelum rapat pagi, dan hanya kalau
`data/analisa/<tanggal>.json` hari ini belum ada. Sumber data (gratis, tanpa login):
- **YouTube**: `data/analisa/youtube.json` (terbaru) dan `data/analisa/riwayat/<tanggal>.json` (satu per hari):
  subscriber + views setiap Short kedua channel (`sirah` = Glitchplay kisah Nabi, `kids` = GlitchPlayClips), diisi
  otomatis oleh job render (`tools/yt_tayang.py`). Bandingkan dengan riwayat kemarin / 7 hari lalu.
- **Hanya YouTube** (user, 2 Des 2026: "yang dianalisa akun YouTube aja"). Instagram dan TikTok tidak dianalisa.
  Termasuk channel **Glitchplay Kids** (`gkids` di youtube.json, sejak 3 Des 2026): bandingkan format whatif / animal /
  versus (views per video) supaya tim tahu format mana yang paling disukai penonton luar negeri.
Jangan mengarang angka; kalau data belum ada, tulis "belum ada data".

`analis` menulis `data/analisa/<tanggal>.json`:
```json
{"tanggal": "YYYY-MM-DD", "t": "<TZ=Asia/Jakarta date -Iseconds>",
 "youtube": {"sirah": {"subscriber": 0, "naik_1hari": 0, "views_1hari": 0, "top": [{"judul": "", "views": 0, "naik": 0}]},
             "kids": {"subscriber": 0, "naik_1hari": 0, "views_1hari": 0, "top": []},
             "gkids": {"subscriber": 0, "naik_1hari": 0, "views_1hari": 0, "top": [], "per_format": {"whatif": 0, "animal": 0, "versus": 0}}},
 "temuan": ["kalimat singkat"], "rekomendasi": [{"untuk": "kisah_nabi|fakta_anak|glitchplay_kids", "isi": "kalimat singkat"}]}
```
`top` = 3 video dengan views terbanyak naik dalam 1 hari (kalau riwayat kemarin belum ada: views total terbanyak).
`an_strategi` mengisi `temuan` (2–4 poin: topik/jam/gaya yang berhasil atau tidak) dan `rekomendasi` (1–3 poin
yang bisa langsung dipakai Divisi YouTube, mis. "fakta hewan laut paling banyak ditonton, perbanyak tema hewan").
Bahasa kantor. Divisi YouTube membaca `rekomendasi` terbaru saat memilih topik (lihat ROUTINE_KIDS.md, ROUTINE_SIRAH.md).

Di data item yang boleh diubah: `postdun`/`postdun_tiktok`, dan untuk perbaikan otomatis `caption`, `hashtags`,
`prompt` adegan, serta menghapus field hasil render. Jangan ubah file lain selain `data/<tanggal>.json`, `data/sirah/<tanggal>.json`, `data/kids/<tanggal>.json`, `data/sirah/ulang-*.json` (render ulang khusus TikTok, boleh dibuat baru), file baru di `data/rapat/pesan/` (laporan kendala, langkah 7), `data/rapat/pagi/<tanggal>.json` (rapat pagi, langkah 8), `data/analisa/<tanggal>.json` (Divisi Analisa), `data/sirah/ulang-s*.json` (field `cek`/`ulang`/prompt + hapus field render), `data/cerita/<tanggal>.json` (field `postdun`, perbaikan teks youtube/baris, hapus field render), `data/horor/*.json` + `data/horor/index.json` (field `postdun`/`tiktok.status`, perbaikan teks youtube/tiktok, hapus field render) dan `data/sirah/gabung-s*.json` (field `postdun`, atau dikosongkan untuk dirakit ulang)
(dan status agen `editor` lewat `tools/status.py`).
