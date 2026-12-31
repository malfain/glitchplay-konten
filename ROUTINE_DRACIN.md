# Glitchplay Dracin (YouTube @glitchplaydracin, bahasa Indonesia)

Channel drama "Sistem" berseri gaya 2D flat (skill `drama-2d-flat-suara-hati`), serial pertama **Sistem Triliuner**
(user, 26 Des 2026). Semua otomatis (user: "otomatis aja"): naskah → suara → render → cek → jadwal, tanpa menunggu user.
Cerita, nama, dan tokoh orisinal; tanpa orang/merek nyata.

## Jadwal (user, 26 Des 2026: Jumat–Minggu; 31 Des 2026: + Kamis = 4 episode/minggu)

| Hari | Siapa | Tugas |
|---|---|---|
| Rabu, Kamis, Jumat, Sabtu | `dc_riset` Kirana + `dc_penulis` Dafa | tulis `data/drama/dracin-<NN>.json` untuk tayang besok |
| setelah penulis | `dc_sound` Gilang (Penata Suara) | `tools/dracin_suara.py cari --ep <file>` → lengkapi pustaka suara |
| Kamis, Jumat, Sabtu, Minggu 13:50 WIB | `dc_suara` Nanda + `dc_animator` Bayu | `.github/workflows/render-dracin.yml`: suara Gemini **Flash** (tepat 2 request) setelah konten harian beres, render 9:16 |
| Kamis, Jumat, Sabtu, Minggu (jadwal Kurir) | `dc_editor` Mira | cek frame lalu jadwalkan **20:00 WIB** (bagian "Glitchplay Dracin" di `POSTDUN.md`) |

Maksimal **dua** episode yang belum punya `video` (31 Des 2026: naskah ditulis pagi, episode hari itu baru disuarakan
siang, jadi satu episode yang menunggu itu normal). Kalau sudah ada dua, penulis TIDAK menulis episode baru. Suara dipicu
Kurir 13:30 WIB lewat `data/pemicu.json` (cron GitHub telat berjam-jam). Senin–Rabu tidak ada suara/render/tayang Dracin (kuota Flash dipakai konten harian, Mistis, Walisongo).

## Penulis (`dc_penulis`, Rabu/Kamis/Jumat/Sabtu)

1. Baca `data/drama/seri-sistem-triliuner.json` (peta Season 1, beat per episode) dan episode sebelumnya (lanjutkan dari
   cliffhanger-nya). Episode berikutnya = nomor terbesar + 1.
2. Durasi ±90–110 detik: **14–20 baris bicara** + baris aksi. Nada serius ala dracin asli (BUKAN sitkom).
3. **Hook** di awal: flash-forward dari satu baris DI DALAM episode itu (`hook.baris` = teks baris persis, `mulai_kata`),
   lalu kartu "BEBERAPA MENIT SEBELUMNYA..." atau sejenis. **DILARANG rekap** ("di episode kemarin", "sebelumnya di").
4. `kartu_judul`: `part` "EPS N", `judul` 1–2 baris kapital, `sub_hook` dengan satu kata KAPITAL.
5. Maksimal **4 tokoh bersuara**, tepat 2 request: `suara.A` = `["raka","sistem"]`, `suara.B` = dua tokoh lain. Tokoh
   lain boleh ada tapi bisu. Suara tiap tokoh tetap (registry `data/drama/suara.json`); tokoh baru = tambah entri + boneka
   di `tools/remotion/src/DramaDracin.tsx` + `tools/dracin_lib.py` (hindari kalau bisa, pakai tokoh pustaka).
6. Penutup: `penutup` {part "EPS N+1", teks "BERSAMBUNG...", teaser, ajakan "Komen LANJUT buat Eps N+1"}.
7. `youtube.judul` ≤ 100 huruf diakhiri `| Eps N #dracin`; `youtube.deskripsi` memuat "Cerita fiksi" dan baris
   `[KREDIT]` (diisi otomatis dari katalog suara saat render).
8. `kata_kunci` {merah, kuning, biru}: kata yang diwarnai di subtitle.
9. Jalankan `python3 tools/dracin_check.py data/drama/dracin-<NN>.json --tulis` (menulis `cek.status: "lolos"` hanya kalau
   lolos), perbaiki sampai lolos, lalu `tools/publish.sh "dracin: naskah eps <NN>"`.

## Skema episode (ringkas)

Atas: `seri, episode, judul, kartu_judul, hook{baris, mulai_kata, shot[], caption[], efek[]}, tokoh{id:{nama, ekspresi,
gaya_suara}}, suara{A, B}, kata_kunci, penutup, youtube{judul, deskripsi}`. Tiap adegan: `set, mood, tokoh[], baris[]`.
Tiap baris: `siapa, teks`; opsional `ekspresi, pose, arah` (catatan baca untuk Gemini), `shot` (objek/daftar: set,
framing, tokoh, ekspresi, insert, teks, robek, efek, panel, warn, durasi), `reaksi`. Baris Sistem wajib `panel` (dan
`warn: true` untuk panel merah); baris aksi memakai daftar `shot`.

## Pustaka (id yang boleh dipakai; sumber kebenaran: `tools/dracin_lib.py`)

- set: ballroom, ballroom_redup, jalan_hujan, suite_malam, rumah_hartono, mobil_malam, kantor, ruang_rapat, lobi_hotel,
  rs_lorong, kafe, rumah_sederhana (sepia/kilas balik), pelabuhan, pengadilan, kantor_polisi
- tokoh: raka (basah otomatis di jalan_hujan, atau `basah: true`), nadia, ratih, kevin, surya, manajer, tamu,
  asisten_pria, asisten_wanita, preman, dokter, polisi, pengacara, ayah, laksmi, hadi
- ekspresi: netral, dingin, sinis, smirk, sedih, kaget, panik, tawa, tegas, nangis
- pose: diam, telepon, tunjuk, map, tongkat, bungkuk, gemetar, tangan_terbuka, kue
- framing: mcu, cu, low, two, ots, wide, panel, insert
- insert: dokumen, tanda_tangan, ponsel_notif, ponsel_panggilan, ponsel_berakhir, ponsel_chat, foto (+robek), uang, kunci,
  flashdisk, spion, lampu_mobil, tagihan, kartu_nama, tangan_kepal, kue, kartu_teks
- efek: ding, ding_merah, flash, putih, hujan, vignette, push, tint_merah, sepia, goyang, silau, siluet
- mood: hina, tegang, sistem, haru, menang, cliffhanger

## Penata Suara (`dc_sound` Gilang)

Setelah penulis: `python3 tools/dracin_suara.py cari --ep data/drama/dracin-<NN>.json` (tag yang belum ada di
`data/drama/suara-pustaka.json`) → `--unduh` atau `tambah-bsb` / `tambah-kevin` → `cek` → `pack` (unggah ke release
`dracin-assets`). Hanya sumber gratis & legal (CC0, CC BY dengan kredit, lisensi Pixabay); boleh langsung unduh tanpa
tanya. Tidak ada data pribadi di header permintaan, tidak login, tidak menembus blokir bot. **Jangan sintesis SFX** kecuali
tidak ada rekaman legal, lalu laporkan. Musik tidak boleh sama dengan episode sebelumnya (`musik_dipakai`); varian SFX
dirotasi. Kredit CC BY masuk otomatis ke `youtube.deskripsi`.

## Teknis

- Gemini TTS **Flash** (`gemini-3.8-flash-tts`), tepat 2 request per episode, marker ditulis SEBELUM request dan disimpan
  di release `dracin-<NN>` (tidak pernah kirim ulang). Error 429 = `requests: 0, kuota_habis` (dicoba lagi di jendela
  berikutnya), bukan gagal permanen. Hormati `python3 tools/gemini_tahan.py dracin` dan [[aturan kuota]]: suara hanya
  13:00–14:59 WIB setelah render harian hari itu jadi.
- Render ulang tanpa Gemini: hapus `video/thumb/durasi/status` dari file episode (suara dari cache release).
