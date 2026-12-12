# Glitchplay Mistis (YouTube @glitchplaymistis, bahasa Indonesia)

Channel horor fiksi 3D realistis (user, 10 Des 2026). Semua video dibuat dari kode: adegan 3D (avatar Rocketbox,
props Poly Haven), suara narator **Gemini TTS** (jatah dijaga ketat), efek suara **rekaman asli** (ketukan, langkah,
hujan, derit). TikTok belum ada akunnya; video & caption TikTok disiapkan di aplikasi dan **diunggah manual oleh user**.

## Divisi Mistis (status lewat `python3 tools/status.py agent <id> ...`)

Alur kerja tiap hari: **riset → penulis → studio → thumbnail → editor**.
- `mh_riset` (Intan, Pencari Cerita Horor): tiap pagi SEBELUM penulis, brief ide `data/horor/riset-<tanggal>.json`.
- `mh_penulis` (Laila, Penulis Cerita Horor): menulis 1 Short per hari + 1 cerita panjang per minggu dari brief itu.
- `mh_studio` (Reza, Studio 3D Horor): suara + render + cek adegan, suara, teks layar (job render, `tools/horor_3d.py`).
- `mh_thumb` (Bagas, Desainer Thumbnail): thumbnail cerita panjang + cover Short (bagian "Thumbnail & cover").
- `mh_editor` (Sekar, Editor & Publikasi Mistis): cek aturan di bawah SEBELUM terbit (isi `cek`), lalu Kurir
  menjadwalkan ke YouTube (bagian "Glitchplay Mistis" di `POSTDUN.md`).

## Riset tren horor (`mh_riset`, tiap pagi sebelum penulis)

Kalau `data/horor/riset-<hari ini WIB>.json` belum ada: cari dengan **WebSearch** tema horor yang sedang ramai di
Indonesia: film horor yang baru/sedang tayang, topik horor viral di TikTok/X, legenda urban lokal, momen musiman (malam
Jumat Kliwon, bulan Suro, musim hujan, libur sekolah, dll.). **Hanya hasil pencarian asli**: setiap ide wajib punya
minimal 1 URL yang benar-benar muncul di hasil WebSearch (jangan menebak alamat). Brief = **inspirasi tema saja**: tidak
pernah menyalin plot film, isi utas, atau cerita orang; penulis membuat cerita orisinal sendiri.

```json
{"tanggal": "2026-12-11", "t": "<TZ=Asia/Jakarta date -Iseconds>", "oleh": "mh_riset",
 "ide": [{"tema": "suara ketukan tengah malam di kos",
          "kenapa_ramai": "1 kalimat: apa yang sedang ramai dan di mana",
          "sudut_hook": "JANGAN DIBUKA — pintu diketuk tiga kali tapi tidak ada orang",
          "latar": ["pintu_kamar", "lorong", "kamar_gelap"],
          "cocok_untuk": "short|panjang",
          "sumber": [{"nama": "Judul halaman / situs", "url": "https://..."}]}],
 "catatan": "opsional: tema yang sebaiknya dihindari minggu ini (sudah dipakai / terlalu mirip film tertentu)"}
```
3–5 `ide`; `latar` hanya id dari tabel adegan di bawah. Terbitkan: `tools/publish.sh "mistis: riset <tanggal>"`.
Penulis memilih 1 ide (atau idenya sendiri kalau brief kosong) dan mencatat `"dari_riset": <nomor ide>` di file cerita.

## Aturan cerita (WAJIB, semua video)

- **Fiksi orisinal**. Latar Indonesia: kos, rumah tua, desa, sekolah malam, rumah sakit, jalan desa, kamar mandi, dll.
  Boleh terinspirasi tema yang sedang ramai, tapi **jangan menyalin plot film, creepypasta, atau utas viral**.
- **Tanpa gore** (tanpa darah, luka, mayat yang diperlihatkan), **tanpa mengejek agama** (tidak ada ustaz/doa/ayat
  yang dibuat lucu atau kalah), tanpa SARA, tanpa nama orang/tempat nyata yang bisa dikenali.
- **Jangan pernah mengaku "kisah nyata"** ("based on true story", "pengalaman pribadi admin", dll.). Deskripsi YouTube &
  caption TikTok WAJIB menyebut **"cerita fiksi"**. Di layar TIDAK ada label "Cerita Fiksi" dan TIDAK ada kartu "Bagian n".
- **Hantu**: gaya kuntilanak (gaun putih panjang, rambut hitam panjang menutupi wajah). Ia hanya **sekilas** muncul
  (beat `muncul`, `kejut`, `langkah` di lorong), tidak pernah berjalan santai seperti orang biasa.
- **Narator** ("aku") selalu terlihat dari belakang / dalam gelap; jangan menulis adegan close-up wajah.
- Made for Kids = **tidak**. Ajakan di akhir otomatis: "SUBSCRIBE 🔔" (YouTube) / "+ FOLLOW" (salinan TikTok) + nama channel.

## Tugas harian: 1 Short untuk BESOK (tayang 19:00 WIB)

**Mulai 14 Des 2026 selang-seling:** di hari Berkas Kasus (paritas 1, lihat "Berkas Kasus otomatis") TIDAK ada Short.

Tanggal besok (WIB): `TZ=Asia/Jakarta date -d tomorrow +%F`. Tulis **`data/horor/<besok>.json`** (jenis `short`). Kalau
file itu sudah ada, jangan buat lagi. Terbitkan: `tools/publish.sh "mistis: short <besok>"`.

- **Panjang 60–90 detik**: 9–14 baris, **140–200 kata** total. Kalimat pendek, bahasa lisan santai ("aku", "nggak").
- **Hook 2 detik pertama**: `hook` = 2–3 kata kapital yang langsung bikin takut/penasaran ("JANGAN DIJAWAB",
  "SIAPA DI BAWAH?"). Tandai kata merah dengan `*bintang*` (tanpa bintang: separuh terakhir merah). Baris pertama =
  kalimat hook yang diucapkan (aturan/larangan/pertanyaan), bukan perkenalan.
- **Twist di baris terakhir**, diberi beat `bisik` (bisikan → glitch → potong ke hitam → outro). Boleh tambah `muncul`
  di kata terakhir supaya twist-nya terlihat (contoh `data/horor/short-2026-12-10.json`).
- 1 Short = **1 request Gemini** (seluruh naskah sekali jalan). Jangan menulis ulang naskah setelah suara dibuat:
  suara lama tetap dipakai, Gemini TIDAK diminta lagi.
- Tema bergiliran supaya tidak semua di kos: kos → rumah tua/desa → sekolah malam → rumah sakit → kamar mandi/rumah →
  ulang. Cek `judul` semua `data/horor/*.json`: tema/twist yang sama tidak boleh diulang dalam 30 hari.

## Tugas mingguan: 1 cerita panjang (tayang KAMIS 21:00 WIB, malam Jumat)

Ditulis hari **Senin** (setelah Short harian): **`data/horor/episode-<tanggal Kamis>.json`** (jenis `panjang`). Kalau
sudah ada, jangan tulis lagi. Cerita **BARU dari nol dengan plot sendiri** — BUKAN gabungan/kompilasi Short atau video lain.

- **5–6 menit**: 5–7 `bagian`, 35–50 baris, **750–950 kata**. Struktur: pembuka & latar → kejadian aneh pertama →
  makin dekat → latar belakang/legenda (boleh `kenangan`) → malam puncak (beat paling banyak) → twist → penutup singkat.
- Tepat **2 request Gemini**: tandai `"pisah": true` di bagian tempat suara dipotong (kira-kira di tengah, sebelum malam puncak).
- Render: 16:9 untuk YouTube + 9:16 untuk TikTok dari audio yang sama (otomatis).
- `thumb` wajib (thumbnail 1280x720 dibuat otomatis; user memasangnya manual di YouTube): `teks` = hook kapital 3–5 kata
  dengan kata merah dalam `*…*` (mis. `"JANGAN LIHAT *BAWAH KASUR!*"`), `kutipan` = bisikan hantu 2–4 kata
  (tag kuning), opsional `detik` (detik video untuk gambarnya; default saat bisikan) dan `mata: [x, y]` (posisi mata
  hantu sebagai pecahan lebar/tinggi gambar → lingkaran merah).

## Format file

```json
{"jenis": "short", "versi": 2, "tanggal": "2026-12-11", "judul": "Jangan Jawab Kalau Dipanggil Jam 3 Pagi",
 "hook": "JANGAN *DIJAWAB*",
 "suara": {"voice": "Enceladus", "style": "Bercerita horor dalam bahasa Indonesia santai, setengah berbisik, tegang, tempo sedang, jeda dramatis singkat. Kalimat terakhir dibisikkan sangat pelan."},
 "baris": [{"adegan": "kamar_gelap", "param": {"jam": [3, 7]}, "teks": "...", "beat": ["ketuk", {"jenis": "muncul", "kata": "sini"}]}],
 "akhir": {"big": "Kamu bakal *jawab* nggak?", "channel": "Glitchplay Mistis", "tagline": "Cerita baru setiap hari", "sub": "Glitchplay Mistis"},
 "youtube": {"judul": "… 😨 #shorts #horor", "deskripsi": "…", "tags": ["cerita horor", "…"], "made_for_kids": false},
 "tiktok": {"caption": "…"},
 "cek": {"status": "lolos", "oleh": "mh_editor", "catatan": ["…"]}}
```
Cerita panjang: `"jenis": "panjang"`, `"tanggal"` = Kamis, `"tayang": "<Kamis>T21:00:00+07:00"`, `bagian` ganti `baris`:
`"bagian": [{"nama": "Pindahan", "baris": [...]}, {"nama": "Malam keempat", "pisah": true, "baris": [...]}]`, plus `thumb`,
`akhir.tagline` = "Cerita baru setiap Kamis malam".

- `youtube.judul` maks 100 huruf, pola hook + emoji + judul (Short diakhiri `#shorts #horor`).
- `youtube.deskripsi`: 2–3 kalimat pengantar tanpa membocorkan twist + baris **"Cerita fiksi. Kesamaan nama, tempat, dan
  kejadian hanyalah kebetulan."** + ajakan subscribe + 4–6 hashtag (#ceritahoror #horor #ceritaseram …).
- `tiktok.caption` (maks 2200): 1–2 kalimat hook + "Cerita fiksi, bukan kisah nyata." + 5–7 hashtag (#ceritahoror #fyp …).
- `suara.voice` selalu `Enceladus`; `style` menjelaskan nada (setengah berbisik, tempo, cara membaca suara hantu).

## Adegan yang tersedia (`adegan`) dan `param`

Adegan berganti TEPAT saat barisnya mulai. Baris berurutan dengan adegan sama = satu adegan (kamera terus bergerak).
Ganti adegan tiap 1–3 baris. Adegan yang sama muncul lagi = sudut kamera berbeda.

| adegan | isi | param (opsional) |
|---|---|---|
| `kos_malam` | kos 2 lantai tampak luar, malam, hujan, jendela kamar 7 menyala | – |
| `kos_siang` | kos tampak luar, pagi/siang | `papan`: "DISEWAKAN\|KAMAR 6\|Rp300rb/bln" (papan muncul di beat `papan`) |
| `teras_siang` | teras kos siang, dua tetangga duduk | – |
| `teras_malam` | teras kos malam, bohlam, 3 orang duduk, hujan | – |
| `ibu_kos` | ibu kos dengan sapu lidi di teras (siang) | – |
| `kamar` | kamar narator: kasur besi, kipas, jam dinding, narator tidur membelakangi kamera | `mode`: `tidur`/`begadang` (duduk di tepi kasur, lampu nyala); `jam`: [jam, menit] (otomatis dari teks "jam tiga") |
| `kamar_gelap` | kamar narator gelap, narator meringkuk di balik selimut, HP di meja | `lampu`: true (lampu masih nyala sampai beat `lampu_mati`) |
| `bawah_kasur` | kamera turun ke kolong kasur: rambut, mata menyala, tangan menjulur | – (beat `mata`, `tangan`, `bisik`) |
| `dinding` | dinding retak dengan cahaya oranye di baliknya | – |
| `pintu` | pintu kamar orang lain dari lorong (nomor, gembok, bunga melati) | `nomor`: "7"; `gembok`: true; `bunga`: true |
| `pintu_kamar` | dari DALAM kamar: pintu, cahaya lorong di celah bawah, bayangan dua kaki | `kaki`: `ketuk` (muncul saat ketukan/beat kaki, default) |
| `lorong` | lorong kos lantai 2, lampu neon, pintu bernomor | `nomor_ujung`: "7" (pintu ujung bergembok) |
| `lorong_lari` | narator berlari di lorong lalu menggedor pintu | – (beat `gedor`) |
| `jendela` | dari balik gorden: jendela di seberang menyala, siluet perempuan | `ayun`: true (ia mengayun buaian kain) |
| `buaian` | buaian kayu di kamar kosong, bergoyang sendiri | `kenangan`: true (kilas balik hangat sepia) |
| `kenangan` | kilas balik: ibu muda di samping buaian (sepia) | – |
| `dapur` | dapur bersama siang, tetangga memegang gelas teh | – (beat `gemetar`) |
| `rumah_tua` | ruang tamu rumah tua: dipan ukir, lampu minyak, potret pudar, jam dinding, pintu gelap | `jam`, `hujan` |
| `jalan_desa` | jalan desa malam, pohon beringin besar, pagar bambu; narator berjalan menjauh | `jalan`: false (narator tidak tampak), `hujan` |
| `kamar_mandi` | kamar mandi: bak mandi + gayung, keran menetes, cermin, bohlam | – |
| `lorong_sekolah` | lorong sekolah malam: cat krem-hijau, pintu kelas, jendela ke halaman, papan pengumuman | `papan_ujung`, `nomor_ujung` |
| `lorong_rs` | lorong rumah sakit: hijau pucat, pegangan dinding, ranjang dorong kosong | `papan_ujung`: "KAMAR JENAZAH" |
| `hitam` | layar hitam (jarang perlu; `potong` membuatnya otomatis) | – |

`hujan`: true/false per adegan (otomatis true kalau kata "hujan" ada di naskah). Semua adegan malam punya dengung rendah.

## Beat (`beat` di baris)

`"beat": "ketuk"` atau daftar `["ketuk", {"jenis": "muncul", "kata": "sini", "detik": 0.8}]`. `kata` = kata yang diucapkan
di baris itu (beat jatuh di awal kata itu; `"akhir": true` = di akhir kata). Tanpa `kata`, dipakai kata kunci bawaan
(kolom kanan) atau awal baris. Pipeline menambah jeda di naskah supaya kejadian di layar sempat terlihat/terdengar.

| beat | yang terjadi | kata bawaan |
|---|---|---|
| `ketuk` | 3 ketukan pintu asli (`"kali": n`), pintu bergetar | "kali", "mengetuk" (akhir kata) |
| `gedor` | gedoran keras (di `lorong_lari`: narator lari dulu) | "gedor" |
| `langkah` | langkah kaki telanjang pelan sampai `sampai` (default "berhenti"); di lorong: lampu mati, hantu terlihat sekilas makin dekat | "langkah", "pelan" |
| `muncul` | hantu terlihat sekilas di sudut adegan (`detik`, default 0.6) + lampu tersendat | "muncul", "sosok", "bayangan" |
| `kejut` | jump-scare: glitch + dentuman rendah + hantu dekat | "muncul", "wajah" |
| `kaki_bawah_pintu` | bayangan dua kaki di celah bawah pintu, kamera turun ke lantai | "bayangan", "kaki" |
| `hp_getar` | HP di meja bergetar & menyala, tangan narator meraihnya | "bergetar", "nelpon", "hp" |
| `kedip` | lampu berkedip dari kata itu sampai adegan selesai | "berkedip" |
| `padam` | semua lampu padam | "padam", "mati" |
| `lampu_mati` | narator mematikan lampu kamar (klik saklar) | "matiin" |
| `kunci` | bunyi kunci pintu diputar | "kunci" |
| `kaget` | narator terbangun kaget (adegan `kamar`) | "kebangun", "bangun" |
| `tutup_telinga` | narator menutup telinga dengan bantal (`kamar`) | "tutup" |
| `bayangan` / `nyala` | siluet muncul / jendela menyala (adegan `jendela`) | "bayangan" / "menyala" |
| `ayun` | buaian mulai bergoyang (derit tali asli) | "bergoyang" |
| `tangis` | tangisan bayi sangat samar di kejauhan | "tangis", "bayi" |
| `jantung` | detak jantung makin cepat sampai bisikan | awal baris |
| `mata` / `tangan` | mata menyala / tangan menjulur (adegan `bawah_kasur`) | "mata" / "tangan" |
| `gembok` | kamera mendekat ke gembok (adegan `pintu`) | "dikunci" |
| `gemetar` | tangan tetangga gemetar (adegan `dapur`) | "tangan" |
| `jeda` | jeda ekstra `detik` setelah kata | akhir baris |
| `bisik` | bisikan: suasana senyap, glitch; di baris terakhir = twist → potong ke hitam → outro | awal baris |
| `potong` | potong keras ke hitam + dentuman setelah baris ini (lalu epilog/outro) | – |

Cerita panjang: pakai 6–12 beat tersebar; Short: 3–5 beat (minimal `ketuk`/`muncul`/`langkah` salah satu + `bisik` di akhir).

## Berkas Kasus (format investigasi, 9:16, ±2–3 menit)

Seri **"Berkas Kasus"** (user, 10 Des 2026): kisah mistis yang dibongkar seperti berkas penyelidikan — asal-usul,
saksi, bukti bernomor, teori yang satu per satu **GUGUR**, rekonstruksi, **KESIMPULAN**, lalu akhir yang tetap
menggantung. Gaya ilustrasi 2.5D (diorama isometrik + papan gabus 3D), komposisi `BerkasKasus`, pipeline
`tools/berkas_kasus.py` (1 request Gemini per kasus, suara di-cache seperti Short).

**Aturan dasar (WAJIB): cari LEGENDA dulu.** Penulis lebih dulu mencari (WebSearch) legenda/mitos mistis Indonesia yang
NYATA untuk "diselidiki" (cerita rakyat, mitos tempat, legenda urban yang tercatat). **Fiksi hanya kalau tidak ada legenda
yang cocok.** Isi `"dasar"`:
- `"legenda"`: legendanya cerita rakyat sungguhan; setiap klaim (asal-usul, versi cerita, "kesaksian" dari catatan cerita
  rakyat) harus ada di sumber yang BENAR-BENAR muncul di hasil WebSearch, dicatat di `"sumber": [{"nama", "url"}]` (2–6).
  Struktur tetap: asal-usul → kisah/"saksi" dari catatan folklor → teori (mistis vs. logis/ilmiah) → kesimpulan → akhir
  terbuka yang seram. Kartu penutup = halaman **SUMBER** (otomatis). **Tanpa korban kejahatan nyata dan tanpa orang
  pribadi** (tidak ada nama korban/pelaku sungguhan). Deskripsi menyebut "kisah legenda yang diceritakan ulang, bukan
  fakta yang terbukti".
- `"fiksi"`: semua nama, desa, dan kejadian karangan; "tim penyelidik" (bukan instansi/polisi nyata). Kartu penutup =
  "Berkas ditutup · Cerita fiksi" (satu-satunya tempat kata "fiksi" di layar). Deskripsi menyebut "cerita fiksi".

**File** `data/horor/kasus-<nn>-<slug>.json` (contoh: `data/horor/kasus-01-gamelan.json`):
```json
{"jenis": "kasus", "seri": "Berkas Kasus", "nomor": 2, "dasar": "legenda", "judul": "…",
 "sumber": [{"nama": "…", "url": "https://…"}],
 "suara": {"voice": "Enceladus", "style": "Narator dokumenter misteri: tenang, rendah, serius, jeda sebelum fakta penting."},
 "baris": [{"panel": "papan_bukti", "kartu": "BUKTI", "teks": "… Satu. …", "bukti": [{"n": 1, "ikon": "jejak", "label": "JEJAK KAKI → KELUAR"}]}],
 "akhir": {"big": "Menurutmu... *siapa?*", "channel": "Glitchplay Mistis", "tagline": "Berkas kasus berikutnya segera dibuka", "sub": "Glitchplay Mistis"},
 "youtube": {"judul": "… 🔎 Berkas Kasus #02 | Misteri Mistis", "deskripsi": "…", "made_for_kids": false},
 "tiktok": {"caption": "…"}}
```
- 18–24 baris, **270–340 kata**. Tiap baris punya `panel`: `hook_pendopo` (diorama malam + gelombang bunyi; baris ke-2 =
  penemuan), `judul_berkas` (kartu judul besar), `desa_malam` (desa di lereng), `papan_saksi` (`saksi`: {nama, umur,
  peran} + `catatan`: [..]), `pagi_ditemukan` (diorama pagi, gembok disorot), `papan_bukti` (bukti muncul saat angka
  "Satu/Dua/…" diucapkan; `bukti`: [{n, ikon, label}]), `teori` (`teori`: {label, ikon, catatan} di baris ber-`kartu`
  "TEORI n"; baris berikut `"stempel": "GUGUR"`), `rekonstruksi` (penanda merah bernomor muncul di kata `langkah[].kata`),
  `kesimpulan` (`"stempel": "KASUS DITUTUP"`, `label`), `pendopo_kosong` (diorama kosong; baris terakhir `"bisik": true`).
- Ikon kartu: `jejak`, `kabel`, `jeriken`, `lab`, `hantu`, `gembok`, `mata`, `kunci`, `siluet`. Ikon rekonstruksi:
  `speaker`, `rekaman`, `genset`, `asap`, `tiruan`, `truk`. Diorama saat ini bertema pendopo/desa Jawa; latar lain
  (makam, sumur tua, hutan, rumah) perlu dibuatkan dulu oleh Studio — tanyakan di Rapat sebelum menulis.
- `kartu` = teks kartu ketik (judul/tanggal), `kartu_sub` opsional; `stempel` hanya "GUGUR" / "KASUS DITUTUP".
- Perintah: `GP_HOROR_FAKE_VOICE=1 .venv/bin/python tools/berkas_kasus.py <file> --stills` (cek tanpa Gemini) →
  suara 1 request: `.venv/bin/python tools/berkas_kasus.py <file> --no-render` → render:
  `GP_HOROR_NO_TTS=1 .venv/bin/python tools/berkas_kasus.py <file>` (MP4 YouTube + salinan TikTok + cover).

## Berkas Kasus otomatis (mulai 14 Des 2026, selang-seling dengan Short)

**Jadwal.** Penulis menulis untuk BESOK (`B=$(TZ=Asia/Jakarta date -d tomorrow +%F)`). Paritas hari:
`$(( $(TZ=UTC date -d "$B" +%s)/86400 % 2 ))` → **1 = hari Berkas Kasus** (tulis `data/horor/kasus-$B.json`, TIDAK ada
Short hari itu), **0 = hari Short** (tulis `data/horor/$B.json` seperti biasa). Kalau file hari itu sudah ada, jangan
tulis lagi. Terbitkan: `tools/publish.sh "mistis: berkas kasus $B"`. Tayang 19:00 WIB (Kurir). Job GitHub
`render-mistis.yml` merender otomatis (1 request Gemini, ±1,5–2,5 jam) — tulis paling lambat jam 12:00 WIB.

**1. LEGENDA DULU.** Cari (WebSearch) legenda/mitos mistis Indonesia yang NYATA dan belum dipakai: cerita rakyat
daerah, asal-usul nama tempat, mitos tempat angker yang tercatat (bisa mulai dari `data/horor/riset-<tanggal>.json`).
- Setiap klaim (nama, tahun, tempat, versi cerita) HARUS ada di halaman yang benar-benar muncul di hasil WebSearch; tulis
  2–6 sumber di `"sumber": [{"nama", "url"}]` (URL persis dari hasil pencarian, jangan menebak). Isi `"dasar": "legenda"`.
- JANGAN pilih legenda yang berpusat pada korban pembunuhan/bunuh diri nyata atau orang pribadi (nama orang biasa,
  keluarga yang masih ada). Tokoh agama dan bangsawan/raja hanya tampil sebagai **siluet dari belakang** (`"sosok":
  "siluet"`); tempat ibadah hanya sebagai bangunan (tanpa orang beribadah, tanpa close-up simbol agama).
- Deskripsi & caption WAJIB berisi: **"legenda rakyat, diceritakan ulang, bukan fakta yang terbukti"**.
- Kalau tidak ada legenda yang cocok: **fiksi** (`"dasar": "fiksi"`, semua nama karangan, "tim penyelidik"), deskripsi
  menyebut "cerita fiksi".
- **60 hari tanpa ulang**: cek `judul`/`sumber` semua `data/horor/kasus-*.json`; legenda, tempat, atau twist yang sama
  tidak boleh dipakai lagi dalam 60 hari.

**2. Naskah.** 16–24 baris, **220–320 kata** (±2–3 menit). Struktur: hook (2 baris, adegan diorama) → `judul_berkas`
(`kartu` "BERKAS KASUS #NN") → asal-usul/kejadian (1–3 diorama, `kartu` tanggal/tempat) → `papan_saksi` (saksi/
legenda) → bukti (`papan_bukti` dengan angka "Satu… Dua…" diucapkan, atau diorama dengan `penanda`) → `teori`
(2–4 kartu "TEORI n") → `rekonstruksi_papan` (catatan riset + peta) atau `rekonstruksi_potong` → `kesimpulan`
(`stempel`) → 1–2 baris akhir di diorama, baris terakhir `"bisik": true`. Nomor `nomor` = jumlah file kasus + 1.
1 request Gemini per episode (suara dari `suara`, sama seperti contoh). Jangan ubah naskah setelah suara dibuat.

**3. Adegan (`panel`) dan parameter (`param` di baris).** Diorama isometrik 3D:

| panel | isi |
|---|---|
| `pendopo` / `pendopo_pagi` | pendopo joglo + gamelan, pagar bergembok (malam / pagi) |
| `desa` | desa di lereng, rumah berjendela menyala |
| `sungai` / `perahu` | sungai lebar berkabut, hutan di tepi / rombongan perahu kayu berlentera |
| `hutan` | tepi hutan di pinggir sungai (cocok untuk `sekilas`) |
| `meriam` | meriam di haluan perahu menembak ke hutan (penanda 1 di tempat jatuh) |
| `pertemuan_sungai` | peta 3D pertemuan tiga sungai + permukiman panggung (penanda 2) |
| `bangunan_tepi_sungai` | istana kayu kuning bertiang + masjid kayu sederhana (bangunan saja) |
| `rekonstruksi_potong` | potongan pendopo: barang di bawah panggung, gudang, penanda bernomor (`langkah`) |
| `makam` | makam desa, pohon kamboja, pagar |
| `sumur_tua` | sumur batu tua dengan kerekan, pohon pisang, rumah |
| `rumah_adat` | rumah panggung kayu tua |
| `jembatan` | jembatan kayu di atas sungai |
| `jalan_beringin` | jalan desa + pohon beringin raksasa |
| `sekolah_tua` | gedung sekolah tua memanjang, tiang bendera |
| `rumah_sakit` | bangsal rumah sakit lama bergaya kolonial |
| `pantai_malam` | pantai malam, ombak, perahu nelayan |
| `gunung_hutan` | lereng gunung berhutan, jalur setapak, kabut |
| `pasar_malam` | lapak berterpal, lampu gantung, pengunjung |
| `stasiun_tua` | stasiun kecil tua, rel, gerbong lama, jam |

Papan gabus 3D: `judul_berkas`, `papan_saksi` (`saksi` {nama, umur, peran} + `catatan`, atau `legenda` {judul, catatan}),
`papan_bukti` (`bukti` [{n, ikon, label}], muncul saat angka diucapkan), `teori` (`teori` {label, ikon, catatan,
sorot?}; baris berikutnya boleh `"stempel": "GUGUR"` atau `"TIDAK TERBUKTI"`, atau tanpa stempel),
`rekonstruksi_papan` / `peta` (`riset` {judul, isi} + `peta` {judul, titik}), `kesimpulan` (`stempel` mis. "KASUS
DITUTUP" / "BELUM TERPECAHKAN", `label`).
Ikon kartu: `jejak kabel jeriken lab hantu gembok mata kunci siluet pohon perahu kalender kaset foto buku peta lilin
sumur nisan kereta ombak bunga surat jam`.

`param` (diorama, semua opsional): `waktu` `malam|senja|pagi`; `kabut` 0–1; `lampu` 0–1 (lampu/jendela); `sekilas`
"<kata>" (sosok putih terlihat sekilas di adegan saat kata itu diucapkan; `sekilas_detik`, default 0.8); `penanda`
[{"n": 1, "kata": "<kata>"}] (penanda merah bernomor); `sosok` `siluet|warga|saksi`; `label` (tag tempat di layar,
mis. "Makam desa"). Kartu ketik: `kartu` di baris (teks ≤ 22 huruf), `kartu_sub` opsional.

**4. Teks.** `youtube.judul` ≤ 100 huruf: `<judul> 🔎 Berkas Kasus #NN | <tema>`; `youtube.deskripsi`: 2 kalimat
pengantar tanpa membocorkan akhir + baris dasar ("legenda rakyat, diceritakan ulang, bukan fakta yang terbukti" atau
"Cerita fiksi…") + ajakan subscribe + daftar "Sumber:" (legenda) + kredit audio kalau ada + 5–6 hashtag.
`tiktok.caption` ≤ 2200: 1–2 kalimat hook + baris dasar + hashtag. Made for Kids = false. `akhir` seperti contoh.

**5. Editor (`mh_editor`) sebelum `cek.status = "lolos"`:** semua aturan cerita Mistis; `dasar` benar; **cek sumber**
(setiap klaim ada di salah satu URL `sumber`, URL berasal dari hasil WebSearch, minimal 2 sumber berbeda untuk legenda);
tidak ada korban nyata/orang pribadi; tokoh agama/raja hanya siluet, tempat ibadah hanya bangunan; jumlah kata 220–320;
semua `panel`/`param`/ikon ada di daftar; judul ≤ 100; deskripsi & caption memuat baris dasar; tidak mengulang 60 hari.

Contoh: `data/horor/kasus-01-gamelan.json` (fiksi), `data/horor/kasus-02-pontianak.json` (legenda).
Cek tanpa Gemini: `GP_HOROR_FAKE_VOICE=1 .venv/bin/python tools/berkas_kasus.py data/horor/kasus-<tanggal>.json --stills`.

## Thumbnail & cover (`mh_thumb`)

Setelah video jadi (job render membuat versi pertama otomatis), periksa `video/horor/<nama file>.png` dan perbaiki kalau
kurang kuat: ubah blok `thumb` di file cerita lalu buat ulang di Mac: `GP_HOROR_NO_TTS=1 .venv/bin/python
tools/horor_3d.py data/horor/<file>.json --thumb` (cerita panjang 1280x720 untuk YouTube; Short = cover 1080x1920), lalu
`tools/publish.sh "mistis: thumbnail <file>"` → user men-download-nya di aplikasi (tombol "Download thumbnail").
Aturan: **satu frasa hook pendek** (2–5 kata) huruf Anton putih dengan kata kunci merah (`*…*`); **frame paling seram dan
paling jelas** (mata hantu yang menyala atau sosoknya sekilas; pilih `detik`), lingkaran merah (`mata: [x, y]`) bila
membantu; **tag kutipan kuning** (`kutipan`, 2–4 kata bisikan); harus **terbaca di ukuran kecil** (cek gambar diperkecil
ke lebar ±320 px); **jangan membocorkan twist** di luar sekadar penasaran.

## Editor & Publikasi Mistis (`mh_editor`, wajib sebelum terbit)

Periksa naskah terhadap SEMUA aturan cerita di atas, plus: tiap `adegan`/`beat` ada di tabel, `hook` ≤ 3 kata, jumlah kata
sesuai, `youtube.deskripsi` & `tiktok.caption` menyebut "cerita fiksi", tidak ada kata "kisah nyata", judul ≤ 100 huruf.
Perbaiki langsung, lalu isi `"cek": {"status": "lolos", "oleh": "mh_editor", "catatan": [...]}`. **Tanpa `cek.status =
"lolos"` cerita tidak dirender** (tidak ada request Gemini sama sekali).

## Render (otomatis, di GitHub — Mac tidak perlu menyala)

Workflow `.github/workflows/render-mistis.yml` (jalan saat file cerita di-push + tiap jam menit ke-40) merender Short
kemarin/hari ini/besok dan semua `episode-*.json` yang lolos cek dan belum punya `video`. Short ±35–50 menit; cerita
panjang ±3 jam (16:9 dan 9:16 di dua runner bersamaan). Hasil: MP4 di GitHub Release `horor-<nama file>` (YouTube +
salinan TikTok "+ FOLLOW"), thumbnail/cover di `video/horor/<nama file>.png`, field `video`/`video_tiktok`/`thumb`/
`video_durasi` di file cerita, dan `data/horor/index.json` (tab Hasil → Glitchplay Mistis; bangun ulang dengan
`python3 tools/horor_index.py`). Tulis cerita paling lambat ±4 jam sebelum jam tayang (cerita panjang: Senin).
Cek tata letak tanpa Gemini: `GP_HOROR_FAKE_VOICE=1 .venv/bin/python tools/horor_3d.py <file> --stills` (suara bisu).
