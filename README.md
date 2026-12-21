# Aplikasi Perangkat Guru (PWA) — Versi 6 (Multi-Guru Firebase)

Dikembangkan oleh **Wahyudin Anzatullah, S.Pd**.

## Fitur Utama & Pembaruan Versi 6
- **Ramah Pengguna & Responsif (HP & Laptop)**:
  - **Bottom Navigation Bar** khusus di HP agar guru mudah berpindah menu dengan satu jempol.
  - **Kartu Akses Cepat (Quick Access)** di Dashboard sehingga guru langsung paham fungsi aplikasi sejak pertama kali membuka.
  - **Sidebar rapi** untuk tampilan Laptop / Desktop.
- **Sinkronisasi Cloud & Offline Ready**:
  - Data utama tersimpan aman di **Firebase Cloud Firestore** (`users/{uid}/perangkat/data`).
  - Cache lokal otomatis di `localStorage` (`perangkat_guru_data_{uid}`) mendukung pembacaan data versi lama (`v3`/`v4`/`v5`).
- **Manajemen Lengkap**:
  - Data Master (Kelas, Tujuan Pembelajaran / TP & KKTP, Siswa).
  - Absensi Siswa harian.
  - Jurnal Harian Kelas (tambah, edit, hapus).
  - Nilai & Kuis (otomatis hitung rata-rata & status Lulus/Remedial).
  - Profil Sekolah & Upload Logo.
  - Import & Export Excel (`.xlsx`) menggunakan SheetJS.

## Struktur Paket
- `index.html` — Struktur utama halaman & antarmuka aplikasi.
- `style.css` — Desain responsif (Desktop & Mobile Bottom Navigation).
- `script.js` — Logika aplikasi, CRUD, sinkronisasi Firebase, dan Excel.
- `firebase-config.js` — Konfigurasi proyek Firebase.
- `sw.js` — Service Worker untuk dukungan offline & caching PWA.
- `manifest.webmanifest` — Manifest agar aplikasi bisa di-install di HP/Laptop.
- `assets/` — Ikon aplikasi (`icon-192.svg` dan `icon-512.svg`).
