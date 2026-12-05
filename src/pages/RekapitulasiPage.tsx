import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Download,
  Printer,
  RefreshCw,
  Search,
} from 'lucide-react';
import type {
  DatasetDetailResponse,
  HorizonDays,
  PageKey,
  RecapResponse,
  StockStatus,
} from '../shared/types';
import { apiFetch, downloadAuthenticatedFile } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDateId, formatInt } from '../lib/format';
import { ExpiryStatusBadge, StockStatusBadge } from '../components/StatusBadges';
import { HorizonSelector } from '../components/HorizonSelector';

interface RekapitulasiPageProps {
  activeDetail: DatasetDetailResponse | null;
  horizonDays: HorizonDays;
  onChangeHorizon: (h: HorizonDays) => void;
  onInspectProductStock: (productId: number) => void;
  onNavigate: (page: PageKey) => void;
  onNotify: (msg: string) => void;
}

type FilterTab = 'ALL' | StockStatus | 'NEAR_EXPIRED';

export function RekapitulasiPage({
  activeDetail,
  horizonDays,
  onChangeHorizon,
  onInspectProductStock,
  onNavigate,
  onNotify,
}: RekapitulasiPageProps) {
  const { getToken, profile } = useAuth();
  const [recap, setRecap] = useState<RecapResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');

  const datasetId = activeDetail?.dataset.id ?? null;

  const loadRecap = useCallback(
    async (dsId: number, horizon: HorizonDays) => {
      setLoading(true);
      setError(null);
      try {
        const token = await getToken();
        if (!token) return;
        const data = await apiFetch<RecapResponse>(
          `/api/datasets/${dsId}/recap?horizon=${horizon}`,
          { token }
        );
        setRecap(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Gagal membuka daftar belanja toko.'
        );
      } finally {
        setLoading(false);
      }
    },
    [getToken]
  );

  useEffect(() => {
    if (datasetId) {
      void loadRecap(datasetId, horizonDays);
    }
  }, [datasetId, horizonDays, loadRecap]);

  const handleRecalculateAll = async () => {
    if (!datasetId) return;
    setRecalculating(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Sesi masuk sudah berakhir. Silakan masuk ulang.');
      const data = await apiFetch<RecapResponse>(
        `/api/datasets/${datasetId}/recalculate`,
        {
          method: 'POST',
          token,
          body: { selectionMode: 'AUTO', horizonDays },
        }
      );
      setRecap(data);
      onNotify(
        `Semua ${data.counts.total} barang sudah dihitung ulang untuk ${horizonDays} hari ke depan.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menghitung ulang semua barang.'
      );
    } finally {
      setRecalculating(false);
    }
  };

  const handleExportXlsx = async () => {
    if (!datasetId) return;
    setExporting(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Sesi masuk sudah berakhir. Silakan masuk ulang.');
      await downloadAuthenticatedFile(
        `/api/datasets/${datasetId}/export/xlsx?horizon=${horizonDays}`,
        token,
        `daftar_belanja_predictor_${horizonDays}hari.xlsx`
      );
      onNotify('File Excel Daftar Belanja (.xlsx) berhasil diunduh.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengunduh file Excel.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const filteredItems = useMemo(() => {
    if (!recap) return [];
    const q = search.trim().toLowerCase();
    return recap.items.filter((item) => {
      if (filterTab === 'NEAR_EXPIRED' && item.nearExpiredQty <= 0) return false;
      if (
        (filterTab === 'SEGERA_BELANJA' ||
          filterTab === 'STOK_MENIPIS' ||
          filterTab === 'STOK_AMAN') &&
        item.status !== filterTab
      ) {
        return false;
      }
      if (q) {
        return (
          item.productName.toLowerCase().includes(q) ||
          item.unit.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [recap, search, filterTab]);

  if (!activeDetail) {
    return (
      <article className="max-w-xl mx-auto py-8">
        <div className="sheet-frame rounded-2xl">
          <div className="bg-white rounded-xl p-8 sm:p-12 text-center space-y-5">
            <p className="eyebrow-mono text-[#e12afb]">LANGKAH 04 / DAFTAR BELANJA</p>
            <h1 className="text-2xl font-semibold text-[#030712]">Daftar Belanja Toko</h1>
            <p className="text-[15px] text-[#4a5565] leading-relaxed">
              Belum ada catatan penjualan aktif. Unggah file penjualan Anda atau coba data contoh
              toko di Langkah 1 untuk menyiapkan daftar belanja.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('input')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-black hover:bg-[#1f2937] text-white text-[15px] font-semibold min-h-[48px]"
            >
              <span>Ke Langkah 1: Input Data</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="space-y-8">
      {/* Print-Only A4 Letterhead (100% Everyday Indonesian) */}
      <div className="hidden print-only border-b-2 border-[#030712] pb-3 mb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-lg font-bold text-[#030712]">
              DAFTAR BELANJA &amp; CEK STOK — {profile?.umkmName || 'Toko Harian'}
            </p>
            <p className="text-xs text-[#4a5565]">
              Dibuat dengan Predictor v1.0.0 · Catatan: {activeDetail.dataset.fileName}
            </p>
          </div>
          <div className="text-right text-xs text-[#4a5565] font-mono">
            <p>Tanggal Hitung: {formatDateId(recap?.referenceDate ?? activeDetail.referenceDate)}</p>
            <p>Untuk Kebutuhan: {horizonDays} hari ke depan</p>
          </div>
        </div>
      </div>

      {/* Screen Header & Actions */}
      <header className="no-print flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5 pb-6 border-b border-[#f2f2f3]">
        <div className="space-y-2">
          <p className="eyebrow-mono text-[#e12afb]">LANGKAH 04 / DAFTAR BELANJA</p>
          <h1 className="text-3xl sm:text-[2.4rem] font-semibold tracking-[-0.03em] text-[#030712] leading-tight">
            Daftar Belanja Semua Barang
          </h1>
          <p className="text-[15px] sm:text-[16px] text-[#364153] max-w-2xl leading-relaxed">
            Diurutkan otomatis dari yang paling mendesak (
            <strong className="text-[#991b1b]">Segera Belanja</strong> →{' '}
            <strong className="text-[#92400e]">Hampir Habis</strong> →{' '}
            <strong className="text-[#065f46]">Stok Aman</strong>) lengkap dengan info barang yang
            hampir kedaluwarsa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={recalculating || loading}
            onClick={() => void handleRecalculateAll()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border border-[#d9dadc] bg-white hover:border-[#030712] disabled:opacity-60 text-[#030712] text-[14px] font-medium min-h-[44px] whitespace-nowrap transition-colors"
          >
            <RefreshCw
              className={`w-4 h-4 ${recalculating ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{recalculating ? 'Menghitung...' : 'Hitung Ulang Semua'}</span>
          </button>

          <button
            type="button"
            disabled={loading || !recap}
            onClick={handlePrintPdf}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border border-[#d9dadc] bg-white hover:border-[#030712] disabled:opacity-60 text-[#030712] text-[14px] font-medium min-h-[44px] whitespace-nowrap transition-colors"
          >
            <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Cetak / PDF</span>
          </button>

          <button
            type="button"
            disabled={exporting || loading || !recap}
            onClick={() => void handleExportXlsx()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-black hover:bg-[#1f2937] disabled:opacity-60 text-white text-[14px] font-semibold min-h-[44px] whitespace-nowrap transition-colors"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{exporting ? 'Menyiapkan Excel...' : 'Ekspor Excel (.xlsx)'}</span>
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="no-print rounded-xl bg-[#fef2f2] border border-[#fecaca] px-5 py-3.5 text-[14px] text-[#991b1b] flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-[#dc2626] shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* 4 Summary KPI Cards */}
      {loading || !recap ? (
        <div className="sheet-frame rounded-2xl" aria-busy="true">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            <div className="h-28 rounded-xl bg-white" />
            <div className="h-28 rounded-xl bg-white" />
            <div className="h-28 rounded-xl bg-white" />
            <div className="h-28 rounded-xl bg-white" />
          </div>
        </div>
      ) : (
        <section aria-labelledby="recap-kpi-heading" className="sheet-frame rounded-2xl">
          <h2 id="recap-kpi-heading" className="sr-only">
            Ringkasan Kondisi Semua Barang
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            <div className="print-card bg-white rounded-xl p-5 space-y-1">
              <p className="text-[13px] font-medium text-[#6a7282]">Total Barang</p>
              <p className="text-3xl font-semibold font-mono tabular-nums text-[#030712]">
                {formatInt(recap.counts.total)}
              </p>
              <p className="text-[12px] text-[#6a7282] tabular-nums">
                {recap.counts.nearExpiredProducts} hampir kedaluwarsa ·{' '}
                {formatInt(recap.counts.expiredUnitsRemoved)} lewat tanggal
              </p>
            </div>

            <div className="print-card bg-[#fef2f2] border border-[#fecaca] rounded-xl p-5 space-y-1">
              <p className="text-[13px] font-semibold text-[#991b1b]">Segera Belanja</p>
              <p className="text-3xl font-semibold font-mono tabular-nums text-[#991b1b]">
                {formatInt(recap.counts.segeraBelanja)}
              </p>
              <p className="text-[12px] text-[#991b1b]/90">Harus pesan secepatnya</p>
            </div>

            <div className="print-card bg-[#fffbeb] border border-[#fde68a] rounded-xl p-5 space-y-1">
              <p className="text-[13px] font-semibold text-[#92400e]">Hampir Habis</p>
              <p className="text-3xl font-semibold font-mono tabular-nums text-[#92400e]">
                {formatInt(recap.counts.stokMenipis)}
              </p>
              <p className="text-[12px] text-[#92400e]/90">Mendekati batas minimum stok</p>
            </div>

            <div className="print-card bg-[#ecfdf5] border border-[#a7f3d0] rounded-xl p-5 space-y-1">
              <p className="text-[13px] font-semibold text-[#065f46]">Stok Aman</p>
              <p className="text-3xl font-semibold font-mono tabular-nums text-[#065f46]">
                {formatInt(recap.counts.stokAman)}
              </p>
              <p className="text-[12px] text-[#065f46]/90">Stok masih mencukupi</p>
            </div>
          </div>
        </section>
      )}

      {/* Main Priority Shopping Table */}
      <section aria-labelledby="recap-table-heading" className="sheet-frame rounded-2xl">
        <div className="print-card bg-white rounded-xl p-5 sm:p-6 space-y-5">
          <div className="no-print flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 id="recap-table-heading" className="text-[19px] font-semibold text-[#030712]">
                Tabel Belanja ke Supplier
              </h2>
              <p className="text-[14px] text-[#4a5565] mt-0.5">
                File Excel berisi 2 lembar: <strong>Daftar Belanja</strong> dan{' '}
                <strong>Rincian Perkiraan Harian</strong>. Klik nama barang untuk ubah pengaturan
                pengiriman.
              </p>
            </div>

            {/* Preset & Custom Horizon Selector (1–90 hari) */}
            <div className="self-start lg:self-auto">
              <HorizonSelector
                label="Untuk:"
                variant="compact"
                value={horizonDays}
                disabled={loading || recalculating}
                onChange={onChangeHorizon}
              />
            </div>
          </div>

          {/* Filter & Search Bar */}
          {recap && (
            <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#fafafa] rounded-full border border-[#d9dadc] overflow-x-auto max-w-full">
                {(
                  [
                    { id: 'ALL', label: `Semua (${recap.counts.total})` },
                    {
                      id: 'SEGERA_BELANJA',
                      label: `Segera Belanja (${recap.counts.segeraBelanja})`,
                    },
                    {
                      id: 'STOK_MENIPIS',
                      label: `Hampir Habis (${recap.counts.stokMenipis})`,
                    },
                    { id: 'STOK_AMAN', label: `Aman (${recap.counts.stokAman})` },
                    {
                      id: 'NEAR_EXPIRED',
                      label: `Hampir Kedaluwarsa ≤ 7 Hari (${recap.counts.nearExpiredProducts})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id)}
                    className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap shrink-0 min-h-[36px] transition-colors ${
                      filterTab === tab.id
                        ? 'bg-black text-white font-semibold'
                        : 'text-[#4a5565] hover:text-[#030712]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-64 shrink-0">
                <Search
                  className="w-4 h-4 text-[#6a7282] absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <label htmlFor="recap-search" className="sr-only">
                  Cari nama barang di daftar belanja
                </label>
                <input
                  id="recap-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama barang..."
                  className="w-full pl-10 pr-3 py-2 rounded-lg border border-[#d9dadc] focus:border-[#030712] focus:outline-none bg-white text-[14px] text-[#030712] placeholder:text-[#6a7282] min-h-[44px]"
                />
              </div>
            </div>
          )}

          {loading || !recap ? (
            <div className="h-72 rounded-xl bg-[#fafafa]" aria-busy="true" />
          ) : (
            <div className="overflow-x-auto -mx-5 sm:-mx-6 px-5 sm:px-6">
              <table className="w-full text-left text-[13px] min-w-[960px]">
                <thead>
                  <tr className="border-b border-[#f2f2f3] text-[#6a7282] font-medium">
                    <th className="py-3 pr-2 w-10">No</th>
                    <th className="py-3 px-2">Nama Barang</th>
                    <th className="py-3 px-2 text-right">Stok Layak Jual</th>
                    <th className="py-3 px-2 text-right">Kedaluwarsa Dikeluarkan</th>
                    <th className="py-3 px-2">Peringatan Kedaluwarsa</th>
                    <th className="py-3 px-2 text-right">Perkiraan Laku ({horizonDays} hr)</th>
                    <th className="py-3 px-2 text-right">Stok Cadangan</th>
                    <th className="py-3 px-2 text-right">Batas Minimum Stok</th>
                    <th className="py-3 px-2 text-right">Jumlah Harus Dibeli</th>
                    <th className="py-3 pl-2">Status Stok</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2f2f3]">
                  {filteredItems.map((item, idx) => (
                    <tr key={item.productId} className="hover:bg-[#fafafa]">
                      <td className="py-3.5 pr-2 font-mono text-[#6a7282] tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-2">
                        <button
                          type="button"
                          onClick={() => onInspectProductStock(item.productId)}
                          className="text-left group"
                        >
                          <span className="font-semibold text-[15px] text-[#030712] group-hover:underline underline-offset-2 block">
                            {item.productName}
                          </span>
                          <span className="text-[12px] text-[#6a7282] tabular-nums">
                            {item.unit} · Kirim {item.leadTimeDays} hari · Aman{' '}
                            {Math.round(item.serviceLevel * 100)}%
                          </span>
                        </button>
                      </td>
                      <td className="py-3.5 px-2 text-right font-mono font-semibold tabular-nums text-[#030712]">
                        {formatInt(item.activeStock)}
                        {item.predictedWasteInHorizon > 0 && (
                          <span className="block text-[11px] font-sans font-normal text-[#92400e]">
                            Siap pakai: {formatInt(item.effectiveStock)}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-2 text-right font-mono tabular-nums">
                        {item.expiredStockRemoved > 0 ? (
                          <span className="font-semibold text-[#991b1b]">
                            −{formatInt(item.expiredStockRemoved)}
                          </span>
                        ) : (
                          <span className="text-[#99a1af]">0</span>
                        )}
                      </td>
                      <td className="py-3.5 px-2">
                        {item.nearExpiredQty > 0 ? (
                          <div className="space-y-1">
                            <ExpiryStatusBadge
                              status="NEAR_EXPIRED"
                              daysUntilExpired={item.nearestExpiredDays}
                            />
                            <p className="text-[11px] tabular-nums text-[#92400e]">
                              {formatInt(item.nearExpiredQty)} {item.unit} hampir habis masa simpan
                            </p>
                          </div>
                        ) : item.avgShelfLifeDays === null ? (
                          <ExpiryStatusBadge status="NO_EXPIRY" daysUntilExpired={null} />
                        ) : (
                          <ExpiryStatusBadge status="SAFE" daysUntilExpired={null} />
                        )}
                      </td>
                      <td className="py-3.5 px-2 text-right font-mono tabular-nums text-[#030712]">
                        {formatInt(item.horizonDemand)}
                      </td>
                      <td className="py-3.5 px-2 text-right font-mono tabular-nums text-[#00598a]">
                        {formatInt(item.safetyStock)}
                      </td>
                      <td className="py-3.5 px-2 text-right font-mono tabular-nums text-[#030712]">
                        {formatInt(item.reorderPoint)}
                      </td>
                      <td className="py-3.5 px-2 text-right">
                        <span
                          className={`font-mono text-[15px] font-semibold tabular-nums ${
                            item.recommendedOrderQty > 0
                              ? 'text-[#0b7a55]'
                              : 'text-[#6a7282]'
                          }`}
                        >
                          {formatInt(item.recommendedOrderQty)}{' '}
                          <span className="text-[12px] font-sans font-normal text-[#6a7282]">
                            {item.unit}
                          </span>
                        </span>
                        {item.hasShelfLifeWarning && (
                          <span
                            className="mt-1 inline-flex items-center justify-end gap-1 text-[11px] font-medium text-[#92400e]"
                            title={item.shelfLifeWarningMessage ?? ''}
                          >
                            <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Hati-hati masa simpan (±{item.avgShelfLifeDays} hr)</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pl-2">
                        <StockStatusBadge status={item.status} compact />
                      </td>
                    </tr>
                  ))}

                  {filteredItems.length === 0 && (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-[14px] text-[#6a7282]">
                        Barang tidak ditemukan pada pilihan filter ini.
                      </td>
                    </tr>
                  )}
                </tbody>
                {filteredItems.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-[#d9dadc] bg-[#fafafa] font-semibold text-[#030712]">
                      <td colSpan={2} className="py-3.5 px-2 text-[13px]">
                        Jumlah ({filteredItems.length} barang)
                      </td>
                      <td className="py-3.5 px-2 text-right font-mono tabular-nums">
                        {formatInt(
                          filteredItems.reduce((acc, i) => acc + i.activeStock, 0)
                        )}
                      </td>
                      <td className="py-3.5 px-2 text-right font-mono tabular-nums text-[#991b1b]">
                        {formatInt(
                          filteredItems.reduce((acc, i) => acc + i.expiredStockRemoved, 0)
                        )}
                      </td>
                      <td className="py-3.5 px-2 text-[12px] font-normal text-[#6a7282]">
                        {filteredItems.filter((i) => i.nearExpiredQty > 0).length} hampir
                        kedaluwarsa
                      </td>
                      <td className="py-3.5 px-2 text-right font-mono tabular-nums">
                        {formatInt(
                          filteredItems.reduce((acc, i) => acc + i.horizonDemand, 0)
                        )}
                      </td>
                      <td className="py-3.5 px-2 text-right font-mono tabular-nums text-[#00598a]">
                        {formatInt(
                          filteredItems.reduce((acc, i) => acc + i.safetyStock, 0)
                        )}
                      </td>
                      <td className="py-3.5 px-2 text-right font-mono tabular-nums">
                        {formatInt(
                          filteredItems.reduce((acc, i) => acc + i.reorderPoint, 0)
                        )}
                      </td>
                      <td className="py-3.5 px-2 text-right font-mono text-[15px] tabular-nums text-[#0b7a55]">
                        {formatInt(
                          filteredItems.reduce((acc, i) => acc + i.recommendedOrderQty, 0)
                        )}{' '}
                        <span className="text-[11px] font-sans font-normal text-[#6a7282]">
                          total
                        </span>
                      </td>
                      <td className="py-3.5 pl-2" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}

          {recap && recap.counts.shelfLifeWarnings > 0 && (
            <div className="pt-4 border-t border-[#f2f2f3] flex items-start gap-2.5 text-[14px] text-[#92400e]">
              <AlertTriangle
                className="w-4 h-4 text-[#d97706] shrink-0 mt-1"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                Ada <strong>{recap.counts.shelfLifeWarnings} barang</strong> dengan peringatan:
                jumlah belanja ini terlalu banyak, berisiko tidak habis terjual sebelum tanggal
                kedaluwarsanya tiba. Klik nama barang untuk mengecek saran pembagian belanja.
              </p>
            </div>
          )}
        </div>
      </section>
    </article>
  );
}
