# Desain Odo

**Status** — Pedoman tampilan versi 0.1.0. [Tangkapan layar aplikasi](design/odo-0.1.0-aplikasi.pdf) · [Mockup awal](design/odo-0.1.0-pratinjau.pdf)

## Identitas

Tulis **Odo** dalam teks dan **odo** pada logotipe. Ikon berbentuk huruf **o** sebagai cincin grafit 3D dengan satu takik merah di bagian atas, terinspirasi penanda pada panel meter. Ikon tampil besar di layar pembuka dan sebagai penanda kecil di navigasi. Pertahankan siluet, lubang tengah, dan takik merah saat membuat versi ikon Android berukuran kecil. Siapkan varian ikon maskable dengan area aman sesuai bentuk peluncur Android. [Aset logo 3D](design/odo-logo-3d.png)

Gambar motor membantu memilih model. Pratinjau menggunakan [ilustrasi Aerox merah-hitam](design/aerox-ilustrasi.png). Spesifikasi dan interval servis mengikuti sumber pabrikan yang sesuai varian. Angka pada riwayat dan servis dalam pratinjau adalah data contoh.

## Warna dan tipografi

| Peran | Warna | Pemakaian |
| --- | --- | --- |
| Kanvas | `#F5F2ED` | Latar layar yang hangat dan terang. |
| Permukaan | `#FFFDF9` | Kartu, isian, dan tabel. |
| Grafit | `#201F20` | Teks utama, panel navigasi laptop, dan panel motor aktif. |
| Teks sekunder | `#665F5B` | Satuan, tanggal, dan teks bantuan. |
| Garis | `#E4DED5` | Pemisah permukaan dan batas kartu. |
| Merah aksi | `#B82B34` | Tombol utama dan sorotan navigasi. Teks tombol putih. |
| Merah ikon | `#EE503F` | Takik logo dan aksen di atas grafit. |
| Kuning tua | `#815005` di atas `#FAEBD0` | Label **Mendekati jadwal**. |
| Merah status | `#9F2630` di atas `#F8E1DF` | Label **Jatuh tempo** dan kesalahan. |
| Hijau gelap | `#285740` di atas `#E3EEE6` | Konfirmasi dan label **Terjadwal**. |

Gunakan **Open Sans** dengan cadangan font sistem. Simpan font bersama aset bila dipakai agar tersedia offline. Ukuran minimum teks isi 14 px dan label sekunder 12 px. Judul halaman 30–40 px, angka utama 42–56 px, dan satuan melekat pada angka. Gunakan angka tabular untuk odometer, harga, volume, dan tabel. Format tanggal dan desimal mengikuti bahasa tampilan. Satuan **km**, **L**, dan **km/L** konsisten pada kedua bahasa.

## Tata letak dan navigasi

- HP memakai satu kolom, margin 16–20 px, dan bilah bawah **Beranda**, **Bensin**, **Servis**, **Pengaturan**. Pengguna membuka **Catat KM** langsung dari beranda. Sediakan ruang di bawah konten supaya bilah dan area sistem Android tidak menutupi tombol simpan.
- Laptop memakai navigasi samping dan area konten hingga sekitar 1.080 px. Formulir berada di kiri, dengan ringkasan relevan atau riwayat di kanan. Pada ruang sempit, urutkan konten menjadi satu kolom. Target perubahan tata letak sekitar lebar 920 px.
- Jarak dasar mengikuti kelipatan 4 px. Kartu utama memakai sudut sekitar 20 px. Satu tindakan utama berwarna merah per area, lalu tindakan tambahan memakai tombol garis atau tautan. Target sentuh kontrol minimal 44 × 44 px. Tampilkan fokus keyboard yang terlihat, label tertulis untuk ikon penting, dan kontras teks normal minimal 4,5:1.

## Layar versi 0.1.0

| Layar | Susunan dan tindakan utama |
| --- | --- |
| Pembuka | Logo 3D, logotipe **odo**, dan bar progres pemuatan. Tampilkan status persiapan. Jika gagal, tampilkan pesan dengan tindakan **Coba lagi**. Ikuti preferensi kurangi gerakan. |
| Profil | Formulir nama panggilan dan pilihan bahasa, dengan Indonesia sebagai pilihan awal. **Lanjut** membuka pilihan motor. |
| Pilih motor | Pilih model, lihat gambar dengan label ilustrasi, spesifikasi, dan kapasitas tangki. Isi tanggal dan odometer awal dan pilih **Motor baru** atau **Motor lama**. Untuk motor lama, tiap jadwal mulai setelah catatan servisnya diisi. |
| Beranda | Motor aktif dan odometer di panel teratas, dengan tombol **Catat KM**. Tampilkan servis jatuh tempo dalam kartu berjudul tindakan, misalnya **Waktunya ganti oli mesin!**, dan tautan ke daftar servis. |
| Catat KM dan KM tersimpan | Formulir angka total dan tanggal. Tampilkan selisih atau pesan bila catatan di luar urutan. Setelah tersimpan, tampilkan pengingat yang baru jatuh tempo tanpa meminta pengguna membuat jadwal. |
| Bensin dan Rekap pengisian | Jenis bensin, harga per liter, nominal atau liter, tanggal, odometer, serta pilihan **Penuh** atau **Sebagian**. Riwayat menampilkan label periode dan rekap konsumsi pada pengisian penuh penutup. |
| Servis | Pekerjaan yang perlu ditangani tampil pertama. Tunjukkan status serta ambang kilometer atau tanggal yang relevan. Tampilkan **Riwayat belum diketahui** jika motor lama belum punya catatan servis untuk pekerjaan tersebut. Tombol **Sudah dikerjakan** membuka konfirmasi ringkas. |
| Catat servis | Konfirmasi satu pekerjaan dengan tanggal dan odometer yang sudah disarankan, atau pilih beberapa pekerjaan lewat formulir. Pengguna dapat mengoreksi nilai sebelum menyimpan atau menambahkan riwayat awal. |
| Pengaturan | Pilihan bahasa, izin Web Push pada Android, dan status kesiapan offline. Pengguna bisa melihat apakah perubahan jadwal pengingat sedang menunggu koneksi. |

Untuk estimasi bensin yang belum bisa dihitung, gunakan **Data bensin belum cukup**. Rekap pengisian menampilkan jarak, total liter, serta pasangan **L/km** dan **km/L**. Untuk pengingat, tampilkan status sebagai teks dengan warna sebagai penguat. Perubahan yang jatuh tempo muncul sebagai pesan singkat atau panel. Kesalahan ditampilkan di dekat isian. Nama menu serta pesan diterjemahkan ke Inggris dengan susunan yang sama.

## Pemeriksaan pratinjau

Tangkapan layar aplikasi versi 0.1.0 diambil menggunakan Chromium pada ukuran HP 390 × 844 dan laptop 1280 × 860. Entri pada tangkapan layar adalah data contoh dari tes browser. Pilihan bahasa Inggris juga diuji dalam aplikasi.

[Kebutuhan produk](PRD.md) · [Alur pengguna](ALUR.md) · [Spesifikasi teknis](SPEC.md)
