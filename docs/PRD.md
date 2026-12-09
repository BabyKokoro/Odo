# PRD Odo

**Status** — Kebutuhan produk hingga versi 0.1.4. Cakupan versi 0.2.0 sudah disetujui.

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
| 0.2.0 | Sinkronisasi HP dan laptop lewat QR, pemulihan data, Zona Bahaya, nomor versi, navigasi yang tetap terlihat saat digulir, dan tombol Batal pada pengaturan interval. |
| 0.3.0 | Rekap bulanan per motor, mulai dari jarak tempuh, pengeluaran bensin, konsumsi, dan riwayat servis. |

Cadangan dan pemulihan lewat file tetap menjadi kandidat untuk dibahas sesuai kebutuhan.

## Kriteria penerimaan versi 0.1.4

- Detail motor bisa dibuka dari kartu motor aktif dan dibaca saat offline. Beranda memakai bulatan hijau untuk online dan abu-abu untuk offline. Pengaturan menampilkan **Bisa dipakai tanpa internet** setelah cache siap.
- Interval katalog mengikuti model dan varian. Interval yang dipilih atau diubah pengguna mendapat prioritas. Pengguna dapat melihat dan mengonfirmasi angka rekomendasi yang bersumber dari kisaran Yamaha.
- Setiap kartu servis menunjukkan interval bawaan otomatis atau pilihan pengguna. Kartu penggantian V-belt memakai 25.000 km atau 24 bulan sebagai bawaan. Pengguna bisa mengubah atau memulihkan interval di kemudian hari.
- Odometer 21.500 km menempatkan motor di 50% pada jadwal dari 20.000 ke 23.000 km. Jadwal tetap jatuh tempo jika tanggal batas tercapai lebih dahulu. Jadwal yang hanya memiliki patokan tanggal menampilkan progres waktu.
- PWA di Chrome Android menangani Back dari layar selain Beranda dengan kembali ke Beranda. Back pertama di Beranda menampilkan pesan. Back berikutnya dalam dua detik diserahkan ke Android.

## Kebutuhan versi 0.2.0

**Tujuan.** Satu pengguna bisa bergantian mencatat di HP Android dan laptop, tetap bisa mencatat offline, dan membawa catatan yang sudah tersinkron saat ganti perangkat.

| Bagian | Kebutuhan pengguna |
| --- | --- |
| Sambungkan perangkat | Dari Pengaturan, pengguna bisa menampilkan QR sekali pakai di laptop, memindainya di HP, dan mengonfirmasi perangkat yang akan disambungkan. Odo menjelaskan data apa yang akan disimpan untuk sinkronisasi sebelum mengaktifkannya. Pengguna bisa tetap memakai mode lokal tanpa membuat akun. |
| Sinkronisasi | Sinkronkan nama panggilan, daftar motor, kilometer, bensin, riwayat dan patokan servis, serta interval pilihan. Izin notifikasi dan pilihan bahasa berlaku per perangkat. Tampilkan status sinkron terpisah dari bulatan online. |
| Pemulihan | Perangkat yang masih terhubung bisa menyetujui sambungan ke perangkat baru. Jika semua perangkat hilang, pengguna bisa memulihkan catatan yang sudah tersinkron dengan kode pemulihan yang sebelumnya disimpan. |
| Zona Bahaya | Di bagian bawah Pengaturan, sediakan **Hapus data di perangkat ini** dan **Hapus data dari semua perangkat**. Tampilkan dampak tindakan yang dipilih. Konfirmasi baru aktif setelah pengguna mengetik **HAPUS**. Pengguna bisa membatalkan dari dialog. |
| Nomor versi dan navigasi | Tampilkan nomor versi yang sedang berjalan di kaki panel kiri laptop dan di bawah nama Odo pada header HP. Panel kiri laptop dan header HP tetap terlihat saat konten utama digulir. Logo dan indikator koneksi tetap terlihat pada header HP. |
| Atur interval | Tampilkan **Batal** di sebelah **Simpan interval**. Batal menutup formulir dan membuang perubahan yang belum disimpan. Jadwal yang sudah aktif tetap berlaku. |

### Aturan data dan batasan

- Catatan yang ada sejak versi 0.1.4 tetap bisa dibaca setelah pembaruan. Odo mulai mengunggah catatan ketika pengguna mengaktifkan sinkronisasi.
- Untuk sambungan awal, satu perangkat menjadi sumber riwayat dan perangkat kedua bergabung dari kondisi kosong. Jika perangkat kedua punya riwayat tersendiri, Odo menjelaskan situasinya dan menahan penyambungan. Ini menjaga kedua riwayat saat pengguna menentukan data yang ingin dipakai.
- Catatan offline tetap tersimpan di perangkat dan dikirim saat Odo kembali aktif dengan internet. Status **Tersinkron** muncul setelah layanan menerima catatan. Saat ada kendala pada catatan tertentu, Odo menunjukkan bahwa catatan itu masih tersimpan lokal dan belum bisa tersinkron.
- **Hapus data di perangkat ini** membersihkan catatan lokal dan memutus sambungan perangkat itu. Catatan yang belum tersinkron hilang. Catatan yang sudah tersinkron tetap bisa dipulihkan.
- **Hapus data dari semua perangkat** membutuhkan internet. Odo menyatakan penghapusan berhasil setelah layanan mengonfirmasi bahwa salinan sinkron sudah dihapus dan akses lama dicabut. Perangkat yang offline masih bisa memiliki salinan sampai Odo dibuka lagi dengan internet. Saat itu Odo menghapus salinan dan antrean lama sebelum sinkronisasi dapat berjalan.
- Sinkronisasi 0.2.0 untuk satu pengguna di beberapa perangkat. Berbagi akses dengan pasangan, penggabungan dua riwayat lokal, koreksi catatan lama, biaya per kilometer, serta cadangan lewat file menjadi bahasan versi berikutnya.

### Kriteria penerimaan versi 0.2.0

1. Riwayat motor di HP muncul di laptop setelah sambungan disetujui. Catatan baru dari laptop muncul di HP. Jika QR kedaluwarsa atau sudah dipakai, pengguna bisa meminta QR baru.
2. Saat HP offline, catatan baru tetap dapat dibuka. Saat Odo online kembali, catatan muncul satu kali di laptop walau sinkronisasi perlu diulang. Ringkasan kilometer, konsumsi, dan jadwal servis memakai catatan yang sama setelah sinkron.
3. HP baru bisa memulihkan riwayat yang sudah tersinkron dengan persetujuan perangkat lama atau kode pemulihan. Catatan yang masih tersimpan lokal di HP yang hilang tidak ikut dipulihkan.
4. Kedua pilihan penghapusan menampilkan dampak yang sesuai dan menunggu kata **HAPUS**. Batal menutup dialog dan menjaga data. Hapus lokal mempertahankan salinan sinkron dan riwayat di perangkat lain. Jika layanan belum mengonfirmasi hapus semua, Odo belum menampilkan status berhasil.
5. Setelah hapus semua berhasil, kode pemulihan lama tidak membuka data. Saat perangkat offline membuka Odo dengan internet lagi, salinan dan perubahan lokal lama dibersihkan. Riwayat lama tidak muncul kembali di perangkat lain.
6. Pada ukuran HP dan laptop, versi yang sedang berjalan tetap terlihat saat pengguna menggulir halaman Servis. Membuka kembali formulir interval setelah menekan **Batal** menampilkan nilai sebelum diedit.
7. Label sinkronisasi, kedua pilihan penghapusan, pesan dampak, dan tombol Batal tersedia dalam Bahasa Indonesia dan Inggris. Bahasa awal tetap Indonesia.

[Diagram sistem dan pengguna versi 0.2.0](ALUR.md#alur-versi-020).

Lihat [alur sistem dan pengguna](ALUR.md), [spesifikasi teknis](SPEC.md), [model data](ERD.md), [rujukan servis Aerox](SERVIS-AEROX.md), dan [draf desain](DESIGN.md).
