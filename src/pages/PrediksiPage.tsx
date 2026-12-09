import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  GraduationCap,
  Info,
  RefreshCw,
} from 'lucide-react';
import {
  formatHorizonLabelId,
  type AggregationMode,
  type DatasetDetailResponse,
  type ForecastResult,
  type ForecastSelectionMode,
  type HorizonDays,
  type PageKey,
  type SalesPoint,
} from '../shared/types';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  formatDateId,
  formatDayNameId,
  formatDecimal,
  formatInt,
  getAccuracySummaryId,
  getBusiestWeekdaysId,
} from '../lib/format';
import { ForecastChart } from '../components/ForecastChart';
import { SearchableSelect } from '../components/SearchableSelect';
import { HorizonSelector } from '../components/HorizonSelector';

interface WeeklyHistoryPoint {
  date: string;
  label: string;
  qtySold: number;
  daysCount: number;
}

interface PrediksiPageProps {
  activeDetail: DatasetDetailResponse | null;
  selectedProductId: number | null;
  onSelectProductId: (id: number) => void;
  horizonDays: HorizonDays;
  onChangeHorizon: (h: HorizonDays) => void;
  onForecastUpdated: (productId: number, forecast: ForecastResult) => void;
  onNavigate: (page: PageKey) => void;
  onNotify: (msg: string) => void;
}

export function PrediksiPage({
  activeDetail,
  selectedProductId,
  onSelectProductId,
  horizonDays,
  onChangeHorizon,
  onForecastUpdated,
  onNavigate,
  onNotify,
}: PrediksiPageProps) {
  const { getToken } = useAuth();

  const [aggregation, setAggregation] = useState<AggregationMode>('daily');
  const [selectionMode, setSelectionMode] = useState<ForecastSelectionMode>('AUTO');
  const [showCi95, setShowCi95] = useState(false);

  const [salesDaily, setSalesDaily] = useState<SalesPoint[]>([]);
  const [salesWeekly, setSalesWeekly] = useState<WeeklyHistoryPoint[]>([]);
  const [forecast, setForecast] = useState<ForecastResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const products = activeDetail?.products ?? [];
  const activeProduct =
    products.find((p) => p.id === selectedProductId) ?? products[0] ?? null;

  const productOptions = useMemo(
    () =>
      products.map((p) => ({
        value: p.id,
        label: p.name,
        unit: p.unit,
        sublabel: `Stok layak jual: ${formatInt(p.activeStock)} ${p.unit} · Rata-rata ${formatInt(
          p.avgDailySold
        )} ${p.unit}/hari`,
      })),
    [products]
  );

  const loadHistory = useCallback(
    async (prodId: number, targetHorizon: HorizonDays) => {
      setLoading(true);
      setError(null);
      try {
        const token = await getToken();
        if (!token) return;
        const res = await apiFetch<{
          salesDaily: SalesPoint[];
          salesWeekly: WeeklyHistoryPoint[];
          latestForecast: ForecastResult;
        }>(`/api/products/${prodId}/history`, { token });
        setSalesDaily(res.salesDaily);
        setSalesWeekly(res.salesWeekly);
        setAggregation(res.latestForecast.aggregation);
        setSelectionMode(res.latestForecast.selectionMode);

        if (res.latestForecast.horizonDays !== targetHorizon) {
          const synced = await apiFetch<{
            forecast: ForecastResult;
            salesDaily: SalesPoint[];
            salesWeekly: WeeklyHistoryPoint[];
          }>('/api/forecasts/run', {
            method: 'POST',
            token,
            body: {
              productId: prodId,
              aggregation: res.latestForecast.aggregation,
              selectionMode: res.latestForecast.selectionMode,
              horizonDays: targetHorizon,
            },
          });
          setForecast(synced.forecast);
          setSalesDaily(synced.salesDaily);
          setSalesWeekly(synced.salesWeekly);
          onForecastUpdated(prodId, synced.forecast);
        } else {
          setForecast(res.latestForecast);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Gagal membuka catatan penjualan barang ini.'
        );
      } finally {
        setLoading(false);
      }
    },
    [getToken, onForecastUpdated]
  );

  useEffect(() => {
    if (activeProduct) {
      if (selectedProductId !== activeProduct.id) {
        onSelectProductId(activeProduct.id);
      }
      void loadHistory(activeProduct.id, horizonDays);
    }
  }, [activeProduct?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const runForecast = async (overrides?: {
    productId?: number;
    aggregation?: AggregationMode;
    selectionMode?: ForecastSelectionMode;
    horizonDays?: HorizonDays;
    silent?: boolean;
  }) => {
    const prodId = overrides?.productId ?? activeProduct?.id;
    if (!prodId) return;

    const nextAgg = overrides?.aggregation ?? aggregation;
    const nextMode = overrides?.selectionMode ?? selectionMode;
    const nextHorizon = overrides?.horizonDays ?? horizonDays;

    setRunning(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Sesi masuk sudah berakhir. Silakan masuk ulang.');
      const res = await apiFetch<{
        forecast: ForecastResult;
        salesDaily: SalesPoint[];
        salesWeekly: WeeklyHistoryPoint[];
      }>('/api/forecasts/run', {
        method: 'POST',
        token,
        body: {
          productId: prodId,
          aggregation: nextAgg,
          selectionMode: nextMode,
          horizonDays: nextHorizon,
        },
      });
      setForecast(res.forecast);
      setSalesDaily(res.salesDaily);
      setSalesWeekly(res.salesWeekly);
      onForecastUpdated(prodId, res.forecast);
      if (!overrides?.silent) {
        const periodText = formatHorizonLabelId(nextHorizon).toLowerCase();
        onNotify(`Perkiraan laku untuk ${periodText} ke depan sudah diperbarui.`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menghitung perkiraan barang laku.'
      );
    } finally {
      setRunning(false);
    }
  };

  // Compute warm human-readable takeaways
  const summaryStats = useMemo(() => {
    if (!forecast || forecast.points.length === 0) return null;
    const pts = forecast.points;
    const count = pts.length;
    const total = forecast.totalForecastDemand;
    const avgPerPeriod = total / count;
    const avgLow = pts.reduce((a, p) => a + p.lower80, 0) / count;
    const avgHigh = pts.reduce((a, p) => a + p.upper80, 0) / count;
    const avgError = Math.max(1, Math.round(forecast.rmse));
    const busiestDays = getBusiestWeekdaysId(salesDaily);
    const accuracy = getAccuracySummaryId(forecast.mape);

    const periodPhrase = formatHorizonLabelId(forecast.horizonDays).toLowerCase();

    const avgDaily =
      forecast.horizonDays > 0 ? total / forecast.horizonDays : avgPerPeriod;

    return {
      total,
      avgPerPeriod,
      avgDaily,
      avgLow,
      avgHigh,
      avgError,
      busiestDays,
      accuracy,
      periodPhrase,
    };
  }, [forecast, salesDaily]);

  if (!activeDetail || !activeProduct) {
    return (
      <article className="max-w-xl mx-auto py-8">
        <div className="sheet-frame rounded-2xl">
          <div className="bg-white rounded-xl p-8 sm:p-12 text-center space-y-5">
            <p className="eyebrow-mono text-[#f6339a]">LANGKAH 02 / PERKIRAAN LAKU</p>
            <h1 className="text-2xl font-semibold text-[#030712]">Perkiraan Barang Laku</h1>
            <p className="text-[15px] text-[#4a5565] leading-relaxed">
              Belum ada catatan penjualan yang aktif. Masukkan file penjualan Anda atau coba data
              contoh toko di Langkah 1 terlebih dahulu.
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

  const unitPeriod = aggregation === 'weekly' ? 'minggu' : 'hari';

  return (
    <article className="space-y-8">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-6 border-b border-[#f2f2f3]">
        <div className="space-y-2">
          <p className="eyebrow-mono text-[#f6339a]">LANGKAH 02 / PERKIRAAN LAKU</p>
          <h1 className="text-3xl sm:text-[2.4rem] font-semibold tracking-[-0.03em] text-[#030712] leading-tight">
            Perkiraan Barang Laku
          </h1>
          <p className="text-[15px] sm:text-[16px] text-[#364153] max-w-2xl leading-relaxed">
            Pilih nama barang dan jangka waktunya. Predictor otomatis memilihkan cara hitung yang
            paling cocok dengan kebiasaan penjualan di toko Anda.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('stok')}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-black hover:bg-[#1f2937] text-white text-[14px] font-semibold min-h-[46px] whitespace-nowrap self-start sm:self-auto transition-colors"
        >
          <span>Lanjut ke Atur Stok</span>
          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </button>
      </header>

      {/* ONLY 3 Simple, Big Controls */}
      <section aria-labelledby="filter-heading" className="sheet-frame rounded-2xl">
        <div className="bg-white rounded-xl p-5 sm:p-6">
          <h2 id="filter-heading" className="sr-only">
            Pilihan Barang dan Waktu Perkiraan
          </h2>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Control 1: SearchableSelect Product Picker */}
            <div className="lg:col-span-4">
              <SearchableSelect
                id="forecast-product-picker"
                label="1. Pilih Nama Barang"
                options={productOptions}
                value={activeProduct.id}
                onChange={(nextId) => {
                  onSelectProductId(nextId);
                }}
                placeholder="Pilih nama barang..."
                searchPlaceholder="Ketik nama barang (mis. Susu, Kopi, Roti)..."
                emptyMessage="Barang tidak ditemukan"
              />
            </div>

            {/* Control 2: Preset & Custom Horizon Selector (1–90 hari) */}
            <div className="lg:col-span-6">
              <HorizonSelector
                label="2. Perkirakan untuk"
                value={horizonDays}
                disabled={running || loading}
                onChange={(nextDays) => {
                  onChangeHorizon(nextDays);
                  void runForecast({ horizonDays: nextDays });
                }}
              />
            </div>

            {/* Control 3: Daily vs Weekly Toggle */}
            <div className="lg:col-span-2 space-y-2">
              <span className="block text-sm font-medium text-[#030712]">
                3. Lihat hitungan per
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['daily', 'weekly'] as const).map((agg) => {
                  const isActive = aggregation === agg;
                  return (
                    <button
                      key={agg}
                      type="button"
                      disabled={running}
                      onClick={() => {
                        setAggregation(agg);
                        void runForecast({ aggregation: agg, silent: true });
                      }}
                      className={`cursor-pointer rounded-lg px-2.5 py-2 min-h-[48px] text-[14px] font-semibold transition-colors border ${
                        isActive
                          ? 'bg-black text-white border-black'
                          : 'bg-white text-[#030712] border-[#d9dadc] hover:border-[#030712]'
                      }`}
                    >
                      {agg === 'daily' ? 'Hari' : 'Minggu'}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-5 py-3.5 text-[14px] text-[#991b1b] flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-[#dc2626] shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Big Kartu Kesimpulan Bahasa Manusia */}
      {loading || !forecast || !summaryStats ? (
        <div className="sheet-frame rounded-2xl" aria-busy="true">
          <div className="bg-white rounded-xl p-6 sm:p-8 space-y-4">
            <div className="h-5 w-40 rounded bg-[#f2f2f3]" />
            <div className="h-8 w-full max-w-2xl rounded bg-[#f2f2f3]" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
              <div className="h-24 rounded-xl bg-[#fafafa]" />
              <div className="h-24 rounded-xl bg-[#fafafa]" />
              <div className="h-24 rounded-xl bg-[#fafafa]" />
            </div>
          </div>
        </div>
      ) : (
        <section aria-labelledby="kesimpulan-heading" className="sheet-frame rounded-2xl">
          <div className="space-y-2">
            {/* Warm Narrative Banner */}
            <div className="bg-white rounded-xl p-6 sm:p-8 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                  id="kesimpulan-heading"
                  className="eyebrow-mono text-[#0b7a55]"
                >
                  RINGKASAN PERKIRAAN LAKU
                </p>
                <span className="text-[12px] text-[#6a7282] bg-[#fafafa] border border-[#f2f2f3] px-2.5 py-1 rounded-full">
                  Hitungan Otomatis Terbaik
                </span>
              </div>

              <p className="text-[18px] sm:text-[22px] font-medium text-[#030712] leading-[1.45] max-w-4xl">
                Dalam <strong>{summaryStats.periodPhrase} ke depan</strong>,{' '}
                <strong>{activeProduct.name}</strong> diperkirakan laku sekitar{' '}
                <strong className="text-[#0b7a55] font-mono tabular-nums">
                  {formatInt(summaryStats.total)} {activeProduct.unit}
                </strong>{' '}
                (rata-rata{' '}
                <strong className="font-mono tabular-nums">
                  {formatInt(summaryStats.avgDaily)} {activeProduct.unit}
                </strong>{' '}
                per hari).{' '}
                {summaryStats.busiestDays ? (
                  <span className="text-[#364153]">
                    Biasanya paling ramai di hari{' '}
                    <strong className="text-[#030712]">{summaryStats.busiestDays}</strong>.
                  </span>
                ) : (
                  <span className="text-[#364153]">
                    Penjualan biasanya cukup merata sepanjang minggu.
                  </span>
                )}
              </p>
            </div>

            {/* 3 Simple Layman Numbers */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div className="bg-white rounded-xl p-5 sm:p-6 space-y-1.5">
                <p className="text-[13px] font-medium text-[#6a7282]">
                  Total Perkiraan Laku ({forecast.horizonDays} Hari)
                </p>
                <p className="text-3xl font-semibold font-mono tabular-nums text-[#0b7a55]">
                  {formatInt(summaryStats.total)}{' '}
                  <span className="text-[15px] font-sans font-medium text-[#4a5565]">
                    {activeProduct.unit}
                  </span>
                </p>
                <p className="text-[13px] text-[#4a5565]">
                  Rata-rata sekitar{' '}
                  <strong className="text-[#030712] tabular-nums">
                    {formatInt(summaryStats.avgPerPeriod)} {activeProduct.unit}
                  </strong>{' '}
                  per {unitPeriod}
                </p>
              </div>

              <div className="bg-white rounded-xl p-5 sm:p-6 space-y-1.5">
                <p className="text-[13px] font-medium text-[#6a7282]">
                  Perkiraan Paling Sepi – Paling Ramai
                </p>
                <p className="text-3xl font-semibold font-mono tabular-nums text-[#030712]">
                  {formatInt(summaryStats.avgLow)} – {formatInt(summaryStats.avgHigh)}{' '}
                  <span className="text-[15px] font-sans font-medium text-[#4a5565]">
                    {activeProduct.unit}
                  </span>
                </p>
                <p className="text-[13px] text-[#4a5565]">
                  Kira-kira laku segini setiap {unitPeriod}
                </p>
              </div>

              <div className="bg-white rounded-xl p-5 sm:p-6 space-y-1.5">
                <p className="text-[13px] font-medium text-[#6a7282]">
                  Tingkat Kecocokan Hitungan
                </p>
                <p
                  className={`text-2xl sm:text-[26px] font-semibold leading-tight ${
                    summaryStats.accuracy.tone === 'success'
                      ? 'text-[#065f46]'
                      : summaryStats.accuracy.tone === 'warning'
                        ? 'text-[#92400e]'
                        : 'text-[#364153]'
                  }`}
                >
                  {summaryStats.accuracy.label}{' '}
                  <span className="font-mono tabular-nums">
                    ({summaryStats.accuracy.scorePct}%)
                  </span>
                </p>
                <p className="text-[13px] text-[#4a5565]">
                  Rata-rata meleset{' '}
                  <strong className="text-[#030712] tabular-nums">
                    ±{formatInt(summaryStats.avgError)} {activeProduct.unit}
                  </strong>{' '}
                  per {unitPeriod}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Simplified Chart Card */}
      <section aria-labelledby="chart-section-heading" className="sheet-frame rounded-2xl">
        <div className="bg-white rounded-xl p-5 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2
                id="chart-section-heading"
                className="text-[19px] font-semibold text-[#030712]"
              >
                Grafik Penjualan — {activeProduct.name}
              </h2>
              <p className="text-[14px] text-[#4a5565] mt-0.5">
                Sentuh atau arahkan kursor ke titik grafik untuk melihat angka tiap {unitPeriod}.
              </p>
            </div>
            {running && (
              <span className="text-[13px] text-[#6a7282] inline-flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Menghitung ulang...</span>
              </span>
            )}
          </div>

          {loading || !forecast ? (
            <div className="h-[360px] rounded-xl bg-[#fafafa]" aria-busy="true" />
          ) : (
            <div
              className={`drafting-stage rounded-xl border border-[#f2f2f3] p-3 sm:p-4 ${
                running ? 'opacity-60 transition-opacity' : ''
              }`}
            >
              <ForecastChart
                productName={activeProduct.name}
                unit={activeProduct.unit}
                aggregation={aggregation}
                salesDaily={salesDaily}
                salesWeekly={salesWeekly}
                forecastPoints={forecast.points}
                showCi80={true}
                showCi95={showCi95}
              />
            </div>
          )}

          {/* Friendly 1-Line Reading Guide */}
          <div className="flex items-start gap-2.5 text-[14px] text-[#4a5565] pt-1">
            <Info className="w-4 h-4 text-[#00598a] shrink-0 mt-1" aria-hidden="true" />
            <p className="leading-relaxed">
              <strong>Cara membaca:</strong> Garis{' '}
              <strong className="text-[#00598a]">biru</strong> adalah catatan penjualan kemarin,
              garis <strong className="text-[#0b7a55]">hijau tebal</strong> adalah perkiraan laku ke
              depan, dan area hijau lembut adalah perkiraan paling sepi sampai paling ramai. Titik
              kuning menandakan tanggal toko tutup yang otomatis dihitung 0 terjual.
            </p>
          </div>
        </div>
      </section>

      {/* Directly Visible Simple Forecast Table */}
      {forecast && (
        <section aria-labelledby="forecast-table-heading" className="sheet-frame rounded-2xl">
          <div className="bg-white rounded-xl p-5 sm:p-7 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2
                  id="forecast-table-heading"
                  className="text-[19px] font-semibold text-[#030712]"
                >
                  Rincian Perkiraan per {aggregation === 'weekly' ? 'Minggu' : 'Hari'}
                </h2>
                <p className="text-[14px] text-[#4a5565] mt-0.5">
                  Menampilkan {forecast.points.length} {unitPeriod} ke depan untuk{' '}
                  <strong>{activeProduct.name}</strong> ({activeProduct.unit}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('stok')}
                className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#030712] hover:opacity-75 underline underline-offset-4 self-start sm:self-auto"
              >
                <span>Hitung jumlah belanja barang ini</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-x-auto -mx-5 sm:-mx-7 px-5 sm:px-7">
              <table className="w-full text-left text-[15px] min-w-[480px]">
                <thead>
                  <tr className="border-b border-[#f2f2f3] text-[13px] font-medium text-[#6a7282]">
                    <th className="py-3 pr-3">Tanggal</th>
                    {aggregation === 'daily' && <th className="py-3 px-3">Hari</th>}
                    <th className="py-3 px-3 text-right">Perkiraan Laku</th>
                    <th className="py-3 pl-3 text-right">Kisaran Sepi – Ramai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2f2f3]">
                  {forecast.points.map((pt) => {
                    const dayName =
                      aggregation === 'daily' ? formatDayNameId(pt.date) : '';
                    const isWeekend = dayName === 'Sabtu' || dayName === 'Minggu';
                    return (
                      <tr
                        key={pt.date}
                        className={isWeekend ? 'bg-[#fafafa]' : 'hover:bg-[#fafafa]'}
                      >
                        <td className="py-3 pr-3 font-medium text-[#030712] whitespace-nowrap">
                          {aggregation === 'weekly' ? pt.label : formatDateId(pt.date)}
                        </td>
                        {aggregation === 'daily' && (
                          <td className="py-3 px-3 text-[#364153] whitespace-nowrap">
                            <span className={isWeekend ? 'font-semibold text-[#030712]' : ''}>
                              {dayName}
                            </span>
                          </td>
                        )}
                        <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-[#0b7a55] whitespace-nowrap">
                          {formatInt(pt.predicted)} {activeProduct.unit}
                        </td>
                        <td className="py-3 pl-3 text-right font-mono tabular-nums text-[#4a5565] whitespace-nowrap">
                          {formatInt(pt.lower80)} – {formatInt(pt.upper80)} {activeProduct.unit}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Collapsed Academic / Technical Details Accordion */}
      {forecast && (
        <section aria-labelledby="academic-details-heading">
          <details className="group rounded-2xl border border-[#f2f2f3] bg-[#fafafa]">
            <summary className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 cursor-pointer select-none min-h-[54px] hover:bg-[#f2f2f3]/60 rounded-2xl transition-colors">
              <span className="inline-flex items-center gap-2.5 text-[14px] font-medium text-[#4a5565] group-hover:text-[#030712]">
                <GraduationCap className="w-4 h-4 text-[#6a7282] shrink-0" aria-hidden="true" />
                <span id="academic-details-heading">
                  Lihat Detail Teknis (Untuk Mahasiswa/Dosen) — Metode, MAPE, RMSE &amp; CI 95%
                </span>
              </span>
              <ChevronDown
                className="w-4 h-4 text-[#6a7282] shrink-0 transition-transform duration-200 group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>

            <div className="px-5 sm:px-6 pb-6 pt-4 border-t border-[#f2f2f3] space-y-5">
              {/* Method Override Segmented Controls (NO native <select>) */}
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-[13px] font-semibold text-[#030712]">
                    Pilihan Metode Peramalan (Mode Bawaan: Otomatis RMSE Terkecil)
                  </p>
                  <div className="inline-flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { value: 'AUTO', label: 'Otomatis Terbaik' },
                        { value: 'ARIMA', label: 'Auto-ARIMA' },
                        { value: 'ETS', label: 'ETS (Holt-Winters)' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.value}
                        type="button"
                        disabled={running}
                        onClick={() => {
                          setSelectionMode(m.value);
                          void runForecast({ selectionMode: m.value });
                        }}
                        className={`px-3.5 py-2 rounded-full text-[13px] font-medium border min-h-[38px] transition-colors ${
                          selectionMode === m.value
                            ? 'bg-black text-white border-black font-semibold'
                            : 'bg-white text-[#364153] border-[#d9dadc] hover:border-[#030712]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-[13px] font-medium text-[#364153] cursor-pointer select-none min-h-[38px]">
                    <input
                      type="checkbox"
                      checked={showCi95}
                      onChange={(e) => setShowCi95(e.target.checked)}
                      className="w-4 h-4 accent-[#030712] rounded"
                    />
                    <span>Tampilkan pita ekstrem CI 95% di grafik</span>
                  </label>

                  <button
                    type="button"
                    disabled={running}
                    onClick={() => void runForecast()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#d9dadc] hover:border-[#030712] text-[13px] font-medium text-[#030712] min-h-[38px]"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Hitung Ulang</span>
                  </button>
                </div>
              </div>

              {/* Technical Statistical Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-[#f2f2f3] rounded-xl p-4 space-y-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#6a7282]">
                    Model Terpilih
                  </p>
                  <p className="text-lg font-semibold text-[#030712]">
                    {forecast.methodUsed === 'ARIMA' ? 'Auto-ARIMA' : 'ETS'}
                  </p>
                  <p className="text-xs font-mono text-[#4a5565] break-words">
                    {forecast.modelDetail}
                  </p>
                  <p className="pt-1 text-[11px] font-mono text-[#4a5565]">
                    Mesin:{' '}
                    <span
                      className={
                        forecast.engineSource === 'python-service'
                          ? 'text-[#065f46] font-semibold'
                          : 'text-[#6a7282] font-semibold'
                      }
                    >
                      {forecast.engineSource === 'python-service'
                        ? 'Python FastAPI (statsmodels / pmdarima)'
                        : 'TypeScript Cadangan (Fallback)'}
                    </span>
                  </p>
                </div>

                <div className="bg-white border border-[#f2f2f3] rounded-xl p-4 space-y-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#6a7282]">
                    MAPE
                  </p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-[#030712]">
                    {formatDecimal(forecast.mape, 2)}%
                  </p>
                  <p className="text-xs font-mono text-[#6a7282] tabular-nums">
                    ARIMA: {formatDecimal(forecast.arimaMetrics.mape, 2)}% · ETS:{' '}
                    {formatDecimal(forecast.etsMetrics.mape, 2)}%
                  </p>
                </div>

                <div className="bg-white border border-[#f2f2f3] rounded-xl p-4 space-y-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#6a7282]">
                    RMSE ({activeProduct.unit})
                  </p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-[#030712]">
                    {formatDecimal(forecast.rmse, 2)}
                  </p>
                  <p className="text-xs font-mono text-[#6a7282] tabular-nums">
                    ARIMA: {formatDecimal(forecast.arimaMetrics.rmse, 2)} · ETS:{' '}
                    {formatDecimal(forecast.etsMetrics.rmse, 2)}
                  </p>
                </div>

                <div className="bg-white border border-[#f2f2f3] rounded-xl p-4 space-y-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#6a7282]">
                    σ Residual
                  </p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-[#030712]">
                    {formatDecimal(forecast.residualStd, 2)} {activeProduct.unit}
                  </p>
                  <p className="text-xs text-[#6a7282]">
                    CI 80% (Z=1,28) · CI 95% (Z=1,96)
                  </p>
                </div>
              </div>
            </div>
          </details>
        </section>
      )}
    </article>
  );
}
