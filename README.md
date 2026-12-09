# Predictor

**Aplikasi Prediksi Permintaan Produk & Perencanaan Persediaan Stok UMKM**

![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?style=flat-square&logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Drizzle_ORM-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Firebase Auth](https://img.shields.io/badge/Firebase-Auth_(Google)-FFCA28?style=flat-square&logo=firebase&logoColor=black)
![Chart.js](https://img.shields.io/badge/Chart.js-4-FF6384?style=flat-square&logo=chartdotjs&logoColor=white)

**Predictor** adalah aplikasi web interaktif yang dirancang dengan bahasa sehari-hari untuk membantu pemilik warung, toko kelontong, dan usaha grosir memperkirakan jumlah barang laku ke depan, menghitung stok cadangan (*Safety Stock*), menentukan batas minimum stok / batas wajib pesan lagi (*Reorder Point*), memantau tanggal kedaluwarsa multi-batch (**H-7**) dengan simulasi **FEFO** (*First Expired, First Out*), serta menghasilkan daftar belanja siap pakai dalam format Excel (`.xlsx`) dan Cetak/PDF.

> [!NOTE]
> **Konteks Akademik**  
> Proyek ini dikembangkan sebagai tugas mata kuliah **Probabilitas dan Statistika** — **Program Studi Rekayasa Perangkat Lunak, Universitas Pendidikan Indonesia (UPI)** oleh **Mahabarata Team** (versi `1.0.0`).

---

## Fitur Utama

Seluruh alur kerja analisis disatukan di bawah menu navigasi **Kelola Stok** dengan bilah 4 langkah terpadu:

1. **Input Dataset (`.csv` / `.xlsx` & Data Sampel UMKM)**
   - Unggah riwayat penjualan dalam format `.csv` (otomatis mendeteksi pemisah koma `,` atau titik koma `;`) maupun `.xlsx` (maksimal ~5,5 MB).
   - Unduh templat resmi `.xlsx` (dilengkapi sheet `Template_Dataset` dan `Panduan_Pengisian`) atau `.csv`.
   - Tombol **Gunakan Data Sampel UMKM** berisi 8 produk toko makanan & minuman harian (termasuk contoh hari toko tutup dan multi-batch kedaluwarsa).
   - Validasi rentang minimal **14 hari** per produk serta pengisian otomatis tanggal kosong (hari toko tutup) menjadi `0` terjual.

2. **Perkiraan Barang Laku (Auto-ARIMA & ETS)**
   - Perhitungan statistik dijalankan melalui microservice Python **FastAPI** (`pmdarima.auto_arima` & `statsmodels` Holt-Winters / ETS), dengan **fallback otomatis** ke mesin TypeScript bawaan bila layanan Python tidak aktif.
   - Mode bawaan **Hitungan Otomatis Terbaik** membandingkan **Auto-ARIMA** dan **ETS (Holt-Winters)** di balik layar dan memilih model dengan **RMSE** terkecil.
   - Opsi agregasi per **Hari** atau per **Minggu**, serta periode perkiraan cepat (**7 / 14 / 30 hari**) maupun **kustom (1–90 hari)** yang tersinkronisasi lintas halaman.
   - Grafik interaktif berbasis Chart.js lengkap dengan tooltip, garis riwayat penjualan, garis perkiraan laku, dan pita kisaran sepi–ramai (interval kepercayaan **80%** serta opsi **95%**).
   - Ringkasan dalam bahasa ramah pemilik toko (*tingkat kecocokan hitungan* & rata-rata meleset), disertai panel lipatan **Detail Teknis (Untuk Mahasiswa/Dosen)** untuk override metode (`AUTO` / `ARIMA` / `ETS`), nilai **MAPE**, **RMSE**, σ residual, serta sumber mesin hitung aktif.

3. **Pengaturan Stok & Simulasi Kedaluwarsa Multi-Batch (FEFO H-7)**
   - Pengaturan **Lama Barang Dikirim Supplier** (*Lead Time*, bawaan 3 hari, rentang 1–60 hari) dan **Tingkat Aman Anti-Kehabisan** (*Service Level*: **90% / 95% / 99%**).
   - Perhitungan otomatis **Stok Cadangan** (*Safety Stock*), **Batas Minimum Stok** (*Reorder Point* / batas wajib pesan lagi), dan **Jumlah yang Harus Dibeli Sekarang**.
   - Pengeluaran otomatis batch yang sudah kedaluwarsa dari stok aktif layak jual (`E < hari ini`).
   - Indikator peringatan **Hampir Kedaluwarsa** khusus rentang **H-7** (`0` sampai `7` hari ke depan), simulasi potensi barang hangus berbasis **FEFO**, dan peringatan masa simpan pendek jika jumlah belanja berisiko tidak habis sebelum kedaluwarsa.
   - Status stok berkode warna: **Segera Belanja** (merah), **Hampir Habis** (kuning), dan **Stok Aman** (hijau).

4. **Daftar Belanja & Ekspor Laporan**
   - Tabel rekapitulasi seluruh produk yang diurutkan otomatis dari yang paling mendesak (**Segera Belanja** → **Hampir Habis** → **Stok Aman**), dilengkapi pencarian, filter status/H-7, dan tombol hitung ulang massal.
   - **Ekspor Excel multi-sheet (`.xlsx`)** berisi 2 lembar berbahasa sehari-hari: **`Daftar Belanja`** dan **`Rincian Perkiraan Harian`** (dengan sanitasi anti *formula injection*).
   - **Cetak / Simpan PDF** dengan tata letak kop laporan A4 yang rapi.

---

## Teknologi yang Digunakan

| Lapisan | Teknologi / Library | Keterangan |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8 | Single Page Application (SPA) modular dengan hooks |
| **Styling & UI** | Tailwind CSS 4 (`@tailwindcss/vite`), Lucide React, Motion | Desain responsif *mobile-first*, ikon, dan transisi halus |
| **Grafik** | Chart.js 4, `react-chartjs-2` | Grafik deret waktu interaktif, tooltip, dan pita interval kepercayaan |
| **Backend** | Express 4, Node.js, `tsx`, Zod 4 | REST API, validasi payload, orkestrasi fallback, serta serving Vite / `dist/` |
| **Microservice Statistika** | Python 3.10+, FastAPI, Uvicorn, `statsmodels`, `pmdarima`, `pandas`, `numpy` | Perhitungan peramalan deret waktu **Auto-ARIMA** & **Holt-Winters / ETS** (`forecast-service/`) |
| **Database & ORM** | PostgreSQL (`pg`), Drizzle ORM, Drizzle Kit | 6 tabel relasional: `users`, `datasets`, `products`, `sales_histories`, `product_batches`, `forecasts` |
| **Autentikasi** | Firebase Authentication (`firebase`) & `firebase-admin` | Google Sign-In di klien dan verifikasi ID Token (`Bearer`) di server |
| **Spreadsheet** | ExcelJS 4 | Parsing impor `.xlsx`, pembuatan templat, dan ekspor laporan multi-sheet `.xlsx` |
| **Konfigurasi Env** | `dotenv` | Memuat variabel environment dari file `.env` |

---

## Prasyarat

Sebelum memulai instalasi secara lokal, pastikan lingkungan Anda sudah memenuhi kebutuhan berikut:

- **Node.js** versi **22 LTS atau lebih baru** (direkomendasikan `>= 22.18` karena skrip `npm start` menjalankan `node server.ts` secara langsung; proyek dikembangkan pada Node.js `v22.23.5`).
- **npm** (sudah terpasang bersama Node.js).
- **Python 3.10+** & **pip** (untuk menjalankan microservice peramalan FastAPI di `forecast-service/`).
- **PostgreSQL** (lokal maupun managed service seperti Cloud SQL) dengan 1 database kosong yang siap digunakan.
- **Proyek Firebase** dengan **Authentication → Sign-in method → Google** aktif (untuk login akun dan verifikasi token di server).

---

## Cara Instalasi

1. **Clone repositori ini**

   ```bash
   git clone https://github.com/AR-haidar/Predictor.git
   cd predictor
   ```

   *(Ganti `USERNAME/predictor` dengan URL repositori GitHub Anda.)*

2. **Pasang dependensi Node.js**

   ```bash
   npm install
   ```

3. **Siapkan virtual environment & dependensi Python (`forecast-service/`)**

   ```bash
   python3 -m venv forecast-service/.venv
   source forecast-service/.venv/bin/activate   # Windows PowerShell: forecast-service\.venv\Scripts\Activate.ps1
   pip install -r forecast-service/requirements.txt
   ```

4. **Siapkan file konfigurasi environment dan Firebase**

   ```bash
   cp .env.example .env
   ```

   Lengkapi nilai variabel di dalam `.env` serta siapkan file `firebase-applet-config.json` di root proyek (lihat bagian [Konfigurasi Environment](#konfigurasi-environment-env) di bawah).

5. **Terapkan skema database PostgreSQL (Drizzle Push)**

   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```

   Perintah ini akan membuat 6 tabel beserta relasi dan indeksnya pada skema `public`: `users`, `datasets`, `products`, `sales_histories`, `product_batches`, dan `forecasts`.

---

## Konfigurasi Environment (`.env`)

### Contoh `.env.example`

```env
# --- Server & Aplikasi ---
PORT=3000
NODE_ENV=development
APP_URL="http://localhost:3000"

# --- Database PostgreSQL (Koneksi Runtime Aplikasi) ---
SQL_HOST="127.0.0.1"
SQL_DB_NAME="predictor_db"
SQL_USER="predictor_app"
SQL_PASSWORD="ganti_dengan_password_app"

# --- Database PostgreSQL (Koneksi Admin untuk Migrasi / Drizzle Push) ---
SQL_ADMIN_USER="postgres"
SQL_ADMIN_PASSWORD="ganti_dengan_password_admin"

# --- Microservice Peramalan Python (FastAPI: forecast-service/) ---
PYTHON_FORECAST_URL="http://127.0.0.1:8000"
PYTHON_FORECAST_TIMEOUT_MS=15000

# --- Opsi Pengembangan Vite (Opsional) ---
DISABLE_HMR=false
```

### Penjelasan Variabel Environment

| Variabel | Wajib | Default | Deskripsi |
| :--- | :---: | :--- | :--- |
| `PORT` | Opsional | `3000` | Port server HTTP Express & antarmuka web. |
| `NODE_ENV` | Opsional | `development` | Mode runtime (`development` memakai Vite middleware; `production` menyajikan hasil build `dist/`). |
| `APP_URL` | Opsional | — | URL publik tempat aplikasi diakses (berguna saat deployment / rujukan OAuth). |
| `SQL_HOST` | Wajib | — | Alamat host/IP server PostgreSQL (mis. `127.0.0.1` atau IP/socket instance Cloud SQL). |
| `SQL_DB_NAME` | Wajib | — | Nama database PostgreSQL yang digunakan aplikasi. |
| `SQL_USER` | Wajib | — | Username PostgreSQL untuk query runtime aplikasi (`src/db/index.ts`). |
| `SQL_PASSWORD` | Wajib | — | Password untuk `SQL_USER`. |
| `SQL_ADMIN_USER` | Wajib (migrasi) | — | Username PostgreSQL dengan hak DDL untuk `drizzle-kit push` (`src/db/drizzle.config.ts`). Di lokal dapat disamakan dengan `SQL_USER`. |
| `SQL_ADMIN_PASSWORD` | Wajib (migrasi) | — | Password untuk `SQL_ADMIN_USER`. |
| `PYTHON_FORECAST_URL` | Opsional | `http://127.0.0.1:8000` | URL base microservice Python FastAPI untuk perhitungan Auto-ARIMA & ETS. |
| `PYTHON_FORECAST_TIMEOUT_MS` | Opsional | `15000` | Batas waktu tunggu (milidetik) sebelum backend otomatis fallback ke mesin TypeScript. |
| `DISABLE_HMR` | Opsional | `false` | Set ke `true` untuk menonaktifkan Hot Module Replacement & file watcher Vite. |

### Konfigurasi Firebase (`firebase-applet-config.json`)

Aplikasi memuat konfigurasi proyek Firebase dari file `firebase-applet-config.json` di root direktori (digunakan oleh `src/lib/firebase.ts` untuk Google Sign-In dan `src/lib/firebase-admin.ts` untuk verifikasi ID token). Contoh struktur dengan nilai *placeholder*:

```json
{
  "projectId": "your-firebase-project-id",
  "appId": "1:000000000000:web:xxxxxxxxxxxxxxxxxxxxxx",
  "apiKey": "YOUR_FIREBASE_WEB_API_KEY",
  "authDomain": "your-firebase-project-id.firebaseapp.com",
  "storageBucket": "your-firebase-project-id.firebasestorage.app",
  "messagingSenderId": "000000000000",
  "measurementId": "G-XXXXXXXXXX",
  "oAuthClientId": "000000000000-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx.apps.googleusercontent.com",
  "recaptchaSiteKey": "YOUR_RECAPTCHA_SITE_KEY"
}
```

> [!CAUTION]
> **Keamanan Kredensial**  
> File `.env*` (kecuali `.env.example`) sudah diabaikan melalui `.gitignore`. **Jangan pernah** menuliskan atau meng-commit password database, API key asli, maupun token rahasia ke repositori publik. Untuk verifikasi token `firebase-admin` di luar Google Cloud (misalnya server lokal tertentu), pastikan domain lokal (`localhost`) sudah terdaftar di *Authorized domains* Firebase Authentication dan kredensial proyek Firebase tersedia sesuai panduan Firebase Admin SDK.

---

## Cara Menjalankan Aplikasi

### Mode Pengembangan (*Development*)

Jalankan **2 layanan** di dua terminal terpisah (pastikan virtual environment Python aktif di Terminal 1):

**Terminal 1 — Microservice Peramalan Python (Port `8000`):**

```bash
source forecast-service/.venv/bin/activate
npm run dev:python
# atau langsung di dalam folder forecast-service/:
# uvicorn main:app --host 127.0.0.1 --port 8000
```

Cek kesehatan layanan Python melalui `http://127.0.0.1:8000/health`.

**Terminal 2 — Server Express + Frontend Vite (Port `3000`):**

```bash
npm run dev
```

Akses aplikasi di browser melalui:

```text
http://localhost:3000
```

> [!NOTE]
> **Fallback Otomatis**: Jika microservice Python di port `8000` belum dijalankan atau mengalami *timeout*, backend Express tetap berjalan tanpa error dan otomatis beralih ke mesin peramalan cadangan TypeScript (tercatat di log server maupun panel Detail Teknis).

### Pemeriksaan Tipe TypeScript (*Lint*)

```bash
npm run lint
```

### Mode Produksi (*Production*)

1. Build aset frontend ke folder `dist/`:

   ```bash
   npm run build
   ```

2. Jalankan server Express dalam mode produksi:

   ```bash
   NODE_ENV=production npm start
   ```

   *(Alternatif jika menggunakan Node.js di bawah v22.18 yang belum mendukung eksekusi `.ts` langsung: `NODE_ENV=production npx tsx server.ts`.)*

3. Buka `http://localhost:3000` (atau sesuai nilai `PORT` di `.env`).

---

## Format Dataset Input (`.csv` / `.xlsx`)

Baris pertama (header) file wajib memuat **6 kolom** berikut (tidak peka huruf besar/kecil; spasi/tanda hubung otomatis dinormalisasi ke garis bawah `_`):

| Kolom | Tipe / Format | Wajib | Keterangan |
| :--- | :--- | :---: | :--- |
| `Tanggal` | `YYYY-MM-DD` *(atau `DD/MM/YYYY`)* | Ya | Tanggal pencatatan transaksi/stok. Minimal rentang **14 hari** per produk. |
| `Nama_Produk` | Teks *(maks. 120 karakter)* | Ya | Nama barang. Untuk **multi-batch** di tanggal yang sama, tulis beberapa baris dengan `Nama_Produk` sama dan tanggal `Expired` berbeda. |
| `Satuan` | Teks | Ya | Satuan unit barang (mis. `botol`, `kotak`, `bungkus`, `cup`, `kg`, `pcs`). |
| `Jumlah_Terjual` | Angka bulat `>= 0` | Ya | Jumlah barang terjual pada tanggal tersebut. Tanggal toko tutup yang terlewat otomatis diisi `0`. |
| `Stok_Saat_Ini` | Angka bulat `>= 0` | Ya | Jumlah stok fisik pada batch tersebut. |
| `Expired` | `YYYY-MM-DD` atau kosong | Opsional | Tanggal kedaluwarsa batch. Kosongkan (atau isi `-`) untuk barang tanpa batas kedaluwarsa. |

Contoh cuplikan isi file `.csv`:

```csv
Tanggal,Nama_Produk,Satuan,Jumlah_Terjual,Stok_Saat_Ini,Expired
2026-11-01,Susu UHT Full Cream 1L,kotak,24,15,2026-11-18
2026-11-01,Susu UHT Full Cream 1L,kotak,0,40,2026-12-20
2026-11-01,Air Mineral 600ml,botol,48,120,
```

---

## Daftar Endpoint API Utama

Endpoint yang ditandai **Auth: Ya** memerlukan header `Authorization: Bearer <FIREBASE_ID_TOKEN>`.

| Method | Endpoint | Auth | Deskripsi |
| :---: | :--- | :---: | :--- |
| `GET` | `/api/templates/xlsx` | Tidak | Unduh templat dataset Excel (`.xlsx`) beserta panduan pengisian. |
| `GET` | `/api/templates/csv` | Tidak | Unduh templat dataset CSV (`.csv`). |
| `GET` | `/api/me` | Ya | Ambil profil akun & nama UMKM pengguna yang sedang masuk. |
| `PATCH` | `/api/me` | Ya | Perbarui nama pemilik dan nama UMKM. |
| `GET` | `/api/datasets` | Ya | Daftar seluruh dataset milik pengguna. |
| `POST` | `/api/datasets/sample` | Ya | Muat dataset sampel UMKM (8 produk makanan & minuman harian). |
| `POST` | `/api/datasets/import` | Ya | Unggah & validasi dataset `.csv`/`.xlsx` (payload JSON base64). |
| `GET` | `/api/datasets/:datasetId` | Ya | Ambil ringkasan dataset dan daftar produknya. |
| `DELETE` | `/api/datasets/:datasetId` | Ya | Hapus dataset beserta seluruh data terkait (cascade). |
| `GET` | `/api/products/:productId/history` | Ya | Ambil riwayat penjualan harian/mingguan dan prediksi terakhir produk. |
| `POST` | `/api/forecasts/run` | Ya | Jalankan peramalan (`AUTO` / `ARIMA` / `ETS`, `daily` / `weekly`, `horizonDays` `1–90`). |
| `PATCH` | `/api/products/:productId/settings` | Ya | Simpan `leadTimeDays` (`1–60`) dan `serviceLevel` (`0.9` / `0.95` / `0.99`), lalu hitung ulang stok. |
| `GET` | `/api/products/:productId/inventory` | Ya | Ambil hasil perencanaan stok, *Safety Stock*, *ROP*, dan simulasi batch FEFO (`?horizon=1..90`). |
| `GET` | `/api/datasets/:datasetId/recap` | Ya | Ambil rekapitulasi daftar belanja semua produk diurutkan berdasarkan urgensi (`?horizon=1..90`). |
| `POST` | `/api/datasets/:datasetId/recalculate` | Ya | Hitung ulang peramalan & rencana stok seluruh produk pada dataset. |
| `GET` | `/api/datasets/:datasetId/export/xlsx` | Ya | Unduh laporan Excel multi-sheet `.xlsx` (`?horizon=1..90`). |

### Endpoint Microservice Python (`forecast-service`, Port `8000`)

| Method | Endpoint | Deskripsi |
| :---: | :--- | :--- |
| `GET` | `/health` | Memeriksa status aktif layanan serta ketersediaan pustaka `statsmodels` dan `pmdarima`. |
| `POST` | `/forecast` | Menghitung Auto-ARIMA dan Holt-Winters / ETS untuk `horizonDays` (`1–90`) beserta metrik `RMSE`, `MAPE`, `residualStd`, dan interval kepercayaan `80%` / `95%`. |

---

## Tim Pengembang

**Mahabarata Team** — Program Studi Rekayasa Perangkat Lunak, Universitas Pendidikan Indonesia (UPI)  
Mata Kuliah: **Probabilitas dan Statistika**

### Mahasiswa Pengembang

| No | Nama Lengkap | NIM |
| :-: | :--- | :--- |
| 1 | Haidar Atqiya Rahman | `2410511` |
| 2 | Fadhil Anwar Ahsani | `2407136` |
| 3 | Vasya Thabarani | `2403152` |

### Dosen Pengampu

- **Muh. Asriadi AM, S.Pd., M.Pd.**
