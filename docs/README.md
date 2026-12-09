# Odo 0.2.0

Odo adalah PWA pribadi untuk mencatat kilometer, pengisian bensin, dan servis beberapa motor. Indonesia menjadi bahasa awal. Bahasa Inggris bisa dipilih di Pengaturan. Setelah persiapan pertama, catatan bisa dipakai offline dan tersimpan di IndexedDB perangkat.

## Menjalankan di komputer

Gunakan Node.js 22.18 atau lebih baru.

```sh
npm ci
npm run dev
```

Untuk menguji service worker, instalasi PWA, dan akses offline, jalankan hasil produksi. Perintah build membuat cache yang dapat dipasang di perangkat.

```sh
npm run build
npm run preview
```

Buka alamat yang ditampilkan Vite. Setelah membuka Odo pada host HTTPS di Chrome Android, menu browser menyediakan pilihan untuk memasang atau menambah aplikasi ke layar utama.

## Menggunakan Odo

1. Isi nama panggilan, lalu pilih model motor, kondisi baru atau lama, tanggal, dan odometer awal.
2. Pakai **Catat KM** untuk memasukkan angka total. Untuk motor baru, jadwal dengan interval yang tersedia mulai dari catatan awal. Untuk motor lama, isi **Catat servis** atau **Isi patokan servis** per pekerjaan sebelum Odo memicu pengingatnya.
3. Pilih jenis bensin, periksa harga contoh terhadap harga pom bensin, dan isi rupiah atau liter. Tandai penuh atau sebagian. Buka **Rekap pengisian** untuk melihat setiap periode penuh ke penuh.
4. Setelah pekerjaan servis dilakukan, tekan **Sudah dikerjakan** atau catat beberapa pekerjaan sekaligus. Periksa tanggal dan odometer sebelum simpan.
5. Ketuk **Detail motor** di Beranda untuk melihat spesifikasi varian secara offline. Di **Servis**, tiap kartu menunjukkan interval otomatis dan bar progres saat patokannya sudah ada. Gunakan **Atur interval** untuk mengubah angka pada pekerjaan yang dipilih. **Pakai jadwal bawaan** tersedia jika interval sudah diubah. [Rujukan servis Aerox](SERVIS-AEROX.md)
6. Di Odo yang terpasang pada Chrome Android dengan CloseWatcher, Back dari layar lain membuka Beranda. Dari Beranda, ikuti pesan **Tekan sekali lagi untuk keluar aplikasi**.

## Pakai catatan di HP dan laptop

1. Di perangkat yang punya riwayat, buka **Pengaturan → Buka sinkronisasi → Aktifkan sinkronisasi**. Simpan kode pemulihan di tempat yang aman.
2. Di perangkat baru yang belum punya riwayat, buka **Tampilkan QR**. Di perangkat pertama, buka **Sinkronisasi → Pindai QR**. Pindai QR atau masukkan kode sambungan secara manual, lalu setujui perangkat baru.
3. Sesudah tersambung, periksa status **Tersinkron**. Catatan offline dikirim saat Odo dibuka dan terhubung kembali.
4. Untuk ganti perangkat, sambungkan dari perangkat yang masih terhubung. Jika semua perangkat hilang, buka **Pulihkan data** dan masukkan kode pemulihan yang pernah disimpan.

Di bagian bawah Pengaturan, **Zona Bahaya** menyediakan hapus data lokal dan hapus dari semua perangkat. Ketik **HAPUS** setelah membaca dampaknya. Hapus lokal menghilangkan catatan yang belum tersinkron. Hapus semua memerlukan internet dan menghapus akses pemulihan melalui Odo. Salinan di perangkat offline dibersihkan saat Odo dibuka lagi dengan internet.

## Tes

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run worker:check
```

Tes browser membuka build produksi pada ukuran Android dan laptop. Server uji sinkronisasi menjalankan Worker serta migrasi D1 pada database lokal sementara. Server uji meniru pengalihan `/index.html` ke `/` di Cloudflare. Tes memeriksa pembukaan ulang dan akses offline setelah service worker aktif. Untuk memakai Chromium yang sudah terpasang atau menghasilkan PNG layar setiap pengujian, setel masing-masing variabel lingkungan `ODO_CHROMIUM` dan `ODO_SCREENSHOTS`.

[Tangkapan layar Odo 0.2.0 dari build yang diuji](design/odo-0.2.0-aplikasi.pdf)

## Menyiapkan Cloudflare

Catatan dan perhitungan offline dapat dipakai setelah aplikasi dimuat. Worker dan D1 menyediakan sinkronisasi serta Web Push yang berjalan saat Odo ditutup.

Cloudflare memakai blok `previews` untuk menguji pull request. Pratinjau menyediakan tampilan dan pencatatan lokal. Sinkronisasi serta Web Push memerlukan binding dan migrasi D1 pada deployment tujuan.

1. Buat database D1 `odo-notifications` dan salin ID database yang diterbitkan Cloudflare ke `wrangler.jsonc` untuk binding `NOTIFICATIONS`. ID pada contoh adalah placeholder.
2. Jalankan migrasi `npx wrangler d1 migrations apply odo-notifications --remote` sebelum deployment. Jika memperbarui dari 0.1.4, jalankan dari branch 0.2.0 dengan konfigurasi yang menunjuk ke ID D1 produksi. Periksa bahwa `0002_sync.sql` sudah diterapkan sebelum menggabungkan PR yang memicu Cloudflare Builds.
3. Buat pasangan kunci Web Push VAPID. Tetapkan `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, dan `VAPID_SUBJECT` di lingkungan Worker. Masukkan kunci privat melalui Cloudflare Secrets. Jangan simpan kredensial di repositori.
4. Jalankan `npm run build` lalu `npx wrangler deploy` pada akun dan tujuan yang dipilih.
5. Buka URL HTTPS pada Chrome Android, pasang Odo, lalu aktifkan notifikasi melalui **Pengaturan**. Verifikasi bahwa jadwal yang dikirim sudah diterima dan satu notifikasi uji muncul saat aplikasi ditutup.

Konfigurasi penjadwalan Worker mengecek antrean setiap lima menit. Perubahan saat offline dikirim setelah aplikasi aktif dan terhubung. Hapus data situs hanya jika kamu siap kehilangan catatan lokal.

Untuk menelusuri kegagalan push, buka tab **Observability** pada Worker dan cari `odo_push_delivery_failed` di log. Log mencatat status HTTP dari penyedia dan nomor percobaan. Status `null` menunjukkan masalah saat menyiapkan atau mengirim permintaan tanpa respons HTTP. Worker berhenti setelah delapan percobaan gagal. Gunakan jadwal baru pada motor uji untuk memeriksa pengiriman setelah perbaikan.

## Isi repositori

- `src/` untuk tampilan, aturan pencatatan, dan IndexedDB.
- `public/` untuk gambar, font berlisensi, ikon, dan manifest.
- `scripts/` untuk membuat service worker produksi.
- `worker/` untuk sinkronisasi, jadwal Web Push, dan migrasi D1.
- `tests/` untuk tes perhitungan, layanan push, dan alur browser.
- `docs/` untuk dokumen serta pratinjau.

[Kebutuhan produk](PRD.md) · [Spesifikasi](SPEC.md) · [Data dan relasi](ERD.md) · [Alur](ALUR.md) · [Desain](DESIGN.md) · [Rujukan Aerox](SERVIS-AEROX.md) · [Riwayat versi](CHANGELOG.md)
