# Kurir Postdun: konten jadi → DRAFT di Postdun

User meminta semua konten Instagram dan YouTube kisah Nabi otomatis masuk **Postdun sebagai DRAFT**.
User sendiri yang mengecek lalu menjadwalkan/memposting dari Postdun. **Jangan pernah** memakai
`action: "publish"`, `"schedule"`, atau `"queue"`, jangan `publish-post`/`schedule-post`, dan jangan
menghapus/mengubah post yang sudah ada di Postdun. Hanya `create-post` dengan `action: "draft"`.

## Tujuan (workspace `mamen`)

| Konten | Data | Channel Postdun | content_type |
|---|---|---|---|
| Reel IG | `data/<tanggal>.json`, item tanpa `"format"` | Instagram @glitchplayclips `fb75f659-4429-4e9d-92bb-56ee5a14aa76` | `instagram_reel`, `options.share_to_feed: true` |
| Postingan gambar IG | `data/<tanggal>.json`, `"format": "foto"` | sama | `instagram_feed` (carousel: semua `foto_slides` berurutan) |
| Kisah Nabi | `data/sirah/<tanggal>.json` | YouTube Glitchplay `dc715cfa-7610-4fe8-b664-7e9dfba7f29e` | `youtube_short`, `options: {title, privacy: "public", made_for_kids: false}` |

Fakta anak (YouTube GlitchPlayClips) **tidak** diupload (channel-nya belum tersambung di Postdun).

## Langkah

1. Tanggal WIB: `TZ=Asia/Jakarta date +%Y-%m-%d`. Proses hari ini (dan kemarin kalau masih ada item yang belum).
2. Ambil item yang **sudah jadi** dan **belum punya field `postdun`**:
   - reel: `video` berisi URL `https://…` (GitHub Releases);
   - gambar: `foto` ada (pakai `foto_slides` kalau ada, kalau tidak `[foto]`);
   - kisah Nabi: `video` berisi URL.
   Item yang belum jadi dilewati (jadwal berikutnya akan mengambilnya).
3. Media: `upload-media` dengan `url` publik:
   - video: URL `video` apa adanya; isi `width: 1080`, `height: 1920`, `duration_ms` ≈ (`video_durasi` + 3) × 1000;
   - gambar: `https://raw.githubusercontent.com/malfain/glitchplay-konten/main/<path>` untuk setiap slide.
   Nama file: `<channel>-<tanggal>-<nomor>-<slug>.mp4/.jpg`.
4. `create-post` dengan `action: "draft"`:
   - IG: `content` = `caption` + baris kosong + `hashtags` dipisah spasi (maks 2200 karakter, potong caption
     kalau perlu, jangan potong hashtag & baris affiliate);
   - YouTube: `content` = `youtube.deskripsi` (maks 5000), `options.title` = `youtube.judul` (maks 100);
   - `tags`: `["glitchplay", "jam HH:MM"]` dari `jam_posting` (kisah Nabi: `["kisah nabi", "jam HH:MM", "eps N"]`),
     supaya user tahu jam posting yang disarankan.
5. Catat di item: `"postdun": {"post": "<uuid post>", "t": "<waktu ISO>"}` lalu terbitkan:
   `tools/publish.sh "postdun: draft <tanggal> (<n> konten)"`. Satu item = satu draft; item yang sudah punya
   `postdun` tidak pernah diupload lagi.
6. Kalau sebuah upload/draft gagal, lewati item itu (jangan isi `postdun`), lanjut item lain, dan sebutkan di ringkasan.

Jangan ubah file lain selain field `postdun` di `data/<tanggal>.json` dan `data/sirah/<tanggal>.json`.
