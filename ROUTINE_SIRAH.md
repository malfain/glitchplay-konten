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
`{"tanggal", "judul"}` tiap episode ke `data/riwayat_topik.json` → `sirah`. Kalau daftar Sebelum commit jalankan `python3 tools/cek_topik.py sirah data/sirah/<tanggal>.json` (harus "OK": tidak ada nomor/judul episode yang terulang).
sudah habis, **Musim 1 tamat**: lanjut ke **Season 2 "Perjalanan Menuju Akhirat"** (lihat bagian di bawah,
pakai `data/sirah/seri-s2.json`). Kalau sisa Season 1 kurang dari 3, **sisa slot hari itu langsung diisi Season 2**
(user, 4 Des 2026: 5 Des = Kisah Nabi Eps 32, Eps 33, lalu Akhirat Eps 1). Season 2 juga habis → jangan membuat episode baru, lapor `bos selesai "Season 2 tamat"`.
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
