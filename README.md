# Aplikasi Perangkat Guru (PWA) — Versi 9

Dikembangkan oleh **Wahyudin Anzatullah, S.Pd**.

## Pembaruan Versi 9
- **Perbaikan Tampilan Menu Jurnal di HP**: Mencegah elemen form, dropdown, dan tabel melebar keluar layar HP (`overflow-x: hidden`, `width: 100%`, `min-width: 0`, dan scroll internal khusus pada tabel riwayat jurnal).
- **Tombol Reset Password di Halaman Login**: Guru yang lupa password dapat langsung menekan **Lupa Password? Kirim Link Reset** untuk menerima tautan reset dari Firebase Auth tanpa kehilangan data.
- **Fitur Ganti Email & Password di Tab Profil & Administrasi**: Guru dapat mengubah email login, mengganti password langsung, atau mengirim tautan reset password dengan konfirmasi — **seluruh data tetap utuh** karena terikat pada UID akun Firebase.
- **Banner & Tombol Install Khusus HP**: Muncul otomatis di browser HP dan otomatis menghilang setelah aplikasi terinstall (`display-mode: standalone`, `navigator.standalone`, dan event `appinstalled`).
- **Cache PWA**: Diperbarui ke `perangkat-guru-cache-v9`.
