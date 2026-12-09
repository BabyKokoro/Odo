# Model data dan diagram relasi aplikasi pencatatan motor

**Status** — Versi terbit 0.1.4. Model data versi 0.2.0 disetujui. [Kebutuhan produk](PRD.md) · [Spesifikasi teknis](SPEC.md)

## Catatan lokal dan katalog

Diagram ini menunjukkan relasi yang dipakai aplikasi. Profil, motor, dan catatan disimpan di IndexedDB. Model dan aturan servis berasal dari paket katalog yang tersedia offline. Aplikasi memeriksa relasi sebelum menyimpan transaksi IndexedDB.

```mermaid
erDiagram
    LOCAL_PROFILE ||--o{ VEHICLE : owns
    CATALOG_MODEL ||--o{ VEHICLE : identifies
    CATALOG_MODEL ||--o{ SERVICE_RULE : defines
    SERVICE_TASK ||--o{ SERVICE_RULE : schedules
    VEHICLE ||--o{ VEHICLE_INTERVAL : uses
    SERVICE_TASK ||--o{ VEHICLE_INTERVAL : customizes
    SERVICE_RULE o|--o{ VEHICLE_INTERVAL : suggests
    VEHICLE ||--o{ VEHICLE_EVENT : records
    VEHICLE_EVENT ||--o| REFUEL : describes
    FUEL_TYPE ||--o{ REFUEL : classifies
    VEHICLE_EVENT ||--o{ SERVICE_ITEM : includes
    SERVICE_TASK ||--o{ SERVICE_ITEM : completes
    LOCAL_PROFILE ||--o| PUSH_SYNC : enables

    LOCAL_PROFILE {
        string id PK
        string nickname
        string locale
        string active_vehicle_id FK "Opsional"
    }
    CATALOG_MODEL {
        string id PK
        string official_name
        string variant
        int model_year "Opsional jika belum terverifikasi"
        int tank_capacity_ml "Opsional jika belum terverifikasi"
        json specifications
        string image_path
        string source_url
    }
    VEHICLE {
        string id PK
        string profile_id FK
        string model_id FK
        string label
        date in_service_on "Opsional"
        bool factory_new
    }
    VEHICLE_EVENT {
        string id PK
        string vehicle_id FK
        string kind
        date occurred_on "Opsional untuk patokan riwayat"
        string local_time "Opsional untuk patokan riwayat"
        int odometer_meters "Opsional untuk patokan riwayat"
        datetime created_at
    }
    FUEL_TYPE {
        string id PK
        string name
        int default_price_rupiah_per_liter
        string price_region "Opsional"
        date price_as_of "Opsional"
    }
    REFUEL {
        string vehicle_event_id PK, FK
        string fuel_type_id FK
        int price_rupiah_per_liter
        int total_rupiah
        int volume_ml
        string entered_unit
        bool full_tank
    }
    SERVICE_TASK {
        string id PK
        string component_label_key
        string action_label_key
    }
    SERVICE_RULE {
        string id PK
        string model_id FK
        string service_task_id FK
        string basis
        int threshold_km "Opsional"
        int threshold_months "Opsional"
        int repeat_km "Opsional untuk pola pabrikan"
        int repeat_months "Opsional untuk pola pabrikan"
        string source_url
        string source_section
    }
    VEHICLE_INTERVAL {
        string vehicle_id PK, FK
        string service_task_id PK, FK
        int km "Opsional"
        int months "Opsional"
        string source_rule_id FK "Opsional untuk rekomendasi"
    }
    SERVICE_ITEM {
        string vehicle_event_id PK, FK
        string service_task_id PK, FK
    }
    PUSH_SYNC {
        string profile_id PK, FK
        string installation_id
        int current_revision
        int acknowledged_revision
        string installation_credential
    }
```

### Aturan integritas

- Satu profil lokal memakai bahasa `id` atau `en`. Motor aktif boleh kosong selama penyiapan. Jika diisi, motor aktif harus milik profil tersebut. Beberapa motor boleh memakai model katalog yang sama dan dibedakan lewat label di pemilih motor.
- Simpan odometer awal, catatan KM, pengisian bensin, dan servis dalam `VEHICLE_EVENT`. Simpan satu peristiwa odometer awal per motor. Urutkan riwayat berdasarkan waktu kejadian, waktu pembuatan, lalu ID. Simpan patokan riwayat yang diisi pengguna sebagai jenis peristiwa servis awal. Jika `factory_new` aktif, gunakan peristiwa odometer awal sebagai patokan jadwal yang punya interval. Untuk motor lama gunakan patokan riwayat atau pekerjaan servis pertama yang dicatat. Catatan odometer awal tidak membuat `SERVICE_ITEM`.
- Peristiwa bensin wajib memiliki satu `REFUEL`. Peristiwa servis atau patokan riwayat wajib memiliki sedikitnya satu `SERVICE_ITEM` untuk model motor yang sesuai. Satu pekerjaan hanya boleh muncul sekali dalam satu peristiwa. Riwayat memperbolehkan satu patokan awal per pekerjaan dan beberapa catatan servis selesai berikutnya.
- Harga per liter, nominal, dan volume pada `REFUEL` disimpan bersama saat transaksi dibuat. Riwayat mempertahankan angka itu ketika harga awal pada `FUEL_TYPE` berubah. Jenis masukan menyatakan angka asli pilihan pengguna.
- Rekap konsumsi dihitung dari pengisian penuh yang berurutan per motor. Ringkasan periode menggunakan ID `REFUEL` penutup sebagai identitas tampilan dan dihitung ulang dari transaksi asli saat riwayat berubah.
- Dasar jadwal `SERVICE_RULE` berasal dari panduan resmi dan bisa berupa tonggak awal, tonggak tetap dari pabrikan yang dapat berulang, interval sejak servis terakhir, atau pemeriksaan berdasarkan kondisi. Aturan terjadwal harus punya ambang kilometer atau bulan. Untuk aturan bersyarat tanpa kedua ambang, aplikasi menampilkan panduan tindakan tanpa menentukan jatuh tempo.
- Implementasi menyimpan `VEHICLE_INTERVAL` sebagai objek `Vehicle.intervals` di IndexedDB, dengan kunci ID pekerjaan, dan memakai `sourceRuleId` saat pengguna memilih rekomendasi. Interval yang sudah tersimpan mendapat prioritas atas katalog. Tanggal jatuh tempo dan progres dihitung dari peristiwa serta interval tersebut.
- Indeks utama untuk catatan memakai motor, tanggal, dan waktu. Untuk riwayat servis, indeks tambahan memakai ID pekerjaan. Simpan versi skema IndexedDB dan versi katalog secara terpisah. ID model dan pekerjaan yang masih dirujuk catatan lama tetap bisa dibaca setelah pembaruan. Jarak, konsumsi, sisa jarak, dan status servis dihitung dari catatan dan aturan sumbernya.
- Saat notifikasi diaktifkan, `PUSH_SYNC` menyimpan identitas dan kredensial instalasi untuk mengirim pembaruan. Aplikasi dapat membangun ulang daftar jadwal dari catatan saat perlu mengirim ulang revisi. Kredensial tetap berada di perangkat dan hash pembandingnya disimpan di layanan.

## Data layanan notifikasi

Cloudflare D1 diusulkan untuk menyimpan data di bawah ini. ID pengingat dibuat khusus untuk layanan. Data yang dikirim memuat waktu pengingat, kode pesan pekerjaan, pilihan bahasa, dan langganan push. Rincian motor, odometer, bensin, dan riwayat servis tetap di IndexedDB.

```mermaid
erDiagram
    PUSH_INSTALLATION ||--o{ PUSH_REMINDER : schedules

    PUSH_INSTALLATION {
        string id PK
        string credential_hash
        string push_endpoint
        string push_public_key
        string push_auth
        string locale
        int accepted_revision
        datetime updated_at
    }
    PUSH_REMINDER {
        string id PK
        string push_installation_id FK
        datetime due_at_utc
        string message_key
        string state
        datetime next_attempt_at_utc "Opsional"
        datetime locked_until_utc "Opsional"
        datetime sent_at_utc "Opsional"
    }
```

- ID pengingat stabil selama siklus servis yang sama. Revisi daftar yang diterima lebih lama diabaikan. Pengingat yang dibatalkan dihapus atau ditandai batal saat revisi terbaru diterima. Status terkirim tetap dikenali saat jadwal siklus yang sama dikirim ulang.
- Indeks waktu kirim dan status membantu Worker mengambil pengingat yang siap diproses. Penghapusan instalasi juga menghapus pengingat terkait. Data ini mendukung pengingat servis versi pertama. Model sinkronisasi catatan dan pemulihan HP dibahas pada versi berikutnya.

## Model data versi 0.2.0

Satu ruang data mewakili satu profil yang bisa dipakai di beberapa perangkat. D1 menyimpan satu salinan riwayat dengan nomor revisi per ruang. Salinan ini terdiri dari nama panggilan, motor, catatan asli dan interval pribadi mengikuti relasi lokal di atas. IndexedDB menyimpan salinan aktif dan revisi terakhir yang diterima. [Spesifikasi sinkronisasi](SPEC.md#spesifikasi-versi-020)

```mermaid
erDiagram
    SYNC_SPACE ||--o{ SYNC_DEVICE : authorizes
    SYNC_SPACE o|--o{ SYNC_INVITE : approves
    SYNC_DEVICE o|--o| PUSH_INSTALLATION : registers

    SYNC_SPACE {
        string id PK
        json records
        string recovery_hash UK
        int revision
    }
    SYNC_DEVICE {
        string id PK
        string space_id FK
        string credential_hash
        string label
        string push_id UK "Opsional"
    }
    SYNC_INVITE {
        string id PK
        string proof_hash
        string label
        datetime expires
        string device_id
        string space_id FK "Kosong sebelum persetujuan"
        datetime consumed "Opsional"
    }
    SYNC_ERASED_DEVICE {
        string id PK
        string credential_hash
    }
    SYNC_RETIRED_PUSH {
        string id PK
    }
    SYNC_ATTEMPT {
        string bucket PK
        datetime expires
        int count
    }
```

### Relasi, integritas, dan siklus penyimpanan

- Pertahankan ID motor dan catatan ketika impor. Riwayat bensin menyimpan angka pengisian asli. Riwayat servis dan patokan menyimpan daftar ID pekerjaan. Worker memeriksa relasi motor, catatan, dan interval sebelum menyimpan salinan.
- Setiap penulisan salinan memeriksa revisi ruang yang disepakati. D1 menaikkan revisi ketika perubahan diterima. Perangkat membandingkan salinan terakhir yang diterima, catatan terbaru di IndexedDB, dan salinan dari server. Catatan baru dengan ID yang sama diakui sekali. Perbedaan interval dibandingkan per motor dan pekerjaan.
- Undangan menyimpan bukti browser tujuan. Transaksi penukaran menandai undangan sudah dipakai dan menambahkan perangkat yang berwenang. Hapus undangan dan penghitung percobaan yang kedaluwarsa.
- Pengikatan instalasi push membutuhkan bukti akses untuk identitas sinkronisasi dan push. Tanda penghapusan berdiri sendiri dan hanya menyimpan ID perangkat serta hash pembanding. Perangkat yang kembali online memakainya untuk membedakan penghapusan dari gangguan jaringan. Penanda push yang dicabut mencegah permintaan lama mengaktifkan jadwal.
- IndexedDB menyimpan salinan terakhir yang dikonfirmasi dan catatan terbaru dalam transaksi yang sama. Perbedaan keduanya menjadi perubahan tertunda. Preferensi bahasa, pilihan motor aktif, izin push, cache, dan hasil hitung konsumsi serta progres dikelola di perangkat.
