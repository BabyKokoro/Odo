# PRD Odo

**Status** — Kebutuhan produk hingga versi 0.1.4.

## Tujuan dan pengguna

Aplikasi web yang bisa dipasang di HP dan dipakai offline setelah persiapan awal. Aplikasi membantu satu pengguna mencatat beberapa motor di satu perangkat, melihat jarak dan konsumsi bensin tiap motor, serta mengetahui kapan tiap komponen perlu diservis.

Pengguna pertama adalah pemilik proyek. Katalog awal mencakup Yamaha All New Aerox 155 Connected dan Connected ABS 2023. Pengguna memilih varian untuk motor yang dicatat. Penggunaan bersama pasangan dipertimbangkan untuk versi berikutnya.

## Cakupan versi pertama

| Bagian | Kebutuhan pengguna |
| --- | --- |
| Pembukaan dan profil | Saat memuat, tampilkan logo, nama aplikasi, dan bar pemuatan. Saat pertama dibuka, minta nama panggilan saja. Bahasa awal Indonesia dan dapat diubah ke Inggris. |
| Motor dan spesifikasi | Pengguna bisa menambah, memilih, dan berpindah di antara motor yang tersimpan. Saat menambah motor, tampilkan gambar, spesifikasi, dan kapasitas tangki sesuai model yang dipilih, lalu minta odometer awal. Tentukan motor baru atau lama. Setiap motor punya catatan sendiri. |
| Beranda | Tampilkan motor aktif, jarak sejak catatan terakhir, servis terdekat, dan estimasi sisa jarak saat datanya cukup. Sediakan tombol **Catat KM** langsung dari beranda. |
| Odometer | Catat tanggal dan angka total odometer. Hitung jarak dari selisih dua catatan berurutan. Pencatatan harian bersifat opsional, dan pengguna bisa memasukkan catatan yang terlewat dengan tanggal dan angka yang diketahui. |
| Pengisian bensin | Pilih jenis bensin dengan harga per liter yang sudah tersedia. Catat tanggal, odometer, nominal rupiah atau jumlah liter, serta isi penuh atau sebagian. Hitung rupiah atau liter yang belum diisi. Harga per liter bisa dikoreksi saat mencatat dan harga yang dipakai tersimpan di transaksi. Odometer dari pengisian ikut masuk ke riwayat motor. |
| Konsumsi dan sisa jarak | Riwayat menampilkan setiap pengisian dan hasil konsumsi setiap kali periode penuh ke penuh selesai. Ringkasan periode berisi jarak, total liter yang terpakai, dan konsumsi dalam L/km serta km/L. Estimasi sisa jarak tampil saat datanya cukup. |
| Servis per komponen | Buat jadwal otomatis dari katalog per model. Gunakan panduan Yamaha sesuai varian untuk menentukan pekerjaan, ambang kilometer dan waktu yang tersedia, atau penggantian berdasarkan kondisi. Motor baru dapat memulai jadwal dari tanggal dan odometer awal. Motor lama memulai jadwal per pekerjaan setelah pengguna memasukkan servis pertama yang diketahui. |
| Pengingat | Setelah odometer disimpan, periksa semua jadwal motor itu dan langsung tampilkan pesan seperti **Waktunya ganti oli mesin!** jika ada pekerjaan jatuh tempo. Cek tanggal juga saat membuka aplikasi. Kirim Web Push jika pengguna memberi izin dan layanan sudah menerima jadwal. Android menjadi perangkat uji utama. Setelah pekerjaan dilakukan, tombol **Sudah dikerjakan** mengisi tanggal hari ini dan odometer terakhir sebagai saran yang bisa dikoreksi. |
| Offline | Setelah aplikasi dan katalog awal diunduh, pengguna bisa memilih motor, memasukkan catatan, dan melihat ringkasan tanpa internet. Catatan utama tersimpan di perangkat. |

## Aturan dan batasan

- Jarak mengikuti urutan waktu catatan. Jika ada hari yang terlewat, label jarak menunjukkan selisih sejak catatan sebelumnya. Catatan susulan memperbarui selisih yang terpengaruh.
- Pengisian penuh pertama memberi titik awal. Pengisian sebagian masuk ke periode berjalan. Saat tangki kembali penuh, aplikasi membuat rekap konsumsi untuk rentang tersebut. Pengisian penuh terawal dan isi sebagian belum punya angka konsumsi tersendiri. Estimasi sisa jarak bergantung pada kelengkapan catatan.
- Bila pekerjaan punya ambang kilometer dan waktu, jadwal jatuh tempo saat salah satu ambang tercapai atau terlewati. Jika riwayat hanya cukup untuk satu ambang, gunakan ambang itu. Odometer awal motor lama dipakai untuk pencatatan jarak. Patokan servis motor lama berasal dari catatan servis pertama yang diketahui untuk pekerjaan itu.
- Versi pertama berfokus pada motor dan satu pengguna. Rencana awal memakai penyimpanan di perangkat tanpa login. Catatan di dua perangkat berdiri sendiri.

## Kriteria penerimaan

- Pengguna menyelesaikan pembukaan pertama dengan nama panggilan dan satu motor, lalu bisa menambah motor lain. Setelah berpindah motor atau membuka ulang aplikasi, catatan setiap motor tetap terpisah.
- Catatan odometer 12.000 km, disusul 12.075 km tiga hari kemudian, menampilkan 75 km sejak catatan sebelumnya. Catatan 12.040 km yang ditambahkan pada hari di antaranya membagi jarak menjadi 40 km dan 35 km.
- Dengan harga contoh Rp10.000 per liter, input Rp20.000 menghasilkan 2 liter dan input 2 liter menghasilkan Rp20.000. Perubahan harga untuk transaksi baru tidak mengubah transaksi sebelumnya.
- Jarak 200 km dengan isi sebagian 2 liter dan pengisian penutup 3 liter menghasilkan rekap **5 L · 0,025 L/km · 40 km/L** pada pengisian penuh penutup. Riwayat tetap menampilkan seluruh transaksi. Periode penuh berikutnya mendapat rekap tersendiri.
- Dengan servis pertama tercatat pada 20.000 km dan interval contoh 3.000 km atau tiga bulan, aplikasi otomatis menampilkan **Waktunya ganti oli mesin!** saat pengguna menyimpan 23.000 km atau lebih jika tanggal belum tercapai. Jika tiga bulan tercapai dulu, peringatan muncul walau odometer masih di bawah 23.000 km. Pekerjaan tetap jatuh tempo sampai dikonfirmasi selesai. Konfirmasi hanya memperbarui pekerjaan yang dipilih.
- Motor lama dengan odometer awal 20.000 km berstatus **Riwayat belum diketahui** untuk pekerjaan yang berinterval namun belum punya patokan. Saat pekerjaan pertama dicatat, aplikasi menghitung jadwalnya sendiri. Motor baru dapat memakai catatan awal sebagai patokan bila ada interval. Pekerjaan yang diganti sesuai kondisi tetap menampilkan tindakan pemeriksaan.
- Setelah persiapan awal, pengguna bisa membuka aplikasi offline, mencatat odometer, bensin, dan servis, lalu melihat hasilnya setelah aplikasi dibuka kembali. Pengguna bisa beralih bahasa Indonesia dan Inggris.
- Setelah izin diberikan dan jadwal diterima layanan, pengingat yang jatuh tempo diterima saat PWA ditutup di Android yang terhubung ke internet. Saat izin ditolak atau perangkat offline, jadwal servis tetap dapat dilihat di aplikasi. Perubahan yang dibuat offline dikirim setelah aplikasi aktif dan terhubung kembali.

## Di luar cakupan versi pertama

- Mobil dan kendaraan lain.
- Akun dan pemakaian bersama pasangan.
- Pembacaan odometer atau level bensin langsung dari motor.

## Rencana versi

| Versi | Cakupan |
| --- | --- |
| 0.1.0 | Pencatatan offline, pemeriksaan jadwal servis otomatis, rekap konsumsi per periode pengisian, dan Web Push untuk Android. |
| 0.1.4 | Detail motor offline, katalog interval Yamaha Indonesia, bar progres servis, status koneksi, nama Odo, serta perilaku Back pada PWA Android. |
| 0.2.0 | Sambungkan HP dan laptop lewat QR, pakai catatan yang sama secara bergantian, dan pulihkan catatan saat ganti HP atau data lokal terhapus. Catatan offline perlu tersinkron sebelum bisa dipulihkan dari perangkat lain. |
| 0.3.0 | Rekap bulanan per motor, mulai dari jarak tempuh, pengeluaran bensin, konsumsi, dan riwayat servis. |

Cadangan dan pemulihan lewat file tetap menjadi kandidat untuk dibahas sesuai kebutuhan.

## Kriteria penerimaan versi 0.1.4

- Detail motor bisa dibuka dari kartu motor aktif dan dibaca saat offline. Beranda memakai bulatan hijau untuk online dan abu-abu untuk offline. Pengaturan menampilkan **Bisa dipakai tanpa internet** setelah cache siap.
- Interval katalog mengikuti model dan varian. Interval yang dipilih atau diubah pengguna mendapat prioritas. Pengguna dapat melihat dan mengonfirmasi angka rekomendasi yang bersumber dari kisaran Yamaha.
- Setiap kartu servis menunjukkan interval bawaan otomatis atau pilihan pengguna. Kartu penggantian V-belt memakai 25.000 km atau 24 bulan sebagai bawaan. Pengguna bisa mengubah atau memulihkan interval di kemudian hari.
- Odometer 21.500 km menempatkan motor di 50% pada jadwal dari 20.000 ke 23.000 km. Jadwal tetap jatuh tempo jika tanggal batas tercapai lebih dahulu. Jadwal yang hanya memiliki patokan tanggal menampilkan progres waktu.
- PWA di Chrome Android menangani Back dari layar selain Beranda dengan kembali ke Beranda. Back pertama di Beranda menampilkan pesan. Back berikutnya dalam dua detik diserahkan ke Android.

Lihat [alur sistem dan pengguna](ALUR.md), [spesifikasi teknis](SPEC.md), [model data](ERD.md), [rujukan servis Aerox](SERVIS-AEROX.md), dan [draf desain](DESIGN.md).
