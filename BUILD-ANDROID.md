# Membuat APK Android (Tahap 10) — panduan, belum dijalankan

**Status: belum dibuat.** Lingkungan tempat proyek ini disiapkan tidak punya akses instalasi paket (npm install diblokir) dan tidak punya Android SDK. Jadi APK **belum pernah dibuat dan belum diuji**. Panduan ini disusun dari konfigurasi proyek, dan langkah-langkahnya harus dijalankan di komputer Anda sendiri.

Catatan penting: **PWA bukan APK.** Membuka game di browser atau memasang PWA ke layar utama tidak sama dengan file APK.

## Yang perlu disiapkan

- Node.js 18 atau lebih baru
- Android Studio (berisi Android SDK dan JDK)
- Koneksi internet untuk mengunduh paket

## Langkah

1. **Pasang dependensi game** (di folder proyek):
   ```bash
   npm install
   ```
2. **Pasang Capacitor** (wrapper Android):
   ```bash
   npm install @capacitor/core
   npm install -D @capacitor/cli
   npm install @capacitor/android
   ```
3. **Ganti `appId`** di `capacitor.config.json` dengan ID milik Anda sendiri (format `com.nama-anda.apexpursuit`). ID contoh di file ini hanya placeholder.
4. **Build web dan buat folder Android** (ID aplikasi awal sudah diatur ke `com.apexpursuit.racing`; ubah hanya jika ingin ID paket lain):
   ```bash
   npm run build
   npx cap add android
   npx cap sync android
   ```
5. **Buka di Android Studio**:
   ```bash
   npx cap open android
   ```
   Tunggu Gradle selesai sinkron. Lalu pilih **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
6. APK hasilnya ada di `android/app/build/outputs/apk/debug/`. Ini APK debug, cocok untuk uji coba sendiri. Untuk Google Play diperlukan APK atau AAB yang ditandatangani dengan kunci rilis. Kunci itu **jangan** dimasukkan ke source code.

## Multiplayer di APK

- Server multipemain (`npm run server`) tetap berjalan di komputer. Di aplikasi, alamat server diisi dengan `ws://IP_KOMPUTER:8787`.
- Android bisa memblokir koneksi `ws://` (tanpa enkripsi) pada beberapa versi. Jika itu terjadi, perlu konfigurasi tambahan yang **belum diuji** di proyek ini.
- Server belum di-hosting di internet. Untuk pemain di luar jaringan lokal, diperlukan hosting yang mungkin berbayar. Itu perlu persetujuan Anda.

## Yang belum diuji

- Build Gradle dan APK.
- Berjalan di perangkat Android sungguhan.
- Izin, ikon, dan nama aplikasi di perangkat.
- Multiplayer dari dalam APK.
