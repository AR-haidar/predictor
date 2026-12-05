import type {
  ForecastMethodUsed,
  ForecastPoint,
  HorizonDays,
  InventoryCalculation,
  ProductBatchInfo,
  ServiceLevelValue,
  StockStatus,
} from '../shared/types.ts';
import { SERVICE_LEVEL_Z } from '../shared/types.ts';
import { addDaysIso, diffDaysIso, todayIso } from './forecastEngine.ts';

export interface RawBatchInput {
  id: number;
  recordedDate: string;
  stockQty: number;
  expiredDate: string | null;
}

export function classifyBatchStatus(
  expiredDate: string | null,
  referenceDate: string
): {
  status: 'EXPIRED' | 'NEAR_EXPIRED' | 'SAFE' | 'NO_EXPIRY';
  daysUntilExpired: number | null;
} {
  if (!expiredDate) {
    return { status: 'NO_EXPIRY', daysUntilExpired: null };
  }
  const diff = diffDaysIso(expiredDate, referenceDate);
  if (diff < 0) {
    return { status: 'EXPIRED', daysUntilExpired: diff };
  }
  if (diff <= 7) {
    return { status: 'NEAR_EXPIRED', daysUntilExpired: diff };
  }
  return { status: 'SAFE', daysUntilExpired: diff };
}

export function normalizeServiceLevel(val: number | string): ServiceLevelValue {
  const num = Number(val);
  if (Math.abs(num - 0.9) < 0.01) return 0.9;
  if (Math.abs(num - 0.99) < 0.01) return 0.99;
  return 0.95;
}

/**
 * Computes Safety Stock, Reorder Point, FEFO multi-batch expired adjustment (S_efektif),
 * Recommended Order Quantity (Q_order), Stock Status, and Shelf-Life over-order warnings.
 */
export function calculateInventoryPlan(params: {
  productId: number;
  productName: string;
  unit: string;
  leadTimeDays: number;
  serviceLevel: ServiceLevelValue;
  avgShelfLifeDays: number | null;
  batches: RawBatchInput[];
  dailyForecastPoints: ForecastPoint[];
  horizonDays: HorizonDays;
  residualStd: number;
  forecastMethodUsed: ForecastMethodUsed;
  mape: number;
  rmse: number;
  referenceDate?: string;
}): InventoryCalculation {
  const referenceDate = params.referenceDate ?? todayIso();
  const leadTimeDays = Math.max(1, Math.min(60, Math.round(params.leadTimeDays || 3)));
  const serviceLevel = normalizeServiceLevel(params.serviceLevel);
  const zScore = SERVICE_LEVEL_Z[serviceLevel];
  const horizonDays = params.horizonDays;

  const dailyPts = params.dailyForecastPoints.slice(0, horizonDays);
  const rawHorizonDemand = dailyPts.reduce((acc, p) => acc + Math.max(0, p.predicted), 0);
  const avgDailyDemand =
    dailyPts.length > 0 ? rawHorizonDemand / dailyPts.length : 0;

  // Lead time demand: sum first L daily points; extrapolate if L > H
  let rawLeadTimeDemand = 0;
  for (let k = 0; k < leadTimeDays; k++) {
    rawLeadTimeDemand += k < dailyPts.length ? Math.max(0, dailyPts[k].predicted) : avgDailyDemand;
  }

  // Classify every batch relative to referenceDate (T0)
  let totalPhysicalStock = 0;
  let expiredStockRemoved = 0;
  let activeStock = 0;

  interface SimBatch {
    raw: RawBatchInput;
    status: ProductBatchInfo['status'];
    daysUntilExpired: number | null;
    remaining: number;
    consumed: number;
    wasted: number;
  }

  const simBatches: SimBatch[] = params.batches.map((b) => {
    const qty = Math.max(0, Math.round(b.stockQty));
    totalPhysicalStock += qty;
    const cls = classifyBatchStatus(b.expiredDate, referenceDate);
    if (cls.status === 'EXPIRED') {
      expiredStockRemoved += qty;
    } else {
      activeStock += qty;
    }
    return {
      raw: b,
      status: cls.status,
      daysUntilExpired: cls.daysUntilExpired,
      remaining: cls.status === 'EXPIRED' ? 0 : qty,
      consumed: 0,
      wasted: cls.status === 'EXPIRED' ? qty : 0,
    };
  });

  // Sort active batches by earliest expiration date first (FEFO: First Expired, First Out)
  const activeSim = simBatches
    .filter((b) => b.status !== 'EXPIRED')
    .sort((a, b) => {
      if (a.raw.expiredDate && b.raw.expiredDate) {
        return a.raw.expiredDate.localeCompare(b.raw.expiredDate);
      }
      if (a.raw.expiredDate && !b.raw.expiredDate) return -1;
      if (!a.raw.expiredDate && b.raw.expiredDate) return 1;
      return 0;
    });

  // Step through forecast horizon starting from T0 (day 0 = today's sale allowance if batch expires today)
  // For k = 0 .. horizonDays - 1, currentDate = T0 + k
  const horizonEndDate = addDaysIso(referenceDate, horizonDays);

  for (let k = 0; k < horizonDays; k++) {
    const currentDate = addDaysIso(referenceDate, k);
    const dayDemand = k < dailyPts.length ? Math.max(0, dailyPts[k].predicted) : avgDailyDemand;

    // First, expire any batch whose expiredDate < currentDate
    for (const batch of activeSim) {
      if (batch.remaining > 0 && batch.raw.expiredDate && batch.raw.expiredDate < currentDate) {
        batch.wasted += batch.remaining;
        batch.remaining = 0;
      }
    }

    // Consume today's forecasted demand from the earliest expiring active batch
    let demandLeft = dayDemand;
    for (const batch of activeSim) {
      if (demandLeft <= 0) break;
      if (batch.remaining <= 0) continue;
      const take = Math.min(batch.remaining, demandLeft);
      batch.remaining -= take;
      batch.consumed += take;
      demandLeft -= take;
    }
  }

  // Also check any active batch expiring strictly before horizonEndDate (T0 <= E < T0 + H)
  for (const batch of activeSim) {
    if (
      batch.remaining > 0 &&
      batch.raw.expiredDate &&
      batch.raw.expiredDate < horizonEndDate
    ) {
      batch.wasted += batch.remaining;
      batch.remaining = 0;
    }
  }

  const predictedWasteInHorizon = Math.round(
    activeSim.reduce((acc, b) => acc + b.wasted, 0) * 10
  ) / 10;
  const roundedWasteUnits = Math.floor(predictedWasteInHorizon + 0.0001);
  const effectiveStock = Math.max(0, activeStock - roundedWasteUnits);

  // Statistical Inventory Equations (RANCANGAN_SISTEM.md Section 5.2)
  const safetyStock = Math.ceil(zScore * Math.max(0, params.residualStd) * Math.sqrt(leadTimeDays));
  const leadTimeDemand = Math.round(rawLeadTimeDemand * 10) / 10;
  const horizonDemand = Math.round(rawHorizonDemand * 10) / 10;
  const reorderPoint = Math.ceil(rawLeadTimeDemand + safetyStock);
  const recommendedOrderQty = Math.max(
    0,
    Math.ceil(rawHorizonDemand + safetyStock - effectiveStock)
  );

  // Threshold Stock Status (Section 5.3)
  let status: StockStatus;
  if (activeStock <= reorderPoint) {
    status = 'SEGERA_BELANJA';
  } else if (activeStock <= 1.25 * reorderPoint) {
    status = 'STOK_MENIPIS';
  } else {
    status = 'STOK_AMAN';
  }

  // Shelf-Life Over-Order Warning (Section 4.3)
  const postOrderStock = effectiveStock + recommendedOrderQty;
  const estimatedDaysToClearPostOrder =
    avgDailyDemand > 0.01 ? Math.ceil(postOrderStock / avgDailyDemand) : null;

  let hasShelfLifeWarning = false;
  let shelfLifeWarningMessage: string | null = null;

  if (
    recommendedOrderQty > 0 &&
    params.avgShelfLifeDays !== null &&
    params.avgShelfLifeDays > 0 &&
    estimatedDaysToClearPostOrder !== null &&
    estimatedDaysToClearPostOrder > params.avgShelfLifeDays
  ) {
    hasShelfLifeWarning = true;
    const maxSafeTotal = Math.floor(avgDailyDemand * params.avgShelfLifeDays);
    const suggestedSplitOrder = Math.max(0, maxSafeTotal - effectiveStock);
    shelfLifeWarningMessage = `Peringatan: Jumlah belanja ini terlalu banyak, berisiko tidak habis terjual sebelum tanggal kedaluwarsanya tiba. Jika ditambah sekarang, total ${postOrderStock} ${params.unit} baru habis sekitar ${estimatedDaysToClearPostOrder} hari, padahal rata-rata tahan sekitar ${params.avgShelfLifeDays} hari. Sebaiknya pecah pembelian menjadi sekitar ${suggestedSplitOrder} ${params.unit} per pengiriman.`;
  }

  // Format batch breakdown ordered: Expired -> Near Expired -> Safe -> No Expiry
  const allBatches: ProductBatchInfo[] = simBatches
    .map((b) => ({
      id: b.raw.id,
      recordedDate: b.raw.recordedDate,
      stockQty: b.raw.stockQty,
      expiredDate: b.raw.expiredDate,
      daysUntilExpired: b.daysUntilExpired,
      status: b.status,
      predictedConsumedBeforeExpiry: Math.round(b.consumed * 10) / 10,
      predictedWastedBeforeExpiry: Math.round(b.wasted * 10) / 10,
    }))
    .sort((a, b) => {
      if (a.expiredDate && b.expiredDate) return a.expiredDate.localeCompare(b.expiredDate);
      if (a.expiredDate) return -1;
      if (b.expiredDate) return 1;
      return 0;
    });

  const expiredBatches = allBatches.filter((b) => b.status === 'EXPIRED');
  const nearExpiredBatches = allBatches.filter((b) => b.status === 'NEAR_EXPIRED');
  const nearExpiredQty = nearExpiredBatches.reduce((acc, b) => acc + b.stockQty, 0);
  const nearestExpiredDays =
    nearExpiredBatches.length > 0
      ? Math.min(...nearExpiredBatches.map((b) => b.daysUntilExpired ?? 99))
      : null;

  return {
    productId: params.productId,
    productName: params.productName,
    unit: params.unit,
    leadTimeDays,
    serviceLevel,
    zScore,
    horizonDays,
    referenceDate,

    totalPhysicalStock,
    expiredStockRemoved,
    activeStock,
    predictedWasteInHorizon: roundedWasteUnits,
    effectiveStock,

    nearExpiredQty,
    nearestExpiredDays,
    nearExpiredBatches,
    expiredBatches,
    allBatches,

    leadTimeDemand,
    horizonDemand,
    avgDailyDemand: Math.round(avgDailyDemand * 100) / 100,
    residualStd: Math.round(params.residualStd * 100) / 100,
    safetyStock,
    reorderPoint,
    recommendedOrderQty,
    status,

    avgShelfLifeDays: params.avgShelfLifeDays,
    estimatedDaysToClearPostOrder,
    hasShelfLifeWarning,
    shelfLifeWarningMessage,

    forecastMethodUsed: params.forecastMethodUsed,
    mape: params.mape,
    rmse: params.rmse,
  };
}

export function statusPriority(status: StockStatus): number {
  switch (status) {
    case 'SEGERA_BELANJA':
      return 0;
    case 'STOK_MENIPIS':
      return 1;
    case 'STOK_AMAN':
      return 2;
  }
}
