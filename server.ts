import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  deleteUserDataset,
  ensureForecastForHorizon,
  getAllDatasetProductsBundle,
  getDatasetDetail,
  getOwnedProductWithData,
  listUserDatasets,
  runAndSaveProductForecast,
  saveImportedDataset,
  updateOwnedProductSettings,
  updateUserProfile,
} from './src/db/repository.ts';
import {
  aggregateHistoryWeekly,
  todayIso,
} from './src/server/forecastEngine.ts';
import {
  calculateInventoryPlan,
  classifyBatchStatus,
  normalizeServiceLevel,
  statusPriority,
} from './src/server/inventoryEngine.ts';
import { buildSampleUmkmDataset } from './src/server/sampleData.ts';
import {
  DatasetValidationError,
  generateRecapXlsxBuffer,
  generateTemplateCsvString,
  generateTemplateXlsxBuffer,
  parseAndValidateDatasetFile,
} from './src/server/spreadsheet.ts';
import {
  DEFAULT_HORIZON_DAYS,
  MAX_HORIZON_DAYS,
  MIN_HORIZON_DAYS,
  normalizeHorizonDays,
  type ForecastResult,
  type HorizonDays,
  type RecapResponse,
  type ServiceLevelValue,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function parsePositiveInt(raw: string | string[] | undefined): number | null {
  if (typeof raw !== 'string') return null;
  if (!/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function parseHorizon(raw: unknown): HorizonDays {
  if (typeof raw === 'string' && !/^\d+$/.test(raw.trim())) {
    return DEFAULT_HORIZON_DAYS;
  }
  return normalizeHorizonDays(raw, DEFAULT_HORIZON_DAYS);
}

function safeDownloadName(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80) || 'laporan';
}

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi.').max(100),
  umkmName: z.string().trim().min(1, 'Nama UMKM wajib diisi.').max(120),
});

const importSchema = z.object({
  fileName: z.string().trim().min(3).max(160),
  contentBase64: z.string().min(4).max(7_500_000), // ~5.5MB binary limit
});

const horizonFieldSchema = z
  .number()
  .int('Jumlah hari harus berupa bilangan bulat.')
  .min(MIN_HORIZON_DAYS, `Minimal ${MIN_HORIZON_DAYS} hari.`)
  .max(MAX_HORIZON_DAYS, `Maksimal ${MAX_HORIZON_DAYS} hari.`);

const forecastRunSchema = z.object({
  productId: z.number().int().positive(),
  selectionMode: z.enum(['AUTO', 'ARIMA', 'ETS']),
  aggregation: z.enum(['daily', 'weekly']),
  horizonDays: horizonFieldSchema,
});

const settingsSchema = z.object({
  leadTimeDays: z.number().int().min(1).max(60),
  serviceLevel: z.union([z.literal(0.9), z.literal(0.95), z.literal(0.99)]),
});

const recalcSchema = z.object({
  selectionMode: z.enum(['AUTO', 'ARIMA', 'ETS']).default('AUTO'),
  horizonDays: horizonFieldSchema.default(DEFAULT_HORIZON_DAYS),
});

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));

  // Basic security headers (compatible with AI Studio preview iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public template download routes (non-sensitive blank/example templates)
  app.get('/api/templates/xlsx', async (_req, res) => {
    try {
      const buf = await generateTemplateXlsxBuffer(todayIso());
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="template_dataset_predictor.xlsx"'
      );
      res.send(buf);
    } catch (error) {
      console.error('Template xlsx error:', error);
      res.status(500).json({ error: 'Gagal membuat file template Excel.' });
    }
  });

  app.get('/api/templates/csv', (_req, res) => {
    const csv = generateTemplateCsvString(todayIso());
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="template_dataset_predictor.csv"'
    );
    res.send('\uFEFF' + csv);
  });

  // Authenticated profile routes
  app.get('/api/me', requireAuth, (req: AuthRequest, res) => {
    res.json({ user: req.dbUser, referenceDate: todayIso() });
  });

  app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Data profil tidak valid.',
      });
      return;
    }

    try {
      const updated = await updateUserProfile(req.dbUser!.id, parsed.data);
      res.json({ user: updated });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Gagal memperbarui profil.';
      res.status(500).json({ error: message });
    }
  });

  // Datasets routes
  app.get('/api/datasets', requireAuth, async (req: AuthRequest, res) => {
    try {
      const refDate = todayIso();
      const list = await listUserDatasets(req.dbUser!.id, refDate);
      res.json({ datasets: list, referenceDate: refDate });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Gagal memuat daftar dataset.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/datasets/sample', requireAuth, async (req: AuthRequest, res) => {
    try {
      const refDate = todayIso();
      const spec = buildSampleUmkmDataset(refDate);
      const detail = await saveImportedDataset(req.dbUser!.id, spec, true, refDate);
      res.status(201).json(detail);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Gagal membuat data sampel UMKM.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/datasets/import', requireAuth, async (req: AuthRequest, res) => {
    const parsed = importSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Payload unggahan tidak valid atau ukuran file melebihi batas (maks 5 MB).',
      });
      return;
    }

    const { fileName, contentBase64 } = parsed.data;
    const ext = path.extname(fileName).toLowerCase();
    if (ext !== '.csv' && ext !== '.xlsx') {
      res.status(400).json({
        error: 'Format file tidak didukung. Harap unggah file .csv atau .xlsx.',
      });
      return;
    }

    try {
      const buffer = Buffer.from(contentBase64, 'base64');
      if (buffer.byteLength === 0 || buffer.byteLength > 5 * 1024 * 1024) {
        res.status(400).json({
          error: 'Ukuran file harus antara 1 byte hingga 5 MB.',
        });
        return;
      }

      const refDate = todayIso();
      const spec = await parseAndValidateDatasetFile(
        path.basename(fileName),
        buffer,
        refDate
      );
      const detail = await saveImportedDataset(req.dbUser!.id, spec, false, refDate);
      res.status(201).json(detail);
    } catch (error: unknown) {
      if (error instanceof DatasetValidationError) {
        res.status(422).json({
          error: error.message,
          details: error.details,
        });
        return;
      }
      const message =
        error instanceof Error ? error.message : 'Gagal memproses file dataset.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/datasets/:datasetId', requireAuth, async (req: AuthRequest, res) => {
    const datasetId = parsePositiveInt(req.params.datasetId);
    if (!datasetId) {
      res.status(400).json({ error: 'ID dataset tidak valid.' });
      return;
    }

    try {
      const detail = await getDatasetDetail(req.dbUser!.id, datasetId, todayIso());
      if (!detail) {
        res.status(404).json({ error: 'Dataset tidak ditemukan.' });
        return;
      }
      res.json(detail);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Gagal memuat detail dataset.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/datasets/:datasetId', requireAuth, async (req: AuthRequest, res) => {
    const datasetId = parsePositiveInt(req.params.datasetId);
    if (!datasetId) {
      res.status(400).json({ error: 'ID dataset tidak valid.' });
      return;
    }

    try {
      const removed = await deleteUserDataset(req.dbUser!.id, datasetId);
      if (!removed) {
        res.status(404).json({ error: 'Dataset tidak ditemukan.' });
        return;
      }
      res.json({ deleted: true, id: datasetId });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Gagal menghapus dataset.';
      res.status(500).json({ error: message });
    }
  });

  // Product history & forecast routes
  app.get('/api/products/:productId/history', requireAuth, async (req: AuthRequest, res) => {
    const productId = parsePositiveInt(req.params.productId);
    if (!productId) {
      res.status(400).json({ error: 'ID produk tidak valid.' });
      return;
    }

    try {
      const owned = await getOwnedProductWithData(req.dbUser!.id, productId);
      if (!owned) {
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }

      const refDate = todayIso();
      let latestForecast = owned.recentForecasts[0] ?? null;
      if (!latestForecast) {
        latestForecast = await ensureForecastForHorizon(
          owned.product.id,
          owned.sales,
          [],
          14,
          'AUTO',
          refDate
        );
      }

      res.json({
        product: {
          id: owned.product.id,
          name: owned.product.name,
          unit: owned.product.unit,
          leadTimeDays: owned.product.leadTimeDays,
          serviceLevel: normalizeServiceLevel(owned.product.serviceLevel),
          avgShelfLifeDays: owned.product.avgShelfLifeDays,
        },
        salesDaily: owned.sales,
        salesWeekly: aggregateHistoryWeekly(owned.sales),
        latestForecast,
        referenceDate: refDate,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Gagal memuat riwayat produk.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/forecasts/run', requireAuth, async (req: AuthRequest, res) => {
    const parsed = forecastRunSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Parameter prediksi tidak valid.',
      });
      return;
    }

    try {
      const refDate = todayIso();
      const result = await runAndSaveProductForecast(req.dbUser!.id, {
        ...parsed.data,
        referenceDate: refDate,
      });
      if (!result) {
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }
      res.json({
        forecast: result.forecast,
        salesDaily: result.sales,
        salesWeekly: aggregateHistoryWeekly(result.sales),
        productName: result.productName,
        unit: result.unit,
        referenceDate: refDate,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Gagal menjalankan prediksi.';
      res.status(500).json({ error: message });
    }
  });

  // Inventory planning routes
  app.patch('/api/products/:productId/settings', requireAuth, async (req: AuthRequest, res) => {
    const productId = parsePositiveInt(req.params.productId);
    if (!productId) {
      res.status(400).json({ error: 'ID produk tidak valid.' });
      return;
    }

    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Parameter Lead Time (1–60 hari) atau tingkat ketersediaan (90%/95%/99%) tidak valid.',
      });
      return;
    }

    try {
      const updated = await updateOwnedProductSettings(req.dbUser!.id, productId, {
        leadTimeDays: parsed.data.leadTimeDays,
        serviceLevel: parsed.data.serviceLevel as ServiceLevelValue,
      });
      if (!updated) {
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }

      const horizon = parseHorizon(req.query.horizon);
      const owned = await getOwnedProductWithData(req.dbUser!.id, productId);
      if (!owned) {
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }

      const refDate = todayIso();
      const fc = await ensureForecastForHorizon(
        owned.product.id,
        owned.sales,
        owned.recentForecasts,
        horizon,
        undefined,
        refDate
      );

      const plan = calculateInventoryPlan({
        productId: owned.product.id,
        productName: owned.product.name,
        unit: owned.product.unit,
        leadTimeDays: owned.product.leadTimeDays,
        serviceLevel: normalizeServiceLevel(owned.product.serviceLevel),
        avgShelfLifeDays: owned.product.avgShelfLifeDays,
        batches: owned.batches,
        dailyForecastPoints: fc.dailyPoints,
        horizonDays: horizon,
        residualStd: fc.residualStd,
        forecastMethodUsed: fc.methodUsed,
        mape: fc.mape,
        rmse: fc.rmse,
        referenceDate: refDate,
      });

      res.json({ plan, forecast: fc });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Gagal menyimpan pengaturan stok.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/products/:productId/inventory', requireAuth, async (req: AuthRequest, res) => {
    const productId = parsePositiveInt(req.params.productId);
    if (!productId) {
      res.status(400).json({ error: 'ID produk tidak valid.' });
      return;
    }

    const horizon = parseHorizon(req.query.horizon);
    try {
      const owned = await getOwnedProductWithData(req.dbUser!.id, productId);
      if (!owned) {
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }
      const refDate = todayIso();
      const fc = await ensureForecastForHorizon(
        owned.product.id,
        owned.sales,
        owned.recentForecasts,
        horizon,
        undefined,
        refDate
      );

      const plan = calculateInventoryPlan({
        productId: owned.product.id,
        productName: owned.product.name,
        unit: owned.product.unit,
        leadTimeDays: owned.product.leadTimeDays,
        serviceLevel: normalizeServiceLevel(owned.product.serviceLevel),
        avgShelfLifeDays: owned.product.avgShelfLifeDays,
        batches: owned.batches,
        dailyForecastPoints: fc.dailyPoints,
        horizonDays: horizon,
        residualStd: fc.residualStd,
        forecastMethodUsed: fc.methodUsed,
        mape: fc.mape,
        rmse: fc.rmse,
        referenceDate: refDate,
      });

      res.json({ plan, forecast: fc });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Gagal menghitung perencanaan stok.';
      res.status(500).json({ error: message });
    }
  });

  // Helper to assemble Recap + Forecasts map
  async function buildRecapPayload(
    userId: number,
    datasetId: number,
    horizonDays: HorizonDays,
    forceMode?: 'AUTO' | 'ARIMA' | 'ETS'
  ): Promise<{ recap: RecapResponse; forecastsByProduct: Map<number, ForecastResult> } | null> {
    const bundle = await getAllDatasetProductsBundle(userId, datasetId);
    if (!bundle) return null;

    const refDate = todayIso();
    const forecastsByProduct = new Map<number, ForecastResult>();
    const items = [];

    let expiredBatchCount = 0;
    let nearExpiredBatchCount = 0;

    for (const entry of bundle.products) {
      for (const b of entry.batches) {
        const cls = classifyBatchStatus(b.expiredDate, refDate);
        if (cls.status === 'EXPIRED') expiredBatchCount++;
        else if (cls.status === 'NEAR_EXPIRED') nearExpiredBatchCount++;
      }

      const fc = forceMode
        ? (
            await runAndSaveProductForecast(userId, {
              productId: entry.product.id,
              selectionMode: forceMode,
              aggregation: 'daily',
              horizonDays,
              referenceDate: refDate,
            })
          )!.forecast
        : await ensureForecastForHorizon(
            entry.product.id,
            entry.sales,
            entry.forecasts,
            horizonDays,
            undefined,
            refDate
          );

      forecastsByProduct.set(entry.product.id, fc);

      const plan = calculateInventoryPlan({
        productId: entry.product.id,
        productName: entry.product.name,
        unit: entry.product.unit,
        leadTimeDays: entry.product.leadTimeDays,
        serviceLevel: normalizeServiceLevel(entry.product.serviceLevel),
        avgShelfLifeDays: entry.product.avgShelfLifeDays,
        batches: entry.batches,
        dailyForecastPoints: fc.dailyPoints,
        horizonDays,
        residualStd: fc.residualStd,
        forecastMethodUsed: fc.methodUsed,
        mape: fc.mape,
        rmse: fc.rmse,
        referenceDate: refDate,
      });

      items.push(plan);
    }

    // Sort by most urgent first: Segera Belanja -> Stok Menipis -> Stok Aman,
    // then by highest recommended order quantity, then nearest expiration
    items.sort((a, b) => {
      const pDiff = statusPriority(a.status) - statusPriority(b.status);
      if (pDiff !== 0) return pDiff;
      const oDiff = b.recommendedOrderQty - a.recommendedOrderQty;
      if (oDiff !== 0) return oDiff;
      const ea = a.nearestExpiredDays ?? 9999;
      const eb = b.nearestExpiredDays ?? 9999;
      return ea - eb;
    });

    const recap: RecapResponse = {
      dataset: {
        id: bundle.dataset.id,
        fileName: bundle.dataset.fileName,
        isSample: bundle.dataset.isSample,
        periodStart: bundle.dataset.periodStart,
        periodEnd: bundle.dataset.periodEnd,
        totalRows: bundle.dataset.totalRows,
        filledZeroDays: bundle.dataset.filledZeroDays,
        productCount: bundle.products.length,
        expiredBatchCount,
        nearExpiredBatchCount,
        createdAt: bundle.dataset.createdAt.toISOString(),
      },
      referenceDate: refDate,
      horizonDays,
      items,
      counts: {
        total: items.length,
        segeraBelanja: items.filter((i) => i.status === 'SEGERA_BELANJA').length,
        stokMenipis: items.filter((i) => i.status === 'STOK_MENIPIS').length,
        stokAman: items.filter((i) => i.status === 'STOK_AMAN').length,
        nearExpiredProducts: items.filter((i) => i.nearExpiredQty > 0).length,
        expiredUnitsRemoved: items.reduce((a, i) => a + i.expiredStockRemoved, 0),
        totalRecommendedUnits: items.reduce((a, i) => a + i.recommendedOrderQty, 0),
        shelfLifeWarnings: items.filter((i) => i.hasShelfLifeWarning).length,
      },
    };

    return { recap, forecastsByProduct };
  }

  app.get('/api/datasets/:datasetId/recap', requireAuth, async (req: AuthRequest, res) => {
    const datasetId = parsePositiveInt(req.params.datasetId);
    if (!datasetId) {
      res.status(400).json({ error: 'ID dataset tidak valid.' });
      return;
    }

    const horizon = parseHorizon(req.query.horizon);
    try {
      const result = await buildRecapPayload(req.dbUser!.id, datasetId, horizon);
      if (!result) {
        res.status(404).json({ error: 'Dataset tidak ditemukan.' });
        return;
      }
      res.json(result.recap);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Gagal memuat rekapitulasi belanja.';
      res.status(500).json({ error: message });
    }
  });

  app.post(
    '/api/datasets/:datasetId/recalculate',
    requireAuth,
    async (req: AuthRequest, res) => {
      const datasetId = parsePositiveInt(req.params.datasetId);
      if (!datasetId) {
        res.status(400).json({ error: 'ID dataset tidak valid.' });
        return;
      }

      const parsed = recalcSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Parameter hitung ulang tidak valid.' });
        return;
      }

      try {
        const result = await buildRecapPayload(
          req.dbUser!.id,
          datasetId,
          parsed.data.horizonDays,
          parsed.data.selectionMode
        );
        if (!result) {
          res.status(404).json({ error: 'Dataset tidak ditemukan.' });
          return;
        }
        res.json(result.recap);
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Gagal menghitung ulang seluruh prediksi.';
        res.status(500).json({ error: message });
      }
    }
  );

  app.get(
    '/api/datasets/:datasetId/export/xlsx',
    requireAuth,
    async (req: AuthRequest, res) => {
      const datasetId = parsePositiveInt(req.params.datasetId);
      if (!datasetId) {
        res.status(400).json({ error: 'ID dataset tidak valid.' });
        return;
      }

      const horizon = parseHorizon(req.query.horizon);
      try {
        const result = await buildRecapPayload(req.dbUser!.id, datasetId, horizon);
        if (!result) {
          res.status(404).json({ error: 'Dataset tidak ditemukan.' });
          return;
        }

        const buffer = await generateRecapXlsxBuffer({
          umkmName: req.dbUser!.umkmName,
          datasetName: result.recap.dataset.fileName,
          referenceDate: result.recap.referenceDate,
          horizonDays: horizon,
          items: result.recap.items,
          forecastsByProduct: result.forecastsByProduct,
        });

        const safeUmkm = safeDownloadName(req.dbUser!.umkmName.toLowerCase());
        const fileName = `rekap_predictor_${safeUmkm}_${result.recap.referenceDate}.xlsx`;
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(buffer);
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Gagal mengekspor laporan Excel.';
        res.status(500).json({ error: message });
      }
    }
  );

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  });

  // Frontend Vite middleware (dev) or static dist serving (prod)
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build belum tersedia.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Predictor server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
