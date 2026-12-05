# APEX PURSUIT — Curved & Hilly Route Patch

Patch ini menambahkan jalur visual yang berbelok dan naik-turun sambil mempertahankan koordinat fisika/AI lokal yang sudah digunakan Stage 10B. Jalan dibuat dari segmen lebih pendek agar perubahan arah/elevasi terlihat lebih halus. Posisi visual mobil, kamera, dan garis start/finish mengikuti jalur.

## Instalasi di Termux
1. Hentikan Vite dengan Ctrl+C.
2. Cadangkan folder `src` terlebih dahulu:
   `cp -r src src-backup-before-route`
3. Ekstrak ZIP patch ke folder proyek:
   `unzip -o ~/storage/downloads/APEX-PURSUIT-CURVED-HILLS-PATCH.zip -d .`
4. Jalankan pemeriksaan:
   `npm run build`
5. Jika build berhasil:
   `npm run dev -- --host 0.0.0.0`

Jika ada error build, jangan hapus backup; kirim seluruh pesan error.

Catatan: patch ini mengubah lintasan visual menjadi rute berkelok dan bergelombang. Ini belum mengubah proyek menjadi game AAA 2 GB atau menambahkan paket aset fotorealistis besar. Kualitas seperti game besar memerlukan aset 3D, tekstur, audio, animasi, optimasi, dan pengujian bertahap.
