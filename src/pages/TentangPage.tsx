import { useState } from 'react';
import { ChevronDown, GraduationCap, Store } from 'lucide-react';
import { StockStatusBadge } from '../components/StatusBadges';

interface TeamMember {
  initials: string;
  name: string;
  idLabel: string;
  badge: string;
  role: string;
  photoSrc: string;
  photoAlt: string;
  focus: string;
}

const TEAM_MEMBERS: TeamMember[] = [
  {
    initials: 'HA',
    name: 'Haidar Atqiya Rahman',
    idLabel: 'NIM 2410511',
    badge: 'Mahasiswa · RPL UPI',
    role: 'Ketua Tim & Perancang Sistem',
    photoSrc: '/src/assets/images/Haidar.jpg',
    photoAlt:
      'Foto profil studio Haidar Atqiya Rahman, Ketua Tim dan Perancang Sistem Mahabarata Team UPI',
    focus: 'Merancang arsitektur database SQL, keamanan login Google, serta alur kerja aplikasi.',
  },
  {
    initials: 'FA',
    name: 'Fadhil Anwar Ahsani',
    idLabel: 'NIM 2407136',
    badge: 'Mahasiswa · RPL UPI',
    role: 'Pengembang Model Statistik & Data',
    photoSrc: '/src/assets/images/Fadhil.JPG',
    photoAlt:
      'Foto profil studio Fadhil Anwar Ahsani, Pengembang Model Statistik dan Data Mahabarata Team UPI',
    focus: 'Menyusun hitungan otomatis Auto-ARIMA, ETS, evaluasi galat, dan simulasi kedaluwarsa.',
  },
  {
    initials: 'VT',
    name: 'Vasya Thabarani',
    idLabel: 'NIM 2403152',
    badge: 'Mahasiswa · RPL UPI',
    role: 'Pengembang Antarmuka & Pengalaman Pengguna',
    photoSrc: '/src/assets/images/Vasya.JPG',

    photoAlt:
      'Foto profil studio Vasya Thabarani, Pengembang Antarmuka dan Pengalaman Pengguna Mahabarata Team UPI',
    focus: 'Mendesain tampilan ramah pemilik warung, pencarian barang, grafik, dan cetak laporan.',
  },
  {
    initials: 'MA',
    name: '	Muh. Asriadi AM, S.Pd., M.Pd.',
    idLabel: '',
    badge: 'Dosen Pembimbing',
    role: 'Dosen Pengampu Mata Kuliah Probabilitas dan Statistika',
    photoSrc: '/src/assets/images/PaAdi.jpeg',
    photoAlt:
      'Foto profil studio Muh. Asriadi AM, S.Pd., M.Pd., Dosen Pengampu Mata Kuliah Probabilitas dan Statistika UPI',
    focus: 'Membimbing ketepatan konsep probabilitas, peramalan deret waktu, dan validasi stok.',
  },
];

const SHOPKEEPER_GUIDE = [
  {
    num: '01',
    title: 'Membaca Kebiasaan Pembeli',
    desc: 'Dari catatan minimal 14 hari terakhir, Predictor mengenali barang mana yang stabil, mana yang sedang naik, dan hari apa toko biasanya paling ramai.',
  },
  {
    num: '02',
    title: 'Menyiapkan Stok Cadangan',
    desc: 'Kalau sewaktu-waktu pembeli datang lebih ramai saat pesanan dari supplier masih di jalan, stok cadangan menjaga rak Anda tetap terisi.',
  },
  {
    num: '03',
    title: 'Menyingkirkan Barang Kedaluwarsa',
    desc: 'Stok yang sudah lewat tanggal otomatis dikeluarkan dari hitungan. Barang yang tersisa 7 hari lagi atau kurang diberi tanda kuning agar dijual lebih dulu.',
  },
  {
    num: '04',
    title: 'Mengingatkan Belanja Berlebihan',
    desc: 'Jika jumlah belanja diperkirakan tidak sempat habis sebelum tanggal kedaluwarsa tiba, aplikasi langsung memberi peringatan agar modal Anda aman.',
  },
];

const METHODOLOGY_FAQ = [
  {
    q: 'Mengapa mode otomatis memilih model berdasarkan RMSE, bukan hanya MAPE?',
    a: 'MAPE dapat membengkak atau tidak terdefinisi ketika ada penjualan harian bernilai 0 (misalnya hari toko tutup). RMSE mengukur akar rata-rata kuadrat galat dalam satuan unit asli produk sehingga lebih stabil dan selaras dengan standar deviasi residual (σ_e) pada rumus Safety Stock.',
  },
  {
    q: 'Bagaimana MAPE dihitung jika ada tanggal toko tutup (jumlah terjual = 0)?',
    a: 'Tanggal toko tutup tetap diisi 0 untuk menjaga kelengkapan deret waktu harian. Namun saat menghitung persentase galat MAPE, evaluasi hanya dilakukan pada hari dengan penjualan aktual positif (y_t > 0) untuk menghindari pembagian dengan nol.',
  },
  {
    q: 'Bagaimana prinsip FEFO bekerja pada stok multi-batch?',
    a: 'FEFO (First Expired, First Out) mengasumsikan kloter barang yang paling cepat kedaluwarsa dijual lebih dulu. Jika jumlah stok pada kloter tersebut melebihi total perkiraan laku hingga tanggal kedaluwarsanya, selisihnya dicatat sebagai potensi hangus dan dikeluarkan dari stok efektif (S_efektif).',
  },
];

function TeamPortrait({ member }: { member: TeamMember }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div
        className="w-full aspect-square rounded-xl bg-[#fafafa] border border-[#f2f2f3] flex items-center justify-center"
        aria-label={member.photoAlt}
      >
        <span className="font-mono text-2xl font-semibold text-[#030712] tracking-tight">
          {member.initials}
        </span>
      </div>
    );
  }

  return (
    <div className="w-full aspect-square rounded-xl overflow-hidden bg-[#fafafa] border border-[#f2f2f3]">
      <img
        src={member.photoSrc}
        alt={member.photoAlt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover object-top"
      />
    </div>
  );
}

export function TentangPage() {
  return (
    <article className="space-y-16">
      {/* Header / Academic Context */}
      <header className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pb-10 border-b border-[#f2f2f3]">
        <div className="lg:col-span-7 space-y-4">
          <div className="inline-flex items-center gap-2 eyebrow-mono text-[#00a6f4]">
            <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>MAHABARATA TEAM · PRODI RPL UPI · V1.0.0</span>
          </div>
          <h1 className="text-3xl sm:text-[2.6rem] font-semibold tracking-[-0.03em] text-[#030712] leading-[1.1]">
            Tentang Predictor
          </h1>
          <p className="text-[16px] text-[#364153] leading-relaxed">
            <strong>Predictor</strong> dikembangkan oleh <strong>Mahabarata Team</strong> dari{' '}
            <strong>Program Studi Rekayasa Perangkat Lunak</strong>,{' '}
            <strong>Universitas Pendidikan Indonesia (UPI)</strong> sebagai proyek terapan mata
            kuliah <strong>Probabilitas dan Statistika</strong>.
          </p>
          <p className="text-[15px] text-[#4a5565] leading-relaxed">
            Aplikasi ini berfungsi untuk membantu pemilik warung, 
            toko kelontong, dan grosir dalam memprediksi kebutuhan stok. 
            Peramalan statistik disajikan dalam bentuk yang sederhana 
            dan mudah dipahami, sehingga dapat langsung digunakan 
            tanpa perlu memahami istilah matematika.
          </p>
        </div>

        <div className="lg:col-span-5">
          <div className="sheet-frame rounded-2xl">
            <figure className="bg-white rounded-xl p-4 space-y-2.5">
              <div className="drafting-stage rounded-lg border border-[#f2f2f3] p-2 overflow-hidden">
                <img
                  src="/assets/forecast-methodology.svg"
                  alt="Ilustrasi cara kerja Predictor: menggabungkan catatan penjualan kemarin (garis biru) menjadi perkiraan barang laku ke depan (garis hijau tebal) beserta kisaran ramai sampai sepi."
                  width={640}
                  height={220}
                  className="w-full h-auto rounded"
                />
              </div>
              <figcaption className="text-[13px] text-[#6a7282]">
                Skema sederhana dari catatan penjualan harian menjadi daftar belanja siap pakai.
              </figcaption>
            </figure>
          </div>
        </div>
      </header>

      {/* Mahabarata Team Portrait Grid */}
      <section aria-labelledby="team-heading" className="space-y-6">
        <header className="space-y-2 max-w-2xl">
          <p className="eyebrow-mono text-[#f6339a]">TIM PENGEMBANG</p>
          <h2
            id="team-heading"
            className="text-2xl sm:text-[2rem] font-semibold tracking-[-0.03em] text-[#030712]"
          >
            Mahabarata Team
          </h2>
          <p className="text-[15px] text-[#4a5565] leading-relaxed">
            Program Studi Rekayasa Perangkat Lunak — Universitas Pendidikan Indonesia (UPI).
          </p>
        </header>

        <div className="sheet-frame rounded-2xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {TEAM_MEMBERS.map((member) => (
              <div
                key={member.name}
                className="bg-white rounded-xl p-4 sm:p-5 flex flex-col gap-4"
              >
                <TeamPortrait member={member} />

                <div className="space-y-1.5 flex-1">
                  <span className="inline-block font-mono text-[11px] font-medium text-[#4a5565] bg-[#fafafa] border border-[#f2f2f3] rounded-md px-2 py-0.5">
                    {member.badge}
                  </span>
                  <h3 className="text-[17px] font-semibold text-[#030712] leading-snug pt-0.5">
                    {member.name}
                  </h3>
                  <p className="text-[12px] font-mono text-[#6a7282] tabular-nums">
                    {member.idLabel}
                  </p>
                </div>

              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 1: Layman Guide for Warung / Toko Owners */}
      <section
        aria-labelledby="guide-heading"
        className="pt-12 border-t border-[#f2f2f3] space-y-6"
      >
        <header className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 eyebrow-mono text-[#0b7a55]">
            <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>BAGIAN 1 · PANDUAN PEMILIK TOKO</span>
          </div>
          <h2
            id="guide-heading"
            className="text-2xl sm:text-[2rem] font-semibold tracking-[-0.03em] text-[#030712]"
          >
            Bagaimana Predictor membantu hitungan stok Anda?
          </h2>
          <p className="text-[15px] text-[#4a5565]">
            Penjelasan ringkas tanpa rumus rumit untuk pemilik warung, toko kelontong, dan grosir.
          </p>
        </header>

        <div className="sheet-frame rounded-2xl">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
            {SHOPKEEPER_GUIDE.map((item) => (
              <div key={item.num} className="bg-white rounded-xl p-6 space-y-2.5">
                <p className="font-mono text-[12px] font-semibold text-[#0b7a55] tracking-widest">
                  {item.num}
                </p>
                <h3 className="text-[16px] font-semibold text-[#030712]">{item.title}</h3>
                <p className="text-[14px] text-[#364153] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 2: Academic Formulas & Statistical Methods */}
      <section
        aria-labelledby="formulas-heading"
        className="pt-12 border-t border-[#f2f2f3] space-y-6"
      >
        <header className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 eyebrow-mono text-[#e12afb]">
            <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>BAGIAN 2 · DOKUMENTASI AKADEMIK</span>
          </div>
          <h2
            id="formulas-heading"
            className="text-2xl sm:text-[2rem] font-semibold tracking-[-0.03em] text-[#030712]"
          >
            Rumus &amp; Metode Statistika
          </h2>
          <p className="text-[15px] text-[#4a5565]">
            Referensi matematis untuk evaluasi mata kuliah Probabilitas dan Statistika di balik
            tampilan bahasa sehari-hari Predictor.
          </p>
        </header>

        <div className="sheet-frame rounded-2xl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {/* 1. Auto-ARIMA */}
            <div className="bg-white rounded-xl p-6 space-y-3.5">
              <h3 className="text-[17px] font-semibold text-[#030712]">
                1. Auto-ARIMA (p, d, q)
              </h3>
              <p className="text-[14px] text-[#364153] leading-relaxed">
                Menyeleksi kombinasi orde <em>Autoregressive</em> (<em>p</em>),{' '}
                <em>Differencing</em> (<em>d</em>), dan <em>Moving Average</em> (<em>q</em>)
                beserta pola musiman mingguan (<em>s</em> = 7) dengan nilai{' '}
                <strong>Akaike Information Criterion (AIC)</strong> terkecil.
              </p>
              <div className="rounded-lg bg-[#030712] px-4 py-3 font-mono text-[13px] text-[#f4f4f5] overflow-x-auto">
                AIC = n · ln(SSE / n) + 2k
              </div>
            </div>

            {/* 2. ETS */}
            <div className="bg-white rounded-xl p-6 space-y-3.5">
              <h3 className="text-[17px] font-semibold text-[#030712]">
                2. ETS (Exponential Smoothing / Holt-Winters)
              </h3>
              <p className="text-[14px] text-[#364153] leading-relaxed">
                Memodelkan komponen <em>Error</em>, <em>Trend</em> (termasuk tren teredam φ), dan{' '}
                <em>Seasonality</em> aditif 7 hari dengan optimasi parameter pemulusan α (level), β
                (tren), dan γ (musiman).
              </p>
              <div className="rounded-lg bg-[#030712] px-4 py-3 font-mono text-[13px] text-[#f4f4f5] overflow-x-auto">
                ŷ(t+h) = ℓ_t + (φ + φ² + … + φʰ) · b_t + s_(t+h−7)
              </div>
            </div>

            {/* 3. RMSE, MAPE & CI */}
            <div className="bg-white rounded-xl p-6 space-y-3.5">
              <h3 className="text-[17px] font-semibold text-[#030712]">
                3. RMSE, MAPE &amp; Interval Kepercayaan (80% / 95%)
              </h3>
              <p className="text-[14px] text-[#364153] leading-relaxed">
                Pada mode bawaan <strong>Otomatis Terbaik</strong>, sistem membandingkan Auto-ARIMA
                dan ETS lalu memilih <strong>RMSE</strong> terkecil. Pita kisaran memakai skor
                normal <em>Z</em>
                <sub>80%</sub> = 1,28 dan <em>Z</em>
                <sub>95%</sub> = 1,96.
              </p>
              <div className="rounded-lg bg-[#030712] px-4 py-3 font-mono text-[13px] text-[#f4f4f5] space-y-1 overflow-x-auto">
                <p>RMSE = √[ (1/n) · Σ (y_t − ŷ_t)² ]</p>
                <p>MAPE = (100% / n) · Σ |(y_t − ŷ_t) / y_t|</p>
                <p>CI_γ = ŷ_(T₀+h) ± Z_γ · σ_h</p>
              </div>
            </div>

            {/* 4. Safety Stock */}
            <div className="bg-white rounded-xl p-6 space-y-3.5">
              <h3 className="text-[17px] font-semibold text-[#030712]">
                4. Safety Stock (Stok Cadangan)
              </h3>
              <p className="text-[14px] text-[#364153] leading-relaxed">
                Menahan lonjakan permintaan selama waktu tunggu supplier (<em>L</em> hari) memakai
                standar deviasi residual (σ<sub>e</sub>) dan skor <em>Z</em>
                <sub>α</sub> (90% → 1,28 · 95% → 1,65 · 99% → 2,33).
              </p>
              <div className="rounded-lg bg-[#030712] px-4 py-3 font-mono text-[13px] text-[#f4f4f5] overflow-x-auto">
                SS = ⌈ Z_α × σ_e × √L ⌉
              </div>
            </div>

            {/* 5. ROP & Q_order */}
            <div className="bg-white rounded-xl p-6 space-y-3.5">
              <h3 className="text-[17px] font-semibold text-[#030712]">
                5. Reorder Point (ROP) &amp; Jumlah Belanja (Q_order)
              </h3>
              <p className="text-[14px] text-[#364153] leading-relaxed">
                ROP menentukan batas minimum stok. Jumlah belanja (<em>Q</em>
                <sub>order</sub>) memperhitungkan kebutuhan <em>H</em> hari ke depan dan stok
                efektif (<em>S</em>
                <sub>efektif</sub>) setelah mengeluarkan stok kedaluwarsa &amp; potensi hangus.
              </p>
              <div className="rounded-lg bg-[#030712] px-4 py-3 font-mono text-[13px] text-[#f4f4f5] space-y-1 overflow-x-auto">
                <p>ROP = ⌈ Σ(k=1..L) ŷ_(T₀+k) + SS ⌉</p>
                <p>Q_order = max(0, ⌈ Σ(k=1..H) ŷ_(T₀+k) + SS − S_efektif ⌉)</p>
              </div>
            </div>

            {/* 6. Status & FEFO */}
            <div className="bg-white rounded-xl p-6 space-y-3.5">
              <h3 className="text-[17px] font-semibold text-[#030712]">
                6. Aturan Status Stok &amp; Kedaluwarsa FEFO (H-7)
              </h3>
              <div className="space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <StockStatusBadge status="SEGERA_BELANJA" compact />
                  <span className="font-mono text-[#030712]">S_aktif ≤ ROP</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <StockStatusBadge status="STOK_MENIPIS" compact />
                  <span className="font-mono text-[#030712]">ROP &lt; S_aktif ≤ 1,25 × ROP</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <StockStatusBadge status="STOK_AMAN" compact />
                  <span className="font-mono text-[#030712]">S_aktif &gt; 1,25 × ROP</span>
                </div>
              </div>
              <p className="text-[13px] text-[#4a5565] leading-relaxed pt-2.5 border-t border-[#f2f2f3]">
                Batch dengan <span className="font-mono">E &lt; T₀</span> otomatis dikeluarkan;
                batch dengan <span className="font-mono">0 ≤ E − T₀ ≤ 7</span> diberi tanda{' '}
                <strong>Hampir Kedaluwarsa</strong>.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Methodology FAQ */}
      <section
        aria-labelledby="about-faq-heading"
        className="pt-12 border-t border-[#f2f2f3] space-y-6"
      >
        <h2
          id="about-faq-heading"
          className="text-2xl font-semibold tracking-[-0.03em] text-[#030712]"
        >
          Tanya Jawab Metodologi
        </h2>
        <div className="border-t border-b border-[#f2f2f3] divide-y divide-[#f2f2f3]">
          {METHODOLOGY_FAQ.map((item, idx) => (
            <details key={idx} className="group">
              <summary className="flex items-center justify-between gap-4 py-5 px-2 cursor-pointer select-none min-h-[54px] hover:bg-[#fafafa] transition-colors">
                <h3 className="text-[16px] font-semibold text-[#030712] text-left">
                  {item.q}
                </h3>
                <ChevronDown
                  className="w-5 h-5 text-[#6a7282] shrink-0 transition-transform duration-200 group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="px-2 pb-5 pt-0.5 text-[15px] text-[#364153] leading-relaxed max-w-3xl">
                {item.a}
              </div>
            </details>
          ))}
        </div>
      </section>
    </article>
  );
}
