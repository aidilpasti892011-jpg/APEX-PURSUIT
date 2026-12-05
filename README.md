# APEX PURSUIT — Prototipe Tahap 11

Game balap jalan raya 3D berbasis Three.js + TypeScript + Vite.

## Cara menjalankan

Butuh Node.js 18 atau lebih baru.

```bash
npm install
npm run dev      # jalankan di browser, buka alamat yang muncul (biasanya http://localhost:5173)
npm run build    # cek tipe lalu buat versi produksi di folder dist/
npm run server   # server multipemain (terpisah dari npm run dev, biarkan terbuka)
```

Catatan: `npm run dev` memakai HTTP, bukan HTTPS. Alamatnya `http://localhost:5173`, bukan `https://localhost`.
Untuk mencoba dari HP di jaringan yang sama, jalankan `npm run dev -- --host` lalu buka alamat "Network" yang muncul di terminal.

## Kontrol

| Aksi | Keyboard | Layar sentuh |
|---|---|---|
| Gas | W / ↑ | tombol GAS |
| Rem | S / ↓ | tombol REM |
| Belok | A/D atau ←/→ | tombol ◀ ▶ |
| Handbrake | Space | tombol HAND |
| Nitro | Shift | tombol NITRO |
| Reset posisi (Free Drive saja) | R | — |
| Menu / jeda | Esc | tombol Menu |

## Tabrakan dan kerusakan

Menabrak mobil lain atau dinding merusak mobil. Bar KERUSAKAN di pojok kiri atas HUD menunjukkan tingkatnya. Makin rusak, tenaga mesin makin berkurang, dan di atas 60% mobil mengeluarkan asap. Kerusakan diperbaiki saat sesi baru dimulai atau saat tombol R ditekan di Free Drive.

## Multiplayer LAN (lobi Free Drive)

1. Di komputer yang menjalankan server, jalankan `npm run server` (port 8787). Kosongkan kode room untuk masuk room otomatis, atau isi kode yang sama di HP dan PC untuk bermain di room yang sama.
2. Jalankan `npm run dev -- --host` di komputer yang sama.
3. Di HP atau PC lain di jaringan yang sama, buka alamat yang ditampilkan Vite (`http://IP_KOMPUTER:5173`).
4. Pilih **Multiplayer (LAN)**, ganti alamat server menjadi `ws://IP_KOMPUTER:8787`, lalu tekan **Hubungkan**.

Firewall komputer server harus mengizinkan port 8787. Ini hanya untuk jaringan lokal. Belum ada login atau anti-curang, dan server belum di-hosting di internet.

## Pasang sebagai aplikasi (PWA)

Buka `download.html` di Chrome lalu pilih **Tambahkan ke layar utama**. Ini PWA, bukan APK. APK belum dibuat (lihat BUILD-ANDROID.md).

## Suara

Mesin, ban berdecit saat drift, nitro, tabrakan, hitung mundur, dan jingle hasil dibuat langsung oleh browser. Tidak ada file audio yang diunduh. Atur volume di menu **Pengaturan**. Suara mulai berbunyi setelah Anda menyentuh layar atau menekan tombol, karena browser memang mewajibkan itu.

## Level, misi, dan kunci

Setiap sesi (selain Free Drive) memberi XP. Naik level membuka mode, lingkungan, dan mobil baru. Misi memberi uang dan XP sekali saja. Daftarnya ada di layar Mode Balapan.

## Lingkungan dan waktu

Pilih di layar **Mode Balapan**:

- **Lingkungan**: Kota Modern, Gurun, Hutan, Pegunungan, Jembatan Besar, Kota Malam.
- **Waktu**: Siang, Sore, Malam. Kota Malam selalu malam.

Pilihan disimpan di perangkat ini. Semua objek lingkungan dibuat secara prosedural (tanpa file gambar atau model dari luar).

## Mode permainan

- **Mode Balapan → RACE**: 2,5 km melawan 5 mobil. Hadiah sesuai posisi akhir.
- **DUEL**: 1,5 km satu lawan satu.
- **KNOCKOUT**: tiap 12 detik mobil paling belakang gugur. Bertahan sampai akhir.
- **TIME TRIAL**: 2 km sendirian. Waktu terbaik tersimpan di perangkat ini.
- **POLICE CHASE**: simulasi fiksi. Kabur dari polisi selama 60 detik. Ditabrak polisi berarti tertangkap.
- **Mulai Mengemudi (Free Drive)**: berkendara bebas tanpa lawan dan tanpa hadiah.

Progres (uang, mobil, upgrade, waktu terbaik, pengaturan) disimpan di penyimpanan lokal browser.

## Catatan untuk pemula

- Jika mengubah kode, simpan file lalu lihat browser; `npm run dev` akan memuat ulang otomatis.
- Jika `npm run build` gagal, jalankan `npm run build` lagi dan lihat pesan error pertama.

## Batasan saat ini

- Multiplayer hanya lobi Free Drive, tanpa tabrakan antar pemain.
- **Jalan masih lurus.** Tikungan belum dibuat. Ini belum sesuai rencana penuh Tahap 5 dan menjadi pekerjaan lanjutan.
- Lingkungan menggunakan objek sederhana yang diulang tiap 480 m.
- Jembatan berupa dek datar di atas air dengan tiang dan balok. Ini pendekatan visual, bukan rekayasa jembatan sungguhan.
- Tabrakan merusak mobil dan menurunkan tenaga, tetapi bodi mobil belum menampilkan penyok. Suara tabrakan menyusul di Tahap 9.
- Belum ada suara atau akun online. Multiplayer hanya LAN.
- Police Chase adalah simulasi fiksi di dalam game.

Lihat PROJECT-STATE.md untuk status lengkap dan pekerjaan berikutnya.
