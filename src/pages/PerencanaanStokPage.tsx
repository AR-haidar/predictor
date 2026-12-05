import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock,
  GraduationCap,
  Minus,
  Plus,
  Save,
} from 'lucide-react';
import type {
  DatasetDetailResponse,
  HorizonDays,
  InventoryCalculation,
  PageKey,
  ServiceLevelValue,
} from '../shared/types';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  formatDateId,
  formatDaysUntilExpired,
  formatDecimal,
  formatInt,
} from '../lib/format';
import { ExpiryStatusBadge, StockStatusBadge } from '../components/StatusBadges';
import { SearchableSelect } from '../components/SearchableSelect';
import { HorizonSelector } from '../components/HorizonSelector';

interface PerencanaanStokPageProps {
  activeDetail: DatasetDetailResponse | null;
  selectedProductId: number | null;
  onSelectProductId: (id: number) => void;
  horizonDays: HorizonDays;
  onChangeHorizon: (h: HorizonDays) => void;
  onProductSettingsSaved: (
    productId: number,
    leadTimeDays: number,
    serviceLevel: ServiceLevelValue
  ) => void;
  onNavigate: (page: PageKey) => void;
  onNotify: (msg: string) => void;
}

const SAFETY_LEVELS: Array<{
  value: ServiceLevelValue;
  title: string;
  pct: string;
  hint: string;
}> = [
  { value: 0.9, title: 'Standar', pct: '90%', hint: 'Cadangan sedang, modal lebih hemat' },
  { value: 0.95, title: 'Aman', pct: '95%', hint: 'Disarankan untuk barang laris harian' },
  { value: 0.99, title: 'Sangat Aman', pct: '99%', hint: 'Anti kehabisan saat mendadak ramai' },
];

export function PerencanaanStokPage({
  activeDetail,
  selectedProductId,
  onSelectProductId,
  horizonDays,
  onChangeHorizon,
  onProductSettingsSaved,
  onNavigate,
  onNotify,
}: PerencanaanStokPageProps) {
  const { getToken } = useAuth();
  const products = activeDetail?.products ?? [];
  const activeProduct =
    products.find((p) => p.id === selectedProductId) ?? products[0] ?? null;

  const productOptions = useMemo(
    () =>
      products.map((p) => ({
        value: p.id,
        label: p.name,
        unit: p.unit,
        sublabel: `Layak jual: ${formatInt(p.activeStock)} ${p.unit}${
          p.nearExpiredQty > 0
            ? ` · ${formatInt(p.nearExpiredQty)} hampir kedaluwarsa`
            : ''
        }`,
      })),
    [products]
  );

  const [leadTimeDays, setLeadTimeDays] = useState<number>(3);
  const [serviceLevel, setServiceLevel] = useState<ServiceLevelValue>(0.95);
  const [plan, setPlan] = useState<InventoryCalculation | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInventory = useCallback(
    async (prodId: number, horizon: HorizonDays) => {
      setLoading(true);
      setError(null);
      try {
        const token = await getToken();
        if (!token) return;
        const res = await apiFetch<{ plan: InventoryCalculation }>(
          `/api/products/${prodId}/inventory?horizon=${horizon}`,
          { token }
        );
        setPlan(res.plan);
        setLeadTimeDays(res.plan.leadTimeDays);
        setServiceLevel(res.plan.serviceLevel);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Gagal menghitung kebutuhan stok barang ini.'
        );
      } finally {
        setLoading(false);
      }
    },
    [getToken]
  );

  useEffect(() => {
    if (activeProduct) {
      if (selectedProductId !== activeProduct.id) {
        onSelectProductId(activeProduct.id);
      }
      void loadInventory(activeProduct.id, horizonDays);
    }
  }, [activeProduct?.id, horizonDays]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveSettings = async (
    nextLeadTime = leadTimeDays,
    nextServiceLevel = serviceLevel
  ) => {
    if (!activeProduct) return;
    const clampedLt = Math.max(1, Math.min(60, Math.round(nextLeadTime || 3)));
    setLeadTimeDays(clampedLt);
    setServiceLevel(nextServiceLevel);
    setSaving(true);
    setError(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Sesi masuk sudah berakhir. Silakan masuk ulang.');
      const res = await apiFetch<{ plan: InventoryCalculation }>(
        `/api/products/${activeProduct.id}/settings?horizon=${horizonDays}`,
        {
          method: 'PATCH',
          token,
          body: {
            leadTimeDays: clampedLt,
            serviceLevel: nextServiceLevel,
          },
        }
      );
      setPlan(res.plan);
      onProductSettingsSaved(activeProduct.id, clampedLt, nextServiceLevel);
      const levelName =
        nextServiceLevel === 0.9
          ? 'Standar (90%)'
          : nextServiceLevel === 0.95
            ? 'Aman (95%)'
            : 'Sangat Aman (99%)';
      onNotify(
        `Pengaturan ${activeProduct.name} disimpan (kirim ${clampedLt} hari, tingkat ${levelName}).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan stok.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (!activeDetail || !activeProduct) {
    return (
      <article className="max-w-xl mx-auto py-8">
        <div className="sheet-frame rounded-2xl">
          <div className="bg-white rounded-xl p-8 sm:p-12 text-center space-y-5">
            <p className="eyebrow-mono text-[#e12afb]">LANGKAH 03 / ATUR STOK</p>
            <h1 className="text-2xl font-semibold text-[#030712]">Atur Stok &amp; Kedaluwarsa</h1>
            <p className="text-[15px] text-[#4a5565] leading-relaxed">
              Belum ada catatan penjualan yang aktif. Unggah file penjualan Anda atau coba data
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

  const isDirty =
    plan !== null &&
    (leadTimeDays !== plan.leadTimeDays || serviceLevel !== plan.serviceLevel);

  const selectedSafetyInfo =
    SAFETY_LEVELS.find((s) => s.value === serviceLevel) ?? SAFETY_LEVELS[1];

  return (
    <article className="space-y-8">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-6 border-b border-[#f2f2f3]">
        <div className="space-y-2">
          <p className="eyebrow-mono text-[#e12afb]">LANGKAH 03 / ATUR STOK</p>
          <h1 className="text-3xl sm:text-[2.4rem] font-semibold tracking-[-0.03em] text-[#030712] leading-tight">
            Atur Stok &amp; Cek Kedaluwarsa
          </h1>
          <p className="text-[15px] sm:text-[16px] text-[#364153] max-w-2xl leading-relaxed">
            Sesuaikan lama pengiriman dari supplier dan seberapa aman cadangan yang diinginkan.
            Sistem otomatis menghitung jumlah yang harus dibeli sekarang dan memisahkan barang yang
            sudah kedaluwarsa.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('rekapitulasi')}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-black hover:bg-[#1f2937] text-white text-[14px] font-semibold min-h-[46px] whitespace-nowrap self-start sm:self-auto transition-colors"
        >
          <span>Lihat Daftar Belanja</span>
          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Controls + Status Guide */}
        <section aria-labelledby="param-heading" className="lg:col-span-4 space-y-6">
          <div className="sheet-frame rounded-2xl">
            <div className="bg-white rounded-xl p-5 sm:p-6 space-y-5">
              <h2 id="param-heading" className="text-[18px] font-semibold text-[#030712]">
                Pengaturan Barang
              </h2>

              {/* SearchableSelect Product Picker */}
              <SearchableSelect
                id="stock-product-picker"
                label="Pilih Nama Barang"
                options={productOptions}
                value={activeProduct.id}
                onChange={(nextId) => onSelectProductId(nextId)}
                placeholder="Pilih nama barang..."
                searchPlaceholder="Ketik nama barang..."
                emptyMessage="Barang tidak ditemukan"
              />

              {/* Preset & Custom Horizon Selector (1–90 hari) */}
              <HorizonSelector
                label="Siapkan stok untuk"
                variant="stacked"
                value={horizonDays}
                disabled={loading || saving}
                onChange={onChangeHorizon}
              />

              {/* Delivery Duration (Lead Time) */}
              <div className="space-y-2">
                <label
                  htmlFor="delivery-days-input"
                  className="block text-sm font-medium text-[#030712]"
                >
                  Lama Barang Dikirim Supplier (Hari)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLeadTimeDays((v) => Math.max(1, v - 1))}
                    aria-label="Kurangi 1 hari pengiriman"
                    className="inline-flex items-center justify-center w-12 h-12 rounded-lg border border-[#d9dadc] hover:border-[#030712] text-[#030712] shrink-0 transition-colors"
                  >
                    <Minus className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <input
                    id="delivery-days-input"
                    type="number"
                    min={1}
                    max={60}
                    value={leadTimeDays}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isFinite(n)) setLeadTimeDays(Math.max(1, Math.min(60, n)));
                    }}
                    className="flex-1 text-center rounded-lg border border-[#d9dadc] focus:border-[#030712] focus:outline-none bg-white px-3 py-2.5 text-lg font-mono font-semibold tabular-nums text-[#030712] min-h-[48px]"
                  />
                  <button
                    type="button"
                    onClick={() => setLeadTimeDays((v) => Math.min(60, v + 1))}
                    aria-label="Tambah 1 hari pengiriman"
                    className="inline-flex items-center justify-center w-12 h-12 rounded-lg border border-[#d9dadc] hover:border-[#030712] text-[#030712] shrink-0 transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <p className="text-[13px] text-[#6a7282]">
                  Bawaan 3 hari dari saat pesan sampai barang tiba di toko.
                </p>
              </div>

              {/* Anti-Stockout Level */}
              <div className="space-y-2">
                <span className="block text-sm font-medium text-[#030712]">
                  Tingkat Aman Anti-Kehabisan
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {SAFETY_LEVELS.map((opt) => {
                    const selected = serviceLevel === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setServiceLevel(opt.value)}
                        className={`rounded-lg border px-1.5 py-2.5 text-center transition-colors min-h-[56px] ${
                          selected
                            ? 'bg-black border-black text-white'
                            : 'bg-white border-[#d9dadc] text-[#030712] hover:border-[#030712]'
                        }`}
                      >
                        <span className="block text-[12px] font-semibold leading-tight">
                          {opt.title}
                        </span>
                        <span
                          className={`block text-[12px] font-mono tabular-nums mt-0.5 ${
                            selected ? 'text-[#74d4ff]' : 'text-[#6a7282]'
                          }`}
                        >
                          ({opt.pct})
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[13px] text-[#6a7282]">{selectedSafetyInfo.hint}.</p>
              </div>

              <button
                type="button"
                disabled={saving || loading}
                onClick={() => void saveSettings()}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-black hover:bg-[#1f2937] disabled:opacity-60 text-white text-[15px] font-semibold min-h-[48px] transition-colors"
              >
                <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {saving
                    ? 'Menyimpan & Menghitung...'
                    : isDirty
                      ? 'Simpan & Hitung Ulang'
                      : 'Simpan Pengaturan Barang'}
                </span>
              </button>
            </div>
          </div>

          {/* Familiar Color Guide */}
          <div className="sheet-frame rounded-2xl">
            <div className="bg-white rounded-xl p-5 sm:p-6 space-y-4">
              <h2 className="text-[15px] font-semibold text-[#030712]">
                Arti Warna Status Stok
              </h2>
              <ul className="space-y-3.5 text-[14px] text-[#364153]">
                <li className="space-y-1.5">
                  <StockStatusBadge status="SEGERA_BELANJA" compact />
                  <p className="leading-relaxed">
                    Stok layak jual sudah di bawah atau pas di batas minimum stok. Segera pesan ke
                    supplier sekarang.
                  </p>
                </li>
                <li className="space-y-1.5 pt-3 border-t border-[#f2f2f3]">
                  <StockStatusBadge status="STOK_MENIPIS" compact />
                  <p className="leading-relaxed">
                    Stok mulai tipis dan sebentar lagi menyentuh batas minimum stok. Mulai siapkan
                    dana &amp; pesanan.
                  </p>
                </li>
                <li className="space-y-1.5 pt-3 border-t border-[#f2f2f3]">
                  <StockStatusBadge status="STOK_AMAN" compact />
                  <p className="leading-relaxed">
                    Stok di rak dan gudang masih cukup. Belum perlu belanja mendesak.
                  </p>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Right Column: Status Banner, Alerts, KPIs, Reconciliation, Batches */}
        <section aria-labelledby="stock-results-heading" className="lg:col-span-8 space-y-6">
          <h2 id="stock-results-heading" className="sr-only">
            Hasil Hitungan Stok Barang
          </h2>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-5 py-3.5 text-[14px] text-[#991b1b] flex items-center gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-[#dc2626] shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {loading || !plan ? (
            <div className="sheet-frame rounded-2xl" aria-busy="true">
              <div className="bg-white rounded-xl p-6 space-y-4">
                <div className="h-24 rounded-xl bg-[#fafafa]" />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="h-28 rounded-xl bg-[#fafafa]" />
                  <div className="h-28 rounded-xl bg-[#fafafa]" />
                  <div className="h-28 rounded-xl bg-[#fafafa]" />
                  <div className="h-28 rounded-xl bg-[#fafafa]" />
                </div>
                <div className="h-56 rounded-xl bg-[#fafafa]" />
              </div>
            </div>
          ) : (
            <>
              {/* Main Stock Status Banner */}
              <div
                className={`rounded-2xl border p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${
                  plan.status === 'SEGERA_BELANJA'
                    ? 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
                    : plan.status === 'STOK_MENIPIS'
                      ? 'bg-[#fffbeb] border-[#fde68a] text-[#92400e]'
                      : 'bg-[#ecfdf5] border-[#a7f3d0] text-[#065f46]'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  {plan.status === 'SEGERA_BELANJA' ? (
                    <AlertOctagon
                      className="w-6 h-6 text-[#dc2626] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : plan.status === 'STOK_MENIPIS' ? (
                    <AlertTriangle
                      className="w-6 h-6 text-[#d97706] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : (
                    <CheckCircle2
                      className="w-6 h-6 text-[#0b7a55] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                  <div className="space-y-1.5">
                    <p className="text-[13px] font-semibold opacity-90">
                      Kondisi Stok · {plan.productName}
                    </p>
                    <h3 className="text-xl sm:text-2xl font-bold tracking-[-0.02em]">
                      {plan.status === 'SEGERA_BELANJA'
                        ? 'Segera Belanja'
                        : plan.status === 'STOK_MENIPIS'
                          ? 'Hampir Habis'
                          : 'Stok Aman'}
                    </h3>
                    <p className="text-[15px] leading-relaxed">
                      Stok layak jual saat ini{' '}
                      <strong className="font-mono tabular-nums">
                        {formatInt(plan.activeStock)} {plan.unit}
                      </strong>
                      , sedangkan batas minimum stok{' '}
                      <strong className="font-mono tabular-nums">
                        {formatInt(plan.reorderPoint)} {plan.unit}
                      </strong>
                      .{' '}
                      {plan.recommendedOrderQty > 0
                        ? `Sebaiknya beli ${formatInt(plan.recommendedOrderQty)} ${
                            plan.unit
                          } sekarang agar cukup untuk ${plan.horizonDays} hari ke depan.`
                        : `Stok siap pakai masih cukup untuk ${plan.horizonDays} hari ke depan.`}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 self-start sm:self-center">
                  <StockStatusBadge status={plan.status} />
                </div>
              </div>

              {/* Expiry & Waste Warnings */}
              {(plan.expiredStockRemoved > 0 ||
                plan.nearExpiredQty > 0 ||
                plan.predictedWasteInHorizon > 0) && (
                <div className="sheet-frame rounded-2xl">
                  <div className="bg-white rounded-xl p-5 sm:p-6 space-y-3.5">
                    <h3 className="text-[16px] font-semibold text-[#030712]">
                      Catatan Tanggal Kedaluwarsa
                    </h3>
                    <ul className="space-y-3 text-[14px]">
                      {plan.expiredStockRemoved > 0 && (
                        <li className="flex items-start gap-2.5 text-[#991b1b]">
                          <Ban
                            className="w-4 h-4 text-[#dc2626] shrink-0 mt-1"
                            aria-hidden="true"
                          />
                          <span className="leading-relaxed">
                            <strong>
                              Barang Sudah Kedaluwarsa (Otomatis Dikeluarkan dari Stok):
                            </strong>{' '}
                            Sebanyak{' '}
                            <span className="font-mono font-semibold tabular-nums">
                              {formatInt(plan.expiredStockRemoved)} {plan.unit}
                            </span>{' '}
                            sudah lewat dari tanggal {formatDateId(plan.referenceDate)} sehingga
                            tidak ikut dihitung sebagai stok layak jual.
                          </span>
                        </li>
                      )}
                      {plan.nearExpiredQty > 0 && plan.nearestExpiredDays !== null && (
                        <li className="flex items-start gap-2.5 text-[#92400e]">
                          <Clock
                            className="w-4 h-4 text-[#d97706] shrink-0 mt-1"
                            aria-hidden="true"
                          />
                          <span className="leading-relaxed">
                            <strong>Hampir Kedaluwarsa (Sisa ≤ 7 Hari Lagi):</strong> Ada{' '}
                            <span className="font-mono font-semibold tabular-nums">
                              {formatInt(plan.nearExpiredQty)} {plan.unit}
                            </span>{' '}
                            yang terdekat tinggal{' '}
                            <strong>
                              {plan.nearestExpiredDays === 0
                                ? 'hari ini'
                                : `${plan.nearestExpiredDays} hari lagi`}
                            </strong>
                            . Taruh di rak paling depan supaya laku lebih dulu.
                          </span>
                        </li>
                      )}
                      {plan.predictedWasteInHorizon > 0 && (
                        <li className="flex items-start gap-2.5 text-[#92400e]">
                          <AlertTriangle
                            className="w-4 h-4 text-[#d97706] shrink-0 mt-1"
                            aria-hidden="true"
                          />
                          <span className="leading-relaxed">
                            <strong>Risiko Tidak Sempat Terjual:</strong> Melihat kecepatan jual
                            biasanya, sekitar{' '}
                            <span className="font-mono font-semibold tabular-nums">
                              {formatInt(plan.predictedWasteInHorizon)} {plan.unit}
                            </span>{' '}
                            berisiko keburu kedaluwarsa sebelum habis, sehingga stok siap pakai
                            dihitung{' '}
                            <span className="font-mono font-semibold tabular-nums">
                              {formatInt(plan.effectiveStock)} {plan.unit}
                            </span>
                            .
                          </span>
                        </li>
                      )}
                    </ul>
                  </div>
                </div>
              )}

              {/* Shelf-Life Short Warning */}
              {plan.hasShelfLifeWarning && (
                <div
                  role="alert"
                  className="rounded-2xl bg-[#fffbeb] border border-[#fde68a] p-5 sm:p-6 flex items-start gap-3.5 text-[14px] text-[#92400e]"
                >
                  <AlertTriangle
                    className="w-5 h-5 text-[#d97706] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="font-semibold text-[15px] text-[#78350f]">
                      Peringatan Masa Simpan Pendek
                    </p>
                    <p className="leading-relaxed">
                      {plan.shelfLifeWarningMessage ||
                        'Peringatan: Jumlah belanja ini terlalu banyak, berisiko tidak habis terjual sebelum tanggal kedaluwarsanya tiba. Sebaiknya pecah pembelian jadi lebih sering dengan jumlah lebih sedikit.'}
                    </p>
                  </div>
                </div>
              )}

              {/* 4 KPI Cards inside sheet-frame */}
              <div className="sheet-frame rounded-2xl">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
                  <div className="bg-white rounded-xl p-5 space-y-1.5">
                    <p className="text-[13px] font-medium text-[#6a7282]">
                      Perkiraan Laku ({plan.horizonDays} Hari)
                    </p>
                    <p className="text-3xl font-semibold font-mono tabular-nums text-[#030712]">
                      {formatInt(plan.horizonDemand)}
                    </p>
                    <p className="text-[13px] text-[#4a5565]">
                      {plan.unit} (rata-rata {formatInt(plan.avgDailyDemand)}/hari)
                    </p>
                  </div>

                  <div className="bg-white rounded-xl p-5 space-y-1.5">
                    <p className="text-[13px] font-medium text-[#6a7282]">Stok Cadangan</p>
                    <p className="text-3xl font-semibold font-mono tabular-nums text-[#00598a]">
                      {formatInt(plan.safetyStock)}
                    </p>
                    <p className="text-[12px] text-[#6a7282] leading-snug">
                      {plan.unit} · Jaga-jaga kalau mendadak ramai
                    </p>
                  </div>

                  <div className="bg-white rounded-xl p-5 space-y-1.5">
                    <p className="text-[13px] font-medium text-[#6a7282]">
                      Batas Minimum Stok
                    </p>
                    <p className="text-3xl font-semibold font-mono tabular-nums text-[#030712]">
                      {formatInt(plan.reorderPoint)}
                    </p>
                    <p className="text-[12px] text-[#6a7282] leading-snug">
                      {plan.unit} · Kalau sisa segini, segera pesan lagi
                    </p>
                  </div>

                  <div className="bg-[#030712] text-white rounded-xl p-5 space-y-1.5">
                    <p className="text-[13px] font-medium text-[#d9dadc]">
                      Jumlah yang Harus Dibeli Sekarang
                    </p>
                    <p className="text-3xl font-semibold font-mono tabular-nums text-[#34d399]">
                      {formatInt(plan.recommendedOrderQty)}
                    </p>
                    <p className="text-[12px] text-[#99a1af]">
                      {plan.unit} · untuk {plan.horizonDays} hari ke depan
                    </p>
                  </div>
                </div>
              </div>

              {/* Plain Stock Reconciliation Strip */}
              <div className="sheet-frame rounded-2xl">
                <div className="bg-white rounded-xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[16px] font-semibold text-[#030712]">
                      Rincian Perhitungan Stok Anda
                    </h3>
                    <span className="text-[13px] text-[#6a7282]">
                      Satuan: <strong className="text-[#030712]">{plan.unit}</strong>
                      {plan.avgShelfLifeDays !== null
                        ? ` · Masa simpan rata-rata: ±${plan.avgShelfLifeDays} hari`
                        : ' · Tidak punya batas kedaluwarsa'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                    <div className="bg-[#fafafa] border border-[#f2f2f3] rounded-xl p-3.5">
                      <p className="text-[12px] text-[#6a7282]">Stok di Rak/Gudang</p>
                      <p className="text-xl font-mono font-semibold tabular-nums text-[#030712] mt-1">
                        {formatInt(plan.totalPhysicalStock)}
                      </p>
                    </div>
                    <div className="bg-[#fef2f2] border border-[#fecaca] rounded-xl p-3.5">
                      <p className="text-[12px] text-[#991b1b]">− Kedaluwarsa</p>
                      <p className="text-xl font-mono font-semibold tabular-nums text-[#991b1b] mt-1">
                        {formatInt(plan.expiredStockRemoved)}
                      </p>
                    </div>
                    <div className="bg-[#e6f8ff]/60 border border-[#74d4ff]/50 rounded-xl p-3.5">
                      <p className="text-[12px] text-[#00598a]">= Layak Jual</p>
                      <p className="text-xl font-mono font-semibold tabular-nums text-[#00598a] mt-1">
                        {formatInt(plan.activeStock)}
                      </p>
                    </div>
                    <div className="bg-[#fffbeb] border border-[#fde68a] rounded-xl p-3.5">
                      <p className="text-[12px] text-[#92400e]">− Risiko Hangus</p>
                      <p className="text-xl font-mono font-semibold tabular-nums text-[#92400e] mt-1">
                        {formatInt(plan.predictedWasteInHorizon)}
                      </p>
                    </div>
                    <div className="bg-[#ecfdf5] border border-[#a7f3d0] rounded-xl p-3.5 col-span-2 sm:col-span-1">
                      <p className="text-[12px] text-[#065f46]">= Stok Siap Pakai</p>
                      <p className="text-xl font-mono font-semibold tabular-nums text-[#065f46] mt-1">
                        {formatInt(plan.effectiveStock)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Multi-Batch Expiry Table */}
              <div className="sheet-frame rounded-2xl">
                <div className="bg-white rounded-xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h3 className="text-[16px] font-semibold text-[#030712]">
                      Daftar Kloter / Tanggal Kedaluwarsa ({plan.allBatches.length} kloter)
                    </h3>
                    <p className="text-[14px] text-[#4a5565] mt-0.5">
                      Dihitung dengan urutan barang yang paling cepat kedaluwarsa dijual terlebih
                      dahulu selama {plan.horizonDays} hari ke depan.
                    </p>
                  </div>

                  <div className="overflow-x-auto -mx-5 sm:-mx-6 px-5 sm:px-6">
                    <table className="w-full text-left text-[14px] min-w-[620px]">
                      <thead>
                        <tr className="border-b border-[#f2f2f3] text-[13px] text-[#6a7282] font-medium">
                          <th className="py-3 pr-3">Kloter</th>
                          <th className="py-3 px-2">Tanggal Kedaluwarsa</th>
                          <th className="py-3 px-2">Sisa Waktu</th>
                          <th className="py-3 px-2 text-right">Jumlah Stok</th>
                          <th className="py-3 px-2 text-right">Perkiraan Terjual</th>
                          <th className="py-3 px-2 text-right">Risiko Terbuang</th>
                          <th className="py-3 pl-2">Kondisi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f2f2f3]">
                        {plan.allBatches.map((b, idx) => (
                          <tr
                            key={b.id}
                            className={
                              b.status === 'EXPIRED'
                                ? 'bg-[#fef2f2]/60'
                                : b.status === 'NEAR_EXPIRED'
                                  ? 'bg-[#fffbeb]/70'
                                  : 'hover:bg-[#fafafa]'
                            }
                          >
                            <td className="py-3.5 pr-3 font-mono text-[13px] font-semibold text-[#030712]">
                              Kloter #{idx + 1}
                            </td>
                            <td className="py-3.5 px-2 font-mono text-[13px] tabular-nums text-[#030712] whitespace-nowrap">
                              {b.expiredDate ? formatDateId(b.expiredDate) : '—'}
                            </td>
                            <td className="py-3.5 px-2 text-[#364153] whitespace-nowrap text-[13px]">
                              {formatDaysUntilExpired(b.daysUntilExpired)}
                            </td>
                            <td className="py-3.5 px-2 text-right font-mono text-[13px] font-semibold tabular-nums text-[#030712] whitespace-nowrap">
                              {formatInt(b.stockQty)} {plan.unit}
                            </td>
                            <td className="py-3.5 px-2 text-right font-mono text-[13px] tabular-nums text-[#065f46]">
                              {b.status === 'EXPIRED'
                                ? '0'
                                : formatInt(b.predictedConsumedBeforeExpiry)}
                            </td>
                            <td className="py-3.5 px-2 text-right font-mono text-[13px] tabular-nums text-[#991b1b] font-semibold">
                              {b.predictedWastedBeforeExpiry > 0
                                ? formatInt(b.predictedWastedBeforeExpiry)
                                : '0'}
                            </td>
                            <td className="py-3.5 pl-2">
                              <ExpiryStatusBadge
                                status={b.status}
                                daysUntilExpired={b.daysUntilExpired}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Collapsed Academic Formula Trace */}
              <details className="group rounded-2xl border border-[#f2f2f3] bg-[#fafafa]">
                <summary className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 cursor-pointer select-none min-h-[52px] hover:bg-[#f2f2f3]/60 rounded-2xl transition-colors">
                  <span className="inline-flex items-center gap-2.5 text-[14px] font-medium text-[#4a5565] group-hover:text-[#030712]">
                    <GraduationCap
                      className="w-4 h-4 text-[#6a7282] shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      Lihat Detail Teknis (Untuk Mahasiswa/Dosen) — Rumus SS, ROP &amp; Q_order
                    </span>
                  </span>
                  <ChevronDown
                    className="w-4 h-4 text-[#6a7282] shrink-0 transition-transform duration-200 group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="px-5 sm:px-6 pb-5 pt-4 border-t border-[#f2f2f3] space-y-3 text-[13px] font-mono tabular-nums text-[#364153]">
                  <p className="font-sans text-[#4a5565]">
                    Model prediksi aktif: <strong className="text-[#030712]">{plan.forecastMethodUsed}</strong>{' '}
                    · Service Level: <strong>{Math.round(plan.serviceLevel * 100)}%</strong> (Z ={' '}
                    {plan.zScore}) · Lead Time (L) = <strong>{plan.leadTimeDays} hari</strong> · σ
                    residual = {formatDecimal(plan.residualStd, 2)} {plan.unit}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <div className="bg-white border border-[#f2f2f3] rounded-lg px-3.5 py-2.5">
                      <span className="block text-[11px] text-[#6a7282]">Safety Stock (SS)</span>
                      ⌈{plan.zScore} × {formatDecimal(plan.residualStd, 2)} × √{plan.leadTimeDays}⌉
                      = <strong className="text-[#030712]">{plan.safetyStock}</strong>
                    </div>
                    <div className="bg-white border border-[#f2f2f3] rounded-lg px-3.5 py-2.5">
                      <span className="block text-[11px] text-[#6a7282]">Reorder Point (ROP)</span>
                      ⌈{formatDecimal(plan.leadTimeDemand, 1)} + {plan.safetyStock}⌉ ={' '}
                      <strong className="text-[#030712]">{plan.reorderPoint}</strong>
                    </div>
                    <div className="bg-white border border-[#f2f2f3] rounded-lg px-3.5 py-2.5">
                      <span className="block text-[11px] text-[#6a7282]">Rekomendasi (Q_order)</span>
                      max(0, ⌈{formatDecimal(plan.horizonDemand, 1)} + {plan.safetyStock} −{' '}
                      {plan.effectiveStock}⌉) ={' '}
                      <strong className="text-[#0b7a55]">{plan.recommendedOrderQty}</strong>
                    </div>
                  </div>
                </div>
              </details>
            </>
          )}
        </section>
      </div>
    </article>
  );
}
