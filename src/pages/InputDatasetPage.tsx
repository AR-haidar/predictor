import { useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  DatasetDetailResponse,
  DatasetSummary,
  PageKey,
} from '../shared/types';
import { REQUIRED_DATASET_COLUMNS } from '../shared/types';
import { apiFetch, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { fileToBase64, formatDateId, formatInt } from '../lib/format';
import { ExpiryStatusBadge } from '../components/StatusBadges';

interface InputDatasetPageProps {
  datasets: DatasetSummary[];
  activeDetail: DatasetDetailResponse | null;
  loadingList: boolean;
  loadingDetail: boolean;
  onSelectDataset: (id: number) => Promise<void>;
  onDatasetLoaded: (detail: DatasetDetailResponse, message: string) => void;
  onDatasetDeleted: (id: number) => Promise<void>;
  onNavigate: (page: PageKey) => void;
}

const COLUMN_DOCS: Array<{
  name: (typeof REQUIRED_DATASET_COLUMNS)[number];
  format: string;
  note: string;
}> = [
  { name: 'Tanggal', format: 'YYYY-MM-DD', note: 'Minimal 14 hari per barang' },
  { name: 'Nama_Produk', format: 'Teks', note: 'Samakan nama jika beda kloter' },
  { name: 'Satuan', format: 'Teks', note: 'botol, kotak, bungkus, kg' },
  { name: 'Jumlah_Terjual', format: 'Angka ≥ 0', note: 'Hari tutup otomatis = 0' },
  { name: 'Stok_Saat_Ini', format: 'Angka ≥ 0', note: 'Sisa stok di rak/gudang' },
  { name: 'Expired', format: 'YYYY-MM-DD', note: 'Tanggal kedaluwarsa (boleh kosong)' },
];

export function InputDatasetPage({
  datasets,
  activeDetail,
  loadingList,
  loadingDetail,
  onSelectDataset,
  onDatasetLoaded,
  onDatasetDeleted,
  onNavigate,
}: InputDatasetPageProps) {
  const { getToken } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);

  const [previewSearch, setPreviewSearch] = useState('');
  const [previewTab, setPreviewTab] = useState<'produk' | 'baris'>('produk');

  const processFile = async (file: File) => {
    setErrorMsg(null);
    setErrorDetails([]);

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx')) {
      setErrorMsg('Format file belum sesuai. Pilih file Excel (.xlsx) atau CSV (.csv).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ukuran file terlalu besar. Maksimal 5 MB.');
      return;
    }

    setUploading(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Sesi masuk sudah berakhir. Silakan masuk ulang.');
      const contentBase64 = await fileToBase64(file);
      const detail = await apiFetch<DatasetDetailResponse>('/api/datasets/import', {
        method: 'POST',
        token,
        body: { fileName: file.name, contentBase64 },
      });
      onDatasetLoaded(
        detail,
        `Catatan "${detail.dataset.fileName}" berhasil dibaca (${detail.products.length} barang siap dihitung).`
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
        setErrorDetails(err.details);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah file catatan.');
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  const handleUseSample = async () => {
    setErrorMsg(null);
    setErrorDetails([]);
    setLoadingSample(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Sesi masuk sudah berakhir. Silakan masuk ulang.');
      const detail = await apiFetch<DatasetDetailResponse>('/api/datasets/sample', {
        method: 'POST',
        token,
      });
      onDatasetLoaded(
        detail,
        'Data contoh toko makanan & minuman harian (45 hari) berhasil dimuat.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat data contoh toko.'
      );
    } finally {
      setLoadingSample(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await onDatasetDeleted(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const filteredProducts = useMemo(() => {
    if (!activeDetail) return [];
    const q = previewSearch.trim().toLowerCase();
    if (!q) return activeDetail.products;
    return activeDetail.products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.unit.toLowerCase().includes(q)
    );
  }, [activeDetail, previewSearch]);

  const filteredRows = useMemo(() => {
    if (!activeDetail) return [];
    const q = previewSearch.trim().toLowerCase();
    if (!q) return activeDetail.previewRows;
    return activeDetail.previewRows.filter(
      (r) =>
        r.namaProduk.toLowerCase().includes(q) ||
        r.tanggal.includes(q) ||
        (r.expired && r.expired.includes(q))
    );
  }, [activeDetail, previewSearch]);

  return (
    <article className="space-y-8">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-6 border-b border-[#f2f2f3]">
        <div className="space-y-2">
          <p className="eyebrow-mono text-[#00a6f4]">LANGKAH 01 / DATA PENJUALAN</p>
          <h1 className="text-3xl sm:text-[2.4rem] font-semibold tracking-[-0.03em] text-[#030712] leading-tight">
            Input Data Penjualan
          </h1>
          <p className="text-[15px] sm:text-[16px] text-[#364153] max-w-2xl leading-relaxed">
            Unggah catatan penjualan harian dari Excel (<span className="font-mono text-sm">.xlsx</span>)
            atau <span className="font-mono text-sm">.csv</span>, atau klik tombol data contoh toko
            harian di bawah ini untuk langsung mencoba.
          </p>
        </div>

        {activeDetail && (
          <button
            type="button"
            onClick={() => onNavigate('prediksi')}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-black hover:bg-[#1f2937] text-white text-[14px] font-semibold min-h-[46px] whitespace-nowrap self-start sm:self-auto transition-colors"
          >
            <span>Lihat Perkiraan Laku</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        )}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Upload, Sample, Template, History */}
        <section aria-labelledby="upload-panel-heading" className="lg:col-span-5 space-y-6">
          <div className="sheet-frame rounded-2xl">
            <div className="bg-white rounded-xl p-5 sm:p-6 space-y-6">
              <h2 id="upload-panel-heading" className="text-[18px] font-semibold text-[#030712]">
                Masukkan Catatan Penjualan
              </h2>

              {/* Primary quick action: Sample data */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={uploading || loadingSample}
                  onClick={() => void handleUseSample()}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-black hover:bg-[#1f2937] disabled:opacity-60 text-white text-[15px] font-semibold min-h-[48px] transition-colors"
                >
                  <Database className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {loadingSample
                      ? 'Sedang menyiapkan data contoh...'
                      : 'Gunakan Data Sampel UMKM'}
                  </span>
                </button>
                <p className="text-[13px] text-[#4a5565] leading-relaxed">
                  Langsung mengisi 8 barang <strong>toko makanan &amp; minuman harian</strong>{' '}
                  selama 45 hari (sudah lengkap dengan contoh tanggal kedaluwarsa, peringatan ≤ 7
                  hari, dan hari toko tutup).
                </p>
              </div>

              <div className="relative flex items-center">
                <span className="flex-1 h-px bg-[#f2f2f3]" aria-hidden="true" />
                <span className="px-3 text-xs font-mono uppercase tracking-wider text-[#6a7282]">
                  atau unggah file sendiri
                </span>
                <span className="flex-1 h-px bg-[#f2f2f3]" aria-hidden="true" />
              </div>

              {/* Drag and Drop Area */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`drafting-stage rounded-xl border border-dashed p-6 text-center transition-colors ${
                  isDragging
                    ? 'border-[#030712] bg-[#e6f8ff]/40'
                    : 'border-[#d9dadc]'
                }`}
              >
                <Upload
                  className="w-7 h-7 text-[#030712] mx-auto mb-3"
                  aria-hidden="true"
                />
                <p className="text-[15px] font-semibold text-[#030712]">
                  Tarik &amp; letakkan file di sini
                </p>
                <p className="text-[13px] text-[#6a7282] mt-1">
                  Format Excel (<span className="font-mono">.xlsx</span>) atau{' '}
                  <span className="font-mono">.csv</span> · Maksimal 5 MB
                </p>
                <input
                  ref={fileInputRef}
                  id="dataset-file-input"
                  type="file"
                  accept=".csv,.xlsx"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void processFile(f);
                  }}
                />
                <div className="mt-4">
                  <button
                    type="button"
                    disabled={uploading || loadingSample}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white border border-[#d9dadc] hover:border-[#030712] disabled:opacity-60 text-[#030712] text-[14px] font-semibold min-h-[44px] transition-colors"
                  >
                    <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {uploading ? 'Sedang memeriksa file...' : 'Pilih File dari Perangkat'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Validation Error Panel */}
              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#fef2f2] border border-[#fecaca] p-4 space-y-2 text-[#991b1b]"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle
                      className="w-4 h-4 text-[#dc2626] shrink-0 mt-1"
                      aria-hidden="true"
                    />
                    <p className="text-[14px] font-semibold leading-snug">{errorMsg}</p>
                  </div>
                  {errorDetails.length > 0 && (
                    <ul className="list-disc pl-6 space-y-1 text-[13px]">
                      {errorDetails.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Template Downloads & Required Columns */}
              <div className="pt-5 border-t border-[#f2f2f3] space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[14px] font-semibold text-[#030712]">
                    Unduh Contoh Format File
                  </h3>
                  <div className="flex items-center gap-2">
                    <a
                      href="/api/templates/xlsx"
                      download="template_dataset_predictor.xlsx"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#d9dadc] hover:border-[#030712] text-[13px] font-medium text-[#030712] min-h-[38px] transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-[#0b7a55]" aria-hidden="true" />
                      <span>Excel (.xlsx)</span>
                    </a>
                    <a
                      href="/api/templates/csv"
                      download="template_dataset_predictor.csv"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#d9dadc] hover:border-[#030712] text-[13px] font-medium text-[#030712] min-h-[38px] transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-[#00598a]" aria-hidden="true" />
                      <span>.csv</span>
                    </a>
                  </div>
                </div>

                <p className="text-[13px] text-[#6a7282]">
                  Pastikan baris pertama (judul kolom) di file Anda memakai 6 nama kolom berikut:
                </p>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[#f2f2f3] text-[#6a7282]">
                        <th className="py-2 pr-2 font-medium">Nama Kolom</th>
                        <th className="py-2 pr-2 font-medium">Isi</th>
                        <th className="py-2 font-medium">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f2f2f3]">
                      {COLUMN_DOCS.map((col) => (
                        <tr key={col.name}>
                          <td className="py-2 pr-2 font-mono text-[12px] font-semibold text-[#030712]">
                            {col.name}
                          </td>
                          <td className="py-2 pr-2 text-[#6a7282] whitespace-nowrap text-[12px]">
                            {col.format}
                          </td>
                          <td className="py-2 text-[#364153]">{col.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Saved Dataset History */}
          <div className="sheet-frame rounded-2xl">
            <div className="bg-white rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-semibold text-[#030712]">
                  Catatan yang Pernah Disimpan
                </h2>
                <span className="font-mono text-xs text-[#6a7282] tabular-nums">
                  {datasets.length} file
                </span>
              </div>

              {loadingList ? (
                <div className="space-y-2.5" aria-busy="true">
                  <div className="h-14 rounded-lg bg-[#fafafa]" />
                  <div className="h-14 rounded-lg bg-[#fafafa]" />
                </div>
              ) : datasets.length === 0 ? (
                <p className="text-[14px] text-[#6a7282] leading-relaxed">
                  Belum ada file tersimpan. Unggah catatan toko Anda atau klik{' '}
                  <strong className="text-[#030712]">Gunakan Data Sampel UMKM</strong> di atas.
                </p>
              ) : (
                <ul className="divide-y divide-[#f2f2f3]">
                  {datasets.map((ds) => {
                    const isActive = activeDetail?.dataset.id === ds.id;
                    return (
                      <li
                        key={ds.id}
                        className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => void onSelectDataset(ds.id)}
                          className="flex-1 min-w-0 text-left group"
                        >
                          <p
                            className={`text-[14px] font-semibold truncate ${
                              isActive
                                ? 'text-[#0b7a55]'
                                : 'text-[#030712] group-hover:underline underline-offset-2'
                            }`}
                          >
                            {ds.fileName}
                          </p>
                          <p className="text-[13px] text-[#6a7282] tabular-nums mt-0.5">
                            {ds.productCount} barang · {formatDateId(ds.periodStart)} –{' '}
                            {formatDateId(ds.periodEnd)}
                            {ds.isSample ? ' · Contoh' : ''}
                            {isActive ? ' · Sedang dipakai' : ''}
                          </p>
                        </button>

                        {confirmDeleteId === ds.id ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={deletingId === ds.id}
                              onClick={() => void handleDelete(ds.id)}
                              className="px-3 py-1.5 rounded-full bg-[#dc2626] text-white text-xs font-semibold min-h-[36px]"
                            >
                              {deletingId === ds.id ? '...' : 'Hapus'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-3 py-1.5 rounded-full border border-[#d9dadc] text-xs font-medium text-[#4a5565] min-h-[36px]"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(ds.id)}
                            aria-label={`Hapus catatan ${ds.fileName}`}
                            className="p-2 rounded-lg text-[#6a7282] hover:text-[#dc2626] hover:bg-[#fef2f2] min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* Right Column: Validation Summary & Preview */}
        <section aria-labelledby="preview-panel-heading" className="lg:col-span-7 space-y-6">
          {loadingDetail ? (
            <div className="sheet-frame rounded-2xl" aria-busy="true">
              <div className="bg-white rounded-xl p-6 space-y-4">
                <div className="h-6 w-48 rounded bg-[#f2f2f3]" />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="h-24 rounded-xl bg-[#fafafa]" />
                  <div className="h-24 rounded-xl bg-[#fafafa]" />
                  <div className="h-24 rounded-xl bg-[#fafafa]" />
                  <div className="h-24 rounded-xl bg-[#fafafa]" />
                </div>
                <div className="h-64 rounded-xl bg-[#fafafa]" />
              </div>
            </div>
          ) : !activeDetail ? (
            <div className="sheet-frame rounded-2xl">
              <div className="bg-white rounded-xl p-10 sm:p-14 text-center space-y-5">
                <div className="w-12 h-12 rounded-xl bg-[#fafafa] border border-[#f2f2f3] flex items-center justify-center mx-auto">
                  <FileSpreadsheet className="w-6 h-6 text-[#6a7282]" aria-hidden="true" />
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <h2 id="preview-panel-heading" className="text-xl font-semibold text-[#030712]">
                    Belum ada catatan penjualan aktif
                  </h2>
                  <p className="text-[15px] text-[#4a5565] leading-relaxed">
                    Begitu Anda mengunggah file atau menekan tombol data contoh, ringkasan jumlah
                    barang, hari toko tutup, dan peringatan kedaluwarsa akan muncul di sini.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={loadingSample}
                  onClick={() => void handleUseSample()}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-black hover:bg-[#1f2937] text-white text-[15px] font-semibold min-h-[48px]"
                >
                  <span>Gunakan Data Sampel UMKM</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* KPI Strip inside sheet-frame */}
              <div className="sheet-frame rounded-2xl">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="bg-white rounded-xl p-4 sm:p-5 space-y-1">
                    <p className="text-[13px] font-medium text-[#6a7282]">Jumlah Barang</p>
                    <p className="text-3xl font-semibold font-mono tabular-nums text-[#030712]">
                      {formatInt(activeDetail.dataset.productCount)}
                    </p>
                    <p className="text-[12px] text-[#065f46] inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0b7a55] shrink-0" aria-hidden="true" />
                      <span>Semua ≥ 14 hari</span>
                    </p>
                  </div>

                  <div className="bg-white rounded-xl p-4 sm:p-5 space-y-1">
                    <p className="text-[13px] font-medium text-[#6a7282]">Baris Catatan</p>
                    <p className="text-3xl font-semibold font-mono tabular-nums text-[#030712]">
                      {formatInt(activeDetail.dataset.totalRows)}
                    </p>
                    <p className="text-[12px] text-[#6a7282] tabular-nums">
                      {formatDateId(activeDetail.dataset.periodStart)} –{' '}
                      {formatDateId(activeDetail.dataset.periodEnd)}
                    </p>
                  </div>

                  <div className="bg-white rounded-xl p-4 sm:p-5 space-y-1">
                    <p className="text-[13px] font-medium text-[#6a7282]">Hari Toko Tutup</p>
                    <p className="text-3xl font-semibold font-mono tabular-nums text-[#00598a]">
                      {formatInt(activeDetail.dataset.filledZeroDays)}
                    </p>
                    <p className="text-[12px] text-[#6a7282]">Otomatis dihitung 0</p>
                  </div>

                  <div className="bg-white rounded-xl p-4 sm:p-5 space-y-1">
                    <p className="text-[13px] font-medium text-[#6a7282]">Perlu Cek Tanggal</p>
                    <p className="text-3xl font-semibold font-mono tabular-nums text-[#991b1b]">
                      {formatInt(
                        activeDetail.dataset.expiredBatchCount +
                          activeDetail.dataset.nearExpiredBatchCount
                      )}
                    </p>
                    <p className="text-[12px] text-[#6a7282] tabular-nums">
                      {activeDetail.dataset.expiredBatchCount} lewat ·{' '}
                      {activeDetail.dataset.nearExpiredBatchCount} sisa ≤ 7 hari
                    </p>
                  </div>
                </div>
              </div>

              {/* Friendly Validation Note */}
              <div className="rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] px-5 py-4 flex items-start gap-3 text-[14px] text-[#065f46]">
                <CheckCircle2
                  className="w-5 h-5 text-[#0b7a55] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="leading-relaxed">
                  <strong>Data siap dihitung:</strong> Semua{' '}
                  {activeDetail.dataset.productCount} barang sudah punya catatan minimal 14 hari.{' '}
                  {activeDetail.dataset.filledZeroDays > 0
                    ? `Ada ${activeDetail.dataset.filledZeroDays} tanggal toko tutup otomatis dihitung 0 terjual.`
                    : 'Tidak ada tanggal yang terlewat.'}{' '}
                  Perkiraan laku 2 minggu ke depan juga sudah otomatis kami hitung.
                </p>
              </div>

              {/* Preview Table Frame */}
              <div className="sheet-frame rounded-2xl">
                <div className="bg-white rounded-xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <h2
                        id="preview-panel-heading"
                        className="text-[18px] font-semibold text-[#030712]"
                      >
                        Daftar &amp; Isi Catatan Penjualan
                      </h2>
                      <p className="text-[13px] text-[#6a7282] mt-0.5">
                        Tanggal patokan hari ini: {formatDateId(activeDetail.referenceDate)}
                      </p>
                    </div>

                    {/* Clean Segmented Tabs */}
                    <div className="inline-flex items-center p-1 bg-[#fafafa] rounded-full border border-[#d9dadc] self-start">
                      <button
                        type="button"
                        onClick={() => setPreviewTab('produk')}
                        className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-colors whitespace-nowrap min-h-[36px] ${
                          previewTab === 'produk'
                            ? 'bg-black text-white font-semibold'
                            : 'text-[#4a5565] hover:text-[#030712]'
                        }`}
                      >
                        Ringkasan Barang ({activeDetail.products.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('baris')}
                        className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-colors whitespace-nowrap min-h-[36px] ${
                          previewTab === 'baris'
                            ? 'bg-black text-white font-semibold'
                            : 'text-[#4a5565] hover:text-[#030712]'
                        }`}
                      >
                        Catatan Terbaru ({activeDetail.previewRows.length})
                      </button>
                    </div>
                  </div>

                  {/* Search Input */}
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-[#6a7282] absolute left-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <label htmlFor="preview-search" className="sr-only">
                      Cari nama barang atau tanggal
                    </label>
                    <input
                      id="preview-search"
                      type="search"
                      value={previewSearch}
                      onChange={(e) => setPreviewSearch(e.target.value)}
                      placeholder={
                        previewTab === 'produk'
                          ? 'Ketik nama barang atau satuan untuk mencari...'
                          : 'Ketik nama barang atau tanggal (YYYY-MM-DD)...'
                      }
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#d9dadc] focus:border-[#030712] focus:outline-none bg-white text-[15px] text-[#030712] placeholder:text-[#6a7282] min-h-[46px]"
                    />
                  </div>

                  {previewTab === 'produk' ? (
                    <div className="overflow-x-auto -mx-5 sm:-mx-6 px-5 sm:px-6">
                      <table className="w-full text-left text-[14px] min-w-[620px]">
                        <thead>
                          <tr className="border-b border-[#f2f2f3] text-[13px] font-medium text-[#6a7282]">
                            <th className="py-3 pr-3">Nama Barang</th>
                            <th className="py-3 px-2 text-right">Lama Catatan</th>
                            <th className="py-3 px-2 text-right">Hari Tutup</th>
                            <th className="py-3 px-2 text-right">Rata-rata / Hari</th>
                            <th className="py-3 px-2 text-right">Stok Layak Jual</th>
                            <th className="py-3 pl-3">Info Kedaluwarsa</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f2f2f3]">
                          {filteredProducts.map((p) => (
                            <tr key={p.id} className="hover:bg-[#fafafa]">
                              <td className="py-3.5 pr-3">
                                <p className="font-semibold text-[#030712] text-[15px]">{p.name}</p>
                                <p className="text-[13px] text-[#6a7282]">Satuan: {p.unit}</p>
                              </td>
                              <td className="py-3.5 px-2 text-right font-mono text-[13px] tabular-nums text-[#364153] whitespace-nowrap">
                                {p.historyDays} hari
                              </td>
                              <td className="py-3.5 px-2 text-right font-mono text-[13px] tabular-nums text-[#6a7282]">
                                {p.gapFilledDays}
                              </td>
                              <td className="py-3.5 px-2 text-right font-mono text-[13px] tabular-nums text-[#030712] whitespace-nowrap">
                                {formatInt(p.avgDailySold)} {p.unit}
                              </td>
                              <td className="py-3.5 px-2 text-right font-mono text-[13px] tabular-nums font-semibold text-[#030712] whitespace-nowrap">
                                {formatInt(p.activeStock)} {p.unit}
                                {p.expiredStockRemoved > 0 && (
                                  <span className="block text-[12px] font-sans font-normal text-[#991b1b]">
                                    −{formatInt(p.expiredStockRemoved)} sudah lewat
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 pl-3">
                                {p.nearExpiredQty > 0 ? (
                                  <ExpiryStatusBadge
                                    status="NEAR_EXPIRED"
                                    daysUntilExpired={p.nearestExpiredDays}
                                  />
                                ) : p.expiredStockRemoved > 0 ? (
                                  <ExpiryStatusBadge
                                    status="EXPIRED"
                                    daysUntilExpired={null}
                                  />
                                ) : p.avgShelfLifeDays === null ? (
                                  <ExpiryStatusBadge
                                    status="NO_EXPIRY"
                                    daysUntilExpired={null}
                                  />
                                ) : (
                                  <ExpiryStatusBadge
                                    status="SAFE"
                                    daysUntilExpired={null}
                                  />
                                )}
                              </td>
                            </tr>
                          ))}
                          {filteredProducts.length === 0 && (
                            <tr>
                              <td colSpan={6} className="py-10 text-center text-[14px] text-[#6a7282]">
                                Barang tidak ditemukan. Coba kata kunci lain.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="overflow-x-auto -mx-5 sm:-mx-6 px-5 sm:px-6 max-h-[440px] overflow-y-auto">
                      <table className="w-full text-left text-[13px] min-w-[640px]">
                        <thead className="sticky top-0 bg-white">
                          <tr className="border-b border-[#f2f2f3] font-medium text-[#6a7282]">
                            <th className="py-3 pr-2">Tanggal</th>
                            <th className="py-3 px-2">Nama Barang</th>
                            <th className="py-3 px-2">Satuan</th>
                            <th className="py-3 px-2 text-right">Terjual</th>
                            <th className="py-3 px-2 text-right">Sisa Stok</th>
                            <th className="py-3 pl-2">Tanggal Kedaluwarsa</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f2f2f3]">
                          {filteredRows.map((r, i) => (
                            <tr
                              key={`${r.tanggal}-${r.namaProduk}-${r.expired ?? 'none'}-${i}`}
                              className={r.isGapFilled ? 'bg-[#fffbeb]' : 'hover:bg-[#fafafa]'}
                            >
                              <td className="py-2.5 pr-2 font-mono tabular-nums whitespace-nowrap text-[#030712]">
                                {formatDateId(r.tanggal)}
                              </td>
                              <td className="py-2.5 px-2 font-medium text-[#030712]">
                                {r.namaProduk}
                              </td>
                              <td className="py-2.5 px-2 text-[#6a7282]">{r.satuan}</td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#030712] whitespace-nowrap">
                                {formatInt(r.jumlahTerjual)}
                                {r.isGapFilled && (
                                  <span className="ml-1.5 text-[11px] font-sans text-[#92400e]">
                                    (tutup = 0)
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#030712]">
                                {formatInt(r.stokSaatIni)}
                              </td>
                              <td className="py-2.5 pl-2 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono tabular-nums text-[#364153]">
                                    {r.expired ? formatDateId(r.expired) : '—'}
                                  </span>
                                  {(r.expiredStatus === 'EXPIRED' ||
                                    r.expiredStatus === 'NEAR_EXPIRED') && (
                                    <ExpiryStatusBadge
                                      status={r.expiredStatus}
                                      daysUntilExpired={r.daysUntilExpired}
                                    />
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                          {filteredRows.length === 0 && (
                            <tr>
                              <td colSpan={6} className="py-10 text-center text-[14px] text-[#6a7282]">
                                Tidak ada catatan yang cocok dengan pencarian.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </article>
  );
}
