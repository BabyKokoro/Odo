# Alur aplikasi pencatatan motor

Beranda menampilkan motor aktif, jarak sejak catatan terakhir, servis terdekat, dan perkiraan sisa jarak jika data bensin cukup. Tombol **Catat KM** tersedia langsung dari beranda.

## Diagram alir sistem

```mermaid
flowchart TD
    Cache["Aplikasi, katalog motor, dan gambar yang sudah diunduh"] --> UI["Tampilan PWA"]
    UI <-->|"Baca dan simpan di perangkat"| Data["Profil, preferensi bahasa, motor, odometer, bensin, dan servis"]

    Data --> KM["Hitung selisih antarcatatan odometer"]
    Data --> Fuel["Hitung rekap setiap periode penuh ke penuh dan perkiraan sisa jarak"]
    Data -->|"Catatan berubah atau tanggal berganti"| Service["Cek otomatis jadwal tiap pekerjaan dari tanggal dan odometer terbaru"]
    Cache -->|"Jadwal servis sesuai model"| Service

    KM --> Home["Ringkasan motor aktif"]
    Fuel --> Home
    Service --> Home
    Service -->|"Ambang tercapai atau terlewati"| Alert["Tampilkan pengingat jatuh tempo di aplikasi"]
    Alert --> UI
    Home --> UI

    Service -.->|"Jadwal dikirim saat aplikasi terhubung dan izin diberikan"| Push["Cloudflare Workers menyimpan jadwal dan mengirim Web Push"]
    Push -.->|"Saat jatuh tempo dan HP terhubung"| Phone["Notifikasi Android saat aplikasi ditutup"]
```

Setelah aplikasi dan katalog awal diunduh, pencatatan dan ringkasan dapat dipakai offline. Jalur putus-putus menunjukkan Web Push yang memakai koneksi dan izin perangkat. Pengingat tanggal dapat dikirim saat aplikasi ditutup jika layanannya sudah menerima jadwal. Ambang kilometer diperiksa setelah pengguna memasukkan odometer terbaru. Perubahan offline terkirim saat aplikasi aktif dan terhubung kembali.

## Diagram alir pengguna

```mermaid
flowchart TD
    Open["Buka aplikasi dan lihat logo, nama, serta bar pemuatan"] --> First{"Pertama kali buka?"}
    First -->|"Ya"| Profile["Isi nama panggilan"]
    First -->|"Tidak"| Check["Cek jadwal servis otomatis"]
    Profile --> Choose["Pilih model dan lihat gambar serta spesifikasi"]
    Choose --> Initial["Masukkan odometer awal"]
    Initial --> Kind{"Motor baru atau lama?"}
    Kind -->|"Baru"| Start["Aktifkan jadwal berinterval dari tanggal dan odometer awal"]
    Kind -->|"Lama"| Wait["Simpan odometer awal untuk jarak. Tunggu catatan servis tiap pekerjaan."]
    Start --> Check
    Wait --> Check

    Home -->|"Catat KM"| Odo["Masukkan angka total odometer dan tanggal"]
    Odo --> Distance["Lihat selisih dari catatan sebelumnya"]
    Distance --> Check

    Home -->|"Catat bensin"| Fuel["Pilih jenis bensin dan cek harga per liter"]
    Fuel --> Fill["Masukkan tanggal, odometer, serta nominal rupiah atau liter"]
    Fill --> Tank["Tandai isi penuh atau sebagian, lalu simpan"]
    Tank --> Recap["Lihat catatan pengisian dan rekap saat periode selesai"]
    Recap --> Check

    Check -->|"Ada yang jatuh tempo"| Alert["Tampilkan contoh: Waktunya ganti oli mesin!"]
    Check -->|"Belum jatuh tempo"| Home["Beranda motor aktif"]
    Alert --> Home

    Home -->|"Buka servis"| Service["Lihat jadwal dan riwayat tiap komponen"]
    Service -->|"Aktifkan pengingat"| Permission["Sistem Android meminta izin notifikasi"]
    Permission --> Home
    Service -->|"Sudah dikerjakan"| Done["Konfirmasi pekerjaan, tanggal dan odometer"]
    Service -->|"Catat beberapa pekerjaan"| Done
    Done --> Next["Perbarui jadwal komponen yang diservis"]
    Next --> Check

    Home -->|"Tambah motor"| Choose
    Home -->|"Ganti motor"| Switch["Pilih motor yang sudah tersimpan"]
    Switch --> Check
```

Selisih odometer dihitung sejak catatan sebelumnya meskipun ada hari yang terlewat. Rekap konsumsi muncul pada setiap pengisian penuh penutup, dengan menyertakan isi sebagian di dalam periode. Jadwal servis diperiksa setiap ada perubahan odometer, termasuk saat mencatat pengisian, dan saat aplikasi mengecek tanggal. Untuk motor lama, pengingat tiap pekerjaan mulai dari catatan servis pertama yang diketahui. Untuk motor baru, odometer dan tanggal awal bisa menjadi patokan untuk pekerjaan yang punya interval. Pengguna mengonfirmasi saat pekerjaannya selesai.
