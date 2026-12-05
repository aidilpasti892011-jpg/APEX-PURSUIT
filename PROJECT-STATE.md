# APEX PURSUIT — PROJECT-STATE

Status terakhir: **Tahap 11 (sisa pekerjaan): room multiplayer, profil pemain, PWA, halaman unduh, dan polish menu. Tikungan jalan dan APK belum dibuat. Tidak ada yang sudah dirender atau di-build di lingkungan ini. Tahap 9 (Suara) dikerjakan. Suara dibuat dari Web Audio API tanpa file luar, dan diuji dengan tiruan AudioContext. Bunyi nyata belum didengar. Tahap 5 masih belum lengkap: tikungan belum dibuat.**

## Struktur proyek

```
apex-pursuit/
├── index.html            Layout: menu, mode balapan, garasi, pengaturan, HUD, hasil
├── package.json          v0.11.1
├── capacitor.config.json [baru] Konfigurasi Capacitor untuk APK (belum dijalankan)
├── BUILD-ANDROID.md     [baru] Panduan APK. Status: belum dibuat
├── README.md
├── PROJECT-STATE.md
├── server/
│   └── server.mjs    [baru] Server WebSocket multipemain (hanya modul bawaan Node.js)
└── src/
    ├── main.ts           Loop utama, layar, HUD, kamera, penyimpanan hasil
    ├── session.ts        [baru] Satu sesi: grid, countdown, lawan, aturan mode, hasil
    ├── modes.ts          [baru] Daftar mode, hadiah, konstanta, format waktu/jarak
    ├── ai.ts             [baru] Pengemudi AI: jaga lajur, atur kecepatan, pindah lajur
    ├── contact.ts        [diubah] Tabrakan antar mobil (dua lingkaran per mobil); mengembalikan kecepatan tabrakan dan titiknya
    ├── damage.ts         [baru] Aturan kerusakan: besar kerusakan per tabrakan, pengaruh ke tenaga
    ├── progress.ts       [baru] Level dari XP, daftar misi, syarat kunci mode/lingkungan/mobil (murni, tanpa DOM)
    ├── netproto.ts       [baru] Format pesan multipemain dan pemeriksaan data dari server (murni)
    ├── multiplayer.ts    [baru] Koneksi WebSocket ke server
    ├── audio.ts          [baru] Suara sintetis (mesin, ban, nitro, tabrakan, efek antarmuka)
    ├── audioMath.ts      [baru] Rumus suara (nada mesin, keras ban, volume), murni
    ├── track.ts          [baru] Garis start dan finis (papan catur + palang)
    ├── car.ts            Fisika mobil (+ teleport, nudge, destroy, topSpeedMs)
    ├── carModel.ts       Model mobil prosedural (dari Tahap 2–3)
    ├── cars.ts           Data mobil, upgrade, warna
    ├── garage.ts         Garasi 3D (Tahap 3)
    ├── world.ts          [diubah] Jalan, tile yang didaur ulang, lingkungan, waktu, kabut (Tahap 2 dan 5)
    ├── environments.ts   [baru] Enam lingkungan, tiga waktu, objek prosedural bersama (PropKit)
    ├── effects.ts        [diubah] Asap ban dan percikan api (Tahap 6)
    ├── input.ts          Keyboard dan kontrol sentuh
    ├── settings.ts       [diubah] Pengaturan grafis, kemudi, lingkungan, dan waktu
    ├── save.ts           Penyimpanan lokal (+ waktu terbaik, XP, misi)
    ├── styles.css        Gaya dasar (Tahap 1–3)
    ├── modes.css         [baru] Gaya Tahap 4
    └── vite-env.d.ts     [baru] Deklarasi impor .css agar tsc tidak gagal
```

## Fitur selesai (Tahap 1–9)

- Tahap 1–3: fondasi, jalan 3D, kontrol, mobil, garasi, upgrade, warna.
- Tahap 4:
  - **Free Drive**: berkendara bebas, tanpa lawan, tanpa hadiah. Tombol R mengulang posisi.
  - **Race**: 2,5 km, 5 lawan AI, grid, countdown 3-2-1-GO, posisi dan waktu, hadiah berdasarkan posisi akhir.
  - **Duel**: 1,5 km satu lawan satu, menang atau kalah.
  - **Knockout**: setiap 12 detik mobil paling belakang gugur; bertahan sampai satu mobil tersisa.
  - **Time Trial**: 2 km sendirian; waktu terbaik per mode tersimpan di penyimpanan lokal dan muncul "REKOR BARU!".
  - **Police Chase** (fiksi): kabur dari polisi selama 60 detik. Polisi menyusul pelan, lalu mengimbangi kecepatan. Ditabrak polisi = tertangkap. Polisi baru datang tiap 15 detik sampai maksimal 4.
  - **AI lawan**: menjaga lajur, mengatur kecepatan sesuai tingkat kesulitan (easy/medium/hard), pindah lajur bila ada mobil di depan.
  - **Tabrakan** antar mobil: pemisahan dan pantulan sederhana.
  - **Hadiah** masuk ke uang di garasi.
  - **Menu**: tombol "Mode Balapan", "Mulai Mengemudi" (Free Drive), "Lanjutkan" (sesi yang dijeda tetap ada).
  - ESC membuka menu dan menjeda sesi. Mengganti mobil di garasi membatalkan sesi yang berjalan.

- Tahap 5 (sebagian):
  - **Enam lingkungan**: Kota Modern, Gurun, Hutan, Pegunungan, Jembatan Besar (dek di atas air), Kota Malam.
  - **Tiga waktu**: Siang, Sore, Malam (warna langit, matahari, cahaya lampu, dan kabut berubah). Kota Malam selalu malam.
  - Objek lingkungan dibuat prosedural dengan geometri dan material yang dipakai bersama, sehingga ringan.
  - Pilihan lingkungan dan waktu di layar Mode Balapan, tersimpan di penyimpanan lokal.

- Tahap 6 (Tabrakan dan Kerusakan):
  - **Kerusakan dari tabrakan** antar mobil dan dari dinding. Kerusakan dihitung dari kecepatan saling mendekat: di bawah 2,5 m/dtk tidak merusak, dan maksimum 0,4 per tabrakan.
  - **Pengaruh ke performa**: makin rusak, makin kecil tenaga mesin dan kecepatan maksimum (sampai berkurang 45% saat kerusakan penuh).
  - **Percikan api** di titik tabrakan, lebih banyak untuk tabrakan yang lebih keras.
  - **Asap dari depan** saat kerusakan 60% atau lebih.
  - **Bar KERUSAKAN** di HUD (kiri atas), berubah warna saat rusak berat.
  - Kerusakan diperbaiki otomatis tiap sesi dimulai, saat tombol R di Free Drive, dan saat mobil diganti di garasi.

- Tahap 7 (Progres):
  - **XP dan level** (maksimum 10). Setiap sesi selain Free Drive memberi 40 XP ditambah sedikit dari hadiah (maks. 150). Level 2 butuh 500 XP, level 3 butuh 1.500 XP, dan seterusnya.
  - **Misi** per mode, masing-masing memberi uang dan XP sekali saja: finis 3 besar di Race, juara Race, menang Duel, bertahan sampai posisi 2 di Knockout, selesai di bawah 50 detik di Time Trial, dan lolos dari polisi.
  - **Kunci berdasarkan level**: Duel level 2, Knockout level 3, Police Chase level 4. Lingkungan: Desert dan Forest level 2, Mountain dan Nightcity level 3, Bridge level 4. Mobil: Viper RX level 2, Titan GT level 3, Phantom R level 5. Kota Modern dan Falcon S selalu terbuka.
  - Layar Mode Balapan menampilkan level, XP, dan daftar misi. Menu utama menampilkan level.
  - Naik level menampilkan "LEVEL N TERCAPAI!" di hasil sesi.
  - Lingkungan yang masih terkunci dipilih otomatis sebagai Kota Modern, dan pilihan pemain kembali berlaku saat level cukup.

- Tahap 8 (Multiplayer LAN):
  - **Server** `server/server.mjs` (`npm run server`, port 8787): menerima hingga 8 pemain, meneruskan posisi mobil ke pemain lain, dan memberi tahu saat ada yang masuk atau keluar.
  - Server hanya memakai modul bawaan Node.js. Tidak ada paket yang perlu dipasang untuk server.
  - Pemeriksaan: nama dibersihkan dan dipotong 16 karakter, mobil atau warna tidak valid diganti default, posisi di luar batas ditolak, dan batas 40 pesan per detik per klien.
  - **Klien**: menu "Multiplayer (LAN)" dengan alamat server (default `ws://<alamat halaman>:8787`), nama, dan daftar pemain online. Mobil pemain lain tampil dan bergerak halus.
  - Mode selain Free Drive tidak bisa dimulai saat terhubung. Penghitung ONLINE tampil di HUD.

- Tahap 9 (Suara):
  - **Mesin**: nada naik seiring kecepatan dan gas. Mati saat tidak di layar mengemudi.
  - **Ban berdecit** saat drift, **nitro** berdesis saat aktif, dan **tabrakan** berbunyi sesuai besar kerusakan baru.
  - **Hitung mundur**: bunyi beep untuk 3-2-1 dan bunyi GO.
  - **Efek**: klik tombol, chime saat banner muncul, dan jingle menang atau kalah saat hasil sesi.
  - **Volume** bisa diatur di Pengaturan dan tersimpan di perangkat.
  - Semua bunyi dibuat dari osilator dan derau. Tidak ada file audio dari luar.
  - AudioContext baru dibuat setelah pemain menyentuh layar atau menekan tombol, sesuai aturan browser.

## Perubahan file Tahap 9

| File | Perubahan |
|---|---|
| src/audio.ts | Baru: graf Web Audio, mesin, ban, nitro, dan efek |
| src/audioMath.ts | Baru: rumus nada, keras, dan volume (murni) |
| src/settings.ts | Tambah `volume` dengan validasi |
| src/main.ts | Hubungkan suara ke loop, hitung mundur, banner, tabrakan, hasil, dan klik tombol; slider volume |
| index.html | Slider volume di Pengaturan |
| package.json | Versi 0.9.0 |

## Perubahan file Tahap 8

| File | Perubahan |
|---|---|
| server/server.mjs | Baru: server WebSocket dan protokolnya |
| src/netproto.ts | Baru: format pesan dan validasi data server |
| src/multiplayer.ts | Baru: koneksi WebSocket dan penanganan putus |
| src/main.ts | Layar multiplayer, mobil pemain lain, pengiriman posisi 10 kali per detik, penghitung ONLINE |
| index.html | Tombol dan layar Multiplayer, penghitung ONLINE |
| src/modes.css | Gaya layar multiplayer |
| package.json | Versi 0.8.0; skrip `server` |

## Perubahan file Tahap 7

| File | Perubahan |
|---|---|
| src/progress.ts | Baru: rumus level, syarat kunci, daftar misi, hitung hadiah sesi |
| src/session.ts | Hasil sesi memuat `outcome` (posisi, menang, lolos) dan `mode` |
| src/save.ts | Tambah `xp` dan `missions`; save lama tetap bisa dimuat |
| src/garage.ts | Mobil terkunci level: tombol "TERKUNCI · LEVEL N" dan pesan saat dibeli |
| src/main.ts | Hitung XP, misi, dan level saat sesi selesai; kartu mode terkunci; daftar misi; pilihan lingkungan terkunci |
| index.html | Baris level di menu; bagian Misi di layar mode |
| src/modes.css | Gaya misi dan kartu terkunci |
| package.json | Versi 0.7.0 |

## Perubahan file Tahap 6

| File | Perubahan |
|---|---|
| src/damage.ts | Baru: rumus kerusakan dan faktor tenaga |
| src/contact.ts | Mengembalikan `impact`, `x`, `z` untuk setiap kontak |
| src/car.ts | Tambah `damage`, `addDamage`, `repair`, `takeWallHit`; tenaga dipengaruhi kerusakan; tabrakan dinding menambah kerusakan |
| src/effects.ts | Tambah `emitSparks` (pool 48 percikan, gravitasi) |
| src/session.ts | Terapkan kerusakan dan percikan dari tabrakan dan dinding; perbaiki mobil di awal sesi |
| src/main.ts | Kirim `effects` ke sesi; bar kerusakan; asap dari mobil rusak |
| index.html | Bar KERUSAKAN di HUD; subjudul Tahap 6 |
| src/modes.css | Gaya bar kerusakan |
| package.json | Versi 0.6.0 |

## Perubahan file Tahap 5

| File | Perubahan |
|---|---|
| src/environments.ts | Baru: definisi lingkungan dan waktu, PropKit, objek per lingkungan |
| src/world.ts | Ditulis ulang: `apply`, `setFog`, pembangunan ulang tile hanya saat lingkungan berubah, posisi tile dipertahankan |
| src/settings.ts | Tambah `environment` dan `timeOfDay`, validasi saat dimuat |
| src/main.ts | Kontrol lingkungan dan waktu, `applyEnvironment`, kabut lewat `world.setFog` |
| index.html | Pilihan lingkungan dan waktu di layar mode; subjudul Tahap 5 |
| src/modes.css | Gaya pilihan lingkungan |
| package.json | Versi 0.5.0 |

## Perubahan file Tahap 4

| File | Perubahan |
|---|---|
| src/session.ts | Baru |
| src/modes.ts | Baru |
| src/ai.ts | Baru |
| src/contact.ts | Baru |
| src/track.ts | Baru |
| src/modes.css | Baru |
| src/vite-env.d.ts | Baru (deklarasi impor CSS) |
| src/car.ts | Tambah `teleport`, `nudge`, `destroy`, `topSpeedMs`; batas jalan memakai lebar mobil |
| src/main.ts | Ditulis ulang: layar mode, HUD mode, overlay hasil, penyimpanan hadiah |
| src/save.ts | Tambah `bestTimes`, `bestTimeOf`, `recordTime` |
| index.html | Tambah layar mode, HUD mode, banner, countdown, overlay hasil |
| package.json | Versi 0.4.0 |

Tidak berubah: world.ts, carModel.ts, cars.ts, garage.ts, effects.ts, input.ts, settings.ts, styles.css.

## Pengujian yang sudah dilakukan

- **Tahap 9 (tiruan Web Audio)**: rumus nada mesin, keras mesin dan ban, dan keras tabrakan selalu di dalam batas. Volume dibatasi. Sebelum unlock tidak ada error. Setelah unlock, update saat drift menaikkan volume ban, dan saat tidak aktif semua volume diatur ke nol. Ketujuh efek dimainkan tanpa error. Browser tanpa Web Audio tidak membuat error.
- **Batas uji ini**: tiruan hanya mencatat panggilan. **Tidak ada yang memastikan bunyinya enak atau sesuai harapan.** Keseimbangan volume, nada, dan waktu harus didengar langsung di browser.
- Uji Tahap 4 sampai 8 tetap lulus.

- **Tahap 8, server lewat TCP sungguhan** (klien Node yang menulis bingkai WebSocket sendiri, 23 uji): handshake dan kunci accept, welcome dan join, relay posisi tanpa kembali ke pengirim, validasi data, JSON rusak, tipe tidak dikenal, ping/pong, bingkai tanpa mask ditutup 1002, bingkai di atas 4096 byte ditutup, batas 40 pesan per detik, pemain keluar, dan kapasitas 8 pemain (pemain ke-9 ditolak 1008).
- **Tahap 8, klien dengan server sungguhan** (kode `NetClient` dengan WebSocket bawaan Node 22): 10 pesan posisi per detik sampai semua, pemain yang putus, dan putus dari sisi server dilaporkan ke pemilik, serta koneksi ke port tanpa server gagal.
- Uji Tahap 4 sampai 7 tetap lulus.

- **Tahap 7 (headless)**: rumus level dan batas maksimum, info level, syarat kunci, hadiah misi yang hanya sekali, XP Free Drive nol, migrasi save lama dan pembersihan data rusak, serta hasil sesi sungguhan (Time Trial 44,5 dtk memicu misi, dan Race menghasilkan posisi berupa angka).
- Uji Tahap 4, 5, dan 6 tetap lulus.

- **Tahap 6 (headless)**: rumus kerusakan (nol di bawah ambang, naik sesuai kecepatan, dibatasi), kontak frontal menghasilkan kecepatan tabrakan, sentuhan pelan tidak merusak, tabrakan dinding merusak dan mencatat titik, mobil rusak lebih lambat (107 km/j vs 65 km/j setelah 6 detik gas penuh, kerusakan 0,9), repair dan reset, dan sesi race dengan kerusakan tanpa NaN. Percikan terpanggil 45 kali dalam uji sesi.
- Uji Tahap 4 dan Tahap 5 tetap lulus.

- **Tahap 5 (headless)**: 6 lingkungan × 3 waktu = 18 kombinasi. Setiap kombinasi selalu punya 12 tile, status lingkungan dan waktu benar, tanah jembatan di bawah permukaan, dan posisi tile tetap sama setelah dibangun ulang. Daur ulang tile saat mobil berpindah jauh juga diuji. Semua lulus.
- **Regresi Tahap 4**: uji mode (`test.js`) dan uji polisi (`police.js`) tetap lulus tanpa NaN atau crash.

- **Pemeriksaan tipe (`tsc --noEmit`)**: lolos dengan stub tipe Three.js buatan sendiri (bukan tipe asli).
- **Uji logika headless di Node** (Three.js diganti stub, tanpa browser):
  - Time Trial selesai di 44,5 dtk dengan gas penuh lurus.
  - Race: lawan menjaga lajur (selisih < 0,25 m), pemain finis posisi 4 dengan gas lurus.
  - Duel: pemain menang dengan gas lurus.
  - Knockout: eliminasi tiap 12 dtk sejak GO, hasil "GUGUR DI POSISI 3".
  - Police: pemain diam tertangkap (~13 dtk); gas penuh lurus lolos di 60 dtk.
  - Free Drive: 15 dtk gas, jarak dan kecepatan tertinggi tercatat.
  - Tabrakan: dua mobil bertumpuk terpisah sampai jarak 2,12 m dan kecepatan dipantulkan.
  - Tidak ada NaN atau crash di semua skenario.

## Belum diuji

- **Belum dijalankan di browser.** Lingkungan, bayangan, kabut, HUD, overlay, dan sentuhan layar belum dilihat langsung. Layar multiplayer di browser juga belum diuji.
- **Suara belum didengar.** Keseimbangan volume dan nada belum diuji dengan telinga.
- **Belum diuji antar perangkat.** Belum dicoba dari HP lain di jaringan yang sama.
- **Belum `npm run build`** dengan Three.js dan @types/three asli (paket tidak bisa dipasang di lingkungan ini).
- Belum diuji di HP Android.

## Batasan yang diketahui

- Lintasan masih **lurus**. **Tikungan belum dibuat** dan belum dijadwalkan di tahap mana pun; perlu keputusan dari Anda.
- Lingkungan memakai objek prosedural sederhana yang berulang tiap 480 m. Tidak ada tekstur atau model dari luar.
- Jembatan hanya dek datar di atas air dengan tiang dan balok. Ini pendekatan visual.
- Kerusakan belum terlihat di bodi mobil (tidak ada penyok atau perubahan model). Hanya bar, performa, dan asap.
- Tidak ada suara tabrakan. Itu **Tahap 9**.
- Kerusakan dalam sesi race juga berlaku untuk lawan AI. Dalam uji straight gas, kerusakan sampai 100% dalam satu sesi, jadi angkanya perlu ditala di browser.
- AI masih sederhana (lajur dan kecepatan). Tidak ada strategi lanjutan.
- Multiplayer hanya lobi Free Drive. Tidak ada tabrakan antar pemain, tidak ada mode balap bersama, dan lawan AI tidak ikut tersinkron.
- Server **tidak ada login, penyimpanan, atau anti-curang**. Posisi dipercaya dari klien. Ini hanya untuk jaringan lokal atau uji coba.
- Mobil pemain lain tidak punya nama di atas mobil dan roda tidak berputar.
- Mengganti mobil saat sudah terhubung tidak dikirim ke server. Mobil yang dipakai ditentukan saat connect.
- Server belum di-hosting di internet. Itu memerlukan layanan hosting yang mungkin berbayar, dan belum disetujui.
- Suara belum ada. Itu **Tahap 9**.
- Police Chase adalah simulasi fiksi di dalam game.

## Pekerjaan berikutnya

- Cek Tahap 4 sampai 8 di browser (`npm install && npm run dev`). Untuk multiplayer, jalankan `npm run server` bersamaan dengan `npm run dev`.
- Tikungan jalan belum dibuat. Perlu persetujuan Anda sebelum dikerjakan, dan bisa menjadi bagian dari Tahap 5 lanjutan.
- Tahap 10 hanya dikerjakan setelah Anda memberi perintah.


## Tahap 10 dan 11 (catatan)

- **Tahap 10 (APK Android)**: hanya konfigurasi `capacitor.config.json` dan panduan `BUILD-ANDROID.md`. APK belum dibuat karena npm install diblokir dan Android SDK tidak tersedia di lingkungan ini. Langkah build harus dijalankan di komputer Anda.
- **Tahap 11**: belum dikerjakan. Definisi Tahap 11 tidak ada di catatan saya (rencana yang saya terima hanya sampai Tahap 10). Perlu penjelasan dari Anda.


## Tahap 11 (sisa pekerjaan, versi 0.11.0)

Dikerjakan dan diuji di lingkungan ini:
- **Room multiplayer**: kode room 4 huruf/angka, mode AUTO mencari room yang masih punya tempat, room penuh ditolak, posisi tidak bocor antar room. Server dan klien diuji lewat TCP sungguhan.
- **Profil pemain**: nama profil di Pengaturan, dipakai juga untuk multiplayer dan menu.
- **PWA**: `public/manifest.webmanifest`, `public/sw.js` (cache file sendiri, multiplayer tidak disimpan), ikon PNG 192 dan 512 (dibuat dengan skrip Python, bukan desain profesional).
- **Halaman unduh** `public/download.html`: tombol APK aktif hanya jika file `public/downloads/apex-pursuit.apk` ada. Saat ini tombol nonaktif.
- **Polish menu**: animasi masuk dan efek hover, dengan dukungan reduced-motion.

Belum dikerjakan:
- **Tikungan jalan** (Tahap 5). Perlu dilihat langsung di browser sebelum dikerjakan.
- **APK**. Lingkungan ini tidak bisa mengunduh Three.js, Vite, maupun Capacitor, dan tidak punya Android SDK.
- **Kualitas visual mirip gambar referensi** dan **HD 4K**. Game belum pernah dirender di sini, jadi tidak bisa dibandingkan atau dijamin. Pengaturan Ultra hanya menaikkan rasio piksel sampai 2x, bukan 4K.
- **Hosting server multiplayer di internet**. Perlu persetujuan Anda.
- **Matchmaking berbasis skill** dan **tabrakan antar pemain**.
- **Pengujian di browser dan HP Android**.
- Pada halaman unduh, pemeriksaan keberadaan APK memakai `fetch` HEAD. Server pengembangan Vite bisa mengembalikan halaman index untuk file yang tidak ada, jadi perlu dicek saat dijalankan.
