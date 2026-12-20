# Aplikasi Perangkat Guru (PWA) — Versi 5 (Multi-Guru Firebase)

Dikembangkan oleh **Wahyudin Anzatullah, S.Pd**.

## Pembaruan Versi 5
- **Contoh Profil & Administrasi**: Tempat penetapan kota diubah menjadi **Kota Baubau**, mata pelajaran default menjadi **Informatika**.
- **Catatan Pembuat & Hak Cipta**: Ditambahkan di halaman login dan bagian bawah (footer) aplikasi atas nama **Wahyudin Anzatullah, S.Pd** beserta peringatan agar tidak mengkopi/menyalin hasil karya tanpa izin.
- **Data Tetap Aman Saat Update File (`index.html`, `style.css`, `script.js`, dll.)**:
  - Data utama tersimpan di **Firebase Cloud Firestore** (`users/{uid}/perangkat/data`).
  - Kunci cache `localStorage` dibuat tetap (`perangkat_guru_data_{uid}`) dan mendukung pembacaan data versi lama (`v3`/`v4`) agar data lokal tidak tereset saat pembaruan aplikasi.
