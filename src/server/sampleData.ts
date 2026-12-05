import { addDaysIso, todayIso } from './forecastEngine.ts';

export interface ParsedProductImport {
  name: string;
  unit: string;
  avgShelfLifeDays: number | null;
  sales: Array<{
    saleDate: string;
    qtySold: number;
    isGapFilled: boolean;
  }>;
  batches: Array<{
    recordedDate: string;
    stockQty: number;
    expiredDate: string | null;
    isExpired: boolean;
  }>;
  gapFilledCount: number;
}

export interface SampleDatasetSpec {
  fileName: string;
  periodStart: string;
  periodEnd: string;
  totalRows: number;
  filledZeroDays: number;
  products: ParsedProductImport[];
}

// Deterministic pseudo-random helper so sample metrics are consistent and realistic
function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1; // [-1, 1]
}

interface ProductBlueprint {
  name: string;
  unit: string;
  base: number;
  trendPerDay: number;
  weeklyPattern: number[]; // Sun..Sat multipliers
  noiseAmp: number;
  avgShelfLifeDays: number | null;
  omitOffsets?: number[]; // days omitted to showcase auto-resampling = 0
  batches: Array<{ stockQty: number; expOffsetDays: number | null }>;
}

/**
 * Generates a realistic 45-day daily F&B UMKM store dataset relative to today (T0)
 * demonstrating multi-batch expiration, auto-deduction, H-7 warning, FEFO waste,
 * shelf-life over-order risk, NULL expiry, and closed-shop gap filling (= 0).
 */
export function buildSampleUmkmDataset(referenceDate = todayIso()): SampleDatasetSpec {
  const historyDays = 45;
  const periodStart = addDaysIso(referenceDate, -(historyDays - 1));
  const periodEnd = referenceDate;

  const blueprints: ProductBlueprint[] = [
    {
      name: 'Susu UHT Full Cream 1L',
      unit: 'kotak',
      base: 18,
      trendPerDay: 0.08,
      weeklyPattern: [1.22, 0.9, 0.92, 0.95, 1.0, 1.12, 1.28],
      noiseAmp: 3.1,
      avgShelfLifeDays: 45,
      batches: [
        { stockQty: 9, expOffsetDays: -2 }, // Expired -> auto-deducted
        { stockQty: 22, expOffsetDays: 3 }, // Near Expired H-3
        { stockQty: 30, expOffsetDays: 42 }, // Safe (total aktif 52 -> segera belanja!)
      ],
    },
    {
      name: 'Roti Tawar Gandum',
      unit: 'bungkus',
      base: 11,
      trendPerDay: 0.04,
      weeklyPattern: [1.3, 0.85, 0.88, 0.94, 0.96, 1.1, 1.26],
      noiseAmp: 2.2,
      avgShelfLifeDays: 8, // Short shelf life -> triggers over-order warning on 14/30d!
      batches: [
        { stockQty: 44, expOffsetDays: 2 }, // Big H-2 batch -> ~22 pcs predicted wasted before expiry!
        { stockQty: 18, expOffsetDays: 5 }, // H-5 batch
      ],
    },
    {
      name: 'Kopi Susu Botol 250ml',
      unit: 'botol',
      base: 24,
      trendPerDay: 0.16,
      weeklyPattern: [1.18, 0.88, 0.92, 0.98, 1.04, 1.24, 1.32],
      noiseAmp: 3.8,
      avgShelfLifeDays: 14,
      batches: [
        { stockQty: 6, expOffsetDays: -1 }, // Expired -> auto-deducted
        { stockQty: 26, expOffsetDays: 4 }, // H-4
        { stockQty: 34, expOffsetDays: 12 }, // Safe (total aktif 60 -> segera belanja)
      ],
    },
    {
      name: 'Yogurt Plain Cup',
      unit: 'cup',
      base: 13,
      trendPerDay: 0.03,
      weeklyPattern: [1.15, 0.92, 0.94, 0.96, 1.02, 1.08, 1.18],
      noiseAmp: 2.4,
      avgShelfLifeDays: 24,
      batches: [
        { stockQty: 19, expOffsetDays: 6 }, // H-6
        { stockQty: 36, expOffsetDays: 25 }, // Safe (total aktif 55 -> stok menipis)
      ],
    },
    {
      name: 'Keripik Singkong Balado',
      unit: 'bungkus',
      base: 16,
      trendPerDay: 0.06,
      weeklyPattern: [1.28, 0.82, 0.84, 0.9, 1.02, 1.22, 1.35],
      noiseAmp: 2.9,
      avgShelfLifeDays: 60,
      batches: [{ stockQty: 32, expOffsetDays: 58 }], // Low stock -> segera belanja
    },
    {
      name: 'Gula Pasir Kemasan 1kg',
      unit: 'kg',
      base: 14,
      trendPerDay: 0.01,
      weeklyPattern: [1.12, 0.95, 0.96, 0.98, 1.0, 1.04, 1.1],
      noiseAmp: 2.0,
      avgShelfLifeDays: null, // Non-expired item (NULL)
      batches: [{ stockQty: 56, expOffsetDays: null }], // Stok menipis
    },
    {
      name: 'Air Mineral 600ml',
      unit: 'botol',
      base: 38,
      trendPerDay: 0.1,
      weeklyPattern: [1.25, 0.88, 0.9, 0.96, 1.02, 1.15, 1.3],
      noiseAmp: 4.5,
      avgShelfLifeDays: 180,
      batches: [{ stockQty: 340, expOffsetDays: 180 }], // Stok aman
    },
    {
      name: 'Mi Instan Goreng',
      unit: 'bungkus',
      base: 29,
      trendPerDay: 0.02,
      weeklyPattern: [1.14, 0.94, 0.95, 0.97, 1.0, 1.08, 1.16],
      noiseAmp: 3.4,
      avgShelfLifeDays: 150,
      omitOffsets: [11, 26], // Toko tutup -> auto-filled 0
      batches: [{ stockQty: 260, expOffsetDays: 150 }], // Stok aman
    },
  ];

  let filledZeroDays = 0;
  let totalRows = 0;

  const products: ParsedProductImport[] = blueprints.map((bp, pIdx) => {
    const omitSet = new Set(bp.omitOffsets ?? []);
    const sales: ParsedProductImport['sales'] = [];
    let gapCount = 0;

    for (let i = 0; i < historyDays; i++) {
      const saleDate = addDaysIso(periodStart, i);
      if (omitSet.has(i)) {
        sales.push({ saleDate, qtySold: 0, isGapFilled: true });
        gapCount++;
        filledZeroDays++;
        continue;
      }

      const [yy, mm, dd] = saleDate.split('-').map(Number);
      const dow = new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay();
      const raw =
        (bp.base + bp.trendPerDay * i) * bp.weeklyPattern[dow] +
        seededNoise((pIdx + 1) * 100 + i) * bp.noiseAmp;
      const qtySold = Math.max(0, Math.round(raw));
      sales.push({ saleDate, qtySold, isGapFilled: false });
      totalRows++;
    }

    // Add extra multi-batch rows on last day for accurate raw row count
    if (bp.batches.length > 1) {
      totalRows += bp.batches.length - 1;
    }

    const batches: ParsedProductImport['batches'] = bp.batches.map((b) => {
      const expiredDate =
        b.expOffsetDays === null ? null : addDaysIso(referenceDate, b.expOffsetDays);
      return {
        recordedDate: referenceDate,
        stockQty: b.stockQty,
        expiredDate,
        isExpired: expiredDate !== null && expiredDate < referenceDate,
      };
    });

    return {
      name: bp.name,
      unit: bp.unit,
      avgShelfLifeDays: bp.avgShelfLifeDays,
      sales,
      batches,
      gapFilledCount: gapCount,
    };
  });

  return {
    fileName: 'sampel_umkm_makanan_minuman_45hari.xlsx',
    periodStart,
    periodEnd,
    totalRows,
    filledZeroDays,
    products,
  };
}
