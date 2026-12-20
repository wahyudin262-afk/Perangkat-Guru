# Aplikasi Perangkat Guru (PWA) — Versi 4 (CRUD Data Master & Multi-Guru Firebase)

Aplikasi web progresif (**PWA**) yang sudah terhubung dengan **Firebase Authentication** dan **Cloud Firestore** (`perangkat-guru-fb1d6`), kini dilengkapi menu lengkap **Input, Edit, dan Hapus (CRUD)** untuk **Kelas**, **TP & KKTP**, **Siswa**, serta **Jurnal Harian**.

## Pembaruan Versi 4
- **Menu Baru: 🗂️ Data Master (Kelas, TP, Siswa)**:
  - **Kelola Kelas**: Tambah, Edit, dan Hapus kelas (Nama Kelas, Fase, Mapel, Wali Kelas).
  - **Kelola TP & KKTP**: Tambah, Edit, dan Hapus Tujuan Pembelajaran beserta nilai KKTP.
  - **Kelola Siswa**: Tambah, Edit, dan Hapus siswa (NIS, Nama, L/P, Kelas) lengkap dengan filter per kelas.
- **Edit & Hapus Jurnal Harian** langsung dari tabel riwayat.
- **Filter Kelas** di menu **Absensi Siswa** dan **Nilai & Kuis (TP/KKTP)**.
- **Relasi Otomatis**: Mengubah nama kelas, kode TP, atau NIS siswa otomatis memperbarui data terkait di absensi, jurnal, dan nilai.
- **Export/Import Excel (`.xlsx`)**: Kini menyertakan sheet `Kelas`.
