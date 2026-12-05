# APEX PURSUIT — Audit & Repair Report (Stage 10B)

Tanggal pemeriksaan: 2026-12-05  
Versi patch: 0.11.1

## Perbaikan yang diterapkan

### Multiplayer server
- Memperbaiki kebocoran penghitung koneksi: setiap socket sekarang mengurangi jumlah koneksi tepat satu kali saat berakhir/ditutup/error.
- Membatasi ukuran buffer masuk agar frame parsial tidak dapat menumpuk tanpa batas.
- Memvalidasi bit RSV, opcode, fragmentasi, panjang control frame, panjang frame non-kanonis, dan payload close yang tidak valid.
- Memperketat handshake WebSocket: GET, Upgrade, versi 13, dan kunci Base64 16-byte yang kanonis.
- Memvalidasi rentang heading pemain, selain posisi X/Z.
- Memutus koneksi klien lambat jika antrean data keluar melewati 256 KiB.

### Validasi klien dan progres
- Pesan server yang diterima klien kini memeriksa nama, ID mobil, warna, posisi, heading, room, jumlah pemain, dan panjang pesan error.
- `encodeHello` memakai fallback aman untuk ID mobil dan warna yang tidak valid.
- Save lokal menolak warna di luar RGB 24-bit, membatasi uang/XP, dan menolak waktu rekor yang tidak masuk akal.
- Pengaturan sensitivitas mengabaikan nilai `NaN`/tak hingga dan kembali ke nilai default.

### Kontrol sentuh dan PWA
- Tombol sentuh memakai pointer capture dan melacak pointer per tombol; multi-touch tidak saling melepas input.
- Input sentuh dan keyboard dibersihkan saat jendela kehilangan fokus.
- Service worker memakai cache v2, hanya menghapus cache lama milik APEX PURSUIT, dan tidak menyimpan file unduhan APK ke cache offline.

### Identitas/build
- Versi patch dinaikkan ke 0.11.1.
- Mengganti subtitle placeholder Tahap 9.
- Mengganti application ID Capacitor contoh menjadi `com.apexpursuit.racing`.

## Pengujian yang berhasil

- `node --check server/server.mjs`
- `node --check public/sw.js`
- TypeScript syntax transpilation: 23 file sumber lolos tanpa diagnostic sintaks.
- 64 koneksi WebSocket diterima, ditutup, lalu 64 koneksi baru diterima kembali (memastikan slot koneksi dilepas).
- Alur WebSocket nyata: hello, welcome, join room, relay state, dan pembersihan room setelah disconnect.
- Pemeriksaan HTML statis: 84 ID, tidak ada ID duplikat, dan 48 referensi literal `el()` ditemukan di HTML.

## Belum dapat diverifikasi

- `npm install` gagal karena DNS/jaringan ke `registry.npmjs.org` tidak tersedia (`EAI_AGAIN`). `tsc --noEmit` dijalankan, tetapi terhenti karena paket `three` dan deklarasi tipenya belum terpasang. Karena itu pemeriksaan tipe penuh dan build Vite belum dapat diverifikasi.
- Browser visual, FPS, suara nyata, sentuhan di Android, PWA offline, dan APK belum diuji pada perangkat.
- Multiplayer masih LAN tanpa autentikasi, enkripsi, atau anti-cheat. Jangan buka server ini langsung ke internet publik.
- Jalan masih lurus; tikungan belum dibuat. PWA bukan APK.

## Batas klaim

Audit ini memperbaiki masalah yang dapat dibuktikan dari source dan menjalankan pengujian server yang tersedia. Ini bukan sertifikasi keamanan, bukan bukti bebas bug, dan bukan konfirmasi bahwa game sudah siap rilis/Play Store.
