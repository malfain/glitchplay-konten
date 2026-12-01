# Kurir Postdun + Editor Publikasi: konten jadi → dicek → terjadwal di Postdun

User meminta (1 Des 2026) semua konten Instagram dan YouTube kisah Nabi otomatis masuk Postdun, dan
agent **Editor Publikasi** yang memeriksanya, bukan user. Konten yang **lolos cek dijadwalkan otomatis**
(`action: "schedule"`) dan akan terposting sendiri; yang **tidak lolos** masuk **draft** dengan tag
`⚠️ perlu dicek` + alasan singkat, untuk dicek user.

Yang boleh: `upload-media`, `create-post` dengan `action` `"schedule"` (lolos) atau `"draft"` (tidak lolos),
dan `schedule-post` untuk draft lama milik item ini yang ternyata lolos. **Jangan pernah** `"publish"`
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
2–3 kalimat pertama `youtube.deskripsi` + hashtag item (maks 2200). Jam tayang TikTok = jam yang sama dengan
YouTube episode itu.

Fakta anak (YouTube GlitchPlayClips) **tidak** diupload (channel-nya belum tersambung di Postdun).

## Editor Publikasi (cek sebelum dijadwalkan)

Status agen: `python3 tools/status.py agent editor kerja "Cek <n> konten sebelum posting"` lalu
`agent editor selesai "<a> lolos & terjadwal, <b> perlu dicek"`, terbitkan dengan `tools/publish.sh`.

Untuk tiap item, **lolos hanya kalau semua benar**:
1. **Visual**: unduh videonya, ambil 6 frame merata (pasang ffmpeg lewat `pip install imageio-ffmpeg`, pakai
   `imageio_ffmpeg.get_ffmpeg_exe()`), plus semua slide gambar; **lihat** setiap gambar (Read). Gagal kalau:
   layar hitam/rusak, teks keluar layar atau saling menimpa, teks menutupi wajah/kepala tokoh, gambar tidak
   nyambung dengan beritanya, **ada wajah buatan AI** (IG: wajah apa pun yang dibuat AI, termasuk orang
   anonim; foto asli dari Steam/trailer/YouTube resmi boleh), atau slide/kartu produk affiliate tidak ada (IG). Kisah Nabi: kepala tokoh Nabi ﷺ (berjubah putih) **wajib** tertutup cahaya penuh; satu frame
   saja terlihat wajah/kepalanya = gagal.
2. **Teks**: caption tidak kosong & ≤ 2200 (YouTube deskripsi ≤ 5000, judul ≤ 100), tanpa salah ketik
   mencolok, 3–5 hashtag, IG berakhir dengan baris `🛒 … (link affiliate).`, tidak menyebut/menandai akun lain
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
   - **Urutan**: episode N dijadwalkan **setelah** episode N−1 (jam tayang lebih lambat). Kalau Eps N−1 belum
     terjadwal/terbit, Eps N jadi draft `perlu dicek` dengan alasan "menunggu Eps N−1".
   - **IG**: judul/berita yang sama tidak boleh dijadwalkan dua kali: cek `list-posts` channel Instagram
     (`search` 3–4 kata khas dari caption, 7 hari terakhir); kalau sudah ada, `status: "dobel"`.

Jam tayang (`scheduled_at`, WIB, `+07:00`): `jam_posting` hari itu kalau masih ≥ 20 menit dari sekarang.
Kalau sudah lewat, pakai jam kosong berikutnya hari itu dari 07:00, 09:00, 11:00, 13:00, 15:00, 17:00, 19:00,
20:00, 21:00, 22:00 (minimal 45 menit dari post kita yang lain di channel yang sama, cek `list-posts`
status scheduled). Kalau hari itu sudah tidak ada jam kosong (lewat 22:00), jadwalkan besok di `jam_posting`.
Catat di item: `"postdun": {"post": "<uuid>", "t": "<ISO>", "status": "terjadwal", "jam": "<ISO scheduled_at>"}`
atau `{"post": …, "status": "perlu dicek", "alasan": "<maks 80 karakter>"}`.

Item dengan `postdun.status` `terjadwal`, `perlu dicek`, atau `dobel` tidak pernah diproses lagi (kisah Nabi:
dicek terpisah untuk `postdun` YouTube dan `postdun_tiktok` TikTok; item yang YouTube-nya sudah terjadwal tapi
`postdun_tiktok`-nya belum ada tetap diproses untuk TikTok).
Item yang sudah punya `postdun` **tanpa** field `status` (draft lama dari uji coba) ikut dicek; kalau lolos,
`schedule-post` post itu (jangan buat post baru) lalu isi `status`/`jam`; kalau tidak, isi `status: "perlu dicek"`.

## Langkah

1. Tanggal WIB: `TZ=Asia/Jakarta date +%Y-%m-%d`. Proses hari ini (dan kemarin kalau masih ada item yang belum).
2. Ambil item yang **sudah jadi** dan **belum punya field `postdun`** (atau `postdun` tanpa `status`, lihat atas):
   - reel: `video` berisi URL `https://…` (GitHub Releases);
   - gambar: `foto` ada (pakai `foto_slides` kalau ada, kalau tidak `[foto]`);
   - kisah Nabi: `video` berisi URL.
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

Jangan ubah file lain selain field `postdun` / `postdun_tiktok` di `data/<tanggal>.json` dan `data/sirah/<tanggal>.json`
(dan status agen `editor` lewat `tools/status.py`).
