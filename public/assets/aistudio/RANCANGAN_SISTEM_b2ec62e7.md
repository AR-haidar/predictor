# Rancangan Arsitektur Sistem & Spesifikasi Teknis: Aplikasi Predictor

**Nama Aplikasi:** Predictor  
**Konteks:** Tugas Mata Kuliah Probabilitas dan Statistika — Universitas Pendidikan Indonesia  
**Versi Rancangan:** `v1.0.0`  
**Arsitektur Utama:** Laravel 11+ (PHP 8.2+), MySQL, & FastAPI Microservice (Python)

---

## 1. Gambaran Umum & Tujuan Sistem

**Predictor** adalah aplikasi berbasis web untuk membantu pelaku Usaha Mikro, Kecil, dan Menengah (UMKM) memprediksi permintaan produk di masa mendatang dan merencanakan pengadaan stok secara terukur. Aplikasi ini mengombinasikan analisis deret waktu (*time-series forecasting*), teori probabilitas untuk stok pengaman (*safety stock*), serta manajemen kedaluwarsa (*expired batch tracking*) guna mencegah kekosongan stok (*stockout*) maupun kerugian akibat barang kedaluwarsa.

---

## 2. Peta Navigasi & Struktur Halaman

Aplikasi menerapkan sistem autentikasi (**Login & Register**) sehingga setiap akun UMKM memiliki ruang kerja, riwayat dataset, dan parameter stok yang terisolasi.

**Urutan Menu Navbar:**
`Beranda` → `1. Input Dataset` → `2. Prediksi Permintaan` → `3. Perencanaan Stok` → `4. Rekapitulasi` → `Tentang`

| Menu Navbar | Hak Akses | Deskripsi Fungsi & Konten Utama |
| :--- | :--- | :--- |
| **Beranda** | Publik *(Landing Page)* | Menampilkan identitas aplikasi **Predictor**, latar belakang masalah pengelolaan stok UMKM, visualisasi alur kerja 4 langkah, dan tombol CTA **"Mulai Analisis"** (mengarah ke *Login* jika belum masuk, atau langsung ke *Input Dataset* jika sudah login). |
| **1. Input Dataset** | Login | Fitur unggah file `.csv`/`.xlsx`, tombol unduh template terbaru (dengan kolom `Satuan` dan `Expired`), tombol **"Gunakan Data Sampel UMKM"**, ringkasan validasi dataset, dan tabel pratinjau data. |
| **2. Prediksi Permintaan** | Login | Filter pemilihan produk, agregasi data (`Harian` / `Mingguan`), pilihan metode prediksi (**Auto-ARIMA**, **ETS**, atau **Otomatis: Pilih Akurasi Terbaik**), horizon prediksi (`7`, `14`, atau `30 hari`), metrik akurasi (**MAPE** & **RMSE**), serta grafik interaktif (**Chart.js**) lengkap dengan *tooltip* dan pita interval kepercayaan 80% & 95%. |
| **3. Perencanaan Stok** | Login | Pengaturan *Lead Time* (bawaan 3 hari, dapat diubah per produk), tingkat ketersediaan stok (`90%`, `95%`, `99%`), rincian status *batch* kedaluwarsa, kartu status stok, serta kalkulasi *Safety Stock*, *Reorder Point* (ROP), dan Rekomendasi Jumlah Belanja. |
| **4. Rekapitulasi** | Login | Tabel daftar belanja seluruh produk yang diurutkan dari status paling mendesak, dilengkapi indikator peringatan *Expired* (H-7), serta tombol ekspor ke **Excel (`.xlsx` multi-sheet)** dan **Cetak / PDF**. |
| **Tentang** | Publik | Informasi identitas akademik (**Tugas Mata Kuliah Probabilitas dan Statistika — Universitas Pendidikan Indonesia**), profil tim pengembang (3 mahasiswa + 1 dosen pembimbing dengan data *dummy* sementara), versi aplikasi (`v1.0.0`), serta dokumentasi ringkas rumus matematika yang digunakan. |

---

## 3. Struktur Dataset & Skema Database MySQL

### 3.1. Format Kolom Template Dataset (`.csv` / `.xlsx`)
Untuk mendukung satuan produk yang dinamis serta pencatatan multi-*batch* kedaluwarsa pada satu produk yang sama, file unggahan menggunakan struktur kolom berikut:

1. `Tanggal` (`YYYY-MM-DD`) — Tanggal pencatatan transaksi/stok.
2. `Nama_Produk` (`String`) — Nama item produk.
3. `Satuan` (`String`) — Satuan unit barang (contoh: `botol`, `bungkus`, `pcs`, `kg`).
4. `Jumlah_Terjual` (`Integer >= 0`) — Kuantitas terjual pada tanggal tersebut.
5. `Stok_Saat_Ini` (`Integer >= 0`) — Jumlah stok fisik yang tersedia pada *batch* tersebut.
6. `Expired` (`YYYY-MM-DD`, *Nullable*) — Tanggal kedaluwarsa *batch* produk (boleh dikosongkan untuk produk non-kedaluwarsa).

**Aturan Validasi Dataset:**
* Setiap produk minimal harus memiliki **14 hari** data historis agar pola musiman mingguan dapat terdeteksi oleh model *time-series*.
* Jika terdapat tanggal yang terlewat (hari libur atau toko tutup), sistem secara otomatis melakukan *resampling* deret waktu dan mengisi nilai `Jumlah_Terjual = 0` pada tanggal kosong tersebut.

### 3.2. Entity-Relationship & Skema Tabel MySQL

1. **`users`**
   * `id` (BIGINT, PK)
   * `name` (VARCHAR)
   * `email` (VARCHAR, UNIQUE)
   * `password` (VARCHAR)
   * `umkm_name` (VARCHAR)
   * `created_at`, `updated_at` (TIMESTAMP)

2. **`datasets`**
   * `id` (BIGINT, PK)
   * `user_id` (BIGINT, FK → `users.id`)
   * `file_name` (VARCHAR)
   * `is_sample` (BOOLEAN, default: `false`)
   * `period_start` (DATE)
   * `period_end` (DATE)
   * `total_rows` (INT)
   * `created_at`, `updated_at` (TIMESTAMP)

3. **`products`**
   * `id` (BIGINT, PK)
   * `dataset_id` (BIGINT, FK → `datasets.id`)
   * `name` (VARCHAR)
   * `unit` (VARCHAR) — Satuan produk
   * `lead_time_days` (INT, default: `3`)
   * `service_level` (DECIMAL(4,2), default: `0.95`)
   * `created_at`, `updated_at` (TIMESTAMP)

4. **`sales_histories`**
   * `id` (BIGINT, PK)
   * `product_id` (BIGINT, FK → `products.id`)
   * `sale_date` (DATE)
   * `qty_sold` (INT)

5. **`product_batches`**
   * `id` (BIGINT, PK)
   * `product_id` (BIGINT, FK → `products.id`)
   * `recorded_date` (DATE)
   * `stock_qty` (INT)
   * `expired_date` (DATE, NULLABLE)
   * `is_expired` (BOOLEAN, default: `false`)

6. **`forecasts`**
   * `id` (BIGINT, PK)
   * `product_id` (BIGINT, FK → `products.id`)
   * `method_used` (ENUM: `'ARIMA'`, `'ETS'`)
   * `aggregation` (ENUM: `'daily'`, `'weekly'`)
   * `horizon_days` (INT)
   * `mape` (DECIMAL(8,4))
   * `rmse` (DECIMAL(10,4))
   * `residual_std` (DECIMAL(10,4))
   * `forecast_payload` (JSON) — Menyimpan array tanggal, nilai prediksi ($\hat{y}$), batas bawah/atas CI 80%, dan batas bawah/atas CI 95%
   * `created_at`, `updated_at` (TIMESTAMP)

---

## 4. Logika Bisnis `Expired` Multi-Batch

Misalkan $T_0$ adalah tanggal hari ini (saat analisis dijalankan) dan setiap produk $i$ memiliki sekumpulan batch $b \in B_i$ dengan jumlah stok $S_{i,b}$ dan tanggal kedaluwarsa $E_{i,b}$:

1. **Auto-Deduction Stok Kedaluwarsa:**
   Setiap batch yang memiliki tanggal kedaluwarsa sebelum hari ini ($E_{i,b} < T_0$) otomatis ditandai kedaluwarsa (`is_expired = true`) dan **dikeluarkan dari perhitungan stok layak jual**:
   $$S_{\text{aktif}} = \sum_{E_{i,b} \ge T_0 \ \lor \ E_{i,b} = \text{NULL}} S_{i,b}$$

2. **Indikator Peringatan H-7 (`Mendekati Expired`):**
   Jika terdapat batch aktif dengan selisih hari $0 \le (E_{i,b} - T_0) \le 7$, sistem menampilkan badge peringatan **`Mendekati Expired (H-X)`** pada halaman *Perencanaan Stok* dan *Rekapitulasi*, beserta informasi jumlah unit yang akan kedaluwarsa.

3. **Pengaruh Tanggal `Expired` terhadap Rekomendasi Belanja:**
   * **Penyesuaian Stok Hangus Sebelum Terjual ($S_{\text{efektif}}$):** Jika ada batch aktif yang akan kedaluwarsa di dalam rentang horizon prediksi ($T_0 \le E_{i,b} < T_0 + H$), dan jumlah stok batch tersebut melebihi akumulasi prediksi permintaan hingga tanggal $E_{i,b}$, maka selisih stok yang dipastikan hangus tersebut tidak dihitung sebagai stok efektif untuk memenuhi permintaan setelah tanggal $E_{i,b}$.
   * **Peringatan Risiko *Over-Order* (*Shelf-Life Warning*):** Sistem menghitung estimasi masa simpan rata-rata produk ($\overline{SL}$ dalam hari) dari riwayat dataset. Apabila total stok setelah pemesanan (`Rekomendasi Belanja + Stok Aktif`) diprediksi membutuhkan waktu habis lebih lama daripada $\overline{SL}$, sistem menampilkan peringatan risiko barang tidak habis terjual sebelum masa simpannya berakhir.

---

## 5. Formulasi Matematis (Probabilitas & Statistika)

### 5.1. Peramalan Permintaan & Evaluasi Akurasi
* **Auto-ARIMA:** Pencarian parameter optimal $(p,d,q)(P,D,Q)_s$ berbasis kriteria informasi Akaike (*AIC*) terkecil.
* **ETS (*Exponential Smoothing*):** Pemodelan komponen *Error*, *Trend*, dan *Seasonality* (*Holt-Winters*).
* **Metrik Evaluasi Galat:**
  $$\text{RMSE} = \sqrt{\frac{1}{n}\sum_{t=1}^{n}(y_t - \hat{y}_t)^2}, \qquad \text{MAPE} = \frac{100\%}{n}\sum_{t=1}^{n}\left|\frac{y_t - \hat{y}_t}{y_t}\right|$$
* **Pemilihan Model Otomatis:** Ketika pengguna memilih opsi *"Otomatis: pilih akurasi terbaik"*, sistem membandingkan hasil *in-sample* kedua metode dan memilih model dengan nilai **RMSE** terkecil.
* **Interval Kepercayaan (*Prediction Interval*):**
  $$\hat{y}_{T_0+h} \pm Z_{\gamma} \cdot \sigma_h$$
  dengan $Z_{80\%} = 1.28$ dan $Z_{95\%} = 1.96$.

### 5.2. Perencanaan Persediaan Stok
* **Stok Pengaman (*Safety Stock*):**
  $$SS = \left\lceil Z_{\alpha} \times \sigma_e \times \sqrt{L} \right\rceil$$
  Keterangan:
  * $Z_{\alpha}$: Skor distribusi normal standar sesuai tingkat ketersediaan ($90\% \rightarrow 1.28$, $95\% \rightarrow 1.65$, $99\% \rightarrow 2.33$).
  * $\sigma_e$: Standar deviasi residual dari model prediksi terpilih.
  * $L$: Waktu tunggu pengiriman supplier (*lead time*) dalam hari.

* **Titik Pemesanan Kembali (*Reorder Point* / ROP):**
  $$ROP = \left\lceil \sum_{k=1}^{L} \hat{y}_{T_0 + k} + SS \right\rceil$$

* **Rekomendasi Jumlah Belanja ($Q_{\text{order}}$):**
  $$Q_{\text{order}} = \max\left(0,\ \left\lceil \sum_{k=1}^{H} \hat{y}_{T_0 + k} + SS - S_{\text{efektif}} \right\rceil\right)$$
  *(dengan $H$ adalah horizon prediksi dalam hari, misal 7, 14, atau 30 hari).*

### 5.3. Ambang Batas Status Stok
* **Segera Belanja (Merah):** $S_{\text{aktif}} \le ROP$
* **Stok Menipis (Kuning):** $ROP < S_{\text{aktif}} \le 1.25 \times ROP$
* **Stok Aman (Hijau):** $S_{\text{aktif}} > 1.25 \times ROP$

---

## 6. Arsitektur Hybrid & Strategi Deployment

```text
┌───────────────────────────────────────┐
│   Browser (Laravel Blade + Chart.js)  │
└───────────────────┬───────────────────┘
                    │ HTTP / Blade View
                    ▼
┌───────────────────────────────────────┐       ┌─────────────────────────┐
│        Laravel Backend (PHP 8.2+)     │◄─────►│     MySQL Database      │
└───────────────────┬───────────────────┘       └─────────────────────────┘
                    │ REST API (POST JSON)
                    ▼
┌───────────────────────────────────────┐
│     FastAPI Microservice (Python)     │
│      statsmodels & pmdarima           │
└───────────────────────────────────────┘
```

### Strategi Deployment (Lokal & Hosting Gratis)
1. **Laravel + MySQL:**
   * Dapat dijalankan di lingkungan lokal (*Laragon / XAMPP / Valet*) saat pengembangan maupun presentasi kelas.
   * Mendukung deployment gratis di **Railway**, **Render**, **Koyeb** (berbasis container Docker), atau penyedia *shared hosting* PHP gratis dengan database MySQL eksternal (seperti *Aiven* atau *TiDB Cloud*).
2. **FastAPI Microservice (`/forecast-service`):**
   * Ditempatkan pada direktori terpisah berisi `main.py`, `requirements.txt`, dan `Dockerfile` agar dapat di-deploy secara terpisah ke layanan hosting Python gratis seperti **Hugging Face Spaces** atau **Render**.
3. **Mekanisme *Fallback* Toleran Gangguan:**
   * Permintaan HTTP dari Laravel ke FastAPI dilengkapi batas waktu (`Http::timeout(25)`). Apabila layanan gratis mengalami *cold-start* atau sedang tidak dapat dijangkau, Laravel otomatis menjalankan fungsi cadangan (*fallback* *Moving Average / Simple Exponential Smoothing* berbasis PHP murni) sehingga aplikasi tetap berjalan lancar tanpa error.

---

## 7. Spesifikasi Ekspor Laporan Rekapitulasi

1. **Ekspor Excel (`.xlsx` menggunakan `Maatwebsite/Laravel-Excel`):**
   * **Sheet 1 — `Rekapitulasi Belanja`:** Tabel utama seluruh produk yang diurutkan berdasarkan prioritas belanja (`Segera Belanja` → `Stok Menipis` → `Stok Aman`), mencakup kolom `Nama Produk`, `Satuan`, `Stok Aktif`, `Stok Expired (Dihapus)`, `Peringatan Expired (H-7)`, `Prediksi Permintaan`, `Safety Stock`, `Titik Pesan Kembali`, `Rekomendasi Belanja`, dan `Status Stok`.
   * **Sheet 2 — `Detail Prediksi Harian`:** Rincian angka prediksi per tanggal untuk setiap produk beserta batas bawah/atas interval kepercayaan 80% & 95%, metode yang digunakan, serta nilai MAPE & RMSE.
2. **Ekspor PDF (`barryvdh/laravel-dompdf`):**
   * Dokumen siap cetak ukuran A4 yang memuat kop identitas UMKM, parameter perencanaan yang aktif, dan tabel daftar belanja supplier.

---

## 8. Tahapan Implementasi Selanjutnya

1. **Penerapan Desain Antarmuka:** Mengintegrasikan panduan visual dari file `DESIGN.md` ke dalam *layout* Blade Laravel.
2. **Inisialisasi Proyek Laravel & Migrasi Database:** Membuat autentikasi, skema tabel MySQL, seeder **Data Sampel UMKM** (lengkap dengan variasi tanggal *expired*), serta fitur impor/ekspor Excel.
3. **Pembuatan Microservice FastAPI:** Membangun endpoint `/api/forecast` dengan `pmdarima` dan `statsmodels`.
4. **Integrasi Grafik & Logika Stok:** Menghubungkan respons API ke **Chart.js** dan menguji seluruh skenario perhitungan *Safety Stock*, *ROP*, serta *Expired Batch*.