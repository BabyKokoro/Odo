# Spesifikasi teknis PWA pencatatan motor

**Status** — Versi terbit 0.1.4. Spesifikasi versi 0.2.0 disetujui dengan Cloudflare D1. [Kebutuhan produk](PRD.md) · [Alur](ALUR.md) · [Model data](ERD.md)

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
| `src/navigation.ts` | Penanganan Back menggunakan CloseWatcher pada PWA Chrome Android yang mendukungnya. |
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
- Katalog memakai buku pemilik Bahasa Indonesia BBP-F8199-B0 yang tercantum untuk Connected GDR155 dan Connected ABS GDR155-A tahun 2023 di pustaka Yamaha. Simpan spesifikasi dan aturan bersama paket aplikasi agar tersedia offline. [Pustaka Yamaha Indonesia](https://library.ymcapps.net/library/om/app/index.html?baseCode=6548&langId=07) · [Buku pemilik 2023](https://library.ymcapps.net/library/om/contents/pdf/10/BBP-F8199-B0_07.pdf)
- Setiap jadwal mencatat sumber dan halaman atau bagian rujukan. Katalog menyimpan ID model tetap, data teknis, dan referensi gambar lokal dengan izin penggunaan yang sesuai. Harga awal bensin dicatat beserta wilayah dan tanggal berlakunya saat data itu tersedia.
- Interval tersimpan di `Vehicle.intervals` memiliki prioritas. Simpan interval yang dipilih dari saran Yamaha dengan `sourceRuleId` opsional. Pengaturan manual lama langsung terbaca dari catatan `state` yang sama. Interval bawaan dibaca dari katalog saat perhitungan. [Rujukan servis Aerox](SERVIS-AEROX.md)
- Odo memakai interval katalog otomatis ketika tersedia. Editor interval berada di kartu pekerjaan yang dipilih. **Pakai jadwal bawaan** menghapus interval yang tersimpan untuk pekerjaan itu dalam satu transaksi. Ganti V-belt memakai jarak 25.000 km dari buku Yamaha dan batas usia 24 bulan dari Odo.
- Untuk motor baru dengan patokan awal pada atau di bawah tonggak pertama, pakai ambang odometer pertama sebagai jarak total dan tanggal awal sebagai dasar bulan. Setelah servis dicatat, gunakan interval berulang dari patokan servis. Jadwal oli berulang memakai 3.000 km dari buku pemilik dan 3 bulan dari rentang panduan Yamaha Indonesia.
- Hitung persentase progres dari jarak atau hari yang sudah berlalu dibagi panjang siklus dan batasi ke 0–100%. Pakai progres waktu saat ambang kilometer belum bisa dihitung. Jika salah satu batas tercapai, status jatuh tempo ditampilkan walaupun bar jarak masih menunjukkan jarak yang sebenarnya. Beranda, daftar servis, dan pekerjaan Web Push memakai hasil `serviceStatuses`.

## Koneksi dan Back

- Gunakan status koneksi browser untuk indikator hijau atau abu-abu. Kesiapan offline ditampilkan setelah service worker aktif dan cache siap. Detail motor, gambar, dan katalog dibundel agar terbuka dari cache.
- Pada Android dalam mode `standalone` dengan CloseWatcher, navigasi di dalam Odo mengganti hash aktif. Back dari layar selain Beranda membuka Beranda. Back dari Beranda menutup CloseWatcher selama dua detik dan menampilkan pesan. Dalam jendela itu Chrome atau Android memproses Back berikutnya. Setelah dua detik, CloseWatcher diaktifkan kembali. Browser lain memakai navigasi web standar.

## Web Push dan keamanan

1. Pengguna memilih **Aktifkan notifikasi** dan memberi izin di Android. Service worker membuat langganan push. Bila izin ditolak atau browser tidak mendukung, status servis tetap tersedia di aplikasi.
2. Perangkat menentukan waktu kirim dari ambang yang diketahui. Untuk tanggal, jadwal kirimnya **08.00 waktu setempat** pada hari jatuh tempo. Ambang kilometer dipicu saat odometer yang baru dicatat mencapai batas. Dengan kedua ambang tersedia, waktu paling awal dipakai. Kirim satu pengingat jatuh tempo per pekerjaan per siklus.
3. Saat online, aplikasi mengirim langganan dan daftar waktu pengingat ke Worker, dengan ID jadwal acak, bahasa, nomor revisi, dan kode pesan pekerjaan dari daftar yang diizinkan. Kode pesan memungkinkan judul seperti **Waktunya ganti oli mesin!** tanpa mengirim angka odometer atau riwayat. Perubahan offline disimpan di IndexedDB dan dikirim ulang saat aplikasi aktif dan terhubung. Hingga pembaruan diterima, layanan memakai jadwal terakhir yang diterima. Pencatatan tetap berhasil walaupun pengiriman pembaruan gagal.
4. Worker menyimpan revisi secara atomik dan mengabaikan revisi yang lebih lama. Jadwal yang diganti atau dibatalkan diperbarui setelah revisi baru diterima. Worker memeriksa jadwal jatuh tempo secara berkala dan mengirim push melalui langganan Android dengan `aes128gcm` dan skema autentikasi VAPID. Gunakan penguncian sementara dan ID notifikasi yang sama saat mencoba ulang agar pengiriman ulang tidak menumpuk. Langganan yang sudah kedaluwarsa dibersihkan bersama jadwalnya. Log kegagalan berisi status HTTP penyedia jika tersedia dan nomor percobaan. [Cloudflare Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) · [RFC 8291](https://www.rfc-editor.org/rfc/rfc8291) · [RFC 8292](https://www.rfc-editor.org/rfc/rfc8292)
5. Semua komunikasi memakai HTTPS. Pembaruan layanan dibatasi ke instalasi yang berwenang. Simpan kredensial instalasi di perangkat, dan hanya bentuk hash-nya di Worker melalui D1. Batasi endpoint langganan ke penyedia Web Push yang didukung. Gunakan mode `redirect: 'manual'` di Cloudflare Workers dan catat respons pengalihan sebagai kegagalan pengiriman. Kunci publik Web Push boleh disertakan dalam aplikasi. Kunci privat ditempatkan di secrets Cloudflare. Jangan catat kredensial atau detail langganan di log. Jika pengguna mematikan notifikasi, aplikasi berhenti berlangganan di perangkat dan menghapus pendaftaran pada layanan saat bisa terhubung.

## Verifikasi sebelum rilis

- Tes unit untuk catatan susulan dan odometer di luar urutan, pembulatan rupiah/liter, dua periode penuh berurutan dengan isi sebagian, perubahan perekap setelah koreksi, serta ambang servis yang dicapai atau dilompati, tanggal yang mendahului kilometer, serta perbedaan patokan motor baru dan lama. Uji bahwa konfirmasi mengubah hanya pekerjaan yang dipilih.
- Tes browser untuk penyiapan pertama, dua motor yang catatannya terpisah, penyimpanan setelah aplikasi dibuka ulang tanpa internet, dan perpindahan bahasa Indonesia–Inggris. Uji juga pembaruan versi aplikasi tanpa kehilangan catatan IndexedDB.
- Cek 50% pada 21.500 km dari siklus 20.000–23.000 km, jatuh tempo karena tanggal, rekomendasi yang dikonfirmasi sekali, detail kedua varian saat offline, dan Back ke Beranda dengan CloseWatcher. Tes browser mengemulasikan mode PWA Android. Uji penutupan dengan tombol sistem pada perangkat Android fisik setelah penerbitan.
- Tes layanan dengan jam uji untuk revisi yang terlambat tiba, jadwal yang dibatalkan, percobaan kirim ulang, dan penolakan pembaruan dari instalasi lain. Verifikasi di Android bahwa notifikasi yang sudah dijadwalkan diterima ketika PWA ditutup. Uji izin ditolak dan perubahan yang dicatat offline lalu terkirim setelah terhubung.

## Spesifikasi versi 0.2.0

Lihat [kebutuhan versi 0.2.0](PRD.md#kebutuhan-versi-020), [alur pengguna](ALUR.md#alur-versi-020), dan [model data sinkronisasi](ERD.md#model-data-versi-020).

### Pilihan penyimpanan dan hosting

| Opsi | Manfaat | Biaya dan batasan |
| --- | --- | --- |
| **Cloudflare Workers dan D1 yang ada (dipilih)** | Frontend dan API tetap di alamat Odo. D1 bisa menghapus catatan dan menghentikan pengingat terkait dalam satu transaksi basis data. Aktivasi sinkronisasi memakai QR dan kode pemulihan tanpa pendaftaran akun. | Odo perlu membuat alur persetujuan perangkat dan akses per ruang data. Time Travel memiliki masa retensi menurut paket Cloudflare. |
| **Cloudflare Workers dan Supabase Postgres** | Postgres menyediakan transaksi SQL dan jalur untuk menambah akun atau kolaborasi pada versi mendatang. | Perlu proyek tambahan, pengaturan akses antarlayanan, dan koordinasi dua basis data saat hapus semua perangkat. Alur QR dan pemulihan tetap perlu dibuat. |

Untuk 0.2.0, pertahankan Vite, TypeScript, dan IndexedDB. Gunakan binding D1 yang sudah menyimpan notifikasi dan tambahkan tabel sinkronisasi lewat migrasi baru. Uji migrasi di basis lokal dan lingkungan pratinjau dengan data contoh. [Transaksi D1](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch) · [Retensi D1](https://developers.cloudflare.com/d1/reference/time-travel/) · [Supabase Postgres](https://supabase.com/docs/guides/database/overview)

### Sambungan, pemulihan, dan akses

1. Perangkat sumber menampilkan ringkasan data yang akan disinkronkan. Sesudah pengguna menyetujui, Odo menginisialisasi satu ruang data pribadi dari riwayat perangkat sumber. Gunakan ID catatan yang sudah ada agar pengulangan impor tidak menggandakan data. Ruang siap dibaca perangkat lain setelah impor awal dikonfirmasi lengkap.
2. Laptop menampilkan QR undangan sementara. HP memindai dengan izin kamera dan menampilkan permintaan persetujuan. Kaitkan undangan dengan browser yang meminta, batasi masa berlaku, dan ubah status persetujuan serta pemakaian dalam transaksi. Ruang baru dapat dibaca oleh browser tujuan setelah persetujuan dan penukaran undangan sekali pakai.
3. Perangkat tujuan memeriksa IndexedDB sebelum meminta sambungan dan ketika menerapkan hasil impor atau pemulihan. Jika riwayat lokal independen muncul di salah satu pengecekan, pertahankan riwayat itu. Batalkan sambungan yang belum bisa diterapkan dan tampilkan alasan.
4. Setiap browser yang tersambung memiliki kredensial acak sendiri. Simpan kredensial di IndexedDB untuk permintaan HTTPS ke API Odo pada origin yang sama. Salin kode sambungan secara manual bila kamera tidak dapat dipakai. D1 menyimpan hash pembanding. Worker memeriksa perangkat aktif dan ruang yang terikat pada setiap permintaan. Kredensial sinkronisasi memiliki jalur dan lingkup terpisah dari kredensial Web Push.
5. Odo membuat kode pemulihan acak berentropi tinggi dan meminta pengguna menyimpannya saat mengaktifkan sinkronisasi. Kode dipakai untuk mendaftarkan perangkat baru dan mengambil catatan yang sudah tersinkron. Server menyimpan hash kode. Gunakan HTTPS, batasi percobaan undangan dan pemulihan, dan kirim kode di isi permintaan. Hindari pemuatan skrip pihak ketiga. Terapkan Content Security Policy yang membatasi skrip ke aset Odo serta pembatasan akses kamera. Respons API bersifat privat dengan `Cache-Control: no-store`. Service worker hanya menyimpan aset aplikasi.

### Sinkronisasi dan konflik

- Tulis data pengguna dan perubahan yang menunggu sinkron dalam satu transaksi IndexedDB. Pembaruan skema lokal mempertahankan catatan, interval, bahasa, dan langganan notifikasi 0.1.4. Saat mode lokal dipakai, IndexedDB tetap menjadi sumber catatan. Saat sinkron aktif, D1 menyimpan salinan data yang sudah diterima.
- Saat aplikasi dibuka atau kembali aktif dan online, kirim perubahan lalu tarik perubahan yang masuk dari perangkat lain. Kirim perubahan setelah penyimpanan lokal pada perangkat yang sedang online. Pertahankan ID catatan dan revisi yang terakhir diterima. Antrean dihitung dari selisih antara catatan terkini dan salinan terakhir yang dikonfirmasi. Percobaan ulang memakai ID catatan yang sama.
- Worker memvalidasi model, relasi, dan urutan odometer menggunakan aturan domain yang dipakai pencatatan lokal. Untuk catatan baru yang berdiri sendiri dan valid, terima keduanya walaupun berasal dari dua perangkat. Jika perubahan bertentangan, pertahankan salinan lokal yang belum bisa diterima dan tampilkan alasan sinkronisasi tertunda. Bandingkan perubahan interval per motor dan pekerjaan. Jika dua perangkat mengubah interval yang sama ke nilai berbeda, pertahankan perubahan lokal dan beri status perlu dicek.
- D1 menyimpan satu salinan JSON per ruang dengan revisi yang naik. Saat menulis, Worker memeriksa revisi ruang dalam kondisi SQL agar dua penulisan serentak tidak saling menimpa. Terapkan hasil dan revisi dalam satu transaksi IndexedDB. Versi awal membatasi satu permintaan sinkron ke 1,2 MB serta 30 perangkat per ruang. Saat masih ada operasi yang tertahan, tampilkan status yang menunjukkan masih ada catatan lokal. Hitung ringkasan, progres, dan pengingat dari data sumber setelah pembaruan diterapkan.
- Nama panggilan, motor, catatan odometer, pengisian bensin, catatan dan patokan servis, serta interval pribadi masuk ke sinkronisasi. Pilihan bahasa, motor yang sedang dibuka, izin notifikasi, dan kesiapan offline berlaku per perangkat.

### Penghapusan

- **Perangkat ini.** Setelah konfirmasi, hentikan sinkronisasi dan bersihkan catatan serta antrean di IndexedDB dalam satu transaksi. Bersihkan jadwal notifikasi perangkat tersebut. Jika offline, simpan hanya informasi yang diperlukan untuk mencabut akses instalasi lama saat Odo kembali online. Sebarkan perubahan ke tab Odo lain. Setiap operasi yang sedang berjalan memeriksa kembali identitas sambungan sebelum menerapkan hasilnya.
- **Semua perangkat.** Terima permintaan dari perangkat yang masih berwenang dan online. Gunakan bukti penghapusan yang terkait dengan perangkat untuk mengakui percobaan ulang. Dalam satu transaksi D1, hapus salinan aktif, hapus undangan dan kredensial pemulihan, hentikan jadwal push yang terkait, dan simpan tanda penghapusan minimal agar perangkat lama dapat menerima konfirmasi yang bisa diverifikasi. Hapus data lokal setelah konfirmasi diterima.
- Saat perangkat yang sempat offline kembali membuka Odo dengan internet, cek status akses sebelum mengunggah perubahan. Tanda penghapusan yang cocok dengan kredensial lamanya memicu pembersihan salinan dan antrean lokal. Kesalahan jaringan atau autentikasi biasa ditangani sebagai gangguan sambungan. Kombinasi transaksi dan pemeriksaan identitas mencegah respons lama atau permintaan ulang memulihkan data yang dihapus.
- Layanan menghentikan penjadwalan push pada instalasi yang dinonaktifkan. Pesan yang sudah diserahkan ke penyedia push bisa tiba setelah penghapusan. Riwayat internal Time Travel Cloudflare dapat tersedia selama masa retensi paket. Pengguna kehilangan akses pemulihan melalui Odo segera setelah penghapusan dikonfirmasi. Prosedur pemulihan operasional penyedia harus mempertahankan keputusan penghapusan. [Retensi D1](https://developers.cloudflare.com/d1/reference/time-travel/)

### Tampilan, modul, dan verifikasi

- Antarmuka mengambil nomor versi dari paket build yang sedang berjalan. Panel kiri laptop dan header HP memakai posisi lekat saat konten digulir. Pertahankan ruang aman dan akses keyboard ketika panel berisi menu lebih tinggi dari layar. **Batal** menutup editor interval, membuang isian, dan mengembalikan fokus ke tombol pembuka.
- Gunakan `src/store.ts` untuk transaksi lokal dan migrasi. `src/sync.ts` mengelola antrean, sambungan, status, dan pemulihan. `src/sync-data.ts` membatasi isi catatan dan menggabungkan salinan. `src/qr.ts` memindai QR secara lokal. Handler sinkronisasi Worker memvalidasi akses dan transaksi D1. Alur UI tetap memakai render dan navigasi Odo. Jadwal push dihitung ulang setelah hasil sinkronisasi masuk.
- Tes integrasi layanan mencakup undangan kedaluwarsa, penukaran ganda, pemisahan ruang data, migrasi, konflik catatan, pengulangan operasi, penghapusan atomik, dan penolakan permintaan lama. Tes dua konteks browser memeriksa impor awal, pencatatan offline dan sinkron ulang, pemulihan, pembersihan setelah hapus semua, posisi versi saat digulir, serta Batal. Cek kamera dan notifikasi pada HP Android fisik.
