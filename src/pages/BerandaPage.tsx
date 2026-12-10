import {
  ArrowRight,
  ChevronDown,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  PackageCheck,
  TrendingUp,
} from 'lucide-react';
import type { PageKey } from '../shared/types';
import { useAuth } from '../context/AuthContext';
import { StockStatusBadge } from '../components/StatusBadges';

interface BerandaPageProps {
  onStartAnalysis: () => void;
  onNavigate: (page: PageKey) => void;
}

const WORKFLOW_STEPS: Array<{
  num: string;
  page: PageKey;
  eyebrowColor: string;
  title: string;
  desc: string;
  icon: typeof FileSpreadsheet;
}> = [
  {
    num: '01',
    page: 'input',
    eyebrowColor: 'text-[#00a6f4]',
    title: 'Input Data',
    desc: 'Masukkan catatan penjualan dari Excel/CSV, atau langsung coba pakai contoh data toko makanan & minuman harian.',
    icon: FileSpreadsheet,
  },
  {
    num: '02',
    page: 'prediksi',
    eyebrowColor: 'text-[#f6339a]',
    title: 'Perkiraan Laku',
    desc: 'Lihat kira-kira berapa banyak barang yang akan terjual untuk 1 minggu, 2 minggu, atau 1 bulan ke depan.',
    icon: TrendingUp,
  },
  {
    num: '03',
    page: 'stok',
    eyebrowColor: 'text-[#e12afb]',
    title: 'Atur Stok',
    desc: 'Cek stok cadangan, batas minimum stok, dan barang yang sudah atau hampir kedaluwarsa agar tidak rugi.',
    icon: PackageCheck,
  },
  {
    num: '04',
    page: 'rekapitulasi',
    eyebrowColor: 'text-[#0b7a55]',
    title: 'Daftar Belanja',
    desc: 'Dapatkan daftar belanja semua barang urut dari yang paling mendesak, siap simpan ke Excel atau cetak PDF.',
    icon: ClipboardList,
  },
];

const FAQ_ITEMS = [
  {
    q: 'Minimal butuh catatan penjualan berapa hari?',
    a: 'Cukup siapkan catatan minimal 14 hari (2 minggu) untuk setiap barang agar Predictor bisa mengenali hari ramai dan hari sepi di toko Anda. Makin lengkap catatannya (misalnya 30–60 hari), makin pas hasil perkiraannya.',
  },
  {
    q: 'Bagaimana kalau toko sempat tutup atau ada tanggal yang terlewat?',
    a: 'Tidak perlu repot mengisi satu per satu. Tanggal toko tutup otomatis dihitung 0 terjual oleh sistem begitu file Anda diunggah.',
  },
  {
    q: 'Bagaimana cara mengecek barang yang punya beberapa tanggal kedaluwarsa?',
    a: 'Satu barang bisa dicatat dalam beberapa kloter (batch) sesuai tanggal kedaluwarsanya. Barang yang sudah lewat tanggal otomatis dikeluarkan dari stok layak jual. Barang yang tersisa 7 hari lagi atau kurang diberi tanda kuning "Hampir Kedaluwarsa".',
  },
  {
    q: 'Apakah saya perlu paham rumus atau istilah statistik?',
    a: 'Sama sekali tidak. Semua angka langsung diterjemahkan ke bahasa sehari-hari—seperti perkiraan laku, kisaran paling sepi–ramai, stok cadangan, dan jumlah yang harus dibeli sekarang. Detail rumus tetap tersedia di lipatan kecil khusus untuk mahasiswa atau dosen.',
  },
  {
    q: 'Apakah catatan penjualan warung saya aman?',
    a: 'Ya. Setelah masuk dengan akun Google, catatan penjualan dan daftar belanja Anda tersimpan pribadi dan tidak bisa dilihat oleh pemilik toko lain.',
  },
];

export function BerandaPage({ onStartAnalysis, onNavigate }: BerandaPageProps) {
  const { signingIn } = useAuth();

  return (
    <article className="space-y-16 sm:space-y-24">
      {/* Hero Band */}
      <section aria-labelledby="hero-heading" className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-start pt-2">
        <div className="lg:col-span-7 space-y-7">
          <div className="space-y-4">
            {/* <p className="eyebrow-mono text-[#00a6f4]">
              CATATAN STOK &amp; BELANJA UMKM · V1.0.0
            </p> */}
            <h1
              id="hero-heading"
              className="text-[2.25rem] sm:text-[3.1rem] lg:text-[3.45rem] font-semibold tracking-[-0.04em] text-[#030712] leading-[1.06]"
            >
              Atur stok warung tanpa kira-kira, cegah barang kedaluwarsa.
            </h1>
            <p className="text-[16px] sm:text-[18px] text-[#364153] leading-[1.65] max-w-2xl">
              <strong>Predictor</strong> membantu pemilik warung, toko kelontong, dan grosir
              mengetahui berapa barang yang diperkirakan laku, kapan harus pesan barang lagi, serta
              mengingatkan barang yang hampir kedaluwarsa—cukup dari catatan penjualan harian.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={signingIn}
              onClick={onStartAnalysis}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full bg-black hover:bg-[#1f2937] disabled:opacity-60 text-white text-[15px] font-semibold min-h-[48px] transition-colors whitespace-nowrap"
            >
              <span>{signingIn ? 'Membuka halaman masuk...' : 'Mulai Analisis'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('tentang')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-[#d9dadc] hover:border-[#030712] bg-white text-[#030712] text-[15px] font-medium min-h-[48px] transition-colors whitespace-nowrap"
            >
              <span>Pelajari Cara Kerja</span>
            </button>
          </div>

          <div className="pt-5 border-t border-[#f2f2f3] flex flex-wrap items-center gap-x-6 gap-y-2 text-[14px] text-[#4a5565]">
            <span>Hitungan otomatis terbaik</span>
            <span className="text-[#d9dadc]" aria-hidden="true">/</span>
            <span>Peringatan kedaluwarsa ≤ 7 hari</span>
            <span className="text-[#d9dadc]" aria-hidden="true">/</span>
            <span>Ekspor Excel &amp; cetak PDF</span>
          </div>
        </div>

        {/* Hero Visual Preview Frame */}
        <div className="lg:col-span-5">
          <div className="sheet-frame rounded-2xl">
            <div className="bg-white rounded-xl p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow-mono text-[#0b7a55] mb-1">CONTOH TAMPILAN</p>
                  <h2 className="text-[16px] font-semibold text-[#030712]">
                    Perkiraan Laku 2 Minggu ke Depan
                  </h2>
                </div>
                <span className="font-mono text-[11px] font-medium text-[#4a5565] bg-[#fafafa] border border-[#f2f2f3] px-2 py-1 rounded-md whitespace-nowrap">
                  14 Hari
                </span>
              </div>

              <figure className="space-y-2">
                <div className="drafting-stage rounded-xl border border-[#f2f2f3] p-2.5 overflow-hidden">
                  <img
                    src="/assets/forecast-methodology.svg"
                    alt="Ilustrasi grafik Predictor: garis biru menunjukkan catatan penjualan kemarin, garis hijau tebal menunjukkan perkiraan barang laku ke depan, dan area hijau lembut menunjukkan kisaran hari sepi sampai ramai."
                    width={640}
                    height={220}
                    className="w-full h-auto rounded-lg"
                  />
                </div>
                <figcaption className="text-[13px] text-[#6a7282]">
                  Garis <strong className="text-[#00598a]">biru</strong> = penjualan kemarin ·
                  Garis <strong className="text-[#0b7a55]">hijau</strong> = perkiraan laku ke depan.
                </figcaption>
              </figure>

              <div className="divide-y divide-[#f2f2f3] border-t border-[#f2f2f3]">
                <div className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#030712] truncate">
                      Susu UHT Full Cream 1L
                    </p>
                    <p className="text-[13px] text-[#6a7282] tabular-nums">
                      Layak jual: 52 kotak · 9 kedaluwarsa dikeluarkan
                    </p>
                  </div>
                  <StockStatusBadge status="SEGERA_BELANJA" compact />
                </div>

                <div className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#030712] truncate">
                      Yogurt Plain Cup
                    </p>
                    <p className="text-[13px] text-[#92400e] inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>19 cup hampir kedaluwarsa (sisa 6 hari)</span>
                    </p>
                  </div>
                  <StockStatusBadge status="STOK_MENIPIS" compact />
                </div>

                <div className="pt-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#030712] truncate">
                      Air Mineral 600ml
                    </p>
                    <p className="text-[13px] text-[#6a7282] tabular-nums">
                      Layak jual: 340 botol · Masih lama
                    </p>
                  </div>
                  <StockStatusBadge status="STOK_AMAN" compact />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Hairline-separated Problem Section */}
      <section
        aria-labelledby="problems-heading"
        className="pt-12 sm:pt-16 border-t border-[#f2f2f3] space-y-8"
      >
        <header className="space-y-2.5 max-w-2xl">
          <p className="eyebrow-mono text-[#f6339a]">MASALAH SEHARI-HARI DI TOKO</p>
          <h2
            id="problems-heading"
            className="text-2xl sm:text-[2.2rem] font-semibold tracking-[-0.03em] text-[#030712] leading-tight"
          >
            Kenapa belanja stok sering bikin bingung?
          </h2>
          <p className="text-[16px] text-[#364153] leading-relaxed">
            Tanpa hitungan yang rapi, pemilik warung sering serba salah: kalau stok terlalu sedikit
            pembeli pindah, kalau terlalu banyak modal macet atau barang keburu rusak.
          </p>
        </header>

        <div className="sheet-frame rounded-2xl">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <div className="bg-white rounded-xl p-6 sm:p-7 space-y-2.5">
              <p className="font-mono text-[12px] font-semibold text-[#dc2626] uppercase tracking-wider">
                01 · Barang Kosong
              </p>
              <h3 className="text-[18px] font-semibold text-[#030712]">
                Kehabisan barang saat sedang ramai
              </h3>
              <p className="text-[15px] text-[#364153] leading-relaxed">
                Akhir pekan atau tanggal muda tiba-tiba ramai, rak sudah kosong padahal kiriman dari
                supplier baru datang beberapa hari lagi.
              </p>
            </div>

            <div className="bg-white rounded-xl p-6 sm:p-7 space-y-2.5">
              <p className="font-mono text-[12px] font-semibold text-[#d97706] uppercase tracking-wider">
                02 · Terlanjur Kedaluwarsa
              </p>
              <h3 className="text-[18px] font-semibold text-[#030712]">
                Rugi karena stok lama tidak terpantau
              </h3>
              <p className="text-[15px] text-[#364153] leading-relaxed">
                Makanan dan minuman datang dalam beberapa kloter berbeda. Kalau tanggal
                kedaluwarsanya tidak dicek, stok lama terbuang sia-sia.
              </p>
            </div>

            <div className="bg-white rounded-xl p-6 sm:p-7 space-y-2.5">
              <p className="font-mono text-[12px] font-semibold text-[#0b7a55] uppercase tracking-wider">
                03 · Belanja Lebih Pas
              </p>
              <h3 className="text-[18px] font-semibold text-[#030712]">
                Belanja tidak lagi cuma kira-kira
              </h3>
              <p className="text-[15px] text-[#364153] leading-relaxed">
                Predictor membaca kebiasaan laku di toko Anda dan langsung memberi angka pasti:
                berapa stok cadangan dan berapa yang perlu dibeli sekarang.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Step Workflow */}
      <section
        aria-labelledby="workflow-heading"
        className="pt-12 sm:pt-16 border-t border-[#f2f2f3] space-y-8"
      >
        <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="space-y-2.5 max-w-2xl">
            <p className="eyebrow-mono text-[#e12afb]">4 LANGKAH MUDAH</p>
            <h2
              id="workflow-heading"
              className="text-2xl sm:text-[2.2rem] font-semibold tracking-[-0.03em] text-[#030712] leading-tight"
            >
              Dari catatan penjualan jadi daftar belanja siap bawa
            </h2>
            <p className="text-[16px] text-[#364153]">
              Ikuti urutan 4 langkah ini. Sudah tersedia data contoh toko harian jika ingin langsung
              mencoba.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartAnalysis}
            className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#030712] hover:opacity-75 whitespace-nowrap self-start sm:self-auto underline underline-offset-4"
          >
            <span>Coba data contoh toko</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="sheet-frame rounded-2xl">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
            {WORKFLOW_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <button
                  key={step.page}
                  type="button"
                  onClick={() => onNavigate(step.page)}
                  className="group text-left bg-white hover:bg-[#fafafa] rounded-xl p-6 flex flex-col justify-between gap-6 transition-colors"
                >
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-mono text-[12px] font-semibold uppercase tracking-widest tabular-nums ${step.eyebrowColor}`}
                      >
                        Langkah {step.num}
                      </span>
                      <Icon
                        className="w-5 h-5 text-[#6a7282] group-hover:text-[#030712] transition-colors"
                        aria-hidden="true"
                      />
                    </div>
                    <h3 className="text-[18px] font-semibold text-[#030712]">
                      {step.title}
                    </h3>
                    <p className="text-[15px] text-[#364153] leading-relaxed">{step.desc}</p>
                  </div>

                  <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#030712]">
                    <span>Buka</span>
                    <ArrowRight
                      className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Accordion FAQ */}
      <section
        aria-labelledby="faq-heading"
        className="pt-12 sm:pt-16 border-t border-[#f2f2f3] space-y-8"
      >
        <header className="space-y-2.5 max-w-2xl">
          <p className="eyebrow-mono text-[#00a6f4]">TANYA JAWAB SINGKAT</p>
          <h2
            id="faq-heading"
            className="text-2xl sm:text-[2rem] font-semibold tracking-[-0.03em] text-[#030712] leading-tight"
          >
            Pertanyaan yang sering ditanyakan pemilik toko
          </h2>
        </header>

        <div className="border-t border-b border-[#f2f2f3] divide-y divide-[#f2f2f3]">
          {FAQ_ITEMS.map((item, idx) => (
            <details key={idx} className="group" open={idx === 0}>
              <summary className="flex items-center justify-between gap-4 py-5 px-2 cursor-pointer select-none min-h-[56px] hover:bg-[#fafafa] transition-colors">
                <h3 className="text-[16px] sm:text-[17px] font-semibold text-[#030712] text-left">
                  {item.q}
                </h3>
                <ChevronDown
                  className="w-5 h-5 text-[#6a7282] shrink-0 transition-transform duration-200 group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="px-2 pb-6 pt-0.5 text-[15px] sm:text-[16px] text-[#364153] leading-relaxed max-w-3xl">
                {item.a}
              </div>
            </details>
          ))}
        </div>
      </section>
    </article>
  );
}
