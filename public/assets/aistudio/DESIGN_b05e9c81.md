# Panduan Sistem Desain UI/UX, Aksesibilitas & SEO: Aplikasi Predictor

**Nama Aplikasi:** Predictor  
**Framework CSS:** Tailwind CSS (v3.4+ / v4)  
**Tipografi:** Plus Jakarta Sans & JetBrains Mono  
**Pendekatan Desain:** *Clean SaaS & Data-Centric UI, Mobile-First, WCAG 2.1 AA Compliant*

---

## 1. Filosofi Desain & Identitas Visual

**Predictor** dirancang untuk pelaku UMKM yang membutuhkan kejelasan informasi dalam mengambil keputusan pengadaan stok. Oleh karena itu, desain mengutamakan **kejernihan visual (*visual clarity*)**, **pengurangan beban kognitif**, dan **hierarki data yang tegas**—hindari dekorasi berlebihan agar fokus pengguna tertuju pada angka prediksi, status stok, dan peringatan kedaluwarsa (*expired*).

### 1.1. Palet Warna (Semantik & Kontras Aman WCAG AA)
Seluruh pasangan warna teks dan latar belakang wajib memenuhi rasio kontras minimal **4.5:1** untuk teks normal dan **3:1** untuk teks besar/komponen UI.

* **Warna Utama (*Brand Primary*):**
  * **Deep Navy (`#0B2A45` / `slate-900` custom):** Digunakan untuk *navbar* utama, teks *heading* utama, dan kontras struktural. Memberikan kesan profesional, stabil, dan tepercaya.
  * **Emerald Growth (`#0B7A55` / `emerald-700`):** Warna aksen utama untuk tombol aksi positif (*CTA Utama*, *"Gunakan Data Sampel"*, *"Ekspor Laporan"*), penanda langkah aktif, dan garis tren prediksi.
  * **Ocean Blue (`#0B5FA5` / `sky-700`):** Warna aksi sekunder untuk navigasi lanjutan, tombol unggah file, serta garis data penjualan historis aktual.

* **Warna Permukaan & Latar (*Surface & Neutral*):**
  * **Canvas Background (`#F3F6F9` / `slate-50`):** Latar belakang halaman lembut untuk mengurangi kelelahan mata saat membaca tabel angka.
  * **Card Surface (`#FFFFFF`):** Latar belakang kartu konten dengan border tipis `#D5E0EA` (`slate-200`) dan bayangan halus (`shadow-xs`).
  * **Teks Utama (`#10283C`):** Kontras sangat tinggi di atas putih (>13:1).
  * **Teks Sekunder / Muted (`#51687C`):** Untuk label formulir, subjudul, dan petunjuk (*hint*), tetap memenuhi rasio kontras >5.5:1.

* **Warna Status Stok & Kedaluwarsa (*Semantic Status Badges*):**
  * **Segera Belanja / Expired (`Danger`):** Latar `#FDE8E6` (`red-100`), teks `#9F1D12` (`red-900`), ikon/aksen `#B42318`.
  * **Stok Menipis / Mendekati Expired H-7 (`Warning`):** Latar `#FEF0CC` (`amber-100`), teks `#80420A` (`amber-900`), ikon/aksen `#B54708`.
  * **Stok Aman (`Success`):** Latar `#DDF3E8` (`emerald-100`), teks `#0B6B49` (`emerald-900`), ikon/aksen `#0B7A55`.

---

## 2. Hierarki Visual, Tipografi & Whitespace

### 2.1. Skala Tipografi Proporsional
Menggunakan font **`Plus Jakarta Sans`** untuk antarmuka utama dan **`JetBrains Mono`** (atau *monospace* sistem) dengan kelas Tailwind `tabular-nums` untuk seluruh angka di tabel, kartu metrik, dan kode kolom dataset agar deretan angka sejajar vertikal.

* **H1 (Judul Halaman Utama):** `text-2xl sm:text-3xl font-extrabold tracking-tight text-[#10283C] leading-tight` (1 tag `<h1>` per halaman).
* **H2 (Judul Seksi / Kartu):** `text-lg font-bold text-[#10283C] leading-snug`.
* **H3 (Sub-seksi / Judul Metrik / FAQ):** `text-base font-bold text-[#10283C]`.
* **Teks Lead / Pengantar Halaman:** `text-sm sm:text-base text-[#3C556A] leading-relaxed max-w-3xl`.
* **Teks Body & Tabel:** `text-sm text-[#10283C] leading-normal`.
* **Label & Caption / Hint:** `text-xs font-semibold tracking-wide text-[#51687C]`.

### 2.2. Aturan Ruang Kosong (*Whitespace*)
* **Kontainer Utama:** `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`.
* **Jarak Vertikal Antar-Seksi:** `py-8 sm:py-10` dengan jarak antar-komponen utama `space-y-6`.
* **Padding Internal Kartu:** `p-5 sm:p-6` dengan sudut membulat `rounded-2xl` dan jarak antar-elemen dalam kartu `gap-4` atau `gap-5`.
* **Target Sentuh (*Touch Target*):** Seluruh tombol, *tab*, dan *input* memiliki tinggi minimal `min-h-[44px]` agar nyaman diketuk di layar ponsel.

---

## 3. Sistem Navigasi & Komponen Struktural

### 3.1. Navbar Utama (Sticky & Mobile-First)
* **Desktop (`lg:` ke atas):** Menampilkan merek **Predictor** di sisi kiri, diikuti 6 tautan menu utama secara horizontal (`Beranda`, `1. Input Dataset`, `2. Prediksi Permintaan`, `3. Perencanaan Stok`, `4. Rekapitulasi`, `Tentang`), serta tombol/menu profil pengguna (*Login / Nama UMKM & Logout*) di sisi kanan.
* **Mobile (`< lg`):** Menampilkan merek **Predictor** dan tombol *hamburger menu* (`aria-expanded`, `aria-controls`) yang membuka laci navigasi vertikal penuh dengan indikator langkah bernomor (`1`–`4`) yang jelas.
* **Indikator Halaman Aktif:** Tab aktif ditandai dengan latar putih `#FFFFFF`, teks gelap `#0B2A45`, lencana nomor hijau `#0B7A55`, serta atribut `aria-current="page"`.

### 3.2. Breadcrumb & Stepper Alur Kerja
* **Breadcrumb:** Ditempatkan tepat di bagian atas `<main>` pada setiap halaman interior (selain Beranda) menggunakan struktur `<nav aria-label="Breadcrumb">` dan daftar terurut `<ol>`:
  * Contoh: `Beranda / Langkah 2: Prediksi Permintaan`
* **Stepper Ringkas (Progress Bar):** Pada halaman langkah 1–4, tampilkan indikator progres visual agar pengguna selalu tahu di tahap mana mereka berada dan dapat berpindah langkah dengan mudah.

### 3.3. Komponen Pendukung Tambahan (Keterbacaan & Edukasi UMKM)
1. **Accordion FAQ (Tanya Jawab Interaktif):**
   * Ditempatkan di bagian bawah halaman **Beranda** dan **Tentang** menggunakan elemen HTML native `<details>` dan `<summary>` (atau kontrol ARIA interaktif) untuk menjawab pertanyaan umum UMKM (misal: *"Berapa minimal hari data penjualan yang dibutuhkan?"*, *"Bagaimana cara kerja peringatan Expired H-7?"*, *"Apa perbedaan metode Auto-ARIMA dan ETS?"*).
2. **Kartu Ringkasan Metrik (KPI Cards):**
   * Menampilkan 3–4 metrik kunci secara berdampingan (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4`) dengan angka besar (`text-3xl font-extrabold tabular-nums`), satuan jelas, dan keterangan singkat 1 baris di bawahnya.
3. **Kartu Informasi / Panduan Kontekstual (*Callout Box*):**
   * Kotak informasi ringan dengan ikon di setiap halaman kompleks (seperti penjelasan arti warna status stok dan cara membaca interval kepercayaan 80% & 95%).

---

## 4. Tata Letak Responsif per Halaman (Mobile-First)

1. **Beranda (Landing Page Publik):**
   * **Hero Section:** Grid 2 kolom di desktop (`lg:grid-cols-12`), 1 kolom di mobile. Sisi kiri memuat *eyebrow badge*, `<h1>` proposisi nilai utama, deskripsi singkat masalah stok UMKM, dan tombol CTA **"Mulai Analisis"** (`bg-[#0B7A55]`). Sisi kanan menampilkan ilustrasi/kartu pratinjau visualisasi prediksi permintaan dan status stok.
   * **Alur Kerja 4 Langkah:** Grid responsif (`grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5`) yang menjelaskan langkah 1 hingga 4.
   * **Fitur Utama & Accordion FAQ:** Penjelasan keunggulan fitur (Prediksi Otomatis, Perhitungan *Safety Stock*, Deteksi *Expired* H-7) diikuti daftar FAQ.
2. **1. Input Dataset:**
   * Grid asimetris di desktop (`lg:grid-cols-12`): 5 kolom kiri untuk area *drag-and-drop* unggah `.csv`/`.xlsx`, tombol *"Gunakan Data Sampel UMKM"*, tombol unduh template, dan daftar kolom wajib (`Tanggal`, `Nama_Produk`, `Satuan`, `Jumlah_Terjual`, `Stok_Saat_Ini`, `Expired`); 7 kolom kanan untuk kartu ringkasan statistik dataset dan tabel pratinjau responsif (`overflow-x-auto`).
3. **2. Prediksi Permintaan:**
   * Bilah filter horizontal yang melipat rapi di mobile (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4`), diikuti kartu metrik akurasi (**MAPE**, **RMSE**, **Total Prediksi**), dan kontainer grafik **Chart.js** responsif (`aspect-[16/9]` di desktop, `aspect-[4/3]` di mobile).
4. **3. Perencanaan Stok:**
   * Layout 2 kolom (`lg:grid-cols-12`): 4 kolom kiri untuk panel pengaturan parameter (*Produk*, *Lead Time*, *Service Level 90%/95%/99%*), 8 kolom kanan untuk banner peringatan status stok & *batch expired*, 4 kartu KPI perhitungan (*Prediksi*, *Safety Stock*, *Titik Pesan Kembali*, *Rekomendasi Belanja*), dan rincian daftar *batch* kedaluwarsa.
5. **4. Rekapitulasi:**
   * Header dengan tombol aksi **Ekspor Excel (`.xlsx`)** dan **Cetak / PDF**, 4 kartu ringkasan status seluruh produk, dan tabel rekapitulasi utama yang dapat digulir horizontal di layar kecil (`overflow-x-auto`) dengan kolom nama produk tetap terbaca jelas.
6. **Tentang:**
   * Profil akademik (**Tugas Mata Kuliah Probabilitas dan Statistika — Universitas Pendidikan Indonesia**), kartu profil tim pengembang (3 mahasiswa + 1 dosen pembimbing dalam `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`), lencana versi aplikasi (`v1.0.0`), dan kartu dokumentasi rumus matematis (Auto-ARIMA, ETS, *Safety Stock*, ROP).

---

## 5. HTML Semantik, Aksesibilitas & Praktik Terbaik SEO

### 5.1. Struktur Dokumen HTML Semantik
Setiap halaman wajib mengikuti hierarki tag semantik berikut tanpa menggunakan `<div>` berlebihan untuk struktur utama:

```html
<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>[Nama Halaman] — Predictor | Prediksi Permintaan & Stok UMKM</title>
  <meta name="description" content="[Deskripsi spesifik halaman 140-160 karakter]">
  <!-- Open Graph & Canonical -->
</head>
<body class="bg-[#F3F6F9] text-[#10283C] antialiased flex flex-col min-h-screen">
  <a href="#main-content" class="sr-only focus:not-sr-only ...">Lewati ke konten utama</a>
  
  <header class="sticky top-0 z-40 bg-[#0B2A45] text-white">
    <nav aria-label="Navigasi Utama">...</nav>
  </header>

  <main id="main-content" class="flex-1">
    <nav aria-label="Breadcrumb">...</nav>
    <article>
      <header>
        <h1>...</h1>
      </header>
      <section aria-labelledby="section-heading-1">
        <h2 id="section-heading-1">...</h2>
      </section>
    </article>
  </main>

  <footer class="bg-white border-t border-[#D5E0EA] mt-auto">
    <!-- Identitas Aplikasi, Tautan Cepat, & Kredit Akademik UPI -->
  </footer>
</body>
</html>
```

### 5.2. Checklist SEO & Aksesibilitas Wajib
* **Metadata Dinamis per Halaman:** Setiap rute memiliki `<title>` unik dan `<meta name="description">` yang relevan dengan kata kunci *prediksi permintaan UMKM*, *perencanaan stok*, dan *manajemen kedaluwarsa*.
* **Hierarki Heading Ketat:** Tidak boleh melompati tingkat heading (misalnya langsung dari `<h1>` ke `<h4>`). Satu halaman hanya memiliki satu `<h1>`.
* **Atribut `alt` & ARIA pada Visual:**
  * Seluruh elemen `<img>` wajib memiliki atribut `alt` yang deskriptif (atau `alt=""` jika murni dekoratif).
  * Ikon SVG dekoratif wajib diberi `aria-hidden="true"`.
  * Elemen `<canvas>` grafik Chart.js dibungkus kontainer dengan `role="img"` dan `aria-label` yang merangkum hasil tren grafik, serta dilengkapi opsi tabel data ringkas di bawahnya agar ramah pembaca layar (*screen reader*).
* **Aksesibilitas Formulir & Fokus Keyboard:**
  * Setiap `<input>` dan `<select>` wajib terhubung dengan `<label for="...">`.
  * Status fokus keyboard terlihat jelas menggunakan utilitas Tailwind `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B5FA5]`.
  * Status tidak hanya bergantung pada warna: setiap badge status stok selalu menggabungkan **warna + ikon bentuk berbeda + teks eksplisit** (*Segera Belanja*, *Stok Menipis*, *Stok Aman*).