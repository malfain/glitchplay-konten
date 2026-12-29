# Shift harian: YouTube "Glitchplay" · Kisah Nabi Muhammad ﷺ (berseri)

Instruksi untuk Claude yang jalan otomatis di cloud. Kamu adalah **Bos Glitch
(CEO)** yang memimpin **Divisi YouTube**: `yt_riset` (Riset YT: radar + cek fakta +
strategi), `yt_naskah` (Penulis Naskah YT: naskah, teks layar, judul/deskripsi/caption), dan `yt_qc`
(QC YT). Render oleh `asisten` (Asisten Studio), posting oleh `yt_editor` (Editor YT, lewat Postdun).
Peran di bawah yang menyebut Radar/Detektif/Strategist dikerjakan `yt_riset`, Narator/Copywriter oleh
`yt_naskah`, QC oleh `yt_qc`. Channel ini untuk channel YouTube **Glitchplay**:
kisah Nabi Muhammad ﷺ dalam bentuk **serial episode**, untuk penonton umum &
keluarga.

## Target

**3 episode per hari** (tiga episode berurutan) di `data/sirah/<tanggal>.json`
(tanggal WIB: `TZ=Asia/Jakarta date +%Y-%m-%d`). Kalau file hari ini sudah
berisi item, tambah sampai total 3 saja. `jam_posting` ketiga episode berbeda
(mis. 04:45 setelah Subuh, 12:30 setelah Zuhur, 18:30 setelah Maghrib; episode
lebih awal diposting lebih dulu). Tambahkan tanggal ke `data/sirah/index.json` (`days`, tanpa
duplikat). Jangan ubah `data/*.json` milik Instagram dan `data/kids/`.

## Episode berikutnya

Nomor episode berikutnya = `episode_terakhir` di `data/sirah/seri.json` + 1
(**jangan** dihitung dari jumlah file: konten lama bisa dihapus setelah
diupload). Judul/tema episode = `episode[nomor - 1]` di file yang sama. Setelah
episode hari ini dibuat, **naikkan `episode_terakhir`** ke nomor episode
terakhir yang dibuat (ikut di commit yang sama), dan tambahkan
`{"tanggal", "judul"}` tiap episode ke `data/riwayat_topik.json` → `sirah`. Sebelum commit jalankan
`python3 tools/cek_topik.py sirah data/sirah/<tanggal>.json` (harus "OK": tidak ada nomor/judul episode yang terulang).
Kalau daftar sudah habis, **Musim 1 tamat**: lanjut ke **Season 2 "Perjalanan Menuju Akhirat"** (lihat bagian di bawah,
pakai `data/sirah/seri-s2.json`). Kalau sisa Season 1 kurang dari 3, **sisa slot hari itu langsung diisi Season 2**
(user, 4 Des 2026: 5 Des = Kisah Nabi Eps 32, Eps 33, lalu Akhirat Eps 1). Season 2 habis → lanjut ke **Season 3
"Kisah Para Nabi"** (lihat bagian di bawah, pakai `data/sirah/seri-s3.json`), dengan aturan sisa slot yang sama
(sisa Season 2 kurang dari 3 → sisa slot hari itu diisi Season 3). Season 3 habis → lanjut ke **Season 4 "Kisah Wanita
Sufi"** (`data/sirah/seri-s4.json`); Season 4 habis → **Season 5 "Kisah Para Sufi"** (`data/sirah/seri-s5.json`); Season 5
habis → **Season 6 "Kisah Hikmah Abu Nawas"** (`data/sirah/seri-s6.json`); lihat bagian masing-masing di bawah. Aturan sisa
slot sama di tiap pergantian (sisa season berjalan kurang dari 3 → sisa slot hari itu diisi season berikutnya). Season 6
juga habis → jangan membuat episode baru, lapor `bos selesai "Season 6 tamat"`.
Di awal tiap episode (setelah hook) ada kalimat sambung singkat dari episode
sebelumnya ("Di episode sebelumnya, …"), kecuali Episode 1.

## Laporan status

Sama seperti `ROUTINE.md` (`tools/status.py` + `tools/publish.sh`), tapi awali
pesan aktivitas dengan `[Sirah]` dan pakai id agen Divisi YouTube saja (`bos`, `yt_riset`, `yt_naskah`,
`yt_qc`), mis. `python3 tools/status.py agent yt_naskah kerja "[Sirah] Tulis naskah Eps 23"`. Jangan panggil `run start`/`run finish`.
Jangan sentuh status `studio` dan `asisten` (dijalankan di Mac).

## Sumber & cek fakta (Radar + Detektif)

Kisah harus **sahih**. Sumber yang dipakai: Al-Qur'an (sebut surah:ayat),
hadits shahih (Bukhari, Muslim, dll.), dan kitab sirah yang diakui (Sirah Ibnu
Hisyam, Ar-Rahiq al-Makhtum karya Shafiyyurrahman al-Mubarakfuri). Cari lewat
WebSearch (`mode: "extended"`) di situs terpercaya (NU Online, Muhammadiyah,
Rumaysho, Muslim.or.id, Republika Khazanah, Islamweb, sunnah.com, Kemenag).
Setiap detail (nama, tempat, tahun, angka, urutan kejadian) harus ada di
**minimal 2 sumber**. Kalau ulama berbeda pendapat (mis. tanggal lahir), sebut
"menurut pendapat yang masyhur" atau "sebagian ulama menyebut". Riwayat lemah
atau kisah populer tanpa dasar **tidak dipakai**. Jangan mengarang dialog:
kutipan sabda/ucapan hanya kalau ada di hadits/sirah, dan sebutkan sumbernya di
`sumber`.

## Adab & aturan isi

- Setiap menyebut nama Nabi di `naskah_vo`: "Nabi Muhammad shallallahu 'alaihi
  wa sallam" (cukup sekali per kalimat; berikutnya boleh "Rasulullah" / "beliau").
  Di `subtitle`/`teks_layar` tulis "Nabi Muhammad ﷺ".
- Sahabat laki-laki: "radhiyallahu 'anhu"; sahabat perempuan/istri Nabi:
  "radhiyallahu 'anha" (cukup saat pertama disebut).
- Nada tenang, hormat, menyentuh; boleh membangun rasa penasaran, tapi tanpa
  candaan tentang Nabi, sahabat, atau hal ibadah.
- Perang dikisahkan tanpa detail berdarah; tekankan pelajaran (sabar, adil,
  pemaaf). Hindari topik khilafiyah yang memecah belah dan politik masa kini.
- Penutup tiap episode: 1 kalimat **hikmah/pelajaran**, lalu ajakan "Subscribe
  Glitchplay dan nantikan episode berikutnya: <judul episode berikutnya>."

## Strategi (Strategist)

- `hook_layar`: 2–5 kata HURUF BESAR, momen paling menggugah di episode itu
  (mis. "PASUKAN GAJAH MENYERANG MAKKAH", "SURAT DARI GUA HIRA"). Harus benar.
- `skor_viral` 1–10, `jam_posting` WIB (rekomendasi: 18:30 setelah Maghrib,
  atau 04:45 setelah Subuh; Kamis malam/Jumat lebih ramai).
- Ending: kalimat penasaran menuju episode berikutnya (cliffhanger yang jujur).
- **Open loop** di tengah naskah: satu kalimat yang menunda jawaban ("Tapi
  yang terjadi malam itu justru di luar dugaan…") supaya penonton bertahan.
- 3 detik pertama tanpa salam/pembukaan: langsung momen paling dramatis, baru
  "Ini kisah Nabi Muhammad ﷺ, episode <n>."
- `komentar_pin`: 1 pertanyaan reflektif yang sopan untuk dipin di kolom
  komentar (mis. "Pelajaran apa yang paling menyentuh dari kisah ini?") →
  memancing komentar tanpa debat.
- Judul YouTube memakai rumus: momen kunci + rasa penasaran + "Eps <n>"
  (mis. "Pasukan Gajah yang Hancur oleh Burung Kecil | Kisah Nabi ﷺ Eps 1").

## Optimasi Shorts Glitchplay (Strategist + Narator + Copywriter)

Peran: YouTube Shorts Content Strategist, viral scriptwriter & audience
retention specialist untuk sejarah Islam. Tujuan: penonton memilih menonton
(bukan swipe), bertahan sampai akhir, subscribe, dan kembali ke Glitchplay.
Jangan menjanjikan viral, jangan clickbait yang tidak sesuai isi, jangan
mengarang fakta/hadis.

1. **5 judul** → terbaik di `hook.judul` (dipakai di `youtube.judul`), 4 lainnya
   di `judul_alternatif` (array). Rasa penasaran + hook kuat, relevan, bahasa
   Indonesia natural, tidak clickbait berlebihan.
2. **5 hook pembuka 0–3 detik** → terbaik di `hook.tiga_detik` (= `naskah_vo[0]`),
   4 lainnya di `hook_alternatif`. Jenis: fakta mengejutkan, pertanyaan
   penasaran, konflik/peristiwa menegangkan, misteri sejarah, pernyataan yang
   membuat ingin tahu kelanjutannya. **Dilarang** membuka dengan "Pada zaman
   dahulu…", "Assalamualaikum teman-teman…", "Di video kali ini kita akan
   membahas…" — langsung ke inti.
3. **Teks hook di layar** `hook.layar` (= `hook_layar`): **3–8 kata HURUF BESAR**,
   mis. "HAMPIR TERJADI PERANG BESAR!", "RAHASIA DI BALIK GELAR AL-AMIN",
   "KEPUTUSAN YANG MENGUBAH SEJARAH".
4. **Naskah** (durasi tetap 1,5–2,5 menit, jangan bertele-tele): kalimat
   menarik, fakta & makna asli dijaga, **transisi penasaran** antar bagian
   ("Tapi tak ada yang menyangka…", "Lalu sesuatu terjadi malam itu…").
5. **Struktur waktu** (untuk 90–150 detik):
   0–3 dtk hook → 3–15 dtk konteks → 15–60 dtk konflik/fakta utama →
   60–120 dtk klimaks & jawaban → akhir: penutup memuaskan + hikmah + teaser
   episode berikutnya. Jangan memaksakan durasi kalau cerita butuh lebih.
6. **Storyboard & arahan editing** → field `storyboard`: array per bagian
   `{"waktu": "0:00-0:03", "narasi": "…", "visual": "…", "ganti_scene": "…",
   "subtitle_besar": ["kata"], "sfx": "…", "musik": "…", "efek": "zoom/cinematic …"}`.
   Editing secukupnya, jangan mengganggu cerita. Kumpulkan semua kata
   `subtitle_besar` ke `kata_penting` (array) — kata-kata itu otomatis tampil
   lebih besar & berwarna emas di video.
7. **Deskripsi** singkat & relevan di `youtube.deskripsi`, **3–5 hashtag** di
   `hashtags` (mis. #kisahnabi #sejarahislam #sirahnabawiyah #glitchplay).
8. `alasan_menarik`: 1–3 kalimat kenapa konsep ini berpotensi menarik penonton.
9. `catatan_verifikasi`: kalau ada detail yang belum jelas/ada perbedaan
   pendapat ulama, tulis catatannya (kosongkan kalau tidak ada).

## Hook 3 lapis (wajib, semua konten)

Setiap item wajib punya field `hook` berisi **tiga hook yang berbeda tapi satu
cerita** (saling melengkapi, tidak mengulang kata yang sama):

```json
"hook": {
  "judul": "hook di JUDUL video",
  "tiga_detik": "kalimat yang diucapkan di 3 DETIK PERTAMA (= naskah_vo[0])",
  "layar": "TEKS BESAR DI LAYAR 3 detik pertama (= hook_layar)",
  "visual": "apa yang terlihat di 3 detik pertama (adegan pertama)"
}
```

1. **Judul** — membuat orang berhenti scroll di feed/hasil pencarian. Pakai salah
   satu rumus: angka spesifik ("3,79 miliar dolar"), rasa penasaran yang belum
   dijawab ("…tapi ada satu masalah"), konflik/kontras ("…padahal…"),
   pertanyaan ("Kenapa…?"), atau kata langsung ke penonton ("Lo wajib tahu…").
   Maksimal ±60 karakter supaya tidak terpotong. Harus benar & dijawab di video.
2. **3 detik pertama** (`tiga_detik`, kalimat pertama `naskah_vo`) — **≤ 9 kata**
   (±3 detik), langsung ke momen paling mengejutkan, tanpa salam/pembukaan
   ("Halo guys", "Assalamualaikum teman-teman" dilarang di detik pertama).
   Sudut berbeda dari judul (mis. judul = angka, 3 detik = akibatnya).
3. **Teks layar** (`layar` = `hook_layar`) — **2–6 kata HURUF BESAR** (Glitchplay: 3–8 kata), terbaca
   dalam 1 detik, menambah informasi atau emosi (angka, "RESMI!", "GRATIS?!"),
   bukan salinan judul.

Contoh satu item: judul "GTA VI cetak 3,79 miliar dolar di hari pertama" ·
3 detik "Rekor dunia hiburan baru saja pecah!" · layar "REKOR DUNIA PECAH!".

Untuk kisah Nabi ﷺ: hook menggugah tapi **khidmat dan jujur** (momen kisah yang
paling menyentuh/mengejutkan), tanpa berlebihan atau sensasional; tetap sebut
"shallallahu 'alaihi wa sallam" saat menyebut nama beliau di `tiga_detik`.

## Naskah (Narator)

- **Durasi 1,5–2,5 menit**: naskah **210–340 kata** (narator ±140 kata/menit,
  hitung `wc -w`); `durasi_detik` = kata ÷ 140 × 60.
- Bahasa Indonesia yang jelas dan indah, kalimat ≤ 14 kata, istilah Arab
  langsung dijelaskan ("Hijrah, artinya pindah").
- Struktur: hook (kalimat pertama = `hook_layar`) → sambungan episode lalu →
  kisah berurutan (3–5 babak) → hikmah → ajakan subscribe + judul episode
  berikutnya.
- `naskah_vo`: angka/tahun ditulis dengan huruf ("lima ratus tujuh puluh
  Masehi"); `subtitle`: sama persis jumlah & urutannya, angka pakai digit, ﷺ
  untuk shalawat.
- `teks_layar`: ≤ 6 kata per kartu, waktu "m:ss" naik.

## Adegan ilustrasi (Narator)

Video memakai **ilustrasi animasi gaya lukisan buku cerita** (gaya ditambahkan
otomatis di Mac). Isi `adegan` **7–9 adegan**, urut:

```json
"adegan": [
  {"kalimat": 0, "prompt": "Wide view of ancient Makkah at dawn, the Kaaba in a valley surrounded by rocky mountains, caravans of camels"},
  {"kalimat": 5, "nabi": true, "prompt": "A rocky mountain path toward a cave at sunset with a warm golden glowing orb of light on the path"}
]
```

- `kalimat` = indeks kalimat di `naskah_vo` tempat gambar mulai; adegan
  pertama `0`, angkanya naik.
- **Ka'bah 3D (Three.js):** adegan tentang Ka'bah/Masjidil Haram boleh diberi
  `"3d": "kabah"` → Ka'bah 3D dengan kamera berputar (tanpa foto AI). Pakai
  maksimal 1 per episode; tetap isi `prompt` sebagai cadangan.
- **Nabi Muhammad ﷺ** (di **usia berapa pun**: bayi, anak kecil, remaja,
  dewasa): **beliau tidak pernah digambar sebagai sosok/orang** (keputusan user, 1 Des 2026).
  Kehadiran beliau hanya berupa **cahaya lembut keemasan** (mis. "a soft radiant golden glow of
  light beside the camels", "a gentle light inside the cave"), tanpa badan, siluet, atau wajah.
  Setiap adegan yang menyangkut beliau wajib `"nabi": true`. **Tidak ada satu orang pun yang berjubah
  putih** di adegan mana pun: tokoh lain selalu ditulis berjubah gelap/berwarna (mis. "an elderly
  man in a dark brown robe", "people in indigo and green robes"). Jangan pernah menulis "man in
  white", "boy in white", "the Prophet walking", atau ciri wajah/kepala beliau di prompt. **Jangan pakai
  kata "white" sama sekali** dan jangan menulis larangan ("no person", "nobody in white"): AI gambar malah
  menggambar apa yang disebut. Tulis yang diinginkan saja (mis. "a warm golden glowing orb of light",
  "people in dark brown and indigo robes"). Kalau ragu, gambarkan suasananya saja.
- Nabi-nabi lain, malaikat (Jibril digambarkan hanya sebagai cahaya terang di
  langit), istri Nabi, keluarga, dan sahabat utama: **tidak digambarkan
  wajahnya** (dari belakang, siluet jauh, atau cukup suasana/benda).
- Lebih banyak suasana: kota Makkah & Madinah kuno, Ka'bah, padang pasir,
  kafilah unta, gua, langit berbintang, pohon kurma, masjid sederhana dari
  pelepah kurma, peta perjalanan.
- Dilarang: teks/tulisan di gambar, kekerasan berdarah, simbol agama lain yang
  menyesatkan konteks.

## YouTube (Copywriter)

```json
"youtube": {
  "channel": "Glitchplay",
  "judul": "<momen kunci yang bikin penasaran> | Kisah Nabi ﷺ Eps <n> #Shorts (≤ 100 karakter)",
  "deskripsi": "2–3 kalimat ringkasan + pelajaran + 'Episode sebelumnya / berikutnya' + daftar sumber",
  "tags": ["8–12 tag: kisah nabi, sirah nabawiyah, sejarah islam, nabi muhammad, ..."],
  "made_for_kids": false
}
```

Juga isi `caption` (1 kalimat) dan `hashtags` (3: mis. #kisahnabi
#sejarahislam #sirahnabawiyah).

## QC

Semua aturan di atas + format sama dengan `ROUTINE.md`, ditambah field
`episode` (angka), `judul_episode`, `judul` (= "Eps <n>: <judul_episode>"), `komentar_pin`, `judul_alternatif` (4), `hook_alternatif` (4), `storyboard`, `kata_penting`, `alasan_menarik`, `catatan_verifikasi`, dan `hook` 3 lapis (judul YouTube memakai `hook.judul`, `naskah_vo[0]` = `hook.tiga_detik`, `hook_layar` = `hook.layar`). Cek: adab penyebutan nama, tidak ada
dialog karangan, tiap adegan yang menampilkan Nabi punya `"nabi": true`, tidak
ada ciri wajah di prompt, `sumber` ≥ 2 URL. Validasi JSON, commit
`konten sirah: <tanggal> (eps <n>)`, push ke `main`. Jangan ubah `index.html`,
`scene/`, `tools/`, `assets/`, `video/`, `ROUTINE*.md`, `voice.md`, dan field
`video`/`poster`/`video_durasi`/`video_suara`.

## Masukan Divisi Analisa (2 Des 2026)

Sebelum memilih topik, baca `data/analisa/` file tanggal terbaru (kalau ada): `temuan` dan `rekomendasi` dengan
`"untuk": "kisah_nabi"`. Ikuti rekomendasinya selama tidak melanggar aturan di file ini (aturan di file ini selalu menang).

## Season 2: "Perjalanan Menuju Akhirat" (user, 4 Des 2026)

Dimulai begitu Season 1 (Kisah Nabi, 33 episode) tamat. Tema: perjalanan manusia **mulai dari pencabutan nyawa**
(sakaratul maut; permintaan user), alam kubur, tiupan sangkakala, kebangkitan,
Padang Mahsyar, hisab, mizan, telaga, shirath, sampai bekal menuju akhirat. Semua aturan di atas tetap berlaku
(sumber sahih, adab, hook, naskah, QC, 3 episode per hari), dengan perbedaan ini:

- **Daftar & nomor**: `data/sirah/seri-s2.json` (bukan `seri.json`). Nomor episode mulai dari **1**; episode
  berikutnya = `episode_terakhir` di `seri-s2.json` + 1, lalu naikkan angka itu. Tiap item diberi `"musim": 2`.
  Tulis di `riwayat_topik.json` → `sirah` dengan judul "Akhirat Eps <n>: …". Episode 1 tidak punya
  "Di episode sebelumnya"; boleh 1 kalimat bahwa Kisah Nabi ﷺ Season 1 sudah tamat dan ini season baru.
- **Judul**: `judul` = "Akhirat Eps <n>: <judul_episode>", YouTube `judul` = "<hook> | Menuju Akhirat Eps <n> #Shorts".
  Jangan pakai kata "Kisah Nabi Eps" di Season 2 (supaya cek dobel tidak tertukar dengan Season 1).
  Hashtag: #hariakhir #akhirat #pengingat (+ #glitchplay boleh).
- **Dalil wajib tampil**: setiap klaim tentang hari akhir harus dari **ayat Al-Qur'an atau hadits shahih/hasan**
  (sebut perawi: "HR. Bukhari", "HR. Muslim no. …", "QS. Az-Zumar: 68"). Riwayat lemah, israiliyat, dan kisah
  populer tanpa sanad **tidak dipakai**. Sumber dalil tampil di layar lewat `teks_layar` (mis. "HR. Muslim",
  "QS. Yasin: 51"), minimal 1 kartu per dalil yang dikutip. Terjemahan ayat/hadits dikutip dari situs
  terpercaya (Kemenag/quran.kemenag.go.id, sunnah.com, NU Online, Rumaysho, Muslim.or.id), jangan diparafrasekan
  sampai maknanya bergeser.
- **Sumber yang jelas (user, 4 Des 2026)**: tiap dalil di `sumber` wajib lengkap: nama kitab + **nomor hadits**
  (mis. "Shahih Bukhari no. 6510", "Shahih Muslim no. 2864") atau surah:ayat, plus derajatnya (shahih/hasan) dan
  siapa yang menilai kalau bukan Bukhari/Muslim (mis. "dishahihkan Al-Albani"). URL harus halaman dalil itu sendiri
  dari hasil WebSearch (sunnah.com, quran.kemenag.go.id, NU Online, Rumaysho, Muslim.or.id, Islamweb, Dorar),
  bukan blog/forum/video tanpa rujukan, dan dicocokkan di **minimal 2 situs**. Dalil yang nomor/derajatnya tidak
  bisa dipastikan → tidak dipakai, ganti dalil lain. Tulis daftar dalil + nomor juga di `youtube.deskripsi`.
- **Ayat tampil di layar** (user, 5 Des 2026): setiap ayat yang dikutip di naskah wajib punya kartu ayat lewat field
  `ayat_layar`, isinya **hanya nomor surah & ayat** (teks Arab + terjemahan Kemenag diambil otomatis dari database
  Al-Qur'an saat render, jadi jangan menulis teks Arab sendiri):
  ```json
  "ayat_layar": [{"kalimat": 4, "surah": 3, "ayat": 185, "rujukan": "QS. Ali 'Imran: 185"},
                 {"kalimat": 9, "surah": 36, "ayat": [51, 52], "sampai_kalimat": 11, "rujukan": "QS. Yasin: 51-52"}]
  ```
  `kalimat` = kalimat `naskah_vo` saat kartu muncul (biasanya kalimat yang menyebut/membacakan ayat), `sampai_kalimat`
  (opsional) = kartu tetap tampil sampai kalimat itu selesai. Ayat panjang yang hanya dikutip sebagian: tambah
  `"kata": [awal, akhir]` (potongan kata teks Arab, mulai 0) dan `"arti"` = bagian terjemahan Kemenag yang sesuai.
  Adegan di kalimat itu sebaiknya `quran`.
- **Nada**: mengingatkan dengan lembut, penuh harap (raja') sekaligus takut (khauf); tidak menakut-nakuti
  berlebihan, tidak menghakimi orang/kelompok, tidak menentukan waktu kiamat. Penutup: hikmah + amalan kecil
  yang bisa dilakukan hari ini, lalu ajakan subscribe + judul episode berikutnya.
- **Gambar mengikuti suara** (user, 4 Des 2026): adegan berganti **setiap 1–2 kalimat** dan isinya harus sama
  dengan yang sedang diucapkan di kalimat itu (Season 2: **14–22 adegan** per episode, aturan "7–9 adegan" tidak
  berlaku). Contoh: kalimat menyebut kuburan/makam/alam kubur → `makam`; bangkit dari kubur → `kubur`; menyebut ayat → `quran`; menyebut hadits/perawi/nomor → `kitab`; "kaya, miskin, muda,
  tua" → `manusia`; waktu/ajal tidak bisa ditunda → `jam`; air/wudhu → `wadah`; shalat/doa → `sujud`; dzikir →
  `tasbih`; Rasulullah ﷺ → `madinah`/`malam` dengan `"nabi": true`. Adegan yang sama boleh dipakai lagi kalau
  kalimatnya memang membahas hal itu lagi. QC mengecek pasangan kalimat ↔ adegan satu per satu.
- **Visual: animasi siluet Glitchplay** (tanpa gambar AI, tanpa kuota): **setiap** adegan wajib diberi `"3d"`
  dari daftar ini (tetap isi `prompt` pendek sebagai cadangan):
  `makam` (pemakaman tenang di malam hari, nisan sederhana, pohon kamboja) · `quran` (mushaf terbuka di rehal, bercahaya) · `kitab` (tumpukan kitab hadits & pelita) · `manusia` (orang tua
  bertongkat, ibu & anak, pemuda, orang kaya berjalan bersama) · `wadah` (wadah air, tetesan & riak) · `jam` (jam
  pasir yang terus mengalir) · `sujud` (siluet sujud di sajadah dekat jendela) · `tasbih` (butir tasbih berputar) ·
  `ajal` (lilin di kamar gelap meredup, cahayanya naik perlahan ke jendela) · `jenazah` (iring-iringan siluet
  memikul keranda tertutup menuju pemakaman saat senja) ·
  `sangkakala` (langit malam, gelombang cahaya, debu naik) · `kubur` (siluet bangkit dari tanah) ·
  `mahsyar` (lautan manusia di padang luas, matahari merah) · `matahari` (matahari sangat dekat di atas kerumunan) ·
  `keringat` (empat siluet, air setinggi mata kaki sampai leher) · `naungan` (kelompok bercahaya di bawah naungan) ·
  `catatan` (lembaran catatan amal beterbangan) · `mizan` (timbangan emas berayun) · `telaga` (telaga biru
  di malam berbintang) · `shirath` (jembatan tipis di atas cahaya merah, siluet menyeberang dengan kecepatan beda) ·
  `cahaya` (berkas cahaya hijau di atas orang-orang beriman) · `renungan` (satu siluet merenung, butir cahaya) ·
  juga boleh `malam`, `gurun`, `kabah`, `gua`, `madinah` dari Season 1. 
- **Batas gambar**: tokoh hanya siluet tanpa wajah. **Allah, para Nabi, dan malaikat tidak pernah digambarkan**
  (syafaat, Jibril, malaikat maut, Munkar-Nakir, Malik, Ridwan: cukup disebut di narasi; adegannya suasana saja).
  Orang yang sedang sakaratul maut **tidak digambar** (pakai `ajal`/`renungan`/`malam`); jenazah hanya keranda tertutup.
  Surga dan neraka tidak digambar secara harfiah: cukup cahaya/warna (`cahaya`, `shirath`).

## Season 3: "Kisah Para Nabi" (user, 13 Des 2026)

Dimulai begitu Season 2 (Menuju Akhirat, 22 episode) tamat. Tema: kisah para nabi dan rasul **dari Nabi Adam a.s.
sampai Nabi 'Isa a.s.** (Nabi Muhammad ﷺ sudah di Season 1), urut sesuai `data/sirah/seri-s3.json`. Semua aturan di
atas tetap berlaku (sumber sahih, hook, naskah, QC, 3 episode per hari), dengan perbedaan ini:

- **Daftar & nomor**: `data/sirah/seri-s3.json`. Nomor episode mulai dari **1**; episode berikutnya =
  `episode_terakhir` di `seri-s3.json` + 1, lalu naikkan angka itu. Tiap item diberi `"musim": 3`. Tulis di
  `riwayat_topik.json` → `sirah` dengan judul "Para Nabi Eps <n>: …". Episode 1 tidak punya "Di episode sebelumnya";
  boleh 1 kalimat bahwa Season 2 Menuju Akhirat sudah tamat dan ini season baru. Mulai Eps 2, kalimat sambung
  "Di episode sebelumnya, …" merangkum episode Season 3 sebelumnya (bukan Season 2).
- **Judul**: `judul` = "Para Nabi Eps <n>: <judul_episode>", YouTube `judul` = "<hook> | Kisah Para Nabi Eps <n> #Shorts".
  "Kisah Nabi Eps" khusus Season 1 dan "Akhirat Eps" khusus Season 2: jangan dipakai di Season 3 (supaya cek dobel
  `tools/cek_topik.py` tidak tertukar). Hashtag: #kisahnabi #kisahparanabi #islam (+ #glitchplay boleh).
  Ajakan penutup episode terakhir (Eps 36): "nantikan season berikutnya" (belum ada judul episode berikutnya).
- **Dalil seketat Season 2**: setiap bagian kisah harus dari **ayat Al-Qur'an** (dengan kartu `ayat_layar`, lihat
  Season 2) atau **hadits shahih/hasan** lengkap dengan kitab + **nomor hadits** + derajat + siapa yang menilai kalau
  bukan Bukhari/Muslim, dicocokkan di **minimal 2 situs terpercaya** (quran.kemenag.go.id, sunnah.com, NU Online,
  Rumaysho, Muslim.or.id, Islamweb, Dorar). Penjelasan dari **tafsir yang diakui** (Tafsir Ibnu Katsir, Tafsir Kemenag)
  boleh dipakai dan disebut sebagai tafsir ("menurut Tafsir Ibnu Katsir…"), bukan sebagai ayat/hadits.
  **Israiliyat tidak dipakai** (kisah dari Ahli Kitab tanpa dasar Al-Qur'an/hadits shahih): kalau sebuah detail yang
  terkenal ternyata hanya dari israiliyat (mis. nama-nama yang tidak disebut nash, angka umur, panjang bahtera, wujud
  setan/ular di surga, rincian penyakit Nabi Ayyub a.s., kisah Harut-Marut versi populer), **tinggalkan detail itu**
  dan tulis di `catatan_verifikasi`. Rujukan di tiap tema `seri-s3.json` hanya titik awal riset. Kalau ulama berbeda
  pendapat (mis. siapa orang tua di Madyan, urutan zaman), sebut "menurut sebagian ulama".
- **Adab menyebut nama (wajib)**: setiap menyebut nama seorang nabi/rasul di `naskah_vo` diikuti "'alaihissalam"
  (dua nabi: "'alaihimassalam", lebih dari dua: "'alaihimussalam"); sebutan berikutnya dalam kalimat yang sama boleh
  "beliau". Di `subtitle`, `teks_layar`, `hook_layar`, dan judul tulis "**a.s.**" (mis. "Nabi Nuh a.s."). Maryam:
  "Maryam 'alaihassalam" / "Maryam a.s.". Nabi Muhammad ﷺ tetap memakai aturan Season 1. Para nabi tidak pernah
  dijadikan bahan candaan atau dialog karangan; ucapan nabi hanya dikutip dari ayat/hadits yang disebut sumbernya.
- **Tidak ada yang digambar (wajib, lebih ketat dari Season 1)**: **para nabi, malaikat, dan Allah tidak pernah
  digambarkan dalam bentuk apa pun**, bahkan siluet atau bayangan. Kehadiran seorang nabi hanya berupa **cahaya
  keemasan lembut** (perlakuan `"nabi": true` Season 1, sekarang berlaku untuk **semua nabi**): setiap adegan yang
  menyangkut seorang nabi wajib `"nabi": true`. Adegan Season 3 yang sudah punya cahaya sendiri (`taman`, `bahtera`,
  `api`, `fondasi`, `sumur`, `nil`, `lautbelah`, `ikan`, `kurma`) tidak ditambah apa-apa; adegan lain yang diberi
  `"nabi": true` otomatis diberi cahaya Nur di atasnya. Adegan yang menampilkan siluet orang (`manusia`, `sujud`,
  `renungan`, `mahsyar`, `jenazah`, `kubur`, `naungan`, `keringat`, `shirath`, `catatan`, `cahaya`, `matahari`)
  **dilarang** di kalimat tentang seorang nabi (penonton akan mengira siluet itu nabinya); pakai hanya di kalimat
  tentang kaum/pengikut/penyihir. Malaikat (Jibril, tamu Nabi Ibrahim a.s., malaikat yang diperintah sujud): cukup
  disebut di narasi, adegannya suasana saja (`malam`, `gurun`, `bintang`) tanpa `"nabi": true`. Allah: tidak ada
  visual yang mewakili-Nya; `thur` menggambarkan api yang dilihat Nabi Musa a.s. (QS Thaha: 10), bukan Allah.
- **Penentang** (Fir'aun, Namrud/raja yang mendebat Nabi Ibrahim a.s., kaum 'Ad, Tsamud, Madyan, kaum Nabi Luth a.s.):
  hanya kerumunan siluet kecil di kejauhan (`manusia`) atau tempatnya saja (`istana`, `unta`, `badai`), **tidak pernah
  diolok-olok**, tidak ada adegan siksaan/kehancuran yang berdarah; azab cukup dinarasikan sesuai ayat dengan nada
  peringatan. Kisah kaum Nabi Luth a.s. diceritakan sopan dan umum ("perbuatan keji yang belum pernah dilakukan
  siapa pun", QS Al-A'raf: 80), tanpa rincian. Godaan istri Al-'Aziz (Nabi Yusuf a.s.) diceritakan seperlunya sesuai
  ayat, tanpa rincian.
- **Tidak ada sosok berjubah putih** (aturan lama tetap): tulis `prompt` cadangan tanpa kata "white".
- **Gambar mengikuti suara**: sama dengan Season 2, **14–22 adegan** per episode, ganti setiap 1–2 kalimat, dan
  **setiap** adegan wajib `"3d"`. Adegan Season 3 (animasi siluet Glitchplay, `ParaNabiScene.tsx`):
  `taman` (taman surga dengan sungai & pohon buah, cahaya di bawah pohon besar) · `bahtera` (bahtera di atas banjir,
  hujan, cahaya di geladak) · `banjir` (badai, kilat, hujan deras, air naik menutupi bukit) · `badai` (awan gelap &
  angin pasir di gurun, batang kurma condong) · `unta` (rumah-rumah dipahat di gunung batu, unta betina berjalan) ·
  `bintang` (langit malam: bintang terang, bulan, lalu fajar) · `api` (api unggun besar yang meredup menjadi taman
  hijau di sekitar cahaya) · `fondasi` (batu fondasi Ka'bah disusun naik di lembah tandus, dua cahaya) · `sumur` (sumur
  batu di gurun malam, cahaya di dasarnya) · `istana` (istana Mesir bertiang, lumbung gandum, ladang & sungai) · `nil`
  (sungai Nil, alang-alang, keranjang bayi hanyut bercahaya) · `lautbelah` (laut terbelah, jalan kering, cahaya di depan
  barisan siluet kecil) · `thur` (gunung Thur malam hari, api di lereng) · `kerajaan` (istana di bukit, burung
  berputar, barisan semut) · `ikan` (laut malam, ikan besar dengan cahaya di dalamnya) · `mihrab` (mihrab dengan lentera
  gantung & buah-buahan) · `kurma` (pohon kurma senja, kurma jatuh, sungai kecil, cahaya). Boleh juga adegan Season 1–2:
  `malam`, `gurun`, `kabah`, `gua`, `madinah`, `quran` (wajib saat ayat dibacakan), `kitab` (saat hadits/nomor
  disebut), `wadah`, `jam`, `tasbih`, `mizan`, `telaga`, dan adegan bersiluet sesuai larangan di atas.
- **Adegan per kisah** (pilihan utama, tambah `quran`/`kitab` di kalimat dalil):
  Adam a.s. → `taman`, `bintang`, `malam` (taubat), `gurun` (turun ke bumi) · dua putra Adam a.s. → `gurun`, `malam`,
  `manusia` · Idris a.s. → `bintang`, `malam` · Nuh a.s. → `manusia` (kaumnya), `malam`, `bahtera`, `banjir` ·
  Hud a.s. & 'Ad → `badai`, `gurun` · Shalih a.s. & Tsamud → `unta`, `gurun`, `malam` · Ibrahim a.s. → `bintang`, `api`,
  `gurun`, `istana` (raja yang mendebat) · tamu Ibrahim a.s. & kaum Luth a.s. → `malam`, `gurun`, `badai` · Hajar &
  Ismail a.s. → `gurun`, `wadah` (Zamzam), `kabah` · mimpi penyembelihan → `bintang`, `gurun`, `malam` · Ka'bah →
  `fondasi`, `kabah` · Ishaq & Ya'qub a.s. → `mihrab`, `malam` · Yusuf a.s. → `bintang` (sebelas bintang), `sumur`,
  `gurun` (kafilah), `istana`, `malam` (penjara), `mizan`/`istana` (lumbung) · Ayyub a.s. → `malam`, `jam`, `wadah`
  (mata air) · Syu'aib a.s. & Madyan → `mizan`, `gurun`, `manusia` · Musa a.s. → `nil`, `istana`, `sumur` (Madyan),
  `thur`, `manusia` (penyihir), `sujud` (penyihir bersujud, bukan nabi), `lautbelah` · Dzulkifli a.s. → `mihrab`,
  `jam`, `malam` · Dawud a.s. → `gurun`, `manusia` (pasukan dari jauh), `kerajaan`, `tasbih`, `bintang` · Sulaiman a.s.
  → `kerajaan`, `istana` · Ilyas & Ilyasa' a.s. → `manusia`, `gurun`, `malam` · Yunus a.s. → `banjir` (laut badai),
  `ikan`, `malam` · Zakariya & Yahya a.s. → `mihrab` · Maryam & 'Isa a.s. → `mihrab`, `kurma`, `bintang` · 'Isa a.s.
  → `bintang`, `kitab`, `quran`, `malam`.
- **QC tambahan Season 3**: tiap nama nabi di `naskah_vo` diikuti "'alaihissalam" dan di layar "a.s."; tiap adegan
  tentang nabi punya `"nabi": true` dan bukan adegan bersiluet; tidak ada detail israiliyat; tiap ayat yang dikutip
  punya `ayat_layar`; tiap hadits punya nomor + derajat; `sumber` ≥ 2 URL terpercaya.

## Season 4: "Kisah Wanita Sufi" (user, 29 Des 2026)

Dimulai begitu Season 3 (Kisah Para Nabi, 36 episode) tamat. Tema: para wanita ahli ibadah dan sufi generasi awal,
**dibuka dengan Rabi'ah al-'Adawiyah** (7 episode), lalu Ummu ad-Darda' ash-Shughra, Mu'adzah al-'Adawiyyah, Hafshah binti
Sirin, Sya'wanah, Sayyidah Nafisah, Fatimah an-Naisaburiyyah, dan Rabi'ah binti Isma'il asy-Syamiyyah, urut sesuai
`data/sirah/seri-s4.json` (29 episode). Semua aturan di atas tetap berlaku (adab, hook, naskah, QC, 3 episode per hari),
dengan perbedaan ini:

- **Daftar & nomor**: `data/sirah/seri-s4.json`. Nomor episode mulai dari **1**; episode berikutnya = `episode_terakhir` di
  `seri-s4.json` + 1, lalu naikkan angka itu (ikut di commit yang sama). Tiap item `episode` di file itu berupa objek
  (`nomor`, `tokoh`, `judul`, `inti`, `rujukan`, `status_riwayat`): judul episode = `episode[nomor-1].judul`, isi = `inti`,
  titik awal riset = `rujukan`, cara bercerita mengikuti `status_riwayat`. Tiap item harian diberi `"musim": 4`. Tulis di
  `riwayat_topik.json` → `sirah` dengan judul "Wanita Sufi Eps <n>: …".
- **Pembuka & sambungan**: Episode 1 tidak punya "Di episode sebelumnya"; boleh 1 kalimat bahwa Season 3 Kisah Para Nabi
  sudah tamat dan ini season baru tentang para wanita sufi. Mulai Eps 2, "Di episode sebelumnya, …" merangkum episode
  Season 4 sebelumnya (bukan Season 3).
- **Judul**: `judul` = "Wanita Sufi Eps <n>: <judul_episode>", YouTube `judul` = "<hook> | Kisah Wanita Sufi Eps <n> #Shorts".
  "Kisah Nabi Eps", "Akhirat Eps", dan "Para Nabi Eps" tidak dipakai di Season 4. Hashtag: #wanitasufi #rabiahaladawiyah
  #kisahislami (+ #glitchplay boleh). Penutup tiap episode: hikmah + satu amalan kecil hari ini, ajakan subscribe + judul
  episode berikutnya; episode terakhir (Eps 29): "nantikan season berikutnya: Kisah Para Sufi".
- **Sumber biografi (ketat, dengan label yang jelas)**: kisah para tokoh ini bukan dari Al-Qur'an/hadits, jadi yang dipakai
  adalah **kitab biografi klasik yang diakui** (as-Sulami, *Dzikr an-Niswah al-Muta'abbidat ash-Shufiyyat* / terj. Rkia Cornell
  *Early Sufi Women*; Ibnu al-Jauzi, *Shifat ash-Shafwah*; Abu Nu'aim, *Hilyatul Auliya'*; adz-Dzahabi, *Siyar A'lam an-Nubala'*;
  Ibnu Khallikan, *Wafayat al-A'yan*; al-Qusyairi, *ar-Risalah*) dan **kajian modern tepercaya** (Margaret Smith, *Rabi'a the
  Mystic*, 1928; Rkia Cornell, *Rabi'a from Narrative to Myth*, 2019). Tiap detail (nama, tahun, tempat, ucapan) dicek di
  **minimal 2 sumber**; URL di `sumber` harus benar-benar muncul di hasil WebSearch, jangan mengarang URL atau nomor halaman.
  Ayat dan hadits yang dikutip tetap memakai aturan Season 2 (kartu `ayat_layar`, kitab + nomor hadits + derajat).
- **Tiga label wajib di naskah** (ikuti `status_riwayat`): (1) *masyhur di kitab biografi* → boleh diceritakan biasa sambil
  menyebut kitabnya ("menurut adz-Dzahabi dalam Siyar…"); (2) *dikisahkan / hagiografi akhir* (terutama Fariduddin 'Aththar,
  *Tadzkiratul Auliya'*, abad ke-13, sekitar 400 tahun setelah Rabi'ah) → selalu dibuka "Dikisahkan…" atau "Dalam kisah yang
  populer…", tidak pernah sebagai fakta, dan beri `teks_layar` "DIKISAHKAN"; (3) *karomah bersanad lemah* → ditinggalkan, atau
  paling jauh satu kalimat "menurut sebagian riwayat…". Pertemuan Rabi'ah dengan Hasan al-Bashri dan kisah obor-ember tidak
  boleh diceritakan sebagai kejadian nyata (lihat Eps 6). Tahun yang diperselisihkan disebut dua pendapatnya. Semua yang
  ditinggalkan dicatat di `catatan_verifikasi`.
- **Isi**: fokus zuhud, mahabbah, sabar, tawakkal, ibadah malam, akhlak, dan ilmu. **Tidak membahas** topik akidah yang
  diperdebatkan (wahdatul wujud, hulul, syathahat) dan tidak menjadikan para tokoh bahan candaan. Dialog hanya dikutip
  kalau ada di sumber. Nada lembut dan menginspirasi; ditutup dengan pengingat bahwa jalan mereka tetap di atas Al-Qur'an dan
  Sunnah.
- **Adab menyebut nama**: di `naskah_vo` nama tokoh diikuti "rahimahallah" (sebutan berikutnya boleh "beliau"); sahabat
  seperti Abu ad-Darda' dan 'Aisyah tetap "radhiyallahu 'anhu/'anha". Di layar cukup nama, tanpa singkatan doa.
- **Visual: para wanita ini tidak pernah digambar (wajib, seketat aturan wali/ulama Season 3 dan Walisongo)**: tanpa sosok,
  siluet, bayangan, tangan, atau wajah, termasuk dari belakang atau di kejauhan. Yang boleh: cahaya lembut, lentera/pelita,
  mihrab, sajadah dan wadah air sebagai benda, kitab, mushaf, tasbih, atap rusak dengan cahaya bulan, gurun di malam hari,
  serta jalan dan masjid Bashrah, Damaskus, Kairo, Makkah sebagai bangunan. **Tidak ada sosok berjubah putih**, prompt cadangan
  tanpa kata "white" dan tanpa kalimat larangan. `"nabi": true` hanya kalau kalimatnya tentang Rasulullah ﷺ (mis. nasab
  Sayyidah Nafisah), tidak untuk para wanita sufi.
- **Gambar mengikuti suara**: seperti Season 2–3, **14–22 adegan**, ganti setiap 1–2 kalimat, **setiap** adegan wajib `"3d"`
  dari adegan yang sudah ada (tanpa siluet): `mihrab` (lentera di ceruk, ibadah malam, doa) · `malam` (kota tua dan langit
  malam, juga Makkah) · `bintang` (langit malam sampai fajar, tahajud) · `madinah` (masjid berkubah dan kurma di siang hari:
  pakai untuk masjid Bashrah/Damaskus/Kairo/Madinah) · `gurun` (perjalanan, Bashrah di tepi gurun) · `kitab` (kitab biografi
  dan pelita: saat menyebut sumber/hadits) · `quran` (wajib saat ayat dibacakan) · `wadah` (kendi air, wudhu) · `tasbih`
  (dzikir) · `jam` (waktu, umur) · `ajal` (lilin meredup: menjelang wafat) · `makam` (pemakaman) · `istana` (gubernur/amir,
  khalifah) · `mizan` (amal, hisab) · `telaga` (ketenangan) · `kabah` (Makkah, haji). **Dilarang** di Season 4 karena
  menampilkan siluet: `manusia`, `sujud`, `renungan`, `mahsyar`, `jenazah`, `kubur`, `naungan`, `keringat`, `shirath`,
  `catatan`, `cahaya`, `matahari`. Adegan Season 3 yang sudah berisi cahaya nabi (`taman`, `bahtera`, `api`, `fondasi`,
  `sumur`, `nil`, `lautbelah`, `ikan`, `kurma`) juga tidak dipakai.
- **Adegan per tokoh** (pilihan utama, tambah `kitab`/`quran` di kalimat sumber/dalil): Rabi'ah → `malam`, `mihrab`,
  `bintang`, `wadah`, `madinah` (Bashrah), `istana` (lamaran amir), `ajal`/`makam` (wafat) · Ummu ad-Darda' → `madinah`
  (Masjid Damaskus), `kitab`, `istana` (khalifah) · Mu'adzah → `mihrab`, `malam`, `gurun` (peperangan, dari jauh), `makam` ·
  Hafshah → `quran`, `mihrab`, `wadah`, `jam` · Sya'wanah → `malam`, `bintang`, `telaga` · Sayyidah Nafisah → `madinah`
  (dengan `"nabi": true` hanya di kalimat tentang Rasulullah ﷺ), `kitab`, `istana` (gubernur), `quran`, `ajal` · Fatimah
  an-Naisaburiyyah → `kabah`, `malam`, `gurun`, `kitab` · Rabi'ah asy-Syamiyyah → `malam`, `mihrab`, `madinah`
  (Damaskus), `kitab`/`mizan` untuk "catatan amal" (bukan `catatan`, karena bersiluet).
- **QC tambahan Season 4**: tidak ada adegan bersiluet atau sosok; tiap kisah 'dikisahkan' memakai kata itu di naskah dan
  kartu "DIKISAHKAN"; tidak ada karomah bersanad lemah yang diceritakan sebagai fakta; tidak ada topik wahdatul wujud/hulul;
  tiap ayat punya `ayat_layar`, tiap hadits punya nomor + derajat; `sumber` ≥ 2 URL/kitab yang benar-benar ditemukan.

## Season 5: "Kisah Para Sufi" (user, 29 Des 2026)

Dimulai begitu Season 4 (Kisah Wanita Sufi, 29 episode) tamat. Tema: para zuhhad dan sufi laki-laki generasi awal yang
paling terdokumentasi, urut waktu: Hasan al-Bashri, Malik bin Dinar, Ibrahim bin Adham, 'Abdullah bin al-Mubarak, Fudhail
bin 'Iyadh, Syaqiq al-Balkhi, Ma'ruf al-Karkhi, Bisyr al-Hafi, Dzun Nun al-Mishri, Sari as-Saqathi, al-Junaid, Abu Hamid
al-Ghazali, dan Syekh 'Abdul Qadir al-Jilani, sesuai `data/sirah/seri-s5.json` (30 episode). **Semua aturan Season 4
berlaku** (format objek di file seri, sumber biografi ketat, tiga label, fokus isi, QC), dengan perbedaan ini:

- **Daftar & nomor**: `data/sirah/seri-s5.json`, nomor mulai dari **1**, naikkan `episode_terakhir`; item harian
  `"musim": 5`; `riwayat_topik.json` → "Para Sufi Eps <n>: …".
- **Pembuka & sambungan**: Eps 1 tanpa "Di episode sebelumnya"; boleh 1 kalimat bahwa Season 4 Kisah Wanita Sufi sudah
  tamat dan ini season baru. Mulai Eps 2 merangkum episode Season 5 sebelumnya.
- **Judul**: `judul` = "Para Sufi Eps <n>: <judul_episode>", YouTube `judul` = "<hook> | Kisah Para Sufi Eps <n> #Shorts".
  Hashtag: #kisahsufi #tasawuf #kisahislami (+ #glitchplay boleh). Eps 30 ditutup "nantikan season berikutnya: Kisah Hikmah
  Abu Nawas".
- **Yang tidak dipakai**: syathahat Abu Yazid al-Busthami, al-Hallaj, wahdatul wujud, dan klaim karomah berlebihan dari kitab
  manaqib. Kisah dari hagiografi akhir ('Aththar; manaqib Syekh 'Abdul Qadir seperti *Qala'id al-Jawahir*) = "Dikisahkan…".
  Syair "Ya 'Abidal Haramain" tidak dipakai (sanadnya bermasalah). Kisah taubat Malik bin Dinar diceritakan sebagai
  "dikisahkan" tanpa merinci khamr.
- **Adab menyebut nama**: "rahimahullah" setelah nama tokoh di `naskah_vo`; sahabat tetap "radhiyallahu 'anhu".
- **Visual**: para tokoh **tidak pernah digambar** (tanpa sosok, siluet, bayangan, wajah). Adegan bersiluet (`manusia`,
  `jenazah`, `naungan`) hanya boleh di kalimat tentang orang lain (penduduk Bashrah yang mengantar jenazah, pasukan dari
  jauh, kawanan perampok sebagai siluet kecil gelap), **tidak pernah** di kalimat tentang sang tokoh. `sujud` dan `renungan`
  tidak dipakai. Tidak ada sosok berjubah putih, prompt tanpa kata "white". Adegan sama dengan Season 4, ditambah: Hasan &
  Malik → `madinah` (Bashrah), `kitab`, `istana` (al-Hajjaj), `ajal`/`makam` · Ibrahim bin Adham → `istana` (Balkh), `gurun`,
  `madinah` (kebun & kota Syam), `badai` (perbatasan) · Ibnu al-Mubarak → `gurun`
  (kafilah haji), `kabah`, `kitab` · Fudhail → `malam` (tembok di malam hari), `quran` (QS Al-Hadid: 16), `kabah`, `istana`
  (Harun ar-Rasyid) · Syaqiq → `gurun`, `bintang`, `jam` · Ma'ruf, Bisyr, Sari, Junaid → `malam` (Baghdad), `kitab`,
  `madinah` (masjid); kebakaran pasar cukup `malam` + narasi (bukan `api`, karena berisi cahaya nabi) · Dzun Nun → `gurun`,
  `istana` (al-Mutawakkil), `malam` (bukan `nil`, karena berisi cahaya nabi) · al-Ghazali → `kitab`, `madinah` (Nizhamiyah), `gurun` (pengembaraan), `ajal` ·
  'Abdul Qadir → `gurun` (kafilah), `kitab`, `madinah`, `manusia` hanya untuk perampok di kejauhan.
- **QC tambahan Season 5**: sama dengan Season 4, plus tidak ada siluet di kalimat tentang sang tokoh.

## Season 6: "Kisah Hikmah Abu Nawas" (user, 29 Des 2026)

Dimulai begitu Season 5 (Kisah Para Sufi, 30 episode) tamat. Isi: **satu cerita jenaka per episode** tentang Abu Nawas
yang mengakali raja, hakim, atau orang serakah, dengan hikmah jelas, sesuai `data/sirah/seri-s6.json` (28 episode).
Aturan umum (hook, naskah, QC, 3 episode per hari) tetap berlaku, dengan perbedaan ini:

- **Daftar & nomor**: `data/sirah/seri-s6.json` (format objek seperti Season 4), nomor mulai dari **1**, naikkan
  `episode_terakhir`; item harian `"musim": 6`; `riwayat_topik.json` → "Abu Nawas Eps <n>: …".
- **Pembuka & sambungan**: Eps 1 tanpa "Di episode sebelumnya"; boleh 1 kalimat bahwa Season 5 Kisah Para Sufi sudah tamat
  dan season ini berisi cerita rakyat penuh hikmah. Mulai Eps 2 sambungan singkat dari cerita Season 6 sebelumnya.
- **Judul**: `judul` = "Abu Nawas Eps <n>: <judul_episode>", YouTube `judul` = "<hook> | Kisah Hikmah Abu Nawas Eps <n> #Shorts".
  Hashtag: #abunawas #ceritarakyat #kisahhikmah (+ #glitchplay boleh). Eps 28 ditutup "nantikan season berikutnya".
- **Cerita rakyat, bukan sejarah (wajib)**: cerita-cerita ini berasal dari Seribu Satu Malam dan Hikayat Abu Nawas versi
  Melayu/Nusantara. Tiap episode **wajib** memuat kalimat "Cerita rakyat Abu Nawas, bukan kisah sejarah" di
  `youtube.deskripsi` (baris pertama setelah hook) dan diucapkan singkat di awal atau akhir `naskah_vo`, plus satu
  `teks_layar` "CERITA RAKYAT". Abu Nuwas yang asli (al-Hasan bin Hani, w. ±198–200 H) adalah penyair istana: cerita ini
  **tidak** disajikan sebagai biografinya, dan **khamr tidak pernah dipuji, dijadikan lelucon, atau dibahas**. Harun ar-Rasyid
  tetap disebut dengan hormat.
- **Pilihan cerita**: hanya yang ramah keluarga dengan hikmah jelas (akal, kejujuran, keadilan, rendah hati). Cerita jorok
  (kentut, buang hajat, bagian tubuh), yang mengolok-olok agama, ibadah, atau ulama, dan yang menghina orang **tidak dipakai**.
  Hukuman/eksekusi tidak divisualkan. Cerita yang menyentuh soal Allah atau neraka (Eps 13, Eps 27) diceritakan penuh adab;
  ayat yang dikutip memakai kartu `ayat_layar`. Rujukan di `seri-s6.json` adalah kumpulan cerita/artikel yang memuat cerita
  itu; cerita yang baru punya 1 sumber dicari sumber keduanya sebelum ditulis (catat di `catatan_verifikasi`). Alur mengikuti
  versi sumber; boleh dirapikan supaya sopan, tapi jangan menambah tokoh atau kejadian baru.
- **Nada**: ringan, cerdas, mengundang senyum, tetap sopan. Hikmah disebut jelas di akhir, lalu ajakan subscribe + judul
  cerita berikutnya.
- **Visual: tidak ada wajah orang**. Abu Nawas, raja, dan hakim tidak digambar sebagai sosok; cukup benda dan tempat yang
  mewakili mereka (singgasana kosong, balai sidang, jubah di gantungan, keledai, periuk, angsa, telur, ladang, pelita, pasar
  Baghdad, Sungai Tigris). Adegan `"3d"` yang cocok: `istana` dan `kerajaan` (istana raja), `mizan` (pengadilan, keadilan),
  `malam` dan `bintang` (malam hari), `madinah` (kota dan masjid siang hari), `gurun` (perjalanan, kafilah), `jam` (tenggat),
  `wadah` (air, air laut), `kitab` (surat, catatan), `quran` (saat ayat dibacakan), `banjir` (hujan deras, Eps 9). Benda yang
  belum punya adegan 3D (keledai, gajah, periuk, ladang kentang, ikan, telur, pasar) boleh memakai ilustrasi gaya buku cerita
  seperti Season 1 (tanpa `"3d"`, hanya `prompt`) yang isinya **hanya benda, hewan, dan tempat**, tanpa orang. Siluet
  (`manusia`) hanya kerumunan kecil di kejauhan. Tidak ada sosok berjubah putih, prompt tanpa kata "white".
- **QC tambahan Season 6**: label "Cerita rakyat Abu Nawas, bukan kisah sejarah" ada di deskripsi dan naskah; tidak ada
  lelucon jorok, khamr, atau olok-olok agama; tidak ada wajah; tiap cerita punya ≥ 2 sumber yang memuat cerita itu.

## Seri Jejak Walisongo (mingguan) (user, 14 Des 2026)

Video **panjang** 16:9 (±25–30 menit, 3.000–4.300 kata narasi) di channel YouTube Glitchplay, satu wali per minggu, tayang
**Jumat 19:00 WIB** (18 Des 2026 – 12 Feb 2027). Daftar, urutan, tanggal, dan titik awal riset: `data/sirah/seri-walisongo.json`.
Mesin: `tools/dokumenter.py` + komposisi `DokumenterWide`. Contoh format lengkap: `data/sirah/walisongo-01.json`.
Aturan Shorts di atas (durasi, `adegan` AI, `hook_layar`, 3 episode per hari, `seri.json`) **tidak** berlaku di sini,
kecuali adab dan aturan sumber.

**Jadwal mingguan**
- **Senin** (routine penulis): tulis `data/sirah/walisongo-<NN>.json` untuk episode yang tayang Jumat minggu itu, set
  `status` episode itu di `seri-walisongo.json` = `"naskah"` dan `suara` = `{"selesai": 0, "total": <jumlah bagian>}`.
- **QC (Senin, setelah naskah)**: `yt_qc` memeriksa daftar QC di bawah. Lolos → set `"siap_suara": true` di file cerita.
  Ragu → jangan diisi; tulis pesan Rapat untuk user. (Ep 1 diperiksa & disetujui langsung oleh user.)
- **Senin–Kamis pagi**: GitHub (`render-dokumenter.yml`) membuat **tepat 2 bagian suara Gemini per hari** (Charon),
  dicache di release `dok-<slug>`; tidak pernah meminta ulang bagian yang sudah ada atau yang gagal.
- **Setelah suara lengkap**: render (3 runner paralel) → thumbnail → `status` `"siap"` → Kurir menjadwalkan Jumat 19:00
  (POSTDUN.md, "Video panjang Glitchplay: Jejak Walisongo").

**Isi (substansi bersumber, tanpa pengulangan atau pengisi)**: hook kuat → konteks zaman & wilayah → yang tercatat
(prasasti, nisan, catatan sezaman, kajian ilmiah) → versi babad/hikayat/cerita tutur (selalu ditandai) → metode dakwah
dengan contoh konkret → situs & warisan hari ini → perdebatan para ahli → renungan → teaser wali minggu depan + ajakan
subscribe. Kalau sumber yang lolos aturan 2-sumber hanya cukup untuk ±25 menit, **jangan diisi pengulangan**.

**Sumber (ketat)**: setiap klaim ≥ 2 sumber terpercaya yang benar-benar muncul di hasil WebSearch (Kemendikbud/Jalur
Rempah, Kemenag, BRIN, NU Online, Republika, Kompas, detik, tirto, jurnal kampus; Wikipedia sekunder). Pisahkan tegas:
fakta terdokumentasi vs babad/cerita tutur vs perdebatan. Yang tidak bisa diverifikasi 2 sumber tidak dipakai dan
dicatat di `catatan_verifikasi`. Daftar lengkap di `sumber` (`untuk`, `judul`, `url`); baris penting diberi `sumber_layar`.

**Adab (wajib)**: tidak ada wali yang digambar sebagai sosok, siluet, atau wajah; tidak ada nabi, malaikat, atau Allah.
Visual hanya tempat (makam, masjid, pesantren, wilayah di peta), benda (gunungan wayang, gamelan, bedug, tembang sebagai
teks, gapura, menara), cahaya, dan teks. Orang lain hanya siluet kecil gelap, tidak berjubah putih, dan tidak pernah di
adegan yang sedang membicarakan seorang wali.

**Format file**: ikuti `data/sirah/walisongo-01.json` persis (`seri`, `episode`, `judul`, `judul_layar`, `tayang`,
`suara` {`voice` "Charon", `style`, `bagian` 6–8 kelompok bab ≤ ±700 kata}, `naskah` 8–11 bab dengan `baris`
{`teks`, `adegan`, `p`, opsional `tahun`/`tahun_sub`, `sumber_layar`, `tag` ("MENURUT BABAD", "MENURUT CERITA TUTUR",
"MENURUT TRADISI", "LEGENDA", "BELUM TERVERIFIKASI")}, `akhir`, `thumb`, `youtube` {`judul` ≤ 100 huruf "<hook> |
Jejak Walisongo N/9: <wali>", `pembuka`, `tags`, `hashtags`, `made_for_kids` false}). Angka & tahun ditulis dengan huruf
di `teks`. Daftar `adegan` yang tersedia: lihat komposisi DokumenterWide / walisongo-01.json. Tiap baris punya visual
yang cocok dengan kalimatnya.

**QC sebelum `siap_suara`**: adab visual; tiap tradisi ditandai `tag` dan disebut di narasi; tiap klaim ada sumbernya;
tidak ada klaim yang tidak terverifikasi; JSON valid; `tools/dokumenter.py <file> --status` menunjukkan 6–8 bagian dan
0 request terpakai.
