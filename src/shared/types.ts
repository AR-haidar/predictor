export type PageKey =
  | 'beranda'
  | 'input'
  | 'prediksi'
  | 'stok'
  | 'rekapitulasi'
  | 'tentang';

export type ForecastMethodUsed = 'ARIMA' | 'ETS';
export type ForecastSelectionMode = 'AUTO' | 'ARIMA' | 'ETS';
export type ForecastEngineSource = 'python-service' | 'ts-fallback';
export type AggregationMode = 'daily' | 'weekly';
export type HorizonDays = number;
export type ServiceLevelValue = 0.9 | 0.95 | 0.99;
export type StockStatus = 'SEGERA_BELANJA' | 'STOK_MENIPIS' | 'STOK_AMAN';

export const MIN_HORIZON_DAYS = 1;
export const MAX_HORIZON_DAYS = 90;
export const DEFAULT_HORIZON_DAYS = 14;
export const PRESET_HORIZON_DAYS = [7, 14, 30] as const;

export function normalizeHorizonDays(raw: unknown, fallback = DEFAULT_HORIZON_DAYS): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.round(num);
  if (rounded < MIN_HORIZON_DAYS || rounded > MAX_HORIZON_DAYS) return fallback;
  return rounded;
}

export function formatHorizonLabelId(days: number): string {
  if (days === 7) return '1 Minggu (7 Hari)';
  if (days === 14) return '2 Minggu (14 Hari)';
  if (days === 30) return '1 Bulan (30 Hari)';
  return `${days} Hari`;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  name: string;
  umkmName: string;
  createdAt: string;
}

export interface DatasetSummary {
  id: number;
  fileName: string;
  isSample: boolean;
  periodStart: string;
  periodEnd: string;
  totalRows: number;
  filledZeroDays: number;
  productCount: number;
  expiredBatchCount: number;
  nearExpiredBatchCount: number;
  createdAt: string;
}

export interface SalesPoint {
  saleDate: string;
  qtySold: number;
  isGapFilled: boolean;
}

export interface ProductBatchInfo {
  id: number;
  recordedDate: string;
  stockQty: number;
  expiredDate: string | null;
  daysUntilExpired: number | null;
  status: 'EXPIRED' | 'NEAR_EXPIRED' | 'SAFE' | 'NO_EXPIRY';
  predictedConsumedBeforeExpiry: number;
  predictedWastedBeforeExpiry: number;
}

export interface ForecastPoint {
  date: string;
  label: string;
  predicted: number;
  lower80: number;
  upper80: number;
  lower95: number;
  upper95: number;
}

export interface ForecastResult {
  id: number;
  productId: number;
  methodUsed: ForecastMethodUsed;
  selectionMode: ForecastSelectionMode;
  aggregation: AggregationMode;
  horizonDays: HorizonDays;
  mape: number;
  rmse: number;
  altRmse: number;
  residualStd: number;
  modelDetail: string;
  usedFallback: boolean;
  engineSource?: ForecastEngineSource;
  arimaMetrics: { mape: number; rmse: number; detail: string };
  etsMetrics: { mape: number; rmse: number; detail: string };
  points: ForecastPoint[];
  dailyPoints: ForecastPoint[];
  totalForecastDemand: number;
  createdAt: string;
}

export interface InventoryCalculation {
  productId: number;
  productName: string;
  unit: string;
  leadTimeDays: number;
  serviceLevel: ServiceLevelValue;
  zScore: number;
  horizonDays: HorizonDays;
  referenceDate: string;

  totalPhysicalStock: number;
  expiredStockRemoved: number;
  activeStock: number; // S_aktif
  predictedWasteInHorizon: number;
  effectiveStock: number; // S_efektif

  nearExpiredQty: number;
  nearestExpiredDays: number | null;
  nearExpiredBatches: ProductBatchInfo[];
  expiredBatches: ProductBatchInfo[];
  allBatches: ProductBatchInfo[];

  leadTimeDemand: number;
  horizonDemand: number;
  avgDailyDemand: number;
  residualStd: number;
  safetyStock: number;
  reorderPoint: number;
  recommendedOrderQty: number;
  status: StockStatus;

  avgShelfLifeDays: number | null;
  estimatedDaysToClearPostOrder: number | null;
  hasShelfLifeWarning: boolean;
  shelfLifeWarningMessage: string | null;

  forecastMethodUsed: ForecastMethodUsed;
  mape: number;
  rmse: number;
}

export interface ProductRecord {
  id: number;
  datasetId: number;
  name: string;
  unit: string;
  leadTimeDays: number;
  serviceLevel: ServiceLevelValue;
  avgShelfLifeDays: number | null;
  historyDays: number;
  gapFilledDays: number;
  totalSold: number;
  avgDailySold: number;
  activeStock: number;
  expiredStockRemoved: number;
  nearExpiredQty: number;
  nearestExpiredDays: number | null;
  latestForecast: ForecastResult | null;
}

export interface DatasetPreviewRow {
  tanggal: string;
  namaProduk: string;
  satuan: string;
  jumlahTerjual: number;
  stokSaatIni: number;
  expired: string | null;
  isGapFilled: boolean;
  expiredStatus: 'EXPIRED' | 'NEAR_EXPIRED' | 'SAFE' | 'NO_EXPIRY';
  daysUntilExpired: number | null;
}

export interface DatasetDetailResponse {
  dataset: DatasetSummary;
  products: ProductRecord[];
  previewRows: DatasetPreviewRow[];
  referenceDate: string;
}

export interface RecapResponse {
  dataset: DatasetSummary;
  referenceDate: string;
  horizonDays: HorizonDays;
  items: InventoryCalculation[];
  counts: {
    total: number;
    segeraBelanja: number;
    stokMenipis: number;
    stokAman: number;
    nearExpiredProducts: number;
    expiredUnitsRemoved: number;
    totalRecommendedUnits: number;
    shelfLifeWarnings: number;
  };
}

export const SERVICE_LEVEL_Z: Record<ServiceLevelValue, number> = {
  0.9: 1.28,
  0.95: 1.65,
  0.99: 2.33,
};

export const Z_CI_80 = 1.28;
export const Z_CI_95 = 1.96;

export const REQUIRED_DATASET_COLUMNS = [
  'Tanggal',
  'Nama_Produk',
  'Satuan',
  'Jumlah_Terjual',
  'Stok_Saat_Ini',
  'Expired',
] as const;
