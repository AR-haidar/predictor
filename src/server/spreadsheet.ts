import ExcelJS from 'exceljs';
import type { ForecastResult, InventoryCalculation } from '../shared/types.ts';
import { addDaysIso, diffDaysIso, todayIso } from './forecastEngine.ts';
import type { ParsedProductImport, SampleDatasetSpec } from './sampleData.ts';

/**
 * Neutralize spreadsheet formula injection payloads on exported string cells.
 */
function sanitizeFormulaCell(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

function normalizeHeader(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function parseIsoDate(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const d = String(val.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'number' && Number.isFinite(val) && val > 20000 && val < 80000) {
    // Excel serial date number (epoch 1899-12-30)
    const utcMs = Math.round((val - 25569) * 86_400_000);
    const dt = new Date(utcMs);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toISOString().slice(0, 10);
    }
  }
  const str = String(val).trim();
  if (!str || str === '-' || str.toLowerCase() === 'null' || str.toLowerCase() === 'n/a') {
    return null;
  }

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(str);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidYmd(y, m, d)) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY (common in Indonesia)
  const idMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(str);
  if (idMatch) {
    const d = Number(idMatch[1]);
    const m = Number(idMatch[2]);
    const y = Number(idMatch[3]);
    if (isValidYmd(y, m, d)) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

function isValidYmd(y: number, m: number, d: number): boolean {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Simple RFC-4180 compliant CSV parser handling comma or semicolon delimiters.
 */
function parseCsvLines(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const firstLine = clean.split('\n').find((l) => l.trim().length > 0) ?? '';
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function unwrapExcelCell(val: ExcelJS.CellValue): unknown {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    if (val instanceof Date) return val;
    if ('result' in val) return val.result ?? '';
    if ('text' in val) return val.text ?? '';
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join('');
    }
  }
  return val;
}

export class DatasetValidationError extends Error {
  details: string[];
  constructor(message: string, details: string[] = []) {
    super(message);
    this.name = 'DatasetValidationError';
    this.details = details;
  }
}

interface RawRow {
  rowNum: number;
  tanggal: string;
  namaProduk: string;
  satuan: string;
  jumlahTerjual: number;
  stokSaatIni: number;
  expired: string | null;
}

const COLUMN_ALIASES: Record<string, string[]> = {
  tanggal: ['tanggal', 'date', 'tgl'],
  nama_produk: ['nama_produk', 'produk', 'product', 'product_name', 'nama_barang'],
  satuan: ['satuan', 'unit'],
  jumlah_terjual: ['jumlah_terjual', 'terjual', 'qty_sold', 'qty', 'penjualan'],
  stok_saat_ini: ['stok_saat_ini', 'stok', 'stock', 'stock_qty'],
  expired: ['expired', 'tanggal_expired', 'expired_date', 'kedaluwarsa', 'exp'],
};

export async function parseAndValidateDatasetFile(
  fileName: string,
  buffer: Buffer,
  referenceDate = todayIso()
): Promise<SampleDatasetSpec> {
  const lower = fileName.toLowerCase();
  let matrix: unknown[][] = [];

  if (lower.endsWith('.csv')) {
    const text = buffer.toString('utf8');
    matrix = parseCsvLines(text);
  } else if (lower.endsWith('.xlsx')) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) {
      throw new DatasetValidationError('File Excel tidak memiliki sheet data.');
    }
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals: unknown[] = [];
      for (let c = 1; c <= row.cellCount; c++) {
        vals.push(unwrapExcelCell(row.getCell(c).value));
      }
      if (vals.some((v) => String(v ?? '').trim() !== '')) {
        matrix.push(vals);
      }
    });
  } else {
    throw new DatasetValidationError(
      'Format file tidak didukung. Gunakan file .csv atau .xlsx.'
    );
  }

  if (matrix.length < 2) {
    throw new DatasetValidationError(
      'Dataset kosong atau hanya berisi header kolom.'
    );
  }

  const headers = matrix[0].map((h) => normalizeHeader(String(h ?? '')));
  const colIdx: Record<string, number> = {};

  for (const [canonical, aliases] of Object.entries(COLUMN_ALIASES)) {
    const idx = headers.findIndex((h) => aliases.includes(h));
    if (idx !== -1) colIdx[canonical] = idx;
  }

  const missingCols: string[] = [];
  const displayNames: Record<string, string> = {
    tanggal: 'Tanggal',
    nama_produk: 'Nama_Produk',
    satuan: 'Satuan',
    jumlah_terjual: 'Jumlah_Terjual',
    stok_saat_ini: 'Stok_Saat_Ini',
    expired: 'Expired',
  };

  for (const key of Object.keys(COLUMN_ALIASES)) {
    if (colIdx[key] === undefined) {
      missingCols.push(displayNames[key]);
    }
  }

  if (missingCols.length > 0) {
    throw new DatasetValidationError(
      `Kolom wajib tidak ditemukan: ${missingCols.join(', ')}.`,
      [
        'Pastikan baris pertama file memiliki kolom: Tanggal, Nama_Produk, Satuan, Jumlah_Terjual, Stok_Saat_Ini, Expired.',
      ]
    );
  }

  const MAX_ROWS = 15000;
  if (matrix.length - 1 > MAX_ROWS) {
    throw new DatasetValidationError(
      `Jumlah baris melebihi batas maksimum (${MAX_ROWS.toLocaleString('id-ID')} baris).`
    );
  }

  const errors: string[] = [];
  const parsedRows: RawRow[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i];
    const rowNum = i + 1;
    const tanggal = parseIsoDate(row[colIdx.tanggal]);
    const namaProduk = String(row[colIdx.nama_produk] ?? '').trim();
    const satuan = String(row[colIdx.satuan] ?? '').trim() || 'pcs';

    const rawSold = row[colIdx.jumlah_terjual];
    const rawStock = row[colIdx.stok_saat_ini];
    const jumlahTerjual =
      rawSold === '' || rawSold === null || rawSold === undefined
        ? NaN
        : Number(String(rawSold).replace(',', '.'));
    const stokSaatIni =
      rawStock === '' || rawStock === null || rawStock === undefined
        ? NaN
        : Number(String(rawStock).replace(',', '.'));

    const rawExp = row[colIdx.expired];
    const expStr = String(rawExp ?? '').trim();
    const expired = parseIsoDate(rawExp);

    if (!tanggal) {
      errors.push(`Baris ${rowNum}: format Tanggal tidak valid (gunakan YYYY-MM-DD).`);
      continue;
    }
    if (!namaProduk) {
      errors.push(`Baris ${rowNum}: Nama_Produk tidak boleh kosong.`);
      continue;
    }
    if (namaProduk.length > 120) {
      errors.push(`Baris ${rowNum}: Nama_Produk terlalu panjang (maksimal 120 karakter).`);
      continue;
    }
    if (!Number.isFinite(jumlahTerjual) || jumlahTerjual < 0) {
      errors.push(`Baris ${rowNum}: Jumlah_Terjual harus berupa angka >= 0.`);
      continue;
    }
    if (!Number.isFinite(stokSaatIni) || stokSaatIni < 0) {
      errors.push(`Baris ${rowNum}: Stok_Saat_Ini harus berupa angka >= 0.`);
      continue;
    }
    if (
      expStr !== '' &&
      expStr !== '-' &&
      expStr.toLowerCase() !== 'null' &&
      expStr.toLowerCase() !== 'n/a' &&
      !expired
    ) {
      errors.push(
        `Baris ${rowNum}: format Expired "${expStr}" tidak valid (gunakan YYYY-MM-DD atau kosongkan).`
      );
      continue;
    }

    parsedRows.push({
      rowNum,
      tanggal,
      namaProduk,
      satuan: satuan.slice(0, 32),
      jumlahTerjual: Math.round(jumlahTerjual),
      stokSaatIni: Math.round(stokSaatIni),
      expired,
    });

    if (errors.length >= 12) break;
  }

  if (errors.length > 0) {
    throw new DatasetValidationError(
      'Ditemukan kesalahan format pada data yang diunggah.',
      errors
    );
  }

  if (parsedRows.length === 0) {
    throw new DatasetValidationError('Tidak ada baris data valid yang dapat diproses.');
  }

  // Group rows by normalized product name (case-insensitive)
  const grouped = new Map<string, { displayName: string; unit: string; rows: RawRow[] }>();
  for (const r of parsedRows) {
    const key = r.namaProduk.toLowerCase();
    const existing = grouped.get(key);
    if (existing) {
      existing.rows.push(r);
      if (r.satuan) existing.unit = r.satuan;
    } else {
      grouped.set(key, { displayName: r.namaProduk, unit: r.satuan, rows: [r] });
    }
  }

  if (grouped.size > 100) {
    throw new DatasetValidationError(
      'Maksimal 100 produk unik per dataset untuk menjaga kecepatan analisis.'
    );
  }

  const minDaysErrors: string[] = [];
  const allDates = parsedRows.map((r) => r.tanggal).sort();
  const globalPeriodStart = allDates[0];
  const globalPeriodEnd = allDates[allDates.length - 1];

  const products: ParsedProductImport[] = [];
  let totalFilledZero = 0;

  for (const entry of grouped.values()) {
    // Sum sales per date (in case a single day has multiple batch rows for same product)
    const salesByDate = new Map<string, number>();
    const shelfLifeSamples: number[] = [];

    let latestDate = entry.rows[0].tanggal;
    let earliestDate = entry.rows[0].tanggal;

    for (const r of entry.rows) {
      salesByDate.set(r.tanggal, (salesByDate.get(r.tanggal) ?? 0) + r.jumlahTerjual);
      if (r.tanggal > latestDate) latestDate = r.tanggal;
      if (r.tanggal < earliestDate) earliestDate = r.tanggal;
      if (r.expired) {
        const sl = diffDaysIso(r.expired, r.tanggal);
        if (sl > 0 && sl <= 1095) {
          shelfLifeSamples.push(sl);
        }
      }
    }

    const spanDays = diffDaysIso(latestDate, earliestDate) + 1;
    if (spanDays < 14) {
      minDaysErrors.push(
        `"${entry.displayName}" hanya memiliki rentang ${spanDays} hari (${salesByDate.size} tanggal tercatat); minimal dibutuhkan 14 hari historis.`
      );
      continue;
    }

    // Resample daily series filling missing dates with Jumlah_Terjual = 0
    const sales: ParsedProductImport['sales'] = [];
    let gapFilledCount = 0;
    for (let d = 0; d < spanDays; d++) {
      const iso = addDaysIso(earliestDate, d);
      if (salesByDate.has(iso)) {
        sales.push({
          saleDate: iso,
          qtySold: salesByDate.get(iso)!,
          isGapFilled: false,
        });
      } else {
        sales.push({
          saleDate: iso,
          qtySold: 0,
          isGapFilled: true,
        });
        gapFilledCount++;
        totalFilledZero++;
      }
    }

    // Extract multi-batch stock snapshot from the product's latest recorded date
    // If multiple rows share same expired date on latestDate, aggregate their stockQty
    const latestRows = entry.rows.filter((r) => r.tanggal === latestDate);
    const batchMap = new Map<string, number>();
    for (const r of latestRows) {
      const expKey = r.expired ?? '__NULL__';
      batchMap.set(expKey, (batchMap.get(expKey) ?? 0) + r.stokSaatIni);
    }

    const batches: ParsedProductImport['batches'] = [];
    for (const [expKey, stockQty] of batchMap.entries()) {
      const expiredDate = expKey === '__NULL__' ? null : expKey;
      batches.push({
        recordedDate: latestDate,
        stockQty,
        expiredDate,
        isExpired: expiredDate !== null && expiredDate < referenceDate,
      });
    }

    // Compute realistic average shelf-life estimate (days)
    const avgShelfLifeDays =
      shelfLifeSamples.length > 0
        ? Math.max(
            2,
            Math.round(
              shelfLifeSamples.reduce((a, b) => a + b, 0) / shelfLifeSamples.length
            )
          )
        : null;

    products.push({
      name: entry.displayName,
      unit: entry.unit,
      avgShelfLifeDays,
      sales,
      batches,
      gapFilledCount,
    });
  }

  if (minDaysErrors.length > 0) {
    throw new DatasetValidationError(
      'Validasi minimal 14 hari data historis gagal untuk beberapa produk.',
      minDaysErrors
    );
  }

  return {
    fileName: fileName.slice(0, 140),
    periodStart: globalPeriodStart,
    periodEnd: globalPeriodEnd,
    totalRows: parsedRows.length,
    filledZeroDays: totalFilledZero,
    products,
  };
}

/**
 * Generates downloadable template workbook (.xlsx) with 16 days of example rows.
 */
export async function generateTemplateXlsxBuffer(referenceDate = todayIso()): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Predictor UMKM';
  wb.created = new Date();

  const ws = wb.addWorksheet('Template_Dataset');
  ws.columns = [
    { header: 'Tanggal', key: 'tanggal', width: 14 },
    { header: 'Nama_Produk', key: 'nama', width: 26 },
    { header: 'Satuan', key: 'satuan', width: 12 },
    { header: 'Jumlah_Terjual', key: 'terjual', width: 16 },
    { header: 'Stok_Saat_Ini', key: 'stok', width: 16 },
    { header: 'Expired', key: 'expired', width: 14 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0B2A45' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 24;

  const start = addDaysIso(referenceDate, -15);
  for (let i = 0; i < 16; i++) {
    const dt = addDaysIso(start, i);
    const isLast = i === 15;
    if (isLast) {
      // Showcase multi-batch on the latest day
      ws.addRow({
        tanggal: dt,
        nama: 'Susu UHT Full Cream 1L',
        satuan: 'kotak',
        terjual: 14,
        stok: 6,
        expired: addDaysIso(referenceDate, -1),
      });
      ws.addRow({
        tanggal: dt,
        nama: 'Susu UHT Full Cream 1L',
        satuan: 'kotak',
        terjual: 4,
        stok: 18,
        expired: addDaysIso(referenceDate, 4),
      });
      ws.addRow({
        tanggal: dt,
        nama: 'Susu UHT Full Cream 1L',
        satuan: 'kotak',
        terjual: 0,
        stok: 28,
        expired: addDaysIso(referenceDate, 45),
      });
    } else {
      ws.addRow({
        tanggal: dt,
        nama: 'Susu UHT Full Cream 1L',
        satuan: 'kotak',
        terjual: 14 + ((i * 3) % 7),
        stok: 80 - i * 2,
        expired: addDaysIso(referenceDate, 45),
      });
    }

    // Second example product with NULL Expired
    if (i !== 6) {
      ws.addRow({
        tanggal: dt,
        nama: 'Gula Pasir Kemasan 1kg',
        satuan: 'kg',
        terjual: 10 + ((i * 2) % 5),
        stok: Math.max(25, 70 - i * 2),
        expired: '',
      });
    }
  }

  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const guide = wb.addWorksheet('Panduan_Pengisian');
  guide.columns = [
    { header: 'Kolom', key: 'kolom', width: 20 },
    { header: 'Format', key: 'format', width: 22 },
    { header: 'Keterangan', key: 'ket', width: 64 },
  ];
  const gHeader = guide.getRow(1);
  gHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  gHeader.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0B7A55' },
  };
  guide.addRows([
    { kolom: 'Tanggal', format: 'YYYY-MM-DD', ket: 'Tanggal pencatatan transaksi/stok. Minimal rentang 14 hari per produk.' },
    { kolom: 'Nama_Produk', format: 'Teks', ket: 'Nama item produk. Untuk multi-batch pada tanggal yang sama, tulis beberapa baris dengan Nama_Produk sama.' },
    { kolom: 'Satuan', format: 'Teks', ket: 'Satuan unit barang (botol, kotak, bungkus, pcs, kg, cup).' },
    { kolom: 'Jumlah_Terjual', format: 'Angka >= 0', ket: 'Kuantitas terjual pada tanggal tersebut. Hari toko tutup yang terlewat otomatis diisi 0.' },
    { kolom: 'Stok_Saat_Ini', format: 'Angka >= 0', ket: 'Jumlah stok fisik pada batch tersebut.' },
    { kolom: 'Expired', format: 'YYYY-MM-DD / kosong', ket: 'Tanggal kedaluwarsa batch. Kosongkan untuk produk non-kedaluwarsa.' },
  ]);

  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

export function generateTemplateCsvString(referenceDate = todayIso()): string {
  const lines = ['Tanggal,Nama_Produk,Satuan,Jumlah_Terjual,Stok_Saat_Ini,Expired'];
  const start = addDaysIso(referenceDate, -15);
  for (let i = 0; i < 16; i++) {
    const dt = addDaysIso(start, i);
    if (i === 15) {
      lines.push(`${dt},Susu UHT Full Cream 1L,kotak,14,6,${addDaysIso(referenceDate, -1)}`);
      lines.push(`${dt},Susu UHT Full Cream 1L,kotak,4,18,${addDaysIso(referenceDate, 4)}`);
      lines.push(`${dt},Susu UHT Full Cream 1L,kotak,0,28,${addDaysIso(referenceDate, 45)}`);
    } else {
      lines.push(`${dt},Susu UHT Full Cream 1L,kotak,${14 + ((i * 3) % 7)},${80 - i * 2},${addDaysIso(referenceDate, 45)}`);
    }
    if (i !== 6) {
      lines.push(`${dt},Gula Pasir Kemasan 1kg,kg,${10 + ((i * 2) % 5)},${Math.max(25, 70 - i * 2)},`);
    }
  }
  return lines.join('\n') + '\n';
}

function statusLabelId(status: InventoryCalculation['status']): string {
  switch (status) {
    case 'SEGERA_BELANJA':
      return 'Segera Belanja';
    case 'STOK_MENIPIS':
      return 'Hampir Habis';
    case 'STOK_AMAN':
      return 'Stok Aman';
  }
}

const WEEKDAYS_ID_SERVER = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

function getWeekdayNameId(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '-';
  return WEEKDAYS_ID_SERVER[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] ?? '-';
}

/**
 * Generates multi-sheet Excel report in 100% warm everyday Indonesian shopkeeper terms:
 *  - Sheet 1: Daftar Belanja
 *  - Sheet 2: Rincian Perkiraan Harian
 */
export async function generateRecapXlsxBuffer(params: {
  umkmName: string;
  datasetName: string;
  referenceDate: string;
  horizonDays: number;
  items: InventoryCalculation[];
  forecastsByProduct: Map<number, ForecastResult>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Predictor UMKM';
  wb.created = new Date();

  const horizonLabel =
    params.horizonDays === 7
      ? '1 Minggu (7 Hari)'
      : params.horizonDays === 14
        ? '2 Minggu (14 Hari)'
        : params.horizonDays === 30
          ? '1 Bulan (30 Hari)'
          : `${params.horizonDays} Hari`;

  // Sheet 1: Daftar Belanja
  const ws1 = wb.addWorksheet('Daftar Belanja');
  ws1.mergeCells('A1:M1');
  ws1.getCell('A1').value = sanitizeFormulaCell(
    `DAFTAR BELANJA & CEK STOK — ${params.umkmName.toUpperCase()}`
  );
  ws1.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FF030712' } };
  ws1.getRow(1).height = 26;

  ws1.mergeCells('A2:M2');
  ws1.getCell('A2').value = sanitizeFormulaCell(
    `Catatan Penjualan: ${params.datasetName}  |  Tanggal Cek: ${params.referenceDate}  |  Perkiraan Untuk: ${horizonLabel}`
  );
  ws1.getCell('A2').font = { size: 10, color: { argb: 'FF4A5565' } };
  ws1.getRow(2).height = 19;

  const headers1 = [
    'No',
    'Nama Barang',
    'Satuan',
    'Stok Layak Jual',
    'Sudah Kedaluwarsa (Dikeluarkan)',
    'Berisiko Tidak Sempat Terjual',
    'Stok Siap Pakai',
    'Peringatan Kedaluwarsa (≤ 7 Hari)',
    `Perkiraan Laku (${params.horizonDays} Hari)`,
    'Stok Cadangan',
    'Batas Minimum Stok',
    'Jumlah Harus Dibeli',
    'Status Stok',
  ];

  const headerRow1 = ws1.getRow(4);
  headerRow1.values = headers1;
  headerRow1.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  headerRow1.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF030712' },
  };
  headerRow1.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  headerRow1.height = 32;

  ws1.columns = [
    { width: 6 },
    { width: 28 },
    { width: 11 },
    { width: 14 },
    { width: 17 },
    { width: 16 },
    { width: 14 },
    { width: 30 },
    { width: 16 },
    { width: 14 },
    { width: 16 },
    { width: 17 },
    { width: 17 },
  ];

  params.items.forEach((item, idx) => {
    const expWarning =
      item.nearExpiredQty > 0 && item.nearestExpiredDays !== null
        ? item.nearestExpiredDays === 0
          ? `Hampir Kedaluwarsa (Hari Ini): ${item.nearExpiredQty} ${item.unit}`
          : `Hampir Kedaluwarsa (Sisa ${item.nearestExpiredDays} hari): ${item.nearExpiredQty} ${item.unit}`
        : item.expiredStockRemoved > 0
          ? `${item.expiredStockRemoved} ${item.unit} sudah dikeluarkan`
          : item.avgShelfLifeDays === null
            ? 'Tanpa tanggal kedaluwarsa'
            : 'Masih lama / aman';

    const row = ws1.addRow([
      idx + 1,
      sanitizeFormulaCell(item.productName),
      sanitizeFormulaCell(item.unit),
      item.activeStock,
      item.expiredStockRemoved,
      item.predictedWasteInHorizon,
      item.effectiveStock,
      sanitizeFormulaCell(expWarning),
      Math.round(item.horizonDemand),
      item.safetyStock,
      item.reorderPoint,
      item.recommendedOrderQty,
      statusLabelId(item.status),
    ]);

    const statusCell = row.getCell(13);
    statusCell.font = {
      bold: true,
      color: {
        argb:
          item.status === 'SEGERA_BELANJA'
            ? 'FF991B1B'
            : item.status === 'STOK_MENIPIS'
              ? 'FF92400E'
              : 'FF065F46',
      },
    };
    statusCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {
        argb:
          item.status === 'SEGERA_BELANJA'
            ? 'FFFEF2F2'
            : item.status === 'STOK_MENIPIS'
              ? 'FFFFFBEB'
              : 'FFECFDF5',
      },
    };
    statusCell.alignment = { horizontal: 'center' };

    for (let c = 1; c <= 13; c++) {
      row.getCell(c).border = {
        top: { style: 'thin', color: { argb: 'FFD9DADC' } },
        bottom: { style: 'thin', color: { argb: 'FFD9DADC' } },
        left: { style: 'thin', color: { argb: 'FFD9DADC' } },
        right: { style: 'thin', color: { argb: 'FFD9DADC' } },
      };
    }
  });

  ws1.views = [{ state: 'frozen', ySplit: 4 }];
  ws1.autoFilter = 'A4:M4';

  // Sheet 2: Rincian Perkiraan Harian
  const ws2 = wb.addWorksheet('Rincian Perkiraan Harian');
  const headers2 = [
    'Nama Barang',
    'Satuan',
    'Tanggal',
    'Hari',
    'Perkiraan Laku',
    'Perkiraan Paling Sepi',
    'Perkiraan Paling Ramai',
    'Tingkat Kecocokan (%)',
  ];
  const headerRow2 = ws2.getRow(1);
  headerRow2.values = headers2;
  headerRow2.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  headerRow2.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0B7A55' },
  };
  headerRow2.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  headerRow2.height = 28;

  ws2.columns = [
    { width: 28 },
    { width: 11 },
    { width: 15 },
    { width: 12 },
    { width: 15 },
    { width: 20 },
    { width: 21 },
    { width: 20 },
  ];

  for (const item of params.items) {
    const fc = params.forecastsByProduct.get(item.productId);
    if (!fc) continue;
    const accuracyPct = Math.max(5, Math.min(99, Math.round(100 - fc.mape)));
    for (const pt of fc.dailyPoints) {
      ws2.addRow([
        sanitizeFormulaCell(item.productName),
        sanitizeFormulaCell(item.unit),
        pt.date,
        getWeekdayNameId(pt.date),
        Math.round(pt.predicted),
        Math.max(0, Math.round(pt.lower80)),
        Math.round(pt.upper80),
        `${accuracyPct}%`,
      ]);
    }
  }

  ws2.views = [{ state: 'frozen', ySplit: 1 }];
  ws2.autoFilter = 'A1:H1';

  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}
