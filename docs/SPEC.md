# Spesifikasi teknis PWA pencatatan motor

**Status** — Dasar teknis versi 0.1.0 dengan Android sebagai perangkat uji utama. [Kebutuhan produk](PRD.md) · [Alur](ALUR.md) · [Model data](ERD.md)

## Arsitektur dan struktur kode

- Antarmuka memakai HTML, CSS, dan TypeScript tanpa framework UI. Vite menyiapkan aset untuk pengembangan dan hosting. Cloudflare Workers menyajikan aset dan menangani pengiriman Web Push melalui pekerjaan terjadwal.
- Manifest PWA menentukan ikon, nama, dan titik masuk. Service worker di perangkat menyimpan layar, terjemahan Indonesia dan Inggris, ikon, serta katalog dan gambar awal ke Cache Storage. Pertama kali perlu internet untuk menyiapkan semuanya. Aplikasi menampilkan progres saat memuat dan menandai kesiapan offline setelah unduhan berhasil.
- Service worker menyimpan halaman utama dengan alamat `/`. Cloudflare mengalihkan `/index.html` ke alamat itu, sehingga memakai hasil pengalihan yang tersimpan untuk navigasi bisa memicu `ERR_FAILED` pada Chrome. Pembaruan mengganti cache aset berdasarkan versi build. Data pengguna tetap tersedia di IndexedDB.
- IndexedDB menjadi penyimpanan utama untuk profil, preferensi, motor, odometer, bensin, dan servis. Catatan dan perhitungan tetap tersedia tanpa login dan tanpa koneksi setelah persiapan awal. Menghapus data situs dapat menghapus catatan lokal.
- Cloudflare D1 diusulkan untuk menyimpan langganan dan jadwal notifikasi. Nama panggilan, catatan pemakaian, dan riwayat servis tersimpan di perangkat. Penyambungan QR, berbagi catatan, dan pemulihan data antarperangkat menyusul setelah pencatatan dasar siap.

| Lokasi yang diusulkan | Tanggung jawab |
| --- | --- |
| `src/ui.ts` | Layar pembukaan, profil, katalog dan pemilih motor, beranda, formulir, riwayat, dan pengaturan. |
| `src/domain.ts` | Validasi data, hitung jarak, konversi bensin, estimasi sisa jarak, dan jadwal servis. Perhitungannya bisa diuji tanpa browser. |
| `src/store.ts` dan `src/push.ts` | Transaksi IndexedDB, migrasi data lokal, dan persiapan pembaruan jadwal notifikasi. |
| `src/catalog.ts` dan teks berbahasa Indonesia/Inggris di `src/ui.ts` | Katalog bersumber, harga awal yang dapat diperbarui, dan teks antarmuka dua bahasa. |
| `scripts/service-worker.js` dan `scripts/precache.mjs` | Penyimpanan aset offline, pembaruan cache, penerimaan push, dan pembukaan layar servis dari notifikasi. |
| `worker/` | Endpoint pendaftaran dan pembaruan jadwal, akses D1, dan pengiriman terjadwal. |

## Odometer, bensin, dan servis

### Odometer

Odometer adalah angka total pada panel motor. Perangkat menyimpan setiap peristiwa menurut waktu kejadiannya, termasuk odometer awal, catatan manual, pengisian bensin, dan servis yang memiliki tanggal dan odometer. Pengguna dapat mengoreksi waktu saat mengisi beberapa catatan pada hari yang sama. Odometer boleh sama, misalnya saat isi bensin tepat setelah mencatat kilometer. Untuk setiap motor, nilai harus berada di antara catatan sebelumnya dan sesudahnya jika catatan itu ada. Bila nilainya di luar urutan, aplikasi meminta koreksi.

Jarak dihitung dari selisih catatan odometer yang berurutan. Catatan susulan memperbarui selisih di kedua sisi. Beranda menampilkan jarak sejak catatan sebelumnya, termasuk saat beberapa hari terlewat. Peristiwa dan detail bensin atau servis disimpan dalam satu transaksi agar percobaan simpan ulang dengan ID yang sama tidak membuat duplikat.

### Bensin

- Harga per liter bisa dikoreksi saat transaksi. Transaksi menyimpan jenis, harga yang dipakai, sumber masukan (rupiah atau liter), jumlah rupiah dan volume, serta status penuh atau sebagian. Harga dan kedua hasil simpan wajib positif. Harga awal katalog bisa diperbarui untuk pengisian selanjutnya.
- Simpan rupiah, mililiter, dan meter sebagai bilangan bulat. Untuk nominal rupiah, hitung mililiter sebagai nominal dibagi harga per liter dikali 1.000. Untuk volume, hitung nominal sebagai mililiter dikali harga per liter dibagi 1.000. Bulatkan hasil ke satuan simpan terdekat. Pertahankan nilai yang dimasukkan pengguna.
- Untuk setiap pasangan pengisian penuh berurutan, jarak adalah selisih odometer dan volume yang terpakai adalah jumlah liter sesudah pengisian penuh awal sampai pengisian penuh penutup. Jumlah itu mencakup pengisian sebagian. Jika jarak atau volume tidak positif, periode belum bisa dihitung.
- Kaitkan ringkasan turunan dengan transaksi penuh penutup. Simpan angka asli transaksi. Hitung L/km sebagai liter dibagi kilometer dan km/L sebagai kilometer dibagi liter, lalu bulatkan untuk tampilan. Pengisian penuh pertama berstatus **Patokan awal**. Pengisian sebagian selama periode terbuka berstatus **Menunggu isi penuh** dan setelah periode ditutup berstatus **Masuk rekap periode**. Hitung ulang periode yang terdampak oleh koreksi atau catatan susulan.
- Untuk estimasi, pakai konsumsi dari periode penuh ke penuh terbaru yang valid. Mulai dari kapasitas tangki pada catatan penuh terakhir. Kurangi konsumsi sepanjang perjalanan dan tambahkan pengisian sebagian sesuai urutan waktu. Batasi perkiraan volume pada nol sampai kapasitas tangki, lalu kalikan dengan km/l untuk sisa jarak. Aplikasi menunjukkan perkiraan saat data mencukupi dan menampilkan **Data bensin belum cukup** saat patokannya belum ada.

### Servis

- Setiap model punya daftar pekerjaan seperti periksa, bersihkan, atau ganti komponen. Sumber menentukan pekerjaan yang terkait, jadwal awal, jadwal pabrikan berdasarkan odometer atau usia motor, dan interval berulang dari servis terakhir. Jika pemeriksaan disertai penggantian bersyarat, catat keduanya sebagai pekerjaan berbeda agar pemeriksaan biasa tidak mereset jadwal penggantian.
- Tanggal dihitung sebagai tanggal kalender. Untuk interval bulanan, gunakan tanggal yang sama pada bulan tujuan atau hari terakhir bila tanggal itu tidak ada. Jadwal berdasarkan usia motor memakai tanggal mulai digunakan bila diketahui. Untuk interval sejak servis, gunakan catatan terakhir untuk pekerjaan yang bersangkutan.
- Motor baru boleh memakai tanggal dan odometer awal sebagai patokan untuk pekerjaan dengan interval. Motor lama memakai odometer awal untuk perjalanan dan memulai pengingat masing-masing pekerjaan dari servis pertama yang diketahui. Pengguna dapat mencatat servis yang baru dilakukan atau mengisi tanggal atau odometer dari servis terdahulu. Jika riwayat parsial diketahui, hitung ambang yang didukung data tersebut.
- Jalankan pemeriksaan setelah transaksi yang mengubah odometer atau riwayat servis tersimpan, termasuk input bensin, dan saat layar dibuka atau tanggal berganti. Pada setiap motor, gunakan odometer terkini menurut waktu kejadian. Bandingkan dengan `>=` agar ambang yang dilompati tetap terdeteksi. Tampilkan pesan jatuh tempo segera setelah menyimpan. Status bertahan pada siklus yang sama sampai pekerjaannya dikonfirmasi. Pengiriman Web Push memakai ID siklus yang stabil.
- **Sudah dikerjakan** membuka konfirmasi singkat dengan tanggal hari ini dan odometer terakhir motor sebagai isian awal. Pengguna bisa mengoreksi kedua nilai sebelum menyimpan, atau memakai formulir servis untuk mencatat beberapa pekerjaan. Perbarui hanya jadwal pekerjaan yang dikonfirmasi. Tanpa sumber interval yang cocok, gunakan **Jadwal belum terverifikasi**. Jika sumber sudah cocok tetapi data patokan belum cukup, gunakan **Riwayat belum diketahui**.
- Label **Mendekati jadwal** berlaku saat tersisa maksimal **7 hari atau 300 km** pada salah satu ambang dan servis belum jatuh tempo. Nilai ini mengatur tampilan aplikasi. Interval perawatan berasal dari Yamaha.

## Katalog dan sumber Aerox

- Yamaha Indonesia mengonfirmasi nama **All New Aerox 155 Connected** dan kapasitas tangki **5,5 liter** untuk keluarga model ini. Rilis November 2022 mencantumkan warna **Metallic Red** untuk varian standar. Warna merah-hitam membantu identifikasi, sementara varian dan tahun unit tetap dicocokkan dengan buku atau informasi motornya. [Spesifikasi Yamaha Indonesia](https://www.yamaha-motor.co.id/product/all-new-aerox155-connected/) · [Rilis warna Yamaha](https://www.yamaha-motor.co.id/archives/news/product/2022/11/yamaha-all-new-aerox-155-connected-version-tampil-semakin-sporty-dengan-warna-dan-grafis-baru/)
- Kelompok perawatan yang akan dicocokkan mencakup oli mesin dan gardan, filter udara, busi, CVT dan V-belt, rem, serta cairan pendingin. Manual resmi Yamaha untuk GDR155/GDR155-A pasar Thailand, bab 10, bisa dipakai untuk mengenali struktur tabel. Untuk mengisi angka interval di katalog, pakai buku servis atau buku pemilik unit Indonesia yang sesuai varian. Yamaha Indonesia juga menyediakan informasi itu lewat My Yamaha Motor. [Manual Yamaha Thailand](https://www.yamaha-motor.co.th/docs/default-document-library/bbr-f8199-e0-all-new-aerox.pdf?Status=Master) · [Informasi servis Yamaha Indonesia](https://www.yamaha-motor.co.id/service/) · [My Yamaha Motor](https://www.yamaha-motor.co.id/yamaha-apps/)
- Setiap jadwal mencatat sumber dan halaman atau bagian rujukan. Katalog menyimpan ID model tetap, data teknis, dan referensi gambar lokal dengan izin penggunaan yang sesuai. Harga awal bensin dicatat beserta wilayah dan tanggal berlakunya saat data itu tersedia.
- [Rujukan servis Aerox](SERVIS-AEROX.md) mencatat hasil riset publik dan membedakan rekomendasi umum, manual pasar lain, serta aturan yang masih perlu dicocokkan dengan tabel unit Indonesia. Preset oli mesin 3.000 km atau tiga bulan memakai jadwal contoh yang sesuai rentang panduan umum Aerox dari Yamaha Indonesia. Tampilkan sumbernya di aplikasi. Jadwal pabrikan spesifik menunggu konfirmasi buku unit. Pengguna bisa mengisi ambang tiap pekerjaan dari buku unit melalui **Atur interval**.

## Web Push dan keamanan

1. Pengguna memilih **Aktifkan notifikasi** dan memberi izin di Android. Service worker membuat langganan push. Bila izin ditolak atau browser tidak mendukung, status servis tetap tersedia di aplikasi.
2. Perangkat menentukan waktu kirim dari ambang yang diketahui. Untuk tanggal, jadwal kirimnya **08.00 waktu setempat** pada hari jatuh tempo. Ambang kilometer dipicu saat odometer yang baru dicatat mencapai batas. Dengan kedua ambang tersedia, waktu paling awal dipakai. Kirim satu pengingat jatuh tempo per pekerjaan per siklus.
3. Saat online, aplikasi mengirim langganan dan daftar waktu pengingat ke Worker, dengan ID jadwal acak, bahasa, nomor revisi, dan kode pesan pekerjaan dari daftar yang diizinkan. Kode pesan memungkinkan judul seperti **Waktunya ganti oli mesin!** tanpa mengirim angka odometer atau riwayat. Perubahan offline disimpan di IndexedDB dan dikirim ulang saat aplikasi aktif dan terhubung. Hingga pembaruan diterima, layanan memakai jadwal terakhir yang diterima. Pencatatan tetap berhasil walaupun pengiriman pembaruan gagal.
4. Worker menyimpan revisi secara atomik dan mengabaikan revisi yang lebih lama. Jadwal yang diganti atau dibatalkan diperbarui setelah revisi baru diterima. Worker memeriksa jadwal jatuh tempo secara berkala dan mengirim push melalui langganan Android dengan `aes128gcm` dan skema autentikasi VAPID. Gunakan penguncian sementara dan ID notifikasi yang sama saat mencoba ulang agar pengiriman ulang tidak menumpuk. Langganan yang sudah kedaluwarsa dibersihkan bersama jadwalnya. Log kegagalan berisi status HTTP penyedia jika tersedia dan nomor percobaan. [Cloudflare Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) · [RFC 8291](https://www.rfc-editor.org/rfc/rfc8291) · [RFC 8292](https://www.rfc-editor.org/rfc/rfc8292)
5. Semua komunikasi memakai HTTPS. Pembaruan layanan dibatasi ke instalasi yang berwenang. Simpan kredensial instalasi di perangkat, dan hanya bentuk hash-nya di Worker melalui D1. Batasi endpoint langganan ke penyedia Web Push yang didukung. Gunakan mode `redirect: 'manual'` di Cloudflare Workers dan catat respons pengalihan sebagai kegagalan pengiriman. Kunci publik Web Push boleh disertakan dalam aplikasi. Kunci privat ditempatkan di secrets Cloudflare. Jangan catat kredensial atau detail langganan di log. Jika pengguna mematikan notifikasi, aplikasi berhenti berlangganan di perangkat dan menghapus pendaftaran pada layanan saat bisa terhubung.

## Verifikasi sebelum rilis

- Tes unit untuk catatan susulan dan odometer di luar urutan, pembulatan rupiah/liter, dua periode penuh berurutan dengan isi sebagian, perubahan perekap setelah koreksi, serta ambang servis yang dicapai atau dilompati, tanggal yang mendahului kilometer, serta perbedaan patokan motor baru dan lama. Uji bahwa konfirmasi mengubah hanya pekerjaan yang dipilih.
- Tes browser untuk penyiapan pertama, dua motor yang catatannya terpisah, penyimpanan setelah aplikasi dibuka ulang tanpa internet, dan perpindahan bahasa Indonesia–Inggris. Uji juga pembaruan versi aplikasi tanpa kehilangan catatan IndexedDB.
- Tes layanan dengan jam uji untuk revisi yang terlambat tiba, jadwal yang dibatalkan, percobaan kirim ulang, dan penolakan pembaruan dari instalasi lain. Verifikasi di Android bahwa notifikasi yang sudah dijadwalkan diterima ketika PWA ditutup. Uji izin ditolak dan perubahan yang dicatat offline lalu terkirim setelah terhubung.
