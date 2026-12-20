# Aplikasi Perangkat Guru (PWA) — Versi 3 (Multi-Guru Firebase)

Aplikasi web progresif (**PWA**) yang sudah terhubung dengan **Firebase Authentication** dan **Cloud Firestore** (`perangkat-guru-fb1d6`), sehingga dapat digunakan bersama oleh banyak guru dalam satu sekolah dengan akun login masing-masing.

## Fitur Utama
- **Login & Daftar Guru Baru** (Firebase Authentication Email/Password).
- **Cloud Firestore Sinkronisasi Real-Time** per akun guru (`users/{uid}/perangkat/data`).
- **Profil Sekolah & Administrasi**: Upload Logo Sekolah, Nama Sekolah, NPSN, Alamat, Guru & NIP, Kepala Sekolah & NIP, Mapel, Kelas/Fase, Semester, Tahun Ajaran, Kota & Tanggal Tanda Tangan.
- **Absensi Siswa**, **Jurnal Harian Kelas**, serta **Nilai & Kuis (TP/KKTP)** otomatis Lulus/Remedial.
- **Import & Export Excel (`.xlsx`)** multi-sheet (`Identitas`, `Siswa`, `TP`, `Absensi`, `Jurnal`, `Nilai`).
- **Siap Deploy ke GitHub Pages**.

## Struktur File
```text
perangkat-guru-pwa-v3/
├── index.html
├── style.css
├── firebase-config.js
├── script.js
├── manifest.webmanifest
├── sw.js
├── README.md
└── assets/
    ├── icon-192.svg
    └── icon-512.svg
```
