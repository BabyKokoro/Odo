# Riwayat versi Odo

## 0.2.0

- Sambungkan HP dan laptop lewat QR atau kode sambungan. Catat saat offline lalu kirim perubahan saat Odo kembali aktif dengan internet.
- Pulihkan catatan yang sudah tersinkron dengan menyambungkan perangkat baru atau menggunakan kode pemulihan yang disimpan.
- Tambahkan dua pilihan **Hapus data** dalam **Zona Bahaya**, dengan penjelasan dampak dan konfirmasi **HAPUS**.
- Tampilkan versi di kaki panel kiri laptop dan di kepala layar HP. Kedua bagian tetap terlihat ketika konten digulir.
- Tambahkan tombol **Batal** pada formulir interval servis.
- Terapkan migrasi D1 `0002_sync.sql` pada database Worker sebelum deployment produksi.

## 0.1.4

- Tampilkan nama **Odo**, bulatan koneksi di header, dan status penggunaan offline di Pengaturan.
- Buka Detail motor dari Beranda, dengan spesifikasi offline Aerox Connected Standard dan ABS.
- Isi interval servis dari buku pemilik Yamaha Indonesia. Simpan rekomendasi yang dikonfirmasi serta interval manual per motor.
- Tampilkan interval otomatis pada kartu servis dan buka editornya di kartu yang dipilih. Penggantian V-belt memakai 25.000 km atau 24 bulan. Pengguna bisa menyesuaikan atau memulihkan jadwal bawaan.
- Tampilkan progres servis dan sisa kilometer atau hari. Motor kecil berpindah ketika progres berubah.
- Arahkan Back ke Beranda dan tampilkan pesan Back dua kali pada PWA Chrome Android yang mendukung CloseWatcher.

## 0.1.3

- Perbaiki pengiriman Web Push di runtime Cloudflare Workers. Respons pengalihan dicatat sebagai kegagalan pengiriman.

## 0.1.2

- Kirim pengingat dengan enkripsi `aes128gcm` dan autentikasi VAPID standar.
- Catat status kegagalan pengiriman dan nomor percobaan di log Worker tanpa menyertakan data langganan atau kunci.

## 0.1.1

- Perbaiki `ERR_FAILED` saat membuka ulang Odo yang dipasang dari Cloudflare. Halaman utama dilayani dari alamat `/` agar browser bisa membukanya setelah pemasangan dan saat offline.
- Uji pembukaan ulang di browser Android dan laptop dengan pengalihan alamat yang sama seperti Cloudflare.

## 0.1.0

- PWA Odo dengan logo 3D, ilustrasi Aerox, dua bahasa, pemasangan melalui browser, dan pencatatan offline tanpa akun.
- Profil lokal dan beberapa motor. Pencatatan angka odometer total menghitung selisih dari catatan sebelumnya.
- Riwayat bensin dengan masukan rupiah atau liter serta rekap konsumsi L/km dan km/L per periode penuh ke penuh yang tervalidasi.
- Servis dihitung otomatis setelah ada patokan dan setiap odometer disimpan. Untuk motor lama, patokannya adalah servis pertama yang diketahui per pekerjaan. Untuk motor baru, patokan dapat dimulai dari tanggal dan odometer awal.
- Pekerjaan servis dapat dikonfirmasi satu per satu atau bersama. Interval setiap pekerjaan dapat diisi sesuai buku servis unit.
- Worker dan D1 untuk antrean serta pengiriman Web Push. Perlu konfigurasi Cloudflare dan verifikasi dengan Chrome Android setelah deployment.
