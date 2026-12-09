import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import {
  datasets,
  forecasts,
  productBatches,
  products,
  salesHistories,
  users,
} from './schema.ts';
import {
  normalizeHorizonDays,
  type AggregationMode,
  type DatasetDetailResponse,
  type DatasetPreviewRow,
  type DatasetSummary,
  type ForecastMethodUsed,
  type ForecastResult,
  type ForecastSelectionMode,
  type HorizonDays,
  type ProductRecord,
  type SalesPoint,
  type ServiceLevelValue,
  type UserProfile,
} from '../shared/types.ts';
import {
  aggregateForecastWeekly,
  isPythonForecastReachable,
  runForecastWithPythonFallback,
  todayIso,
  type ComputedForecastOutput,
} from '../server/forecastEngine.ts';
import {
  classifyBatchStatus,
  normalizeServiceLevel,
} from '../server/inventoryEngine.ts';
import type { SampleDatasetSpec } from '../server/sampleData.ts';

function wrapDbError(context: string, error: unknown): never {
  console.error(`[DB:${context}]`, error);
  throw new Error('Terjadi kendala saat mengakses database. Silakan coba beberapa saat lagi.', {
    cause: error,
  });
}

function toForecastResult(row: typeof forecasts.$inferSelect): ForecastResult {
  const payload = row.forecastPayload;
  const dailyPoints = payload.dailyPoints ?? payload.points ?? [];
  const totalForecastDemand =
    Math.round(dailyPoints.reduce((acc, p) => acc + Math.max(0, p.predicted), 0) * 10) / 10;

  return {
    id: row.id,
    productId: row.productId,
    methodUsed: (row.methodUsed === 'ETS' ? 'ETS' : 'ARIMA') as ForecastMethodUsed,
    selectionMode: (
      row.selectionMode === 'ARIMA' || row.selectionMode === 'ETS'
        ? row.selectionMode
        : 'AUTO'
    ) as ForecastSelectionMode,
    aggregation: (row.aggregation === 'weekly' ? 'weekly' : 'daily') as AggregationMode,
    horizonDays: normalizeHorizonDays(row.horizonDays),
    mape: Number(row.mape),
    rmse: Number(row.rmse),
    altRmse: Number(row.altRmse),
    residualStd: Number(row.residualStd),
    modelDetail: payload.modelDetail ?? row.methodUsed,
    usedFallback: Boolean(payload.usedFallback),
    engineSource:
      payload.engineSource === 'python-service' ? 'python-service' : 'ts-fallback',
    arimaMetrics: payload.arimaMetrics ?? {
      mape: Number(row.mape),
      rmse: Number(row.rmse),
      detail: 'ARIMA',
    },
    etsMetrics: payload.etsMetrics ?? {
      mape: Number(row.mape),
      rmse: Number(row.altRmse),
      detail: 'ETS',
    },
    points: payload.points ?? dailyPoints,
    dailyPoints,
    totalForecastDemand,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  name?: string;
}): Promise<UserProfile> {
  try {
    const cleanName = (params.name ?? '').trim() || params.email.split('@')[0] || 'Pengguna UMKM';
    const [row] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        name: cleanName.slice(0, 100),
        umkmName: 'Toko Sembako & Minuman UMKM',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: params.email,
          updatedAt: new Date(),
        },
      })
      .returning();

    return {
      id: row.id,
      uid: row.uid,
      email: row.email,
      name: row.name,
      umkmName: row.umkmName,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

export async function updateUserProfile(
  userId: number,
  data: { name: string; umkmName: string }
): Promise<UserProfile> {
  try {
    const [row] = await db
      .update(users)
      .set({
        name: data.name.trim().slice(0, 100),
        umkmName: data.umkmName.trim().slice(0, 120),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();

    if (!row) {
      throw new Error('Akun pengguna tidak ditemukan.');
    }

    return {
      id: row.id,
      uid: row.uid,
      email: row.email,
      name: row.name,
      umkmName: row.umkmName,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (error) {
    wrapDbError('updateUserProfile', error);
  }
}

export async function listUserDatasets(
  userId: number,
  referenceDate = todayIso()
): Promise<DatasetSummary[]> {
  try {
    const dsRows = await db
      .select()
      .from(datasets)
      .where(eq(datasets.userId, userId))
      .orderBy(desc(datasets.createdAt));

    if (dsRows.length === 0) return [];

    const dsIds = dsRows.map((d) => d.id);
    const prodRows = await db
      .select()
      .from(products)
      .where(inArray(products.datasetId, dsIds));

    const prodIds = prodRows.map((p) => p.id);
    const batchRows =
      prodIds.length > 0
        ? await db
            .select()
            .from(productBatches)
            .where(inArray(productBatches.productId, prodIds))
        : [];

    const prodToDs = new Map<number, number>();
    const prodCountByDs = new Map<number, number>();
    for (const p of prodRows) {
      prodToDs.set(p.id, p.datasetId);
      prodCountByDs.set(p.datasetId, (prodCountByDs.get(p.datasetId) ?? 0) + 1);
    }

    const expCountByDs = new Map<number, number>();
    const nearExpCountByDs = new Map<number, number>();
    for (const b of batchRows) {
      const dsId = prodToDs.get(b.productId);
      if (!dsId) continue;
      const cls = classifyBatchStatus(b.expiredDate, referenceDate);
      if (cls.status === 'EXPIRED') {
        expCountByDs.set(dsId, (expCountByDs.get(dsId) ?? 0) + 1);
      } else if (cls.status === 'NEAR_EXPIRED') {
        nearExpCountByDs.set(dsId, (nearExpCountByDs.get(dsId) ?? 0) + 1);
      }
    }

    return dsRows.map((d) => ({
      id: d.id,
      fileName: d.fileName,
      isSample: d.isSample,
      periodStart: d.periodStart,
      periodEnd: d.periodEnd,
      totalRows: d.totalRows,
      filledZeroDays: d.filledZeroDays,
      productCount: prodCountByDs.get(d.id) ?? 0,
      expiredBatchCount: expCountByDs.get(d.id) ?? 0,
      nearExpiredBatchCount: nearExpCountByDs.get(d.id) ?? 0,
      createdAt: d.createdAt.toISOString(),
    }));
  } catch (error) {
    wrapDbError('listUserDatasets', error);
  }
}

export async function saveImportedDataset(
  userId: number,
  spec: SampleDatasetSpec,
  isSample: boolean,
  referenceDate = todayIso()
): Promise<DatasetDetailResponse> {
  try {
    // Pre-compute initial 14-day forecasts BEFORE opening the PostgreSQL transaction
    // so HTTP calls to the Python microservice never hold DB locks/connections open.
    const pythonReachable =
      spec.products.length > 1 ? await isPythonForecastReachable() : true;
    const precomputedByIndex: ComputedForecastOutput[] = await Promise.all(
      spec.products.map((p) =>
        runForecastWithPythonFallback(p.sales, {
          selectionMode: 'AUTO',
          aggregation: 'daily',
          horizonDays: 14,
          referenceDate,
          productLabel: p.name,
          skipPythonProbe: !pythonReachable,
        })
      )
    );

    const insertedDatasetId = await db.transaction(async (tx) => {
      const [ds] = await tx
        .insert(datasets)
        .values({
          userId,
          fileName: spec.fileName,
          isSample,
          periodStart: spec.periodStart,
          periodEnd: spec.periodEnd,
          totalRows: spec.totalRows,
          filledZeroDays: spec.filledZeroDays,
        })
        .returning();

      for (let pIdx = 0; pIdx < spec.products.length; pIdx++) {
        const p = spec.products[pIdx];
        const [prod] = await tx
          .insert(products)
          .values({
            datasetId: ds.id,
            name: p.name,
            unit: p.unit,
            leadTimeDays: 3,
            serviceLevel: '0.95',
            avgShelfLifeDays: p.avgShelfLifeDays,
          })
          .returning();

        if (p.sales.length > 0) {
          // Insert in chunks to stay well under PostgreSQL parameter limits
          const chunkSize = 500;
          for (let i = 0; i < p.sales.length; i += chunkSize) {
            const slice = p.sales.slice(i, i + chunkSize);
            await tx.insert(salesHistories).values(
              slice.map((s) => ({
                productId: prod.id,
                saleDate: s.saleDate,
                qtySold: s.qtySold,
                isGapFilled: s.isGapFilled,
              }))
            );
          }
        }

        if (p.batches.length > 0) {
          await tx.insert(productBatches).values(
            p.batches.map((b) => ({
              productId: prod.id,
              recordedDate: b.recordedDate,
              stockQty: b.stockQty,
              expiredDate: b.expiredDate,
              isExpired: b.isExpired,
            }))
          );
        }

        const fc = precomputedByIndex[pIdx];
        await tx.insert(forecasts).values({
          productId: prod.id,
          methodUsed: fc.methodUsed,
          selectionMode: fc.selectionMode,
          aggregation: fc.aggregation,
          horizonDays: fc.horizonDays,
          mape: fc.mape.toFixed(4),
          rmse: fc.rmse.toFixed(4),
          altRmse: fc.altRmse.toFixed(4),
          residualStd: fc.residualStd.toFixed(4),
          forecastPayload: {
            modelDetail: fc.modelDetail,
            points: fc.points,
            dailyPoints: fc.dailyPoints,
            arimaMetrics: fc.arimaMetrics,
            etsMetrics: fc.etsMetrics,
            usedFallback: fc.usedFallback,
            engineSource: fc.engineSource,
          },
        });
      }

      return ds.id;
    });

    const detail = await getDatasetDetail(userId, insertedDatasetId, referenceDate);
    if (!detail) {
      throw new Error('Dataset baru gagal dimuat.');
    }
    return detail;
  } catch (error) {
    wrapDbError('saveImportedDataset', error);
  }
}

export async function getDatasetDetail(
  userId: number,
  datasetId: number,
  referenceDate = todayIso()
): Promise<DatasetDetailResponse | null> {
  try {
    const [ds] = await db
      .select()
      .from(datasets)
      .where(and(eq(datasets.id, datasetId), eq(datasets.userId, userId)))
      .limit(1);

    if (!ds) return null;

    const prodRows = await db
      .select()
      .from(products)
      .where(eq(products.datasetId, ds.id))
      .orderBy(asc(products.id));

    const prodIds = prodRows.map((p) => p.id);
    if (prodIds.length === 0) {
      return {
        dataset: {
          id: ds.id,
          fileName: ds.fileName,
          isSample: ds.isSample,
          periodStart: ds.periodStart,
          periodEnd: ds.periodEnd,
          totalRows: ds.totalRows,
          filledZeroDays: ds.filledZeroDays,
          productCount: 0,
          expiredBatchCount: 0,
          nearExpiredBatchCount: 0,
          createdAt: ds.createdAt.toISOString(),
        },
        products: [],
        previewRows: [],
        referenceDate,
      };
    }

    const [salesRows, batchRows, forecastRows] = await Promise.all([
      db
        .select()
        .from(salesHistories)
        .where(inArray(salesHistories.productId, prodIds))
        .orderBy(desc(salesHistories.saleDate)),
      db
        .select()
        .from(productBatches)
        .where(inArray(productBatches.productId, prodIds))
        .orderBy(asc(productBatches.expiredDate)),
      db
        .select()
        .from(forecasts)
        .where(inArray(forecasts.productId, prodIds))
        .orderBy(desc(forecasts.createdAt), desc(forecasts.id)),
    ]);

    const salesByProd = new Map<number, typeof salesRows>();
    for (const s of salesRows) {
      const list = salesByProd.get(s.productId);
      if (list) list.push(s);
      else salesByProd.set(s.productId, [s]);
    }

    const batchesByProd = new Map<number, typeof batchRows>();
    let totalExpiredBatches = 0;
    let totalNearExpiredBatches = 0;
    for (const b of batchRows) {
      const list = batchesByProd.get(b.productId);
      if (list) list.push(b);
      else batchesByProd.set(b.productId, [b]);
      const cls = classifyBatchStatus(b.expiredDate, referenceDate);
      if (cls.status === 'EXPIRED') totalExpiredBatches++;
      else if (cls.status === 'NEAR_EXPIRED') totalNearExpiredBatches++;
    }

    const latestFcByProd = new Map<number, ForecastResult>();
    for (const f of forecastRows) {
      if (!latestFcByProd.has(f.productId)) {
        latestFcByProd.set(f.productId, toForecastResult(f));
      }
    }

    const productRecords: ProductRecord[] = [];
    const previewRows: DatasetPreviewRow[] = [];

    for (const p of prodRows) {
      const pSales = salesByProd.get(p.id) ?? [];
      const pBatches = batchesByProd.get(p.id) ?? [];
      const totalSold = pSales.reduce((acc, s) => acc + s.qtySold, 0);
      const gapFilledDays = pSales.filter((s) => s.isGapFilled).length;

      let activeStock = 0;
      let expiredStockRemoved = 0;
      let nearExpiredQty = 0;
      let nearestExpiredDays: number | null = null;

      for (const b of pBatches) {
        const cls = classifyBatchStatus(b.expiredDate, referenceDate);
        if (cls.status === 'EXPIRED') {
          expiredStockRemoved += b.stockQty;
        } else {
          activeStock += b.stockQty;
          if (cls.status === 'NEAR_EXPIRED') {
            nearExpiredQty += b.stockQty;
            if (
              cls.daysUntilExpired !== null &&
              (nearestExpiredDays === null || cls.daysUntilExpired < nearestExpiredDays)
            ) {
              nearestExpiredDays = cls.daysUntilExpired;
            }
          }
        }
      }

      productRecords.push({
        id: p.id,
        datasetId: p.datasetId,
        name: p.name,
        unit: p.unit,
        leadTimeDays: p.leadTimeDays,
        serviceLevel: normalizeServiceLevel(p.serviceLevel),
        avgShelfLifeDays: p.avgShelfLifeDays,
        historyDays: pSales.length,
        gapFilledDays,
        totalSold,
        avgDailySold:
          pSales.length > 0 ? Math.round((totalSold / pSales.length) * 10) / 10 : 0,
        activeStock,
        expiredStockRemoved,
        nearExpiredQty,
        nearestExpiredDays,
        latestForecast: latestFcByProd.get(p.id) ?? null,
      });

      // Build preview rows: show latest snapshot batches + recent sales & gap-filled days
      const latestSale = pSales[0];
      pBatches.forEach((b, bIdx) => {
        const cls = classifyBatchStatus(b.expiredDate, referenceDate);
        previewRows.push({
          tanggal: b.recordedDate,
          namaProduk: p.name,
          satuan: p.unit,
          jumlahTerjual: bIdx === 0 && latestSale ? latestSale.qtySold : 0,
          stokSaatIni: b.stockQty,
          expired: b.expiredDate,
          isGapFilled: false,
          expiredStatus: cls.status,
          daysUntilExpired: cls.daysUntilExpired,
        });
      });

      const primaryBatch = pBatches[pBatches.length - 1];
      const primaryCls = primaryBatch
        ? classifyBatchStatus(primaryBatch.expiredDate, referenceDate)
        : { status: 'NO_EXPIRY' as const, daysUntilExpired: null };

      // Include last 6 prior days plus any gap-filled days for clear validation visibility
      const priorRecent = pSales.slice(1, 7);
      const gapRows = pSales.slice(7).filter((s) => s.isGapFilled).slice(0, 4);
      for (const s of [...priorRecent, ...gapRows]) {
        previewRows.push({
          tanggal: s.saleDate,
          namaProduk: p.name,
          satuan: p.unit,
          jumlahTerjual: s.qtySold,
          stokSaatIni: activeStock,
          expired: primaryBatch?.expiredDate ?? null,
          isGapFilled: s.isGapFilled,
          expiredStatus: primaryCls.status,
          daysUntilExpired: primaryCls.daysUntilExpired,
        });
      }
    }

    previewRows.sort((a, b) => {
      const cmp = b.tanggal.localeCompare(a.tanggal);
      if (cmp !== 0) return cmp;
      return a.namaProduk.localeCompare(b.namaProduk);
    });

    return {
      dataset: {
        id: ds.id,
        fileName: ds.fileName,
        isSample: ds.isSample,
        periodStart: ds.periodStart,
        periodEnd: ds.periodEnd,
        totalRows: ds.totalRows,
        filledZeroDays: ds.filledZeroDays,
        productCount: prodRows.length,
        expiredBatchCount: totalExpiredBatches,
        nearExpiredBatchCount: totalNearExpiredBatches,
        createdAt: ds.createdAt.toISOString(),
      },
      products: productRecords,
      previewRows: previewRows.slice(0, 120),
      referenceDate,
    };
  } catch (error) {
    wrapDbError('getDatasetDetail', error);
  }
}

export async function deleteUserDataset(
  userId: number,
  datasetId: number
): Promise<boolean> {
  try {
    const deleted = await db
      .delete(datasets)
      .where(and(eq(datasets.id, datasetId), eq(datasets.userId, userId)))
      .returning({ id: datasets.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteUserDataset', error);
  }
}

export async function getOwnedProductWithData(userId: number, productId: number) {
  try {
    const rows = await db
      .select({
        product: products,
        dataset: datasets,
      })
      .from(products)
      .innerJoin(datasets, eq(products.datasetId, datasets.id))
      .where(and(eq(products.id, productId), eq(datasets.userId, userId)))
      .limit(1);

    if (rows.length === 0) return null;

    const { product, dataset } = rows[0];
    const [salesRows, batchRows, forecastRows] = await Promise.all([
      db
        .select()
        .from(salesHistories)
        .where(eq(salesHistories.productId, product.id))
        .orderBy(asc(salesHistories.saleDate)),
      db
        .select()
        .from(productBatches)
        .where(eq(productBatches.productId, product.id))
        .orderBy(asc(productBatches.expiredDate)),
      db
        .select()
        .from(forecasts)
        .where(eq(forecasts.productId, product.id))
        .orderBy(desc(forecasts.createdAt), desc(forecasts.id))
        .limit(10),
    ]);

    const sales: SalesPoint[] = salesRows.map((s) => ({
      saleDate: s.saleDate,
      qtySold: s.qtySold,
      isGapFilled: s.isGapFilled,
    }));

    return {
      product,
      dataset,
      sales,
      batches: batchRows.map((b) => ({
        id: b.id,
        recordedDate: b.recordedDate,
        stockQty: b.stockQty,
        expiredDate: b.expiredDate,
      })),
      recentForecasts: forecastRows.map(toForecastResult),
    };
  } catch (error) {
    wrapDbError('getOwnedProductWithData', error);
  }
}

export async function runAndSaveProductForecast(
  userId: number,
  params: {
    productId: number;
    selectionMode: ForecastSelectionMode;
    aggregation: AggregationMode;
    horizonDays: HorizonDays;
    referenceDate?: string;
  }
): Promise<{
  forecast: ForecastResult;
  sales: SalesPoint[];
  productName: string;
  unit: string;
} | null> {
  const owned = await getOwnedProductWithData(userId, params.productId);
  if (!owned) return null;

  try {
    const computed = await runForecastWithPythonFallback(owned.sales, {
      selectionMode: params.selectionMode,
      aggregation: params.aggregation,
      horizonDays: params.horizonDays,
      referenceDate: params.referenceDate ?? todayIso(),
      productLabel: owned.product.name,
    });

    const [saved] = await db
      .insert(forecasts)
      .values({
        productId: owned.product.id,
        methodUsed: computed.methodUsed,
        selectionMode: computed.selectionMode,
        aggregation: computed.aggregation,
        horizonDays: computed.horizonDays,
        mape: computed.mape.toFixed(4),
        rmse: computed.rmse.toFixed(4),
        altRmse: computed.altRmse.toFixed(4),
        residualStd: computed.residualStd.toFixed(4),
        forecastPayload: {
          modelDetail: computed.modelDetail,
          points: computed.points,
          dailyPoints: computed.dailyPoints,
          arimaMetrics: computed.arimaMetrics,
          etsMetrics: computed.etsMetrics,
          usedFallback: computed.usedFallback,
          engineSource: computed.engineSource,
        },
      })
      .returning();

    return {
      forecast: toForecastResult(saved),
      sales: owned.sales,
      productName: owned.product.name,
      unit: owned.product.unit,
    };
  } catch (error) {
    wrapDbError('runAndSaveProductForecast', error);
  }
}

export async function updateOwnedProductSettings(
  userId: number,
  productId: number,
  settings: { leadTimeDays: number; serviceLevel: ServiceLevelValue }
) {
  try {
    const owned = await db
      .select({ id: products.id })
      .from(products)
      .innerJoin(datasets, eq(products.datasetId, datasets.id))
      .where(and(eq(products.id, productId), eq(datasets.userId, userId)))
      .limit(1);

    if (owned.length === 0) return null;

    const [updated] = await db
      .update(products)
      .set({
        leadTimeDays: settings.leadTimeDays,
        serviceLevel: settings.serviceLevel.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(products.id, productId))
      .returning();

    return updated;
  } catch (error) {
    wrapDbError('updateOwnedProductSettings', error);
  }
}

export async function ensureForecastForHorizon(
  productId: number,
  sales: SalesPoint[],
  existingForecasts: ForecastResult[],
  horizonDays: HorizonDays,
  preferredMode?: ForecastSelectionMode,
  referenceDate = todayIso()
): Promise<ForecastResult> {
  const match = existingForecasts.find(
    (f) =>
      f.horizonDays === horizonDays &&
      (!preferredMode || f.selectionMode === preferredMode)
  );
  if (match) return match;

  try {
    const mode = preferredMode ?? existingForecasts[0]?.selectionMode ?? 'AUTO';
    const computed = await runForecastWithPythonFallback(sales, {
      selectionMode: mode,
      aggregation: 'daily',
      horizonDays,
      referenceDate,
      productLabel: `product#${productId}`,
    });

    const [saved] = await db
      .insert(forecasts)
      .values({
        productId,
        methodUsed: computed.methodUsed,
        selectionMode: computed.selectionMode,
        aggregation: 'daily',
        horizonDays: computed.horizonDays,
        mape: computed.mape.toFixed(4),
        rmse: computed.rmse.toFixed(4),
        altRmse: computed.altRmse.toFixed(4),
        residualStd: computed.residualStd.toFixed(4),
        forecastPayload: {
          modelDetail: computed.modelDetail,
          points:
            existingForecasts[0]?.aggregation === 'weekly'
              ? aggregateForecastWeekly(computed.dailyPoints)
              : computed.dailyPoints,
          dailyPoints: computed.dailyPoints,
          arimaMetrics: computed.arimaMetrics,
          etsMetrics: computed.etsMetrics,
          usedFallback: computed.usedFallback,
          engineSource: computed.engineSource,
        },
      })
      .returning();

    return toForecastResult(saved);
  } catch (error) {
    wrapDbError('ensureForecastForHorizon', error);
  }
}

export async function getAllDatasetProductsBundle(userId: number, datasetId: number) {
  try {
    const [ds] = await db
      .select()
      .from(datasets)
      .where(and(eq(datasets.id, datasetId), eq(datasets.userId, userId)))
      .limit(1);

    if (!ds) return null;

    const prodRows = await db
      .select()
      .from(products)
      .where(eq(products.datasetId, ds.id))
      .orderBy(asc(products.id));

    const prodIds = prodRows.map((p) => p.id);
    if (prodIds.length === 0) {
      return { dataset: ds, products: [] };
    }

    const [salesRows, batchRows, forecastRows] = await Promise.all([
      db
        .select()
        .from(salesHistories)
        .where(inArray(salesHistories.productId, prodIds))
        .orderBy(asc(salesHistories.saleDate)),
      db
        .select()
        .from(productBatches)
        .where(inArray(productBatches.productId, prodIds))
        .orderBy(asc(productBatches.expiredDate)),
      db
        .select()
        .from(forecasts)
        .where(inArray(forecasts.productId, prodIds))
        .orderBy(desc(forecasts.createdAt), desc(forecasts.id)),
    ]);

    const salesByProd = new Map<number, SalesPoint[]>();
    for (const s of salesRows) {
      const arr = salesByProd.get(s.productId) ?? [];
      arr.push({ saleDate: s.saleDate, qtySold: s.qtySold, isGapFilled: s.isGapFilled });
      salesByProd.set(s.productId, arr);
    }

    const batchesByProd = new Map<number, Array<{
      id: number;
      recordedDate: string;
      stockQty: number;
      expiredDate: string | null;
    }>>();
    for (const b of batchRows) {
      const arr = batchesByProd.get(b.productId) ?? [];
      arr.push({
        id: b.id,
        recordedDate: b.recordedDate,
        stockQty: b.stockQty,
        expiredDate: b.expiredDate,
      });
      batchesByProd.set(b.productId, arr);
    }

    const fcByProd = new Map<number, ForecastResult[]>();
    for (const f of forecastRows) {
      const arr = fcByProd.get(f.productId) ?? [];
      arr.push(toForecastResult(f));
      fcByProd.set(f.productId, arr);
    }

    return {
      dataset: ds,
      products: prodRows.map((p) => ({
        product: p,
        sales: salesByProd.get(p.id) ?? [],
        batches: batchesByProd.get(p.id) ?? [],
        forecasts: fcByProd.get(p.id) ?? [],
      })),
    };
  } catch (error) {
    wrapDbError('getAllDatasetProductsBundle', error);
  }
}
